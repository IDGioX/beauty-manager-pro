// Test delle correzioni su soldi e dati, su un database in memoria con le migrazioni vere
use crate::commands::{appuntamenti, auth, magazzino, pacchetti};
use crate::db::connection::ensure_backup_compatibility;
use serde_json::json;
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::SqlitePool;
use std::str::FromStr;

async fn db() -> SqlitePool {
    db_da(SqliteConnectOptions::from_str("sqlite::memory:").unwrap()).await
}

async fn db_da(options: SqliteConnectOptions) -> SqlitePool {
    let options = options.foreign_keys(true);
    // Una sola connessione: ogni connessione a ":memory:" sarebbe un database diverso
    let pool = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(options)
        .await
        .unwrap();
    sqlx::migrate!("./migrations").run(&pool).await.unwrap();
    sqlx::raw_sql(
        r#"
        INSERT INTO clienti (id, nome, cognome, cellulare) VALUES ('c1', 'Anna', 'Rossi', '3331234567');
        INSERT INTO operatrici (id, codice, nome, cognome) VALUES ('o1', 'OP1', 'Sara', 'Bianchi');
        INSERT INTO trattamenti (id, codice, nome) VALUES ('t1', 'TR1', 'Pulizia viso');
        INSERT INTO appuntamenti (id, cliente_id, operatrice_id, trattamento_id, data_ora_inizio, data_ora_fine, prezzo_applicato)
            VALUES ('a1', 'c1', 'o1', 't1', '2026-11-16T09:00:00+00:00', '2026-11-16T10:00:00+00:00', 55.0);
        INSERT INTO prodotti (id, codice, nome, giacenza, prezzo_vendita) VALUES ('pr1', 'PR1', 'Crema viso', 10, 25.0);
        INSERT INTO pacchetti_trattamenti (id, nome, prezzo_totale, num_sedute) VALUES ('p1', '5 massaggi', 200.0, 5);
        INSERT INTO pacchetti_cliente (id, pacchetto_id, cliente_id, sedute_totali, importo_totale, tipo_pagamento)
            VALUES ('pc1', 'p1', 'c1', 5, 200.0, 'per_seduta');
        INSERT INTO pacchetto_sedute (id, pacchetto_cliente_id, numero_seduta) VALUES ('s1', 'pc1', 1);
        "#,
    )
    .execute(&pool)
    .await
    .unwrap();
    pool
}

async fn scalar_f64(pool: &SqlitePool, sql: &str) -> f64 {
    sqlx::query_scalar::<_, f64>(sql).fetch_one(pool).await.unwrap()
}

#[tokio::test]
async fn spostare_un_appuntamento_non_azzera_il_prezzo() {
    let pool = db().await;
    let input = serde_json::from_value(json!({
        "data_ora_inizio": "2026-11-16T11:00:00Z",
        "data_ora_fine": "2026-11-16T12:00:00Z",
        "operatrice_id": "o1"
    }))
    .unwrap();
    let a = appuntamenti::update_appuntamento_db(&pool, "a1".into(), input).await.unwrap();
    assert_eq!(a.prezzo_applicato, Some(55.0));
}

#[tokio::test]
async fn le_note_dell_appuntamento_si_possono_svuotare() {
    let pool = db().await;
    let con_nota = serde_json::from_value(json!({ "note_prenotazione": "Allergica al nichel" })).unwrap();
    appuntamenti::update_appuntamento_db(&pool, "a1".into(), con_nota).await.unwrap();
    let invariata = serde_json::from_value(json!({ "stato": "confermato" })).unwrap();
    let a = appuntamenti::update_appuntamento_db(&pool, "a1".into(), invariata).await.unwrap();
    assert_eq!(a.note_prenotazione.as_deref(), Some("Allergica al nichel"));
    let vuota = serde_json::from_value(json!({ "note_prenotazione": "" })).unwrap();
    let a = appuntamenti::update_appuntamento_db(&pool, "a1".into(), vuota).await.unwrap();
    assert_eq!(a.note_prenotazione, None);
}

#[tokio::test]
async fn il_pagamento_di_una_seduta_entra_nel_fatturato() {
    let pool = db().await;
    let fatturato_oggi = "SELECT COALESCE(SUM(pp.importo), 0.0) FROM pacchetto_pagamenti pp \
        JOIN pacchetti_cliente pc ON pc.id = pp.pacchetto_cliente_id \
        WHERE pc.stato != 'annullato' AND DATE(pp.created_at) = DATE('now')";
    let pagato = "SELECT importo_pagato FROM pacchetti_cliente WHERE id = 'pc1'";

    pacchetti::registra_pagamento_seduta_db(&pool, "s1".into(), 40.0).await.unwrap();
    assert_eq!(scalar_f64(&pool, fatturato_oggi).await, 40.0);
    assert_eq!(scalar_f64(&pool, pagato).await, 40.0);

    // Correggere l'importo aggiorna la stessa riga, non ne aggiunge un'altra
    pacchetti::registra_pagamento_seduta_db(&pool, "s1".into(), 45.0).await.unwrap();
    assert_eq!(scalar_f64(&pool, fatturato_oggi).await, 45.0);
    assert_eq!(scalar_f64(&pool, pagato).await, 45.0);

    pacchetti::registra_pagamento_seduta_db(&pool, "s1".into(), 0.0).await.unwrap();
    assert_eq!(scalar_f64(&pool, fatturato_oggi).await, 0.0);
    assert_eq!(scalar_f64(&pool, pagato).await, 0.0);
}

#[tokio::test]
async fn la_vendita_di_un_prodotto_ha_un_prezzo() {
    let pool = db().await;
    let vendita = serde_json::from_value(json!({ "prodotto_id": "pr1", "quantita": 2.0, "tipo": "scarico_vendita" })).unwrap();
    let m = magazzino::registra_scarico_db(&pool, vendita).await.unwrap();
    assert_eq!(m.prezzo_unitario, Some(25.0));
    assert_eq!(m.giacenza_risultante, 8.0);

    let scontata = serde_json::from_value(json!({ "prodotto_id": "pr1", "quantita": 1.0, "tipo": "scarico_vendita", "prezzo_unitario": 20.0 })).unwrap();
    let m = magazzino::registra_scarico_db(&pool, scontata).await.unwrap();
    assert_eq!(m.prezzo_unitario, Some(20.0));

    let uso = serde_json::from_value(json!({ "prodotto_id": "pr1", "quantita": 1.0, "tipo": "scarico_uso" })).unwrap();
    let m = magazzino::registra_scarico_db(&pool, uso).await.unwrap();
    assert_eq!(m.prezzo_unitario, None);
}

#[tokio::test]
async fn si_elimina_un_appuntamento_con_promemoria_e_prodotti() {
    let pool = db().await;
    let uso = serde_json::from_value(json!({ "prodotto_id": "pr1", "quantita": 1.0, "tipo": "scarico_uso", "appuntamento_id": "a1" })).unwrap();
    magazzino::registra_scarico_db(&pool, uso).await.unwrap();
    sqlx::query(
        "INSERT INTO comunicazioni (cliente_id, appuntamento_id, tipo, canale, destinatario, messaggio) \
         VALUES ('c1', 'a1', 'reminder_appuntamento', 'whatsapp', '3331234567', 'Ci vediamo domani')",
    )
    .execute(&pool)
    .await
    .unwrap();

    appuntamenti::delete_appuntamento_db(&pool, "a1".into()).await.unwrap();

    // La merce è uscita davvero: il movimento resta, solo scollegato
    let movimenti: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM movimenti_magazzino WHERE appuntamento_id IS NULL")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(movimenti, 1);
}

#[tokio::test]
async fn i_pagamenti_vecchi_entrano_nello_storico_una_volta_sola() {
    let pool = db().await;
    // Com'erano salvati fino alla v0.7: 60 € sulla seduta, 40 € solo nel totale, storico vuoto
    sqlx::raw_sql(
        "UPDATE pacchetto_sedute SET importo_pagato = 60.0, appuntamento_id = 'a1' WHERE id = 's1';
         UPDATE pacchetti_cliente SET importo_pagato = 100.0 WHERE id = 'pc1';",
    )
    .execute(&pool)
    .await
    .unwrap();

    ensure_backup_compatibility(&pool).await;
    ensure_backup_compatibility(&pool).await;

    let righe: Vec<(String, f64, String)> = sqlx::query_as(
        "SELECT id, importo, created_at FROM pacchetto_pagamenti WHERE pacchetto_cliente_id = 'pc1' ORDER BY id",
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(righe.len(), 2);
    assert_eq!((righe[0].0.as_str(), righe[0].1), ("rec-pc1", 40.0));
    assert_eq!((righe[1].0.as_str(), righe[1].1), ("sed-s1", 60.0));
    // Il pagamento della seduta prende la data dell'appuntamento collegato
    assert_eq!(righe[1].2, "2026-11-16 09:00:00");
    assert_eq!(scalar_f64(&pool, "SELECT importo_pagato FROM pacchetti_cliente WHERE id = 'pc1'").await, 100.0);
}

#[tokio::test]
async fn la_password_si_recupera_con_la_parola_di_recupero() {
    let pool = db().await;
    let hash = bcrypt::hash("vecchia", 4).unwrap();
    sqlx::query("INSERT INTO users (id, username, password_hash, role, nome, cognome) VALUES ('u1', 'Giorgia', ?1, 'admin', 'Giorgia', 'Favaro')")
        .bind(&hash)
        .execute(&pool)
        .await
        .unwrap();
    sqlx::query("INSERT INTO user_sessions (id, user_id, session_token, expires_at) VALUES ('s', 'u1', 'tok', datetime('now', '+1 day'))")
        .execute(&pool)
        .await
        .unwrap();

    // Senza parola impostata il recupero non parte
    assert!(auth::reset_password_with_keyword_db(&pool, "giorgia", "rosa", "nuova1").await.is_err());

    auth::set_recovery_keyword_db(&pool, "tok", "  Rosa ").await.unwrap();
    // Parola sbagliata: rifiutata, password invariata
    assert!(auth::reset_password_with_keyword_db(&pool, "giorgia", "viola", "nuova1").await.is_err());
    // Parola giusta, maiuscole e spazi non contano
    auth::reset_password_with_keyword_db(&pool, "GIORGIA", "rosa", "nuova1").await.unwrap();

    let nuovo: String = sqlx::query_scalar("SELECT password_hash FROM users WHERE id = 'u1'").fetch_one(&pool).await.unwrap();
    assert!(bcrypt::verify("nuova1", &nuovo).unwrap());
    let sessioni: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM user_sessions").fetch_one(&pool).await.unwrap();
    assert_eq!(sessioni, 0);
}

#[tokio::test]
async fn un_backup_di_prima_della_0_7_fatto_su_windows_si_ripristina() {
    let cartella = std::env::temp_dir().join(format!("bmp_test_{}", uuid::Uuid::new_v4()));
    std::fs::create_dir_all(&cartella).unwrap();

    // Il database di una 0.6: migrazioni fino alla 015, quindi niente trattamenti per appuntamento
    let vecchio = SqlitePoolOptions::new()
        .max_connections(1)
        .connect_with(
            SqliteConnectOptions::from_str(&format!("sqlite://{}", cartella.join("vecchio.db").display()))
                .unwrap()
                .create_if_missing(true),
        )
        .await
        .unwrap();
    let mut fino_alla_06 = sqlx::migrate!("./migrations");
    fino_alla_06.migrations = fino_alla_06.migrations.iter().filter(|m| m.version < 20250207).cloned().collect::<Vec<_>>().into();
    fino_alla_06.run(&vecchio).await.unwrap();
    sqlx::raw_sql(
        r#"
        INSERT INTO clienti (id, nome, cognome, cellulare) VALUES ('c1', 'Anna', 'Rossi', '3331234567');
        INSERT INTO operatrici (id, codice, nome, cognome) VALUES ('o1', 'OP1', 'Sara', 'Bianchi');
        INSERT INTO trattamenti (id, codice, nome) VALUES ('t1', 'TR1', 'Pulizia viso');
        INSERT INTO appuntamenti (id, cliente_id, operatrice_id, trattamento_id, data_ora_inizio, data_ora_fine)
            VALUES ('a-vecchio', 'c1', 'o1', 't1', '2025-06-02T09:00:00+00:00', '2025-06-02T10:00:00+00:00');
        -- Su Windows i codici di controllo delle migrazioni vengono diversi (fine riga CRLF)
        UPDATE _sqlx_migrations SET checksum = X'00';
        "#,
    )
    .execute(&vecchio)
    .await
    .unwrap();
    let file = crate::backup::create_backup(&vecchio, &cartella, None).await.unwrap();

    // Oggi c'è un appuntamento nato dopo quel backup, con il suo trattamento collegato.
    // Su file come nell'app: un database in memoria aprirebbe in memoria (vuoto) anche il backup allegato
    let pool = db_da(
        SqliteConnectOptions::from_str(&format!("sqlite://{}", cartella.join("oggi.db").display()))
            .unwrap()
            .create_if_missing(true),
    )
    .await;
    sqlx::query("INSERT INTO appuntamento_trattamenti (id, appuntamento_id, trattamento_id) VALUES ('at1', 'a1', 't1')")
        .execute(&pool)
        .await
        .unwrap();

    crate::backup::restore_backup_selective(&file, &pool, crate::backup::RestoreMode::Smart, &cartella)
        .await
        .unwrap();

    // Restano solo gli appuntamenti del backup, ognuno col suo trattamento
    let collegati: Vec<(String, String)> = sqlx::query_as("SELECT appuntamento_id, trattamento_id FROM appuntamento_trattamenti")
        .fetch_all(&pool)
        .await
        .unwrap();
    assert_eq!(collegati, vec![("a-vecchio".to_string(), "t1".to_string())]);
    std::fs::remove_dir_all(&cartella).ok();
}

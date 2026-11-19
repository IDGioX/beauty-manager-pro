// Commands per la gestione degli appuntamenti
use crate::error::{AppResult, AppError};
use crate::models::{Appuntamento, AppuntamentoWithDetails, CreateAppuntamentoInput, UpdateAppuntamentoInput};
use std::sync::Arc;
use tokio::sync::Mutex;
use super::analytics::normalize_date;

// Helper per generare UUID
fn generate_uuid() -> String {
    uuid::Uuid::new_v4().to_string()
}

#[tauri::command]
pub async fn get_appuntamenti_by_date_range(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    data_inizio: String,
    data_fine: String,
) -> AppResult<Vec<AppuntamentoWithDetails>> {
    let state = db.lock().await;
    let di = normalize_date(&data_inizio);
    let df = normalize_date(&data_fine);

    let appuntamenti = sqlx::query_as::<_, AppuntamentoWithDetails>(
        r#"
        SELECT
            a.id,
            a.cliente_id,
            COALESCE(c.nome, '') as cliente_nome,
            COALESCE(c.cognome, '') as cliente_cognome,
            c.cellulare as cliente_cellulare,
            COALESCE(a.operatrice_id, '') as operatrice_id,
            COALESCE(o.nome, '') as operatrice_nome,
            COALESCE(o.cognome, '') as operatrice_cognome,
            COALESCE(o.colore_agenda, '#999999') as operatrice_colore,
            COALESCE(a.trattamento_id, '') as trattamento_id,
            COALESCE(
                (SELECT GROUP_CONCAT(t2.nome, ', ') FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id ORDER BY at2.ordine),
                COALESCE(t.nome, 'Rimosso')
            ) as trattamento_nome,
            COALESCE(
                (SELECT SUM(t2.durata_minuti) FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id),
                COALESCE(t.durata_minuti, 30)
            ) as trattamento_durata,
            a.data_ora_inizio,
            a.data_ora_fine,
            a.stato,
            a.note_prenotazione,
            a.note_trattamento,
            a.prezzo_applicato,
            COALESCE(a.omaggio, 0) as omaggio,
            COALESCE(a.reminder_inviato, 0) as reminder_inviato,
            (SELECT ct.colore FROM categorie_trattamenti ct WHERE ct.id = t.categoria_id) as categoria_colore,
            NULLIF(TRIM(c.allergie), '') as cliente_allergie,
            EXISTS(SELECT 1 FROM pacchetto_sedute ps WHERE ps.appuntamento_id = a.id) as in_pacchetto,
            a.created_at,
            a.updated_at
        FROM appuntamenti a
        LEFT JOIN clienti c ON a.cliente_id = c.id
        LEFT JOIN operatrici o ON a.operatrice_id = o.id
        LEFT JOIN trattamenti t ON a.trattamento_id = t.id
        WHERE datetime(a.data_ora_inizio) >= datetime(?1)
          AND datetime(a.data_ora_inizio) < datetime(?2)
        ORDER BY a.data_ora_inizio ASC
        "#
    )
    .bind(&di)
    .bind(&df)
    .fetch_all(&state.db.pool)
    .await?;

    Ok(appuntamenti)
}

#[tauri::command]
pub async fn get_appuntamento_by_id(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    id: String,
) -> AppResult<AppuntamentoWithDetails> {
    let state = db.lock().await;

    let appuntamento = sqlx::query_as::<_, AppuntamentoWithDetails>(
        r#"
        SELECT
            a.id,
            a.cliente_id,
            COALESCE(c.nome, '') as cliente_nome,
            COALESCE(c.cognome, '') as cliente_cognome,
            c.cellulare as cliente_cellulare,
            COALESCE(a.operatrice_id, '') as operatrice_id,
            COALESCE(o.nome, '') as operatrice_nome,
            COALESCE(o.cognome, '') as operatrice_cognome,
            COALESCE(o.colore_agenda, '#999999') as operatrice_colore,
            COALESCE(a.trattamento_id, '') as trattamento_id,
            COALESCE(
                (SELECT GROUP_CONCAT(t2.nome, ', ') FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id ORDER BY at2.ordine),
                COALESCE(t.nome, 'Rimosso')
            ) as trattamento_nome,
            COALESCE(
                (SELECT SUM(t2.durata_minuti) FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id),
                COALESCE(t.durata_minuti, 30)
            ) as trattamento_durata,
            a.data_ora_inizio,
            a.data_ora_fine,
            a.stato,
            a.note_prenotazione,
            a.note_trattamento,
            a.prezzo_applicato,
            COALESCE(a.omaggio, 0) as omaggio,
            COALESCE(a.reminder_inviato, 0) as reminder_inviato,
            (SELECT ct.colore FROM categorie_trattamenti ct WHERE ct.id = t.categoria_id) as categoria_colore,
            NULLIF(TRIM(c.allergie), '') as cliente_allergie,
            EXISTS(SELECT 1 FROM pacchetto_sedute ps WHERE ps.appuntamento_id = a.id) as in_pacchetto,
            a.created_at,
            a.updated_at
        FROM appuntamenti a
        LEFT JOIN clienti c ON a.cliente_id = c.id
        LEFT JOIN operatrici o ON a.operatrice_id = o.id
        LEFT JOIN trattamenti t ON a.trattamento_id = t.id
        WHERE a.id = ?1
        "#
    )
    .bind(&id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok(appuntamento)
}

#[tauri::command]
pub async fn create_appuntamento(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    input: CreateAppuntamentoInput,
) -> AppResult<Appuntamento> {
    let state = db.lock().await;

    if input.data_ora_fine <= input.data_ora_inizio {
        return Err(crate::error::AppError::InvalidInput(
            "La data di fine deve essere successiva alla data di inizio".to_string()
        ));
    }

    // Controlla sovrapposizioni
    let sovrapposizioni = sqlx::query_scalar::<_, i64>(
        r#"
        SELECT COUNT(*)
        FROM appuntamenti
        WHERE operatrice_id = ?1
          AND stato NOT IN ('annullato', 'no_show')
          AND ((data_ora_inizio < ?3 AND data_ora_fine > ?2))
        "#
    )
    .bind(&input.operatrice_id)
    .bind(&input.data_ora_inizio)
    .bind(&input.data_ora_fine)
    .fetch_one(&state.db.pool)
    .await?;

    if sovrapposizioni > 0 {
        return Err(crate::error::AppError::Conflict(
            "L'operatrice ha già un appuntamento in questo orario".to_string()
        ));
    }

    let id = generate_uuid();
    let stato = input.stato.as_deref().unwrap_or("prenotato");

    // Determina la lista trattamenti: usa trattamento_ids se presente, altrimenti il singolo trattamento_id
    let trattamento_ids: Vec<String> = if let Some(ids) = &input.trattamento_ids {
        if ids.is_empty() { vec![input.trattamento_id.clone()] } else { ids.clone() }
    } else {
        vec![input.trattamento_id.clone()]
    };
    let primo_trattamento = trattamento_ids.first().cloned().unwrap_or(input.trattamento_id.clone());

    sqlx::query(
        r#"
        INSERT INTO appuntamenti (
            id, cliente_id, operatrice_id, cabina_id, trattamento_id,
            data_ora_inizio, data_ora_fine, note_prenotazione, prezzo_applicato,
            stato, prenotato_da, omaggio
        )
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, 'operatrice', ?11)
        "#
    )
    .bind(&id)
    .bind(&input.cliente_id)
    .bind(&input.operatrice_id)
    .bind(&input.cabina_id)
    .bind(&primo_trattamento)
    .bind(&input.data_ora_inizio)
    .bind(&input.data_ora_fine)
    .bind(&input.note_prenotazione)
    .bind(&input.prezzo_applicato)
    .bind(stato)
    .bind(input.omaggio.unwrap_or(false))
    .execute(&state.db.pool)
    .await?;

    // Inserisci nella junction table appuntamento_trattamenti
    for (ordine, trattamento_id) in trattamento_ids.iter().enumerate() {
        let jt_id = generate_uuid();
        sqlx::query(
            r#"INSERT INTO appuntamento_trattamenti (id, appuntamento_id, trattamento_id, ordine)
               VALUES (?1, ?2, ?3, ?4)"#
        )
        .bind(&jt_id)
        .bind(&id)
        .bind(trattamento_id)
        .bind(ordine as i32)
        .execute(&state.db.pool)
        .await?;
    }

    let appuntamento = sqlx::query_as::<_, Appuntamento>(
        "SELECT * FROM appuntamenti WHERE id = ?1"
    )
    .bind(&id)
    .fetch_one(&state.db.pool)
    .await?;

    Ok(appuntamento)
}

#[tauri::command]
pub async fn update_appuntamento(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    id: String,
    input: UpdateAppuntamentoInput,
) -> AppResult<Appuntamento> {
    let state = db.lock().await;
    update_appuntamento_db(&state.db.pool, id, input).await
}

pub(crate) async fn update_appuntamento_db(
    pool: &sqlx::SqlitePool,
    id: String,
    input: UpdateAppuntamentoInput,
) -> AppResult<Appuntamento> {

    // Valida lo stato se fornito
    if let Some(ref stato) = input.stato {
        let stati_validi = ["prenotato", "confermato", "in_corso", "completato", "annullato", "no_show"];
        if !stati_validi.contains(&stato.as_str()) {
            return Err(crate::error::AppError::InvalidInput(
                format!("Stato non valido: '{}'. Stati ammessi: prenotato, confermato, in_corso, completato, annullato, no_show", stato)
            ));
        }
    }

    // Recupera l'appuntamento corrente per i campi non forniti nell'input
    let current = sqlx::query_as::<_, Appuntamento>(
        "SELECT * FROM appuntamenti WHERE id = ?1"
    )
    .bind(&id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| crate::error::AppError::NotFound(
        format!("Appuntamento non trovato: {}", id)
    ))?;

    let operatrice_id = input.operatrice_id.as_deref().unwrap_or(&current.operatrice_id);
    let data_ora_inizio = input.data_ora_inizio.unwrap_or(current.data_ora_inizio);
    let data_ora_fine = input.data_ora_fine.unwrap_or(current.data_ora_fine);

    // Valida che la data di fine sia successiva alla data di inizio
    if data_ora_fine <= data_ora_inizio {
        return Err(crate::error::AppError::InvalidInput(
            "La data di fine deve essere successiva alla data di inizio".to_string()
        ));
    }

    // Controlla sovrapposizioni (escludendo l'appuntamento corrente)
    let sovrapposizioni = sqlx::query_scalar::<_, i64>(
        r#"
        SELECT COUNT(*)
        FROM appuntamenti
        WHERE operatrice_id = ?1
          AND id != ?2
          AND stato NOT IN ('annullato', 'no_show')
          AND ((data_ora_inizio < ?4 AND data_ora_fine > ?3))
        "#
    )
    .bind(operatrice_id)
    .bind(&id)
    .bind(&data_ora_inizio)
    .bind(&data_ora_fine)
    .fetch_one(pool)
    .await?;

    if sovrapposizioni > 0 {
        return Err(crate::error::AppError::Conflict(
            "L'operatrice ha già un appuntamento in questo orario".to_string()
        ));
    }

    // Se trattamento_ids fornito, aggiorna la junction table e il trattamento_id principale
    let trattamento_id_principale = if let Some(ref ids) = input.trattamento_ids {
        if !ids.is_empty() {
            // Elimina vecchi record dalla junction table
            sqlx::query("DELETE FROM appuntamento_trattamenti WHERE appuntamento_id = ?1")
                .bind(&id)
                .execute(pool)
                .await?;

            // Inserisci nuovi record
            for (ordine, trattamento_id) in ids.iter().enumerate() {
                let jt_id = generate_uuid();
                sqlx::query(
                    r#"INSERT INTO appuntamento_trattamenti (id, appuntamento_id, trattamento_id, ordine)
                       VALUES (?1, ?2, ?3, ?4)"#
                )
                .bind(&jt_id)
                .bind(&id)
                .bind(trattamento_id)
                .bind(ordine as i32)
                .execute(pool)
                .await?;
            }
            Some(ids[0].clone())
        } else {
            input.trattamento_id.clone()
        }
    } else {
        input.trattamento_id.clone()
    };

    sqlx::query(
        r#"UPDATE appuntamenti SET
           cliente_id = COALESCE(?1, cliente_id),
           operatrice_id = COALESCE(?2, operatrice_id),
           trattamento_id = COALESCE(?3, trattamento_id),
           data_ora_inizio = COALESCE(?4, data_ora_inizio),
           data_ora_fine = COALESCE(?5, data_ora_fine),
           stato = COALESCE(?6, stato),
           note_prenotazione = CASE WHEN ?7 IS NULL THEN note_prenotazione ELSE NULLIF(?7, '') END,
           note_trattamento = CASE WHEN ?8 IS NULL THEN note_trattamento ELSE NULLIF(?8, '') END,
           prezzo_applicato = COALESCE(?9, prezzo_applicato),
           omaggio = COALESCE(?10, omaggio),
           updated_at = datetime('now')
           WHERE id = ?11"#
    )
    .bind(&input.cliente_id)
    .bind(&input.operatrice_id)
    .bind(&trattamento_id_principale)
    .bind(&input.data_ora_inizio)
    .bind(&input.data_ora_fine)
    .bind(&input.stato)
    .bind(&input.note_prenotazione)
    .bind(&input.note_trattamento)
    .bind(&input.prezzo_applicato)
    .bind(&input.omaggio)
    .bind(&id)
    .execute(pool)
    .await?;

    let appuntamento = sqlx::query_as::<_, Appuntamento>(
        "SELECT * FROM appuntamenti WHERE id = ?1"
    )
    .bind(&id)
    .fetch_one(pool)
    .await?;

    Ok(appuntamento)
}

#[tauri::command]
pub async fn delete_appuntamento(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    id: String,
) -> AppResult<()> {
    let state = db.lock().await;
    delete_appuntamento_db(&state.db.pool, id).await
}

pub(crate) async fn delete_appuntamento_db(pool: &sqlx::SqlitePool, id: String) -> AppResult<()> {
    let mut tx = pool.begin().await?;

    // Le tabelle che puntano all'appuntamento non hanno ON DELETE: senza scollegarle
    // l'eliminazione fallisce con "FOREIGN KEY constraint failed". Lo storico resta.
    for sql in [
        "UPDATE pacchetto_sedute SET appuntamento_id = NULL WHERE appuntamento_id = ?1",
        "UPDATE movimenti_magazzino SET appuntamento_id = NULL WHERE appuntamento_id = ?1",
        "UPDATE comunicazioni SET appuntamento_id = NULL WHERE appuntamento_id = ?1",
        "UPDATE schede_trattamento SET appuntamento_id = NULL WHERE appuntamento_id = ?1",
        "UPDATE appuntamenti SET ricorrenza_parent_id = NULL WHERE ricorrenza_parent_id = ?1",
    ] {
        sqlx::query(sql).bind(&id).execute(&mut *tx).await?;
    }

    let result = sqlx::query("DELETE FROM appuntamenti WHERE id = ?1")
        .bind(&id)
        .execute(&mut *tx)
        .await?;

    if result.rows_affected() == 0 {
        return Err(crate::error::AppError::NotFound(
            format!("Appuntamento non trovato: {}", id)
        ));
    }

    tx.commit().await?;
    Ok(())
}

// Aggiorna automaticamente gli stati degli appuntamenti in base all'orario
#[tauri::command]
pub async fn aggiorna_stati_automatici(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
) -> AppResult<(i64, i64)> {
    let state = db.lock().await;
    // Gli orari sono salvati in UTC: confrontarli con l'ora locale anticipava gli stati di 1-2 ore
    let now = chrono::Utc::now().format("%Y-%m-%d %H:%M:%S").to_string();

    // Aggiorna "prenotato"/"confermato" → "in_corso" se l'ora di inizio è passata
    let iniziati = sqlx::query(
        r#"
        UPDATE appuntamenti
        SET stato = 'in_corso', updated_at = datetime('now')
        WHERE stato IN ('prenotato', 'confermato')
          AND datetime(data_ora_inizio) <= datetime(?1)
          AND datetime(data_ora_fine) > datetime(?1)
        "#
    )
    .bind(&now)
    .execute(&state.db.pool)
    .await?;

    // Aggiorna "in_corso" → "completato" se l'ora di fine è passata
    let completati = sqlx::query(
        r#"
        UPDATE appuntamenti
        SET stato = 'completato', updated_at = datetime('now')
        WHERE stato = 'in_corso'
          AND datetime(data_ora_fine) <= datetime(?1)
        "#
    )
    .bind(&now)
    .execute(&state.db.pool)
    .await?;

    Ok((iniziati.rows_affected() as i64, completati.rows_affected() as i64))
}

#[tauri::command]
pub async fn get_appuntamenti_giorno(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    data: String,
) -> AppResult<Vec<AppuntamentoWithDetails>> {
    let state = db.lock().await;

    // Normalizza e calcola inizio e fine giornata
    let normalized = normalize_date(&data);
    let date_part = &normalized[..10]; // "YYYY-MM-DD"
    let di = format!("{} 00:00:00", date_part);
    let df = format!("{} 23:59:59", date_part);

    let appuntamenti = sqlx::query_as::<_, AppuntamentoWithDetails>(
        r#"
        SELECT
            a.id,
            a.cliente_id,
            COALESCE(c.nome, '') as cliente_nome,
            COALESCE(c.cognome, '') as cliente_cognome,
            c.cellulare as cliente_cellulare,
            COALESCE(a.operatrice_id, '') as operatrice_id,
            COALESCE(o.nome, '') as operatrice_nome,
            COALESCE(o.cognome, '') as operatrice_cognome,
            COALESCE(o.colore_agenda, '#999999') as operatrice_colore,
            COALESCE(a.trattamento_id, '') as trattamento_id,
            COALESCE(
                (SELECT GROUP_CONCAT(t2.nome, ', ') FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id ORDER BY at2.ordine),
                COALESCE(t.nome, 'Rimosso')
            ) as trattamento_nome,
            COALESCE(
                (SELECT SUM(t2.durata_minuti) FROM appuntamento_trattamenti at2 JOIN trattamenti t2 ON t2.id = at2.trattamento_id WHERE at2.appuntamento_id = a.id),
                COALESCE(t.durata_minuti, 30)
            ) as trattamento_durata,
            a.data_ora_inizio,
            a.data_ora_fine,
            a.stato,
            a.note_prenotazione,
            a.note_trattamento,
            a.prezzo_applicato,
            COALESCE(a.omaggio, 0) as omaggio,
            COALESCE(a.reminder_inviato, 0) as reminder_inviato,
            (SELECT ct.colore FROM categorie_trattamenti ct WHERE ct.id = t.categoria_id) as categoria_colore,
            NULLIF(TRIM(c.allergie), '') as cliente_allergie,
            EXISTS(SELECT 1 FROM pacchetto_sedute ps WHERE ps.appuntamento_id = a.id) as in_pacchetto,
            a.created_at,
            a.updated_at
        FROM appuntamenti a
        LEFT JOIN clienti c ON a.cliente_id = c.id
        LEFT JOIN operatrici o ON a.operatrice_id = o.id
        LEFT JOIN trattamenti t ON a.trattamento_id = t.id
        WHERE datetime(a.data_ora_inizio) >= datetime(?1)
          AND datetime(a.data_ora_inizio) <= datetime(?2)
        ORDER BY a.data_ora_inizio ASC
        "#
    )
    .bind(&di)
    .bind(&df)
    .fetch_all(&state.db.pool)
    .await?;

    Ok(appuntamenti)
}

#[tauri::command]
pub async fn get_appuntamento_trattamenti_ids(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    appuntamento_id: String,
) -> AppResult<Vec<String>> {
    let state = db.lock().await;

    let ids = sqlx::query_scalar::<_, String>(
        "SELECT trattamento_id FROM appuntamento_trattamenti WHERE appuntamento_id = ?1 ORDER BY ordine"
    )
    .bind(&appuntamento_id)
    .fetch_all(&state.db.pool)
    .await?;

    Ok(ids)
}

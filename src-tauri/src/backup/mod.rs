use crate::error::{AppError, AppResult};
use crate::db::connection::ensure_backup_compatibility;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::SqlitePool;
use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};

/// Scrive una linea di log nel file di log del restore.
/// File: <app_data_dir>/restore.log
fn log_restore(app_data_dir: &Path, line: &str) {
    let ts = Utc::now().format("%Y-%m-%d %H:%M:%S%.3f");
    let path = app_data_dir.join("restore.log");
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(&path) {
        let _ = writeln!(f, "[{}] {}", ts, line);
    }
    println!("[restore] {}", line);
}
use std::path::{Path, PathBuf};
use std::str::FromStr;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

#[derive(Debug, Serialize, Deserialize)]
pub struct BackupMetadata {
    pub version: String,
    pub created_at: DateTime<Utc>,
    pub app_version: String,
    pub database_size: u64,
    pub description: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct BackupInfo {
    pub file_path: String,
    pub file_name: String,
    pub created_at: DateTime<Utc>,
    pub size: u64,
    pub metadata: BackupMetadata,
}

/// Crea un backup del database in formato ZIP
pub async fn create_backup(
    pool: &SqlitePool,
    backup_dir: &Path,
    description: Option<String>,
) -> AppResult<PathBuf> {
    // Crea la directory di backup se non esiste
    if !backup_dir.exists() {
        fs::create_dir_all(backup_dir)?;
    }

    // Genera nome file backup con timestamp
    let timestamp = Utc::now();
    let backup_filename = format!(
        "backup_{}.bmbackup",
        timestamp.format("%Y%m%d_%H%M%S")
    );
    let backup_path = backup_dir.join(&backup_filename);

    // Copia fatta da SQLite, coerente anche mentre l'app scrive: leggere il file a mano
    // nel momento di una scrittura dava un backup rovinato
    let copia = std::env::temp_dir().join(format!("bmp_backup_{}.db", uuid::Uuid::new_v4()));
    sqlx::query("VACUUM INTO ?1")
        .bind(copia.to_string_lossy().to_string())
        .execute(pool)
        .await?;
    let buffer = fs::read(&copia);
    let _ = fs::remove_file(&copia);
    let buffer = buffer?;

    // Crea metadata
    let metadata = BackupMetadata {
        version: "1.0".to_string(),
        created_at: timestamp,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        database_size: buffer.len() as u64,
        description,
    };

    // Crea file ZIP
    let zip_file = File::create(&backup_path)?;
    let mut zip = ZipWriter::new(zip_file);

    // Opzioni per compressione
    let options = SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated)
        .compression_level(Some(9));

    // Aggiungi database al ZIP
    zip.start_file("beauty_manager.db", options)?;
    zip.write_all(&buffer)?;

    // Aggiungi metadata al ZIP
    zip.start_file("metadata.json", options)?;
    let metadata_json = serde_json::to_string_pretty(&metadata)?;
    zip.write_all(metadata_json.as_bytes())?;

    // Finalizza ZIP
    zip.finish()?;

    Ok(backup_path)
}

/// Lista tutti i backup disponibili in una directory
pub fn list_backups(backup_dir: &Path) -> AppResult<Vec<BackupInfo>> {
    if !backup_dir.exists() {
        return Ok(Vec::new());
    }

    let mut backups = Vec::new();

    for entry in fs::read_dir(backup_dir)? {
        let entry = entry?;
        let path = entry.path();

        if path.extension().and_then(|s| s.to_str()) == Some("bmbackup") {
            // Leggi metadata dal backup
            if let Ok(file) = File::open(&path) {
                if let Ok(mut archive) = ZipArchive::new(file) {
                    if let Ok(mut metadata_file) = archive.by_name("metadata.json") {
                        let mut content = String::new();
                        if metadata_file.read_to_string(&mut content).is_ok() {
                            if let Ok(metadata) = serde_json::from_str::<BackupMetadata>(&content) {
                                let file_size = fs::metadata(&path)?.len();

                                backups.push(BackupInfo {
                                    file_path: path.to_string_lossy().to_string(),
                                    file_name: path.file_name()
                                        .unwrap()
                                        .to_string_lossy()
                                        .to_string(),
                                    created_at: metadata.created_at,
                                    size: file_size,
                                    metadata,
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    // Ordina per data (più recente prima)
    backups.sort_by(|a, b| b.created_at.cmp(&a.created_at));

    Ok(backups)
}

/// Elimina un backup
pub fn delete_backup(backup_path: &Path) -> AppResult<()> {
    if !backup_path.exists() {
        return Err(AppError::NotFound(format!(
            "Backup non trovato: {}",
            backup_path.display()
        )));
    }

    fs::remove_file(backup_path)?;
    Ok(())
}

// ════════════════════════════════════════════════════════
// RESTORE SELETTIVO
// ════════════════════════════════════════════════════════

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RestoreMode {
    Smart,
    Full,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct RestoreResult {
    pub metadata: BackupMetadata,
    pub tables_restored: Vec<String>,
    pub tables_skipped: Vec<String>,
    pub mode: String,
    pub requires_relaunch: bool,
}

/// Tabelle dati (sempre ripristinate)
const DATA_TABLES: &[&str] = &[
    // Ordine INSERT: padri prima, figli dopo
    "clienti", "operatrici", "cabine",
    "categorie_trattamenti", "trattamenti", "protocolli_trattamento",
    "categorie_prodotti", "prodotti",
    "appuntamenti", "appuntamento_trattamenti", "schede_trattamento",
    "movimenti_magazzino", "inventari", "righe_inventario",
    "template_messaggi", "comunicazioni",
    "campagne_marketing", "campagna_destinatari",
    "pacchetti_trattamenti", "pacchetto_trattamenti_inclusi",
    "pacchetti_cliente", "pacchetto_sedute", "pacchetto_pagamenti",
    "client_intelligence_scores", "orari_operatrici", "chiusure", "audit_log", "orari_centro",
];

/// Tabelle auth/config (ripristinate solo in modalità Full)
const AUTH_CONFIG_TABLES: &[&str] = &[
    "users", "user_settings", "user_sessions",
    "config_centro", "config_smtp", "config_scheduler",
];

/// Colonne GENERATED da escludere (tabella, colonna)
const GENERATED_COLUMNS: &[(&str, &str)] = &[
    ("righe_inventario", "differenza"),
];

/// Cleanup guard per temp DB
struct TempDbCleanup { path: PathBuf }
impl Drop for TempDbCleanup {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
        let _ = fs::remove_file(self.path.with_extension("db-shm"));
        let _ = fs::remove_file(self.path.with_extension("db-wal"));
    }
}

/// Ripristina un backup in modalità selettiva usando ATTACH DATABASE
pub async fn restore_backup_selective(
    backup_path: &Path,
    pool: &SqlitePool,
    mode: RestoreMode,
    app_data_dir: &Path,
) -> AppResult<RestoreResult> {
    // Reset log file per questa sessione di restore
    let log_path = app_data_dir.join("restore.log");
    let _ = std::fs::write(&log_path, "");
    log_restore(app_data_dir, &format!("=== RESTORE START === path={} mode={:?}", backup_path.display(), mode));

    if !backup_path.exists() {
        log_restore(app_data_dir, "ERRORE: backup file non trovato");
        return Err(AppError::NotFound(format!("Backup non trovato: {}", backup_path.display())));
    }

    // Pre-restore safety backup del DB main corrente, fatto da SQLite come i backup (coerente)
    let safety_path = app_data_dir.join(format!(
        "beauty_manager.db.pre_restore_{}",
        Utc::now().format("%Y%m%d_%H%M%S")
    ));
    if let Err(e) = sqlx::query("VACUUM INTO ?1").bind(safety_path.to_string_lossy().to_string()).execute(pool).await {
        log_restore(app_data_dir, &format!("WARN: copia safety fallita: {}", e));
    } else {
        log_restore(app_data_dir, &format!("Safety backup creato: {}", safety_path.display()));
    }

    // Estrai il DB dal ZIP in un file temporaneo (cleanup automatico)
    let temp_db_path = app_data_dir.join("_restore_temp.db");
    let _cleanup = TempDbCleanup { path: temp_db_path.clone() };
    let metadata = extract_db_from_zip(backup_path, &temp_db_path)?;
    log_restore(app_data_dir, &format!(
        "Backup estratto: version={} app_version={} size={} bytes",
        metadata.version, metadata.app_version, metadata.database_size
    ));

    // Esegui ensure_backup_compatibility sul temp DB
    {
        let temp_opts = SqliteConnectOptions::from_str(
            &format!("sqlite://{}", temp_db_path.display())
        ).map_err(|e| AppError::Internal(format!("Errore connessione temp DB: {}", e)))?;

        let temp_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(temp_opts)
            .await
            .map_err(|e| AppError::Internal(format!("Errore apertura temp DB: {}", e)))?;

        // Le migrazioni trasformerebbero un database qualsiasi in uno vuoto "valido",
        // e il ripristino cancellerebbe tutti i dati: si accettano solo backup di questo programma
        let nostro: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('_sqlx_migrations', 'clienti', 'appuntamenti')"
        ).fetch_one(&temp_pool).await.unwrap_or(0);
        if nostro < 3 {
            temp_pool.close().await;
            log_restore(app_data_dir, "ERRORE: il file non contiene un database di Beauty Manager Pro");
            return Err(AppError::InvalidInput("Questo file non è un backup di Beauty Manager Pro.".to_string()));
        }

        ensure_backup_compatibility(&temp_pool).await;

        // Il backup diventa uguale a un database aggiornato, tabelle nuove comprese: senza,
        // un backup di prima della 0.7 lasciava collegamenti orfani e il ripristino falliva
        let migrator = sqlx::migrate!("./migrations");
        // Su Windows i codici di controllo delle migrazioni sono calcolati con fine riga CRLF:
        // sulla copia temporanea li allineo a questo programma
        for m in migrator.iter() {
            let _ = sqlx::query("UPDATE _sqlx_migrations SET checksum = ?1 WHERE version = ?2")
                .bind(&*m.checksum)
                .bind(m.version)
                .execute(&temp_pool)
                .await;
        }
        let migrato = migrator.run(&temp_pool).await;
        temp_pool.close().await;
        if let Err(e) = migrato {
            log_restore(app_data_dir, &format!("ERRORE migrazioni sul backup: {}", e));
            return Err(match e {
                sqlx::migrate::MigrateError::VersionMissing(_) => AppError::InvalidInput(
                    "Questo backup è stato fatto con una versione più nuova di Beauty Manager Pro: aggiorna il programma e riprova.".to_string(),
                ),
                e => AppError::Internal(format!("Il backup non si può portare a questa versione: {}", e)),
            });
        }
    }
    log_restore(app_data_dir, "Backup portato alla versione attuale");

    // Determina quali tabelle ripristinare
    let mut tables_to_restore: Vec<&str> = DATA_TABLES.to_vec();
    let is_full = matches!(mode, RestoreMode::Full);
    if is_full {
        tables_to_restore.extend_from_slice(AUTH_CONFIG_TABLES);
    }
    log_restore(app_data_dir, &format!("Tabelle da ripristinare: {}", tables_to_restore.len()));

    // Acquisisci una singola connessione (ATTACH è a livello connessione)
    let mut conn = pool.acquire().await
        .map_err(|e| AppError::Internal(format!("Errore acquisizione connessione: {}", e)))?;

    // Disabilita FK (deve essere fuori dalla transazione)
    sqlx::query("PRAGMA foreign_keys = OFF").execute(&mut *conn).await
        .map_err(|e| AppError::Internal(format!("Errore PRAGMA: {}", e)))?;

    // ATTACH backup DB
    let attach_sql = format!("ATTACH DATABASE '{}' AS backup_db", temp_db_path.display());
    sqlx::query(&attach_sql).execute(&mut *conn).await
        .map_err(|e| AppError::Internal(format!("Errore ATTACH: {}", e)))?;

    let backup_tables: Vec<(String,)> = sqlx::query_as(
        "SELECT name FROM backup_db.sqlite_master WHERE type='table'"
    ).fetch_all(&mut *conn).await
        .map_err(|e| AppError::Internal(format!("Errore lettura backup: {}", e)))?;
    let backup_table_names: Vec<String> = backup_tables.into_iter().map(|t| t.0).collect();

    let mut restored: Vec<String> = Vec::new();
    let mut skipped: Vec<String> = Vec::new();
    let mut insert_errors: Vec<(String, String)> = Vec::new();

    // BEGIN TRANSACTION
    sqlx::query("BEGIN TRANSACTION").execute(&mut *conn).await
        .map_err(|e| AppError::Internal(format!("Errore BEGIN: {}", e)))?;

    // DELETE in ordine inverso (figli prima)
    let delete_order: Vec<&str> = tables_to_restore.iter().copied().rev().collect();
    for table in &delete_order {
        if !backup_table_names.contains(&table.to_string()) {
            continue;
        }
        let sql = format!("DELETE FROM main.\"{}\"", table);
        if let Err(e) = sqlx::query(&sql).execute(&mut *conn).await {
            log_restore(app_data_dir, &format!("WARN DELETE {}: {}", table, e));
        }
    }

    // INSERT in ordine diretto (padri prima)
    for table in &tables_to_restore {
        if !backup_table_names.contains(&table.to_string()) {
            skipped.push(table.to_string());
            log_restore(app_data_dir, &format!("SKIP {} (non presente nel backup)", table));
            continue;
        }

        let main_cols = colonne(&mut conn, "main", table).await;
        let backup_cols = colonne(&mut conn, "backup_db", table).await;

        if main_cols.is_empty() || backup_cols.is_empty() {
            skipped.push(table.to_string());
            log_restore(app_data_dir, &format!(
                "SKIP {} (main_cols={} backup_cols={})",
                table, main_cols.len(), backup_cols.len()
            ));
            continue;
        }

        let common: Vec<String> = main_cols.iter()
            .filter(|c| backup_cols.contains(c))
            .filter(|c| !GENERATED_COLUMNS.iter().any(|(t, col)| *t == *table && *col == c.as_str()))
            .cloned()
            .collect();

        if common.is_empty() {
            skipped.push(table.to_string());
            log_restore(app_data_dir, &format!("SKIP {} (nessuna colonna comune)", table));
            continue;
        }

        // Log colonne extra rispetto al backup / main
        let only_in_main: Vec<&String> = main_cols.iter().filter(|c| !backup_cols.contains(c)).collect();
        let only_in_backup: Vec<&String> = backup_cols.iter().filter(|c| !main_cols.contains(c)).collect();
        if !only_in_main.is_empty() || !only_in_backup.is_empty() {
            log_restore(app_data_dir, &format!(
                "DIFF {}: solo_main={:?} solo_backup={:?}",
                table, only_in_main, only_in_backup
            ));
        }

        let cols_str = common.iter().map(|c| format!("\"{}\"", c)).collect::<Vec<_>>().join(", ");
        let insert_sql = format!(
            "INSERT INTO main.\"{}\" ({}) SELECT {} FROM backup_db.\"{}\"",
            table, cols_str, cols_str, table
        );

        match sqlx::query(&insert_sql).execute(&mut *conn).await {
            Ok(r) => {
                restored.push(table.to_string());
                log_restore(app_data_dir, &format!("OK {} ({} righe, {} colonne)", table, r.rows_affected(), common.len()));
            }
            Err(e) => {
                let err_str = format!("{}", e);
                log_restore(app_data_dir, &format!("ERR INSERT {}: {}", table, err_str));
                insert_errors.push((table.to_string(), err_str));
                skipped.push(table.to_string());
            }
        }
    }

    // Una tabella svuotata e non ricopiata vuol dire dati persi: meglio non cambiare niente
    if !insert_errors.is_empty() {
        annulla(&mut conn).await;
        let tabelle: Vec<&str> = insert_errors.iter().map(|(t, _)| t.as_str()).collect();
        return Err(AppError::Internal(format!(
            "Ripristino annullato, i dati attuali non sono stati toccati: non si è potuto copiare {}. Dettagli in restore.log",
            tabelle.join(", ")
        )));
    }

    // Check FK PRIMA del COMMIT: se ci sono violazioni, ROLLBACK.
    // foreign_key_check ritorna righe per ogni violazione: (table, rowid, parent, fkid)
    let fk_violations: Vec<(String, Option<i64>, String, i64)> = sqlx::query_as(
        "PRAGMA foreign_key_check"
    ).fetch_all(&mut *conn).await.unwrap_or_default();

    if !fk_violations.is_empty() {
        log_restore(app_data_dir, &format!("FK VIOLATIONS: {} record inconsistenti", fk_violations.len()));
        // Log primi 20 per diagnostica
        for v in fk_violations.iter().take(20) {
            log_restore(app_data_dir, &format!("  {} rowid={:?} -> {} fkid={}", v.0, v.1, v.2, v.3));
        }
        // Aggrega per tabella -> parent
        let mut agg: std::collections::BTreeMap<(String, String), i64> = std::collections::BTreeMap::new();
        for v in &fk_violations {
            *agg.entry((v.0.clone(), v.2.clone())).or_insert(0) += 1;
        }
        for ((t, p), n) in &agg {
            log_restore(app_data_dir, &format!("  SUMMARY {} -> {}: {} righe orfane", t, p, n));
        }

        annulla(&mut conn).await;

        let summary: Vec<String> = agg.iter().take(5).map(|((t, p), n)| format!("{}→{} ({})", t, p, n)).collect();
        return Err(AppError::Internal(format!(
            "Backup incompatibile: {} violazioni di integrità rilevate. Tabelle coinvolte: {}. Dettagli in restore.log",
            fk_violations.len(), summary.join(", ")
        )));
    }
    log_restore(app_data_dir, "FK check OK (zero violazioni)");

    // COMMIT
    if let Err(e) = sqlx::query("COMMIT").execute(&mut *conn).await {
        log_restore(app_data_dir, &format!("ERR COMMIT: {}", e));
        annulla(&mut conn).await;
        return Err(AppError::Internal(format!("Errore COMMIT restore: {}", e)));
    }
    log_restore(app_data_dir, &format!(
        "=== RESTORE COMPLETATO === restored={} skipped={} errors={}",
        restored.len(), skipped.len(), insert_errors.len()
    ));

    // Cleanup: DETACH + re-enable FK
    let _ = sqlx::query("DETACH DATABASE backup_db").execute(&mut *conn).await;
    let _ = sqlx::query("PRAGMA foreign_keys = ON").execute(&mut *conn).await;
    drop(conn);
    // _cleanup guard cancella automaticamente temp DB al drop

    let mode_str = if is_full { "full" } else { "smart" };
    Ok(RestoreResult {
        metadata,
        tables_restored: restored,
        tables_skipped: skipped,
        mode: mode_str.to_string(),
        requires_relaunch: is_full,
    })
}

/// Estrae il DB dal ZIP in un file temporaneo
fn extract_db_from_zip(backup_path: &Path, temp_path: &Path) -> AppResult<BackupMetadata> {
    let file = File::open(backup_path)?;
    let mut archive = ZipArchive::new(file)?;

    let metadata = {
        let mut mf = archive.by_name("metadata.json")
            .map_err(|_| AppError::InvalidInput("Backup corrotto: metadata.json mancante".to_string()))?;
        let mut content = String::new();
        mf.read_to_string(&mut content)?;
        serde_json::from_str::<BackupMetadata>(&content)?
    };

    let mut db_file = archive.by_name("beauty_manager.db")
        .map_err(|_| AppError::InvalidInput("Backup corrotto: beauty_manager.db mancante".to_string()))?;
    let mut target = File::create(temp_path)?;
    let mut buffer = Vec::new();
    db_file.read_to_end(&mut buffer)?;
    target.write_all(&buffer)?;

    Ok(metadata)
}

/// Colonne di una tabella in uno dei due database ("main" o "backup_db")
async fn colonne(conn: &mut sqlx::pool::PoolConnection<sqlx::Sqlite>, schema: &str, table: &str) -> Vec<String> {
    let sql = format!("PRAGMA {}.table_info(\"{}\")", schema, table);
    let rows: Vec<(i64, String, String, i64, Option<String>, i64)> = sqlx::query_as(&sql)
        .fetch_all(&mut **conn)
        .await
        .unwrap_or_default();
    rows.into_iter().map(|r| r.1).collect()
}

/// Annulla il ripristino in corso e rimette la connessione com'era
async fn annulla(conn: &mut sqlx::pool::PoolConnection<sqlx::Sqlite>) {
    let _ = sqlx::query("ROLLBACK").execute(&mut **conn).await;
    let _ = sqlx::query("DETACH DATABASE backup_db").execute(&mut **conn).await;
    let _ = sqlx::query("PRAGMA foreign_keys = ON").execute(&mut **conn).await;
}

use crate::backup::{self, BackupInfo, RestoreMode, RestoreResult};
use crate::error::AppResult;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{AppHandle, Manager};
use tokio::sync::Mutex;

/// Cartella dei backup dentro i dati dell'app (sullo stesso disco del database)
pub(crate) fn get_default_backup_dir(app: &AppHandle) -> AppResult<PathBuf> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| crate::error::AppError::Internal(format!("Unable to resolve app data dir: {}", e)))?;
    Ok(app_dir.join("backups"))
}

/// Cartella dei backup: quella scelta nelle Impostazioni (cloud, chiavetta), altrimenti quella dell'app
pub(crate) fn get_backup_dir(app: &AppHandle) -> AppResult<PathBuf> {
    match crate::config::load_config(app).ok().and_then(|c| c.backup.cartella).filter(|c| !c.trim().is_empty()) {
        Some(cartella) => Ok(PathBuf::from(cartella)),
        None => get_default_backup_dir(app),
    }
}

#[tauri::command]
pub async fn create_backup(
    app: AppHandle,
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    description: Option<String>,
) -> AppResult<String> {
    let pool = { db.lock().await.db.pool.clone() };
    let backup_path = backup::create_backup(&pool, &get_backup_dir(&app)?, description).await?;

    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn list_backups(app: AppHandle) -> AppResult<Vec<BackupInfo>> {
    let backup_dir = get_backup_dir(&app)?;
    backup::list_backups(&backup_dir)
}

#[tauri::command]
pub async fn delete_backup(backup_path: String) -> AppResult<()> {
    let path = PathBuf::from(backup_path);
    backup::delete_backup(&path)
}

/// Ripristino smart (preserva auth/config) o completo
#[tauri::command]
pub async fn restore_backup_smart(
    app: AppHandle,
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    backup_path: String,
    restore_mode: RestoreMode,
) -> AppResult<RestoreResult> {
    // Clona il pool e rilascia il mutex subito per evitare deadlock
    let pool = { db.lock().await.db.pool.clone() };
    let app_data_dir = app.path().app_data_dir()
        .map_err(|e| crate::error::AppError::Internal(format!("Cannot resolve app data dir: {}", e)))?;

    backup::restore_backup_selective(
        &PathBuf::from(backup_path),
        &pool,
        restore_mode,
        &app_data_dir,
    ).await
}

/// Ripristino completo per prima installazione
#[tauri::command]
pub async fn restore_backup_first_setup(
    app: AppHandle,
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    backup_path: String,
) -> AppResult<RestoreResult> {
    let pool = { db.lock().await.db.pool.clone() };
    let app_data_dir = app.path().app_data_dir()
        .map_err(|e| crate::error::AppError::Internal(format!("Cannot resolve app data dir: {}", e)))?;

    backup::restore_backup_selective(
        &PathBuf::from(backup_path),
        &pool,
        RestoreMode::Full,
        &app_data_dir,
    ).await
}

#[tauri::command]
pub async fn open_backup_folder(app: AppHandle) -> AppResult<()> {
    let backup_dir = get_backup_dir(&app)?;

    // Crea la directory se non esiste
    if !backup_dir.exists() {
        std::fs::create_dir_all(&backup_dir)?;
    }

    // Apri la cartella con il file manager del sistema operativo
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&backup_dir)
            .spawn()
            .map_err(|e| crate::error::AppError::Internal(format!("Impossibile aprire la cartella: {}", e)))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&backup_dir)
            .spawn()
            .map_err(|e| crate::error::AppError::Internal(format!("Impossibile aprire la cartella: {}", e)))?;
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&backup_dir)
            .spawn()
            .map_err(|e| crate::error::AppError::Internal(format!("Impossibile aprire la cartella: {}", e)))?;
    }

    Ok(())
}

/// Legge il file di log dell'ultimo restore (ultimo restore_backup_selective).
/// Il log viene riscritto ad ogni tentativo di restore.
#[tauri::command]
pub async fn read_restore_log(app: AppHandle) -> AppResult<String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| crate::error::AppError::Internal(format!("Unable to resolve app data dir: {}", e)))?;
    let log_path = app_dir.join("restore.log");
    if !log_path.exists() {
        return Ok(String::new());
    }
    std::fs::read_to_string(&log_path)
        .map_err(|e| crate::error::AppError::Internal(format!("Errore lettura log: {}", e)))
}

use crate::config::{load_config, save_config, BackupConfig};
use crate::error::AppResult;
use tauri::AppHandle;

#[tauri::command]
pub async fn get_backup_config(app: AppHandle) -> AppResult<BackupConfig> {
    let config = load_config(&app)?;
    Ok(config.backup)
}

#[tauri::command]
pub async fn update_backup_config(
    app: AppHandle,
    backup_config: BackupConfig,
) -> AppResult<BackupConfig> {
    let mut config = load_config(&app)?;
    config.backup = backup_config;
    save_config(&app, &config)?;
    Ok(config.backup)
}

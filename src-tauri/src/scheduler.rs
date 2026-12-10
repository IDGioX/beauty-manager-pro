use crate::backup;
use crate::commands::backup::{get_backup_dir, get_default_backup_dir};
use crate::config::{load_config, save_config};
use crate::error::AppResult;
use chrono::Utc;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tauri::{AppHandle, Manager};
use tokio::sync::Mutex;
use tokio::time::{interval, Duration};

/// Struttura per gestire il task di backup schedulato
pub struct BackupScheduler {
    app: AppHandle,
    is_running: Arc<Mutex<bool>>,
}

impl BackupScheduler {
    pub fn new(app: AppHandle) -> Self {
        Self {
            app,
            is_running: Arc::new(Mutex::new(false)),
        }
    }

    /// Avvia lo scheduler in background
    pub fn start(&self) {
        let app = self.app.clone();
        let is_running = self.is_running.clone();

        tauri::async_runtime::spawn(async move {
            let mut running = is_running.lock().await;
            if *running {
                println!("Scheduler already running");
                return;
            }
            *running = true;
            drop(running);

            println!("Backup scheduler started");

            // Check ogni ora se è necessario eseguire un backup
            let mut check_interval = interval(Duration::from_secs(3600)); // 1 ora

            loop {
                check_interval.tick().await;

                if let Err(e) = Self::check_and_backup(&app).await {
                    eprintln!("Error during scheduled backup check: {}", e);
                }
            }
        });
    }

    /// Verifica se è necessario un backup e lo esegue
    async fn check_and_backup(app: &AppHandle) -> AppResult<()> {
        let mut config = load_config(app)?;

        if !config.backup.enabled {
            return Ok(());
        }

        let now = Utc::now();
        let should_backup = match config.backup.last_backup {
            None => true,
            Some(last_backup) => {
                let hours_since_last = (now - last_backup).num_hours() as u64;
                let frequency_hours = config.backup.frequency.to_hours();
                hours_since_last >= frequency_hours
            }
        };

        if !should_backup {
            return Ok(());
        }

        println!("Executing scheduled backup...");

        let pool = { app.state::<Arc<Mutex<crate::AppState>>>().lock().await.db.pool.clone() };
        let description = Some(format!(
            "Backup automatico - {}",
            now.format("%d/%m/%Y %H:%M")
        ));

        let mut backup_dir = get_backup_dir(app)?;
        if let Err(e) = backup::create_backup(&pool, &backup_dir, description.clone()).await {
            // Chiavetta staccata o cloud non raggiungibile: meglio un backup sul PC che nessuno
            let predefinita = get_default_backup_dir(app)?;
            if predefinita == backup_dir {
                eprintln!("Failed to create scheduled backup: {}", e);
                return Err(e);
            }
            eprintln!("Backup in {} non riuscito ({}), lo salvo nella cartella dell'app", backup_dir.display(), e);
            backup::create_backup(&pool, &predefinita, description).await?;
            backup_dir = predefinita;
        }
        println!("Scheduled backup completed successfully");

        // Aggiorna la data dell'ultimo backup
        config.backup.last_backup = Some(now);
        save_config(app, &config)?;

        // Elimina i backup vecchi se superano il limite
        Self::cleanup_old_backups(&backup_dir, config.backup.max_backups)
    }

    /// Elimina i backup più vecchi se superano il limite configurato
    fn cleanup_old_backups(backup_dir: &Path, max_backups: usize) -> AppResult<()> {
        // Solo i backup automatici: quelli fatti a mano non si cancellano mai da soli
        let mut backups: Vec<_> = backup::list_backups(backup_dir)?
            .into_iter()
            .filter(|b| b.metadata.description.as_deref().is_some_and(|d| d.starts_with("Backup automatico")))
            .collect();

        if backups.len() <= max_backups {
            return Ok(());
        }

        // Ordina per data (più vecchio prima)
        backups.sort_by(|a, b| a.created_at.cmp(&b.created_at));

        // Calcola quanti backup eliminare
        let to_delete = backups.len() - max_backups;

        for backup in backups.iter().take(to_delete) {
            let path = PathBuf::from(&backup.file_path);
            if let Err(e) = backup::delete_backup(&path) {
                eprintln!("Failed to delete old backup {}: {}", backup.file_name, e);
            } else {
                println!("Deleted old backup: {}", backup.file_name);
            }
        }

        Ok(())
    }
}

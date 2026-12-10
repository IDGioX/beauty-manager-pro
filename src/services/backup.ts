import { invoke } from '@tauri-apps/api/core';

export interface BackupMetadata {
  version: string;
  created_at: string;
  app_version: string;
  database_size: number;
  description?: string;
}

export interface BackupInfo {
  file_path: string;
  file_name: string;
  created_at: string;
  size: number;
  metadata: BackupMetadata;
}

export type RestoreMode = 'smart' | 'full';

export interface RestoreResult {
  metadata: BackupMetadata;
  tables_restored: string[];
  tables_skipped: string[];
  mode: string;
  requires_relaunch: boolean;
}

export interface BackupConfig {
  enabled: boolean;
  frequency: 'daily' | 'weekly' | 'monthly';
  max_backups: number;
  last_backup: string | null;
  /** Cartella scelta per i backup (cloud, chiavetta); null = quella dell'app */
  cartella: string | null;
}

export const backupService = {
  async getBackupConfig(): Promise<BackupConfig> {
    return invoke('get_backup_config');
  },

  async updateBackupConfig(backupConfig: BackupConfig): Promise<BackupConfig> {
    return invoke('update_backup_config', { backupConfig });
  },

  async createBackup(description?: string): Promise<string> {
    return await invoke('create_backup', { description });
  },

  async listBackups(): Promise<BackupInfo[]> {
    return await invoke('list_backups');
  },

  async deleteBackup(backupPath: string): Promise<void> {
    return await invoke('delete_backup', { backupPath });
  },

  async openBackupFolder(): Promise<void> {
    return await invoke('open_backup_folder');
  },

  async restoreBackupSmart(backupPath: string, restoreMode: RestoreMode): Promise<RestoreResult> {
    // Tauri cerca gli argomenti in camelCase: con `restore_mode` il comando falliva sempre
    return await invoke('restore_backup_smart', { backupPath, restoreMode });
  },

  async restoreBackupFirstSetup(backupPath: string): Promise<RestoreResult> {
    return await invoke('restore_backup_first_setup', { backupPath });
  },

  async readRestoreLog(): Promise<string> {
    return await invoke('read_restore_log');
  },
};

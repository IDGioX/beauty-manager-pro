# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development Commands

```bash
# Run the app in dev mode (Vite + Tauri)
npm run tauri dev

# Build production release
npm run tauri build

# TypeScript type-check only (no emit)
npx tsc --noEmit

# Rust check only (no build)
cd src-tauri && cargo check

# Trigger GitHub Actions build (Windows + macOS)
gh workflow run Release --ref main
```

## Architecture

**Tauri 2 desktop app**: React 19 frontend + Rust backend + SQLite (via sqlx 0.8).

### Frontend → Backend Flow

```
React Component → Service (src/services/*.ts)
  → invoke('command_name', { params })    # @tauri-apps/api/core
  → #[tauri::command] fn (src-tauri/src/commands/*.rs)
  → sqlx query → SQLite
  → Result<T, AppError> serialized as JSON
```

### Navigation

No React Router. `App.tsx` manages `currentPage` state with a `PageType` union type. Pages are lazy-loaded via `React.lazy()`. Cross-component navigation uses custom `navigateToPage` events.

### State Management

Zustand stores in `src/stores/`: authStore, agendaStore, dashboardStore, themeStore, toastStore. Each is independent — no shared state between stores.

### App Startup Guard Chain

```
App.tsx → LicenseGuard → ThemeProvider → AuthGuard → MainLayout → Page
```

AuthGuard checks `check_users_exist()`: if no users → FirstUserRegistration; if users but no session → Login; if authenticated → app.

## Key Conventions

### Rust Commands Pattern

```rust
#[tauri::command]
pub async fn command_name(
    db: tauri::State<'_, Arc<Mutex<crate::AppState>>>,
    param: Type,
) -> AppResult<ReturnType> {
    let state = db.lock().await;
    sqlx::query_as::<_, Model>("SELECT ... WHERE col = ?1")
        .bind(&param)
        .fetch_all(&state.db.pool)
        .await?
}
```

- All commands return `AppResult<T>` (defined in `src-tauri/src/error.rs`)
- Commands registered in `src-tauri/src/lib.rs` via `tauri::generate_handler![]`
- SQLite placeholder syntax: `?1`, `?2`, etc.
- For long-running operations (backup restore), clone the pool and release the mutex immediately to avoid deadlocks:
  ```rust
  let pool = { db.lock().await.db.pool.clone() };
  ```

### Date Handling (Critical)

SQLite cannot parse ISO dates with milliseconds or timezone offsets. Frontend `.toISOString()` produces `2026-03-01T00:00:00.000Z` which breaks `datetime()`.

**Always** use `normalize_date()` (defined in `src-tauri/src/commands/analytics.rs`) when binding date strings from the frontend to SQLite queries. This converts any ISO format to `YYYY-MM-DD HH:MM:SS`.

Input filter structs (`DateRangeFilter`, `ReportFiltrato`) use `String` (not `DateTime<Utc>`) for this reason. Output model fields that come FROM SQLite can safely use `DateTime<Utc>`.

### SQL NULL Safety

Always wrap aggregate functions with `COALESCE`:
```sql
COALESCE(SUM(CASE WHEN stato = 'completato' THEN 1 ELSE 0 END), 0)
```
Without COALESCE, `SUM()` returns NULL when no rows match, which panics on `i64` deserialization.

### Revenue Queries Must Include Packages

All revenue/fatturato queries must sum BOTH appointment revenue AND package payments:
- Appointments: `SUM(prezzo_applicato)` from `appuntamenti` WHERE `stato IN ('completato', 'in_corso')` AND `(omaggio IS NULL OR omaggio = 0)`
- Package payments: `SUM(pp.importo)` from `pacchetto_pagamenti pp JOIN pacchetti_cliente pc` WHERE `pc.stato != 'annullato'`

### Frontend Service Pattern

```typescript
export const fooService = {
  async getItems(search?: string): Promise<Item[]> {
    return await invoke('get_items', { search });
  },
};
```

**Tauri invoke parameter names**: Rust parameters are snake_case, the JS keys must be their camelCase form: `restore_mode` → `{ restoreMode }`. Tauri 2 looks up only the camelCase key, so passing `{ restore_mode: … }` fails with "missing required key restoreMode". Fields *inside* a struct argument (e.g. `input: { pacchetto_cliente_id }`) follow serde and stay snake_case.

### Theming (Liquid Glass)

- **Two layers.** Glass (`.glass`, `.glass-thick` for sheets, `.glass-bar` for edge bars) only on floating controls: sidebar, header, modals, dropdowns, toasts, popovers. Content (cards, lists, tables, agenda) sits on opaque surfaces (`.surface`, `var(--card-bg)`). Never glass on glass, never blur as decoration.
- **Tokens live in `src/index.css`** (`:root` and `.dark`): neutrals, text, `--fill-1/2`, status colors, radii, shadows, easing. Keep using the historical names (`--card-bg`, `--glass-border`, `--color-text-muted`…): every page relies on them.
- **One mood per center.** `src/config/colorPalettes.ts` holds id, name, the accent for light/dark (AA-checked) and `aura`, a bright companion hue. `themeStore` sets `--color-primary`, `--color-aura`, the dark class and `--glass-clarity` (Settings › Aspetto slider; 0 = opaque, also forced by `prefers-reduced-transparency`). The accent colors actions, selection and state; the aura only paints the window backdrop (`--aura-1/2/3` glows on `.app-shell`, visible around panels and through glass), never text or controls. Greys (`--bg-*`, `--fill-*`, secondary/muted text) carry a few % of the accent, like macOS wallpaper tinting; `--card-bg` stays neutral. Muted text is checked ≥ 4.5:1 on base, secondary and card for all 12 palettes: re-check if you add one. Both colors are registered with `@property`, so switching palette cross-fades.
- **Components:** `Button` (capsule `.btn-*`), `Input/Select/Textarea` (`.field`), `Segmented` for tabs/segments, `Modal`/`ConfirmDialog` (glass sheets with focus handling), `toast.fromError(title, err)` for backend errors.
- **Rules:** no `transition-all` (use `.transition-ui`), no text under 12px, no gradients on single colors, no hover-lift, no uppercase tracking labels, hover/focus in CSS not `onMouseEnter`, `aria-label` on icon-only buttons.

### Language

All UI strings, database fields, table names, and error messages are in **Italian**. Table names are plural Italian (clienti, operatrici, appuntamenti, trattamenti, prodotti).

### UI Patterns

- **No `window.confirm()`**: Doesn't work in Tauri on Windows. Use inline confirmation (Sì/No buttons) or `ConfirmDialog` component.
- **No `window.location.reload()`**: Use `relaunch()` from `@tauri-apps/plugin-process` with fallback to `window.location.reload()`.
- **Modals**: `src/components/ui/Modal.tsx` (portal, `.glass-backdrop` dims without blurring, `.glass-thick` sheet).
- **Command palette (⌘K) → pages**: pages are lazy-loaded; send actions with `sendToPage(event, detail)` and receive them with `usePageAction(event, handler)` (`src/utils/pageAction.ts`), never a fixed `setTimeout`.

## Database

- **Driver**: sqlx 0.8 with SQLite
- **Migrations**: `src-tauri/migrations/` — auto-run on startup
- **DB path**: Resolved via `tauri::path::app_data_dir()`:
  - macOS: `~/Library/Application Support/com.beautymanager.pro/beauty_manager.db`
  - Windows: `%APPDATA%\com.beautymanager.pro\beauty_manager.db`
- **Connection pool**: max 5 connections, foreign keys enabled

### Table Categories

**Data tables**: clienti, operatrici, cabine, appuntamenti, trattamenti, categorie_trattamenti, prodotti, categorie_prodotti, movimenti_magazzino, pacchetti_trattamenti, pacchetti_cliente, pacchetto_sedute, pacchetto_pagamenti, template_messaggi, comunicazioni, campagne_marketing, campagna_destinatari, schede_trattamento, inventari, righe_inventario, audit_log

**Auth/Config tables**: users, user_settings, user_sessions, config_centro, config_smtp, config_scheduler

**System tables** (never modify): _sqlx_migrations, license, license_validation_log

### Backup System

- Format: `.bmbackup` ZIP (beauty_manager.db + metadata.json)
- **Smart restore** (default): restores only data tables, preserves auth/config/license
- **Full restore**: restores everything including credentials (used for first setup or disaster recovery)
- Creation: `VACUUM INTO` a temp file through the pool (consistent snapshot while the app writes), then zip. Never read the live `.db` file by hand.
- Folder: `BackupConfig.cartella` (Settings › Backup) or `<app_data>/backups`; automatic backups fall back to the app folder if the chosen one is unreachable.
- Restore: the extracted DB must contain `_sqlx_migrations`, `clienti`, `appuntamenti`; then `ensure_backup_compatibility()` + the same migrations as startup (checksums aligned first: Windows builds have CRLF checksums), so an old backup becomes a current-schema DB. Then `ATTACH DATABASE` + table-by-table `DELETE + INSERT` with column intersection, all in one transaction rolled back on any copy error or FK violation. A backup from a newer version is refused.
- Startup: before migrations the DB is copied once per version to `beauty_manager.db.prima-della-<version>`; if it cannot be opened, a dialog shows the error and the app exits.
- **Never edit an already released `.sql` migration, and never change how CI checks files out (line endings, `.gitattributes`)**: sqlx compares checksums of the exact bytes, so every existing install (Windows: CRLF) would refuse to start.

### Releasing

Bump the version in `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`, then push a `v*` tag. The workflow creates a **draft** release: customers keep getting the published one until you press Publish on GitHub, after testing the update from the previous version on a real Windows PC.

## CSP Configuration (Critical)

In `src-tauri/tauri.conf.json`, `connect-src` must include `https://api.github.com` for the updater and changelog to work. Without it, `fetch()` to GitHub API is silently blocked.

## Sidebar Menu Structure

Organized in logical sections (defined in `src/components/layout/Sidebar.tsx`):
- **Operatività**: Dashboard, Agenda
- **Anagrafica**: Clienti, Operatori
- **Servizi**: Trattamenti, Pacchetti
- **Gestione**: Magazzino, Comunicazioni
- **Analisi**: Report, Insights

Page IDs must match entries in `App.tsx` (`PageType` union, `pageTitles`, `renderPage()`, lazy import).

## Key Subsystems

### Pacchetti (Treatment Packages)
Three payment types (`tipo_pagamento`): `anticipo` (upfront), `dilazionato` (installments), `per_seduta` (per session). Sessions link to appointments via `pacchetto_sedute.appuntamento_id`. Session completion happens automatically when linked appointment is marked `completato`.

### Comunicazioni (Campaigns)
Backend fully implemented. WhatsApp sends via `wa.me` links (user sends manually). Email sends via SMTP (`lettre` crate). Campaign flow: create → select recipients (filtered by consent) → send. Client consent fields: `consenso_marketing`, `consenso_whatsapp`, `consenso_email`.

### Global Search (Header Cmd+K)
Searches: pages, quick actions, clienti (API), trattamenti, operatrici, pacchetti (cached locally on mount). Results grouped by type with keyboard navigation.

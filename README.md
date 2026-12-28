# Rustcord Beta

**English** | [Русский](README.ru.md)

**Rustcord** is a fast offline messenger and community platform. The core is written in **Rust** and **Tauri 2**, the interface in **React 19** and **TypeScript**. Accounts, conversations, communities, attachments, settings, and backups live on your device — no server, no account in the cloud, no mandatory network connection.

The interface is available in **Russian** and **English**; the language can follow the system or be chosen manually.

## Download Beta 0.2.0

Ready-to-run builds are published on the [Releases](https://github.com/arnolddeepseek/Rustcord/releases/latest) page. Prebuilt binaries currently target Windows x64:

- **Portable `.exe` (recommended):** `Rustcord_0.2.0_x64-portable.exe` — no installation needed, just run it.
- **NSIS installer:** `Rustcord_0.2.0_x64-setup.exe`
- **MSI installer:** `Rustcord_0.2.0_x64_en-US.msi`
- **SHA-256 checksums:** `SHA256SUMS.txt`

Rustcord uses the system WebView2 runtime that ships with Windows 10/11 (x64); no extra components or network connection are required. The builds are **not code-signed**, so Windows SmartScreen may show a warning on first launch — choose "More info → Run anyway" if you trust the source.

### Demo access

- Username: `demo`
- Password: `rustcord`
- Or press **"Enter demo mode"** on the sign-in screen.

The demo account comes with 5 contacts, 3 communities with channels, and conversation history.

### Invite codes

The demo workspace uses the invite codes `rustcord`, `rust`, and `design`. If you delete one of the communities (for example, from the developer panel), you can join it again with the same code on the **"By invite"** tab.

## What's new in Beta 0.2.0

- **Custom context menus everywhere.** Messages, contacts, channels, communities, and text inputs use a custom Rustcord menu instead of the system one. Input fields get **Cut / Copy / Paste / Select All** with proper disabled states and keyboard navigation. Copy and paste go through the native Tauri clipboard plugin, so no WebView2 permission prompts appear.
- **Replies, forwarding, and pinned messages.** Reply to a message with a jump-to-original quote, forward messages to any contact or channel (with a "Forwarded from" header), pin up to 50 messages per chat, and browse them from the pinned bar and panel.
- **Attachments.** Send images and files by picking them, dragging and dropping onto the chat, or pasting from the clipboard. Images open in a lightbox. Limits: up to 5 files per message, 12 MB per file, 24 MB total, and 4000 characters per message. Files are stored locally in `media/`.
- **Global search (`Ctrl+K`).** Search across contacts, channels, communities, message text, and authors. Results are highlighted, navigable with the keyboard, and jump straight to the matching chat and message.
- **Communities, roles, and invites.** Edit community name, icon, color, and description; create, edit, assign, and delete roles (up to 20) with 7 granular permissions; create invite links with usage limits and expiration dates, copy them, and revoke them; edit channel name and topic or delete channels.
- **Desktop integration.** Native system notifications, a system tray icon with unread count and Russian/English menu (closing the window hides Rustcord to the tray; use the tray menu to quit), and update checks against GitHub Releases — on request from Settings → About or automatically on startup when enabled. Nothing is downloaded without your action.
- **Data schema v2 with migrations and backups.** Existing Beta 0.1.0 data is upgraded automatically to schema v2 with a safety backup first. Settings → Data and backups lets you create, restore, and delete backups (the 12 most recent are kept in `backups/`), inspect storage location and schema statistics. Restoring also saves a backup of the current state.
- **English language.** Full Russian and English interface, localized error messages, auth-screen language switch, and locale-aware dates and times.
- **Polished UI and clipboard.** Custom title bar, toasts, message sounds, accent themes, density and font-size options, and a fully local clipboard experience.

Everything from Beta 0.1.0 is still here: accounts with salted password hashing, direct messages, Markdown, emoji reactions, editing and deleting messages, communities and channels, the developer panel, and the dark graphite design.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Core | Rust, Tauri 2.13.1 (`tray-icon`, notification and clipboard plugins) |
| UI | React 19.2.8, TypeScript 5.9.3, Vite 8.4.6 |
| Icons and fonts | lucide-react, Inter, IBM Plex Mono (bundled locally via `@fontsource`) |
| Storage | JSON store with atomic writes, schema v2, local `media/` and `backups/` folders |

## Where data is stored

By default, on Windows:

```
%APPDATA%\com.rustcord.app\rustcord.json
```

Next to the store file Rustcord keeps:

- `media/` — attachments copied into the local store;
- `backups/` — up to 12 JSON backups (`rustcord-<timestamp>.json`), created automatically before migrations and restores, and manually from Settings.

The data directory can be overridden with the `RUSTCORD_DATA_DIR` environment variable (useful for portable setups and testing). All changes are saved immediately after each action. Passwords are never stored in plain text: only salted SHA-256 hashes (20,000 iterations) are kept.

## Run from source

Requirements: Node.js 20.19+ (or 22.12+), Rust 1.77.2+, Microsoft Visual C++ Build Tools and WebView2 Runtime on Windows. On Linux, install the Tauri system dependencies (`libwebkit2gtk-4.1-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`).

```powershell
npm install
npm run tauri dev
```

Useful commands:

```powershell
npm run check        # TypeScript type check
npm run build        # build frontend into dist/
npm run tauri build  # build release executable and installers
```

The repository includes GitHub Actions workflows in `.github/workflows/ci.yml` that type-check the frontend and build Rustcord on Windows, Linux, and macOS for pushes, pull requests, and version tags.

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| Global search | `Ctrl+K` |
| Developer panel | `Ctrl+Shift+D` |
| Settings | `Ctrl+,` |
| Send message | `Enter` |
| Line break | `Shift+Enter` |
| Close panel / dialog | `Esc` |

## Project structure

```
src/                    React + TypeScript interface
  components/           screens and major parts (AuthScreen, ChatView, Sidebar, SettingsModal, ServerSettingsModal, ContextMenu, GlobalSearch, Attachments, ForwardModal, DevPanel…)
  lib/                  Tauri command wrapper, i18n, clipboard, uploads, permissions, markdown, sound, formatting, updates
  styles/               base styles, auth screen, app layout, overlays
  types.ts              shared data types
src-tauri/              Rust core
  src/commands.rs       Tauri commands (accounts, messages, attachments, communities, roles, invites, backups, tray, dev tools)
  src/store.rs          JSON store load/save, v1 → v2 migration, backup management
  src/seed.rs           demo data and starter workspaces
  src/models.rs         data models
  src/lib.rs            app setup, plugins, tray icon, window behavior
  capabilities/         Tauri permissions (window controls, clipboard)
  tauri.conf.json       window, bundle, identifier
scripts/                icon sources
.github/workflows/      CI build workflow
release/                local output folder for release files (ignored by Git)
```

## Privacy

Rustcord Beta is local-first: there is no telemetry, no analytics, and no cloud account. All messages, attachments, and settings stay on your device. The only optional network request is the update check against GitHub Releases (manual from Settings → About, or automatic on startup if you enable it); nothing is downloaded or installed without your action. Export JSON from the developer panel remains available for manual backups as well.

## Roadmap

- **Beta 0.2.0** — context menus, replies/forwarding/pins, attachments, global search, roles and community settings, notifications, tray, auto-update checks and CI, schema v2 with backups, English interface.
- **Beta 0.3.0** — LAN synchronization and LAN communities without a VPS, built on a protocol designed with a future relay in mind.

## License

Released under the [MIT](LICENSE) license.

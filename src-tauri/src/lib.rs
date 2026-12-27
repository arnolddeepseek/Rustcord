mod commands;
mod models;
mod seed;
mod store;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use store::StoreState;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Manager, WindowEvent};

pub struct AppState {
    pub store: Mutex<StoreState>,
}

static QUIT_REQUESTED: AtomicBool = AtomicBool::new(false);

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn build_tray_menu(app: &tauri::AppHandle, english: bool) -> tauri::Result<Menu<tauri::Wry>> {
    let show_label = if english {
        "Open Rustcord"
    } else {
        "Открыть Rustcord"
    };
    let quit_label = if english { "Quit" } else { "Выход" };
    let show_item = MenuItem::with_id(app, "show", show_label, true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", quit_label, true, None::<&str>)?;
    Menu::with_items(app, &[&show_item, &quit_item])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            let data_dir = match std::env::var("RUSTCORD_DATA_DIR") {
                Ok(value) if !value.trim().is_empty() => PathBuf::from(value),
                _ => app.path().app_data_dir()?,
            };
            std::fs::create_dir_all(&data_dir)?;
            let path = data_dir.join("rustcord.json");
            let mut state = StoreState::load(path);
            if store::ensure_demo_account(&mut state.data) {
                state
                    .save()
                    .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
            }

            let english = state
                .data
                .current_account()
                .map(|a| a.workspace.settings.language == "en")
                .unwrap_or(false);
            let menu = build_tray_menu(app.handle(), english)?;
            let _tray = TrayIconBuilder::with_id("main-tray")
                .icon(
                    app.default_window_icon()
                        .ok_or_else(|| std::io::Error::new(std::io::ErrorKind::Other, "no icon"))?
                        .clone(),
                )
                .tooltip("Rustcord")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => {
                        QUIT_REQUESTED.store(true, Ordering::SeqCst);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;

            app.manage(AppState {
                store: Mutex::new(state),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !QUIT_REQUESTED.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::restore_session,
            commands::register,
            commands::login,
            commands::demo_login,
            commands::logout,
            commands::update_profile,
            commands::change_password,
            commands::update_settings,
            commands::create_contact,
            commands::delete_contact,
            commands::send_message,
            commands::edit_message,
            commands::delete_message,
            commands::toggle_reaction,
            commands::mark_read,
            commands::toggle_pin_message,
            commands::forward_message,
            commands::toggle_chat_pin,
            commands::toggle_chat_mute,
            commands::attachment_data_url,
            commands::save_attachment,
            commands::create_server,
            commands::join_server,
            commands::delete_server,
            commands::update_server,
            commands::create_channel,
            commands::update_channel,
            commands::delete_channel,
            commands::create_invite,
            commands::revoke_invite,
            commands::save_role,
            commands::delete_role,
            commands::set_member_role,
            commands::list_backups,
            commands::create_backup,
            commands::restore_backup,
            commands::delete_backup,
            commands::send_notification,
            commands::update_tray,
            commands::open_url,
            commands::dev_info,
            commands::dev_send_as,
            commands::dev_clear_chat,
            commands::dev_reset_workspace,
            commands::dev_export_json,
            commands::dev_import_json,
            commands::dev_delete_account,
        ])
        .run(tauri::generate_context!())
        .expect("ошибка при запуске Rustcord");
}

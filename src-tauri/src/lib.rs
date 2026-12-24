mod commands;
mod models;
mod seed;
mod store;

use std::path::PathBuf;
use std::sync::Mutex;
use store::StoreState;
use tauri::Manager;

pub struct AppState {
    pub store: Mutex<StoreState>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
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
            app.manage(AppState {
                store: Mutex::new(state),
            });
            Ok(())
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
            commands::create_server,
            commands::join_server,
            commands::delete_server,
            commands::create_channel,
            commands::delete_channel,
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

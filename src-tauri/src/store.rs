use crate::models::*;
use crate::seed::{new_id, now_ms, starter_workspace};
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

pub struct StoreState {
    pub data: Store,
    pub path: PathBuf,
}

impl StoreState {
    pub fn load(path: PathBuf) -> Self {
        let data = load_store(&path);
        Self { data, path }
    }

    pub fn save(&self) -> Result<(), String> {
        save_store(&self.path, &self.data)
    }

    pub fn data_path(&self) -> String {
        self.path.to_string_lossy().to_string()
    }
}

pub fn load_store(path: &Path) -> Store {
    if !path.exists() {
        return Store::default();
    }
    match fs::read_to_string(path) {
        Ok(raw) => match serde_json::from_str::<Store>(&raw) {
            Ok(store) => store,
            Err(_) => {
                // Повреждённый файл не должен блокировать запуск приложения.
                let backup = path.with_extension(format!("corrupt-{}.bak", now_ms()));
                let _ = fs::rename(path, backup);
                Store::default()
            }
        },
        Err(_) => Store::default(),
    }
}

pub fn save_store(path: &Path, data: &Store) -> Result<(), String> {
    let json = serde_json::to_string_pretty(data)
        .map_err(|e| format!("Не удалось сериализовать данные: {e}"))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Не удалось создать каталог данных: {e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| format!("Не удалось записать данные: {e}"))?;
    match fs::rename(&tmp, path) {
        Ok(()) => Ok(()),
        Err(_) => {
            // На Windows rename может не перезаписать существующий файл.
            let _ = fs::remove_file(path);
            fs::rename(&tmp, path).map_err(|e| format!("Не удалось сохранить данные: {e}"))
        }
    }
}

pub fn ensure_demo_account(data: &mut Store) -> bool {
    if data
        .accounts
        .iter()
        .any(|a| a.username.eq_ignore_ascii_case("demo"))
    {
        return false;
    }
    let created_at = now_ms();
    let profile = Profile {
        id: "demo-user".to_string(),
        username: "demo".to_string(),
        display_name: "Алекс".to_string(),
        email: "demo@rustcord.local".to_string(),
        bio: "Тестирую Rustcord Beta и собираю своё сообщество. Люблю быстрые интерфейсы и чистый Rust.".to_string(),
        custom_status: "Собираю Rustcord Beta".to_string(),
        status: "online".to_string(),
        avatar_color: "#f97316".to_string(),
        avatar_emoji: "🦀".to_string(),
        created_at,
    };
    let workspace = starter_workspace(profile.clone());
    let salt = new_salt();
    let password_hash = hash_password("rustcord", &salt);
    data.accounts.push(Account {
        id: profile.id.clone(),
        username: profile.username.clone(),
        display_name: profile.display_name.clone(),
        email: profile.email.clone(),
        password_hash,
        salt,
        created_at,
        workspace,
    });
    true
}

impl Store {
    pub fn account_mut(&mut self, id: &str) -> Result<&mut Account, String> {
        self.accounts
            .iter_mut()
            .find(|a| a.id == id)
            .ok_or_else(|| "Аккаунт не найден".to_string())
    }

    pub fn current_account(&self) -> Option<&Account> {
        self.session_user_id
            .as_deref()
            .and_then(|id| self.accounts.iter().find(|a| a.id == id))
    }

    pub fn current_account_mut(&mut self) -> Result<&mut Account, String> {
        let id = self
            .session_user_id
            .clone()
            .ok_or_else(|| "Требуется вход в аккаунт".to_string())?;
        self.account_mut(&id)
    }

    pub fn find_account_by_login(&self, identifier: &str) -> Option<&Account> {
        let needle = identifier.trim().trim_start_matches('@').to_lowercase();
        self.accounts.iter().find(|a| {
            a.username.to_lowercase() == needle || a.email.trim().to_lowercase() == needle
        })
    }
}

pub fn new_salt() -> String {
    Uuid::new_v4().simple().to_string()
}

pub fn hash_password(password: &str, salt: &str) -> String {
    let mut digest = Sha256::digest(format!("{salt}:{password}").as_bytes());
    for _ in 0..20_000 {
        let mut hasher = Sha256::new();
        hasher.update(digest.as_slice());
        hasher.update(salt.as_bytes());
        digest = hasher.finalize();
    }
    hex_encode(digest.as_slice())
}

fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

pub fn normalize_username(raw: &str) -> String {
    raw.trim().trim_start_matches('@').to_lowercase()
}

pub fn validate_username(username: &str) -> Result<(), String> {
    let len = username.chars().count();
    if !(3..=20).contains(&len) {
        return Err("Имя пользователя должно содержать от 3 до 20 символов".to_string());
    }
    if !username
        .chars()
        .all(|c| c.is_alphanumeric() || c == '_' || c == '.')
    {
        return Err("В имени пользователя допустимы буквы, цифры, «_» и «.»".to_string());
    }
    if username.starts_with('.') || username.ends_with('.') || username.contains("..") {
        return Err("Точки в имени пользователя расставлены неверно".to_string());
    }
    Ok(())
}

pub fn validate_display_name(name: &str) -> Result<(), String> {
    let len = name.trim().chars().count();
    if !(2..=32).contains(&len) {
        return Err("Отображаемое имя должно содержать от 2 до 32 символов".to_string());
    }
    Ok(())
}

pub fn validate_password(password: &str) -> Result<(), String> {
    let len = password.chars().count();
    if len < 6 {
        return Err("Пароль должен содержать минимум 6 символов".to_string());
    }
    if len > 72 {
        return Err("Пароль слишком длинный (максимум 72 символа)".to_string());
    }
    Ok(())
}

pub fn validate_email(email: &str) -> Result<(), String> {
    let email = email.trim();
    if email.is_empty() {
        return Ok(());
    }
    let valid = !email.contains(char::is_whitespace)
        && email.split_once('@').is_some_and(|(local, domain)| {
            !local.is_empty() && domain.contains('.') && !domain.starts_with('.') && !domain.ends_with('.')
        });
    if valid {
        Ok(())
    } else {
        Err("Укажите корректный e-mail или оставьте поле пустым".to_string())
    }
}

pub fn normalize_status(status: &str, allow_offline: bool) -> String {
    match status {
        "online" => "online".to_string(),
        "idle" => "idle".to_string(),
        "dnd" => "dnd".to_string(),
        "invisible" => "invisible".to_string(),
        "offline" if allow_offline => "offline".to_string(),
        _ => {
            if allow_offline {
                "offline".to_string()
            } else {
                "online".to_string()
            }
        }
    }
}

pub fn normalize_color(color: &str) -> String {
    let trimmed = color.trim();
    let valid = trimmed.len() == 7
        && trimmed.starts_with('#')
        && trimmed[1..].chars().all(|c| c.is_ascii_hexdigit());
    if valid {
        trimmed.to_lowercase()
    } else {
        "#f97316".to_string()
    }
}

pub fn normalize_invite(raw: &str) -> String {
    let lower = raw.trim().to_lowercase();
    let without_scheme = lower
        .trim_start_matches("https://")
        .trim_start_matches("http://");
    let without_prefix = without_scheme
        .trim_start_matches("rustcord.gg/")
        .trim_start_matches("www.rustcord.gg/");
    without_prefix
        .split(['/', '?', '#'])
        .next()
        .unwrap_or("")
        .trim()
        .to_string()
}

pub fn sanitize_channel_name(raw: &str) -> Result<String, String> {
    let lower = raw.trim().to_lowercase();
    let mut out = String::new();
    let mut last_dash = false;
    for ch in lower.chars() {
        if ch.is_alphanumeric() {
            out.push(ch);
            last_dash = false;
        } else if (ch == ' ' || ch == '-' || ch == '_') && !last_dash && !out.is_empty() {
            out.push('-');
            last_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    let out: String = out.chars().take(32).collect();
    let out = out.trim_end_matches('-').to_string();
    if out.is_empty() {
        return Err("Введите название канала".to_string());
    }
    Ok(out)
}

pub fn normalize_generated_username(display_name: &str) -> String {
    let mut out = String::new();
    for ch in display_name.trim().to_lowercase().chars() {
        if ch.is_alphanumeric() {
            out.push(ch);
        } else if !out.ends_with('_') && !out.is_empty() {
            out.push('_');
        }
    }
    let out = out.trim_matches('_').to_string();
    if out.chars().count() < 3 {
        format!("user_{}", &new_id("u").chars().skip(2).take(4).collect::<String>())
    } else {
        out.chars().take(20).collect()
    }
}

pub fn profile_for_new_account(
    display_name: &str,
    username: &str,
    email: &str,
    created_at: i64,
) -> Profile {
    const COLORS: [&str; 8] = [
        "#f97316", "#ec4899", "#8b5cf6", "#3b82f6", "#10b981", "#f43f5e", "#14b8a6", "#f59e0b",
    ];
    const EMOJIS: [&str; 8] = ["🦀", "⚡", "🌙", "🔥", "🌊", "🪐", "🍀", "🎧"];
    let seed = Uuid::new_v4().as_bytes()[0] as usize;
    Profile {
        id: new_id("user"),
        username: username.to_string(),
        display_name: display_name.to_string(),
        email: email.to_string(),
        bio: String::new(),
        custom_status: String::new(),
        status: "online".to_string(),
        avatar_color: COLORS[seed % COLORS.len()].to_string(),
        avatar_emoji: EMOJIS[(seed / 3) % EMOJIS.len()].to_string(),
        created_at,
    }
}

use crate::models::*;
use crate::seed::{new_id, now_ms, starter_workspace};
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

const MAX_BACKUPS: usize = 12;

pub struct StoreState {
    pub data: Store,
    pub path: PathBuf,
    pub data_dir: PathBuf,
    pub media_dir: PathBuf,
    pub backups_dir: PathBuf,
}

impl StoreState {
    pub fn load(path: PathBuf) -> Self {
        let data_dir = path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."));
        let media_dir = data_dir.join("media");
        let backups_dir = data_dir.join("backups");
        let data = load_store(&path);
        Self {
            data,
            path,
            data_dir,
            media_dir,
            backups_dir,
        }
    }

    pub fn save(&self) -> Result<(), String> {
        save_store(&self.path, &self.data)
    }

    pub fn data_path(&self) -> String {
        self.path.to_string_lossy().to_string()
    }

    /// Создаёт резервную копию текущего файла хранилища в backups/.
    pub fn backup_current(&self) -> Result<BackupInfo, String> {
        let raw = if self.path.exists() {
            fs::read_to_string(&self.path).map_err(|e| format!("backup.write|{e}"))?
        } else {
            serde_json::to_string_pretty(&self.data).map_err(|e| format!("backup.write|{e}"))?
        };
        backup_raw(&self.backups_dir, &raw, &self.data, now_ms())
    }

    pub fn list_backups(&self) -> Vec<BackupInfo> {
        list_backups_in(&self.backups_dir)
    }

    pub fn delete_backup(&self, filename: &str) -> Result<(), String> {
        let safe = sanitize_backup_filename(filename)?;
        let target = self.backups_dir.join(&safe);
        if !target.exists() {
            return Err("err.backup.not_found".to_string());
        }
        fs::remove_file(&target).map_err(|e| format!("backup.delete|{e}"))?;
        Ok(())
    }

    pub fn media_count(&self) -> usize {
        fs::read_dir(&self.media_dir)
            .map(|entries| entries.flatten().filter(|e| e.path().is_file()).count())
            .unwrap_or(0)
    }

    pub fn restore_backup(&mut self, filename: &str) -> Result<Workspace, String> {
        let safe = sanitize_backup_filename(filename)?;
        let source = self.backups_dir.join(&safe);
        if !source.exists() {
            return Err("backup.not_found".to_string());
        }
        let raw = fs::read_to_string(&source).map_err(|_| "backup.read".to_string())?;
        let mut restored = parse_store_json(&raw).map_err(|_| "backup.invalid".to_string())?;
        // Перед восстановлением сохраняем актуальное состояние.
        let _ = self.backup_current();
        migrate_store(&mut restored);
        self.data = restored;
        self.save()?;
        let uid = self
            .data
            .session_user_id
            .clone()
            .ok_or_else(|| "auth.required".to_string())?;
        self.data
            .accounts
            .iter()
            .find(|a| a.id == uid)
            .map(|a| a.workspace.clone())
            .ok_or_else(|| "backup.session_missing".to_string())
    }

    /// Удаляет файлы в media/, на которые больше не ссылается ни один аккаунт.
    pub fn cleanup_orphan_media(&self) -> usize {
        let mut referenced: HashSet<String> = HashSet::new();
        for account in &self.data.accounts {
            for att in account.workspace.all_attachments() {
                referenced.insert(att.id.clone());
            }
        }
        let mut removed = 0;
        if let Ok(entries) = fs::read_dir(&self.media_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_file() {
                    continue;
                }
                let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                    continue;
                };
                if !referenced.contains(name) && fs::remove_file(&path).is_ok() {
                    removed += 1;
                }
            }
        }
        removed
    }
}

fn sanitize_backup_filename(filename: &str) -> Result<String, String> {
    let trimmed = filename.trim();
    if trimmed.is_empty()
        || trimmed.contains('/')
        || trimmed.contains('\\')
        || trimmed.contains("..")
        || !trimmed.ends_with(".json")
    {
        return Err("backup.invalid_name".to_string());
    }
    Ok(trimmed.to_string())
}

pub fn backup_raw(
    backups_dir: &Path,
    raw: &str,
    fallback: &Store,
    now: i64,
) -> Result<BackupInfo, String> {
    fs::create_dir_all(backups_dir).map_err(|e| format!("backup.write|{e}"))?;
    let mut stamp = now;
    let mut filename = format!("rustcord-{stamp}.json");
    while backups_dir.join(&filename).exists() {
        stamp += 1;
        filename = format!("rustcord-{stamp}.json");
    }
    let target = backups_dir.join(&filename);
    fs::write(&target, raw).map_err(|e| format!("backup.write|{e}"))?;
    prune_backups(backups_dir);
    let size_bytes = raw.len() as u64;
    let _ = fallback;
    Ok(BackupInfo {
        filename,
        created_at: stamp,
        size_bytes,
        store_version: store_version_from_raw(raw),
        accounts_count: raw
            .parse::<serde_json::Value>()
            .ok()
            .and_then(|v| v.get("accounts").and_then(|a| a.as_array()).map(|a| a.len()))
            .unwrap_or(0),
    })
}

fn prune_backups(backups_dir: &Path) {
    let mut files: Vec<(i64, PathBuf)> = fs::read_dir(backups_dir)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let name = path.file_name()?.to_str()?.to_string();
            if !name.starts_with("rustcord-") || !name.ends_with(".json") {
                return None;
            }
            let modified = entry
                .metadata()
                .ok()
                .and_then(|m| m.modified().ok())
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_millis() as i64)
                .unwrap_or(0);
            Some((modified, path))
        })
        .collect();
    files.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, path) in files.into_iter().skip(MAX_BACKUPS) {
        let _ = fs::remove_file(path);
    }
}

pub fn list_backups_in(backups_dir: &Path) -> Vec<BackupInfo> {
    let mut list: Vec<BackupInfo> = fs::read_dir(backups_dir)
        .ok()
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            let filename = path.file_name()?.to_str()?.to_string();
            if !filename.starts_with("rustcord-") || !filename.ends_with(".json") {
                return None;
            }
            backup_info_from_path(&path, &filename)
        })
        .collect();
    list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    list
}

fn backup_info_from_path(path: &Path, filename: &str) -> Option<BackupInfo> {
    let meta = fs::metadata(path).ok()?;
    let raw = fs::read_to_string(path).unwrap_or_default();
    let created_at = filename
        .trim_start_matches("rustcord-")
        .trim_end_matches(".json")
        .parse::<i64>()
        .ok()
        .or_else(|| {
            meta.modified()
                .ok()?
                .duration_since(std::time::UNIX_EPOCH)
                .ok()
                .map(|d| d.as_millis() as i64)
        })
        .unwrap_or(0);
    Some(BackupInfo {
        filename: filename.to_string(),
        created_at,
        size_bytes: meta.len(),
        store_version: store_version_from_raw(&raw),
        accounts_count: raw
            .parse::<serde_json::Value>()
            .ok()
            .and_then(|v| v.get("accounts").and_then(|a| a.as_array()).map(|a| a.len()))
            .unwrap_or(0),
    })
}

fn store_version_from_raw(raw: &str) -> u32 {
    raw.parse::<serde_json::Value>()
        .ok()
        .and_then(|v| v.get("version").and_then(|v| v.as_u64()))
        .map(|v| v as u32)
        .unwrap_or(1)
}

pub fn load_store(path: &Path) -> Store {
    if !path.exists() {
        return Store::default();
    }
    let raw = match fs::read_to_string(path) {
        Ok(raw) => raw,
        Err(_) => return Store::default(),
    };
    let version = store_version_from_raw(&raw);
    let mut parsed: Store = match parse_store_json(&raw) {
        Ok(store) => store,
        Err(_) => {
            // Повреждённый файл не должен блокировать запуск приложения.
            let backup = path.with_extension(format!("corrupt-{}.bak", now_ms()));
            let _ = fs::rename(path, backup);
            return Store::default();
        }
    };

    if version < STORE_VERSION {
        // Резервная копия перед обновлением схемы данных.
        if let Some(dir) = path.parent() {
            let _ = backup_raw(&dir.join("backups"), &raw, &parsed, now_ms());
        }
        migrate_store(&mut parsed);
        let _ = save_store(path, &parsed);
    } else if normalize_store(&mut parsed) {
        let _ = save_store(path, &parsed);
    }
    parsed
}

fn parse_store_json(raw: &str) -> Result<Store, serde_json::Error> {
    serde_json::from_str::<Store>(raw)
}

/// Миграция данных предыдущих версий к актуальной схеме.
pub fn migrate_store(store: &mut Store) {
    normalize_store(store);
    store.version = STORE_VERSION;
}

/// Приводит данные к инвариантам текущей схемы. Возвращает true, если что-то изменилось.
pub fn normalize_store(store: &mut Store) -> bool {
    let mut changed = false;
    for account in &mut store.accounts {
        if normalize_workspace(&mut account.workspace) {
            changed = true;
        }
    }
    changed
}

pub fn normalize_workspace(ws: &mut Workspace) -> bool {
    let mut changed = false;
    for contact in &mut ws.contacts {
        if let Some(label) = contact.role_label.as_deref() {
            let normalized = normalize_legacy_role(label);
            if normalized.as_deref() != Some(label) {
                contact.role_label = normalized;
                changed = true;
            }
        }
        for message in &mut contact.messages {
            changed |= normalize_message_roles(message);
        }
        // Чистим закрепления, ссылающиеся на удалённые сообщения.
        let ids: HashSet<&str> = contact.messages.iter().map(|m| m.id.as_str()).collect();
        let before = contact.pinned_message_ids.len();
        contact.pinned_message_ids.retain(|id| ids.contains(id.as_str()));
        if contact.pinned_message_ids.len() != before {
            changed = true;
        }
    }
    for server in &mut ws.servers {
        for channel in &mut server.channels {
            for message in &mut channel.messages {
                changed |= normalize_message_roles(message);
            }
            let ids: HashSet<&str> = channel.messages.iter().map(|m| m.id.as_str()).collect();
            let before = channel.pinned_message_ids.len();
            channel.pinned_message_ids.retain(|id| ids.contains(id.as_str()));
            if channel.pinned_message_ids.len() != before {
                changed = true;
            }
        }
        // Участники не могут ссылаться на несуществующую роль.
        let role_ids: HashSet<String> = server.roles.iter().map(|r| r.id.clone()).collect();
        for member in &mut server.members {
            if let Some(role_id) = member.custom_role_id.clone() {
                if !role_ids.contains(&role_id) {
                    member.custom_role_id = None;
                    changed = true;
                }
            }
        }
        // Старое сообщество имело один код приглашения — превращаем его в первое приглашение.
        if server.invites.is_empty() {
            let code = if server.invite_code.trim().is_empty() {
                let generated = Uuid::new_v4().simple().to_string()[..8].to_string();
                server.invite_code = generated.clone();
                generated
            } else {
                server.invite_code.clone()
            };
            server.invites.push(Invite {
                code,
                created_at: server.created_at,
                expires_at: None,
                max_uses: 0,
                uses: 0,
                revoked: false,
                created_by: server.owner_id.clone(),
            });
            changed = true;
        }
    }
    changed
}

fn normalize_message_roles(message: &mut Message) -> bool {
    let mut changed = false;
    if let Some(role) = message.author_role.as_deref() {
        let normalized = normalize_legacy_role(role);
        if normalized.as_deref() != Some(role) {
            message.author_role = normalized;
            changed = true;
        }
    }
    changed
}

fn normalize_legacy_role(raw: &str) -> Option<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }
    let mapped = match trimmed.to_lowercase().as_str() {
        "основатель" | "owner" => "owner",
        "администратор" | "admin" => "admin",
        "участник" | "member" => "member",
        "бот" | "bot" => "bot",
        _ => trimmed,
    };
    Some(mapped.to_string())
}

pub fn save_store(path: &Path, data: &Store) -> Result<(), String> {
    let json = serde_json::to_string_pretty(data).map_err(|e| format!("store.serialize|{e}"))?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("store.dir|{e}"))?;
    }
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| format!("store.write|{e}"))?;
    match fs::rename(&tmp, path) {
        Ok(()) => Ok(()),
        Err(_) => {
            // На Windows rename может не перезаписать существующий файл.
            let _ = fs::remove_file(path);
            fs::rename(&tmp, path).map_err(|e| format!("store.save|{e}"))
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
            .ok_or_else(|| "account.not_found".to_string())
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
            .ok_or_else(|| "auth.required".to_string())?;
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
        return Err("validation.username.length".to_string());
    }
    if !username
        .chars()
        .all(|c| c.is_alphanumeric() || c == '_' || c == '.')
    {
        return Err("validation.username.chars".to_string());
    }
    if username.starts_with('.') || username.ends_with('.') || username.contains("..") {
        return Err("validation.username.dots".to_string());
    }
    Ok(())
}

pub fn validate_display_name(name: &str) -> Result<(), String> {
    let len = name.trim().chars().count();
    if !(2..=32).contains(&len) {
        return Err("validation.display_name".to_string());
    }
    Ok(())
}

pub fn validate_password(password: &str) -> Result<(), String> {
    let len = password.chars().count();
    if len < 6 {
        return Err("validation.password.short".to_string());
    }
    if len > 72 {
        return Err("validation.password.long".to_string());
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
        Err("validation.email".to_string())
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
        return Err("channel.name_required".to_string());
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

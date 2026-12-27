use crate::models::*;
use crate::seed::{build_new_server, new_id, now_ms, seed_invite_server, starter_workspace};
use crate::store::{
    ensure_demo_account, hash_password, new_salt, normalize_color, normalize_generated_username,
    normalize_invite, normalize_status, normalize_username, normalize_workspace,
    profile_for_new_account, sanitize_channel_name, validate_display_name, validate_email,
    validate_password, validate_username, StoreState,
};
use crate::AppState;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use std::collections::HashSet;
use std::fs;
use std::path::Path;
use std::sync::MutexGuard;
use tauri::{AppHandle, Manager, State};
use uuid::Uuid;

type CmdResult<T> = Result<T, String>;

const MAX_MESSAGE_CHARS: usize = 4000;
const MAX_ATTACHMENTS: usize = 5;
const MAX_ATTACHMENT_BYTES: usize = 12 * 1024 * 1024;
const MAX_TOTAL_ATTACHMENT_BYTES: usize = 24 * 1024 * 1024;
const MAX_PINNED_MESSAGES: usize = 50;

fn lock<'a>(state: &'a State<'_, AppState>) -> CmdResult<MutexGuard<'a, StoreState>> {
    state
        .store
        .lock()
        .map_err(|_| "err.store.lock".to_string())
}

fn mutate_workspace(
    guard: &mut StoreState,
    f: impl FnOnce(&mut Workspace) -> CmdResult<()>,
) -> CmdResult<Workspace> {
    let uid = guard
        .data
        .session_user_id
        .clone()
        .ok_or_else(|| "err.auth.required".to_string())?;
    let workspace = {
        let account = guard.data.account_mut(&uid)?;
        f(&mut account.workspace)?;
        account.workspace.clone()
    };
    guard.save()?;
    Ok(workspace)
}

fn clean_text(raw: &str, max_chars: usize) -> String {
    raw.trim().chars().take(max_chars).collect()
}

fn clean_emoji(raw: &str) -> String {
    raw.trim().chars().take(8).collect()
}

fn validate_message_content(raw: &str, allow_empty: bool) -> CmdResult<String> {
    let content = raw.trim().to_string();
    if content.is_empty() && !allow_empty {
        return Err("err.msg.empty".to_string());
    }
    if content.chars().count() > MAX_MESSAGE_CHARS {
        return Err("err.msg.too_long".to_string());
    }
    Ok(content)
}

fn normalize_language(raw: &str) -> String {
    match raw.trim().to_lowercase().as_str() {
        "ru" => "ru".to_string(),
        "en" => "en".to_string(),
        _ => "system".to_string(),
    }
}

fn clear_unread(ws: &mut Workspace, chat_type: &str, chat_id: &str) {
    if chat_type == "dm" {
        if let Some(contact) = ws.contact_mut(chat_id) {
            contact.unread = 0;
        }
    } else {
        for server in &mut ws.servers {
            for channel in &mut server.channels {
                if channel.id == chat_id {
                    channel.unread = 0;
                }
            }
        }
    }
}

fn sanitize_settings(settings: UserSettings) -> UserSettings {
    UserSettings {
        theme_accent: match settings.theme_accent.as_str() {
            "emerald" | "violet" | "ocean" => settings.theme_accent,
            _ => "rust".to_string(),
        },
        density: if settings.density == "compact" {
            "compact".to_string()
        } else {
            "cozy".to_string()
        },
        font_scale: match settings.font_scale.as_str() {
            "sm" | "lg" => settings.font_scale,
            _ => "md".to_string(),
        },
        reduce_motion: settings.reduce_motion,
        show_member_list: settings.show_member_list,
        message_sounds: settings.message_sounds,
        desktop_notifications: settings.desktop_notifications,
        mention_only: settings.mention_only,
        language: normalize_language(&settings.language),
        auto_check_updates: settings.auto_check_updates,
    }
}

const ALLOWED_PERMISSIONS: [&str; 7] = [
    "manage_server",
    "manage_channels",
    "manage_roles",
    "manage_invites",
    "manage_messages",
    "send_messages",
    "pin_messages",
];

fn sanitize_permissions(permissions: Vec<String>) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for permission in permissions {
        if ALLOWED_PERMISSIONS.contains(&permission.as_str()) && seen.insert(permission.clone()) {
            out.push(permission);
        }
    }
    out
}

fn member_has_permission(server: &Server, member_id: &str, permission: &str) -> bool {
    if server.owner_id == member_id {
        return true;
    }
    let Some(member) = server.member(member_id) else {
        return false;
    };
    if member.role == "owner" || member.role == "admin" {
        return true;
    }
    if let Some(role) = member
        .custom_role_id
        .as_deref()
        .and_then(|role_id| server.role(role_id))
    {
        return role.permissions.iter().any(|item| item == permission);
    }
    matches!(permission, "send_messages" | "pin_messages")
}

fn require_chat_permission(
    ws: &Workspace,
    chat_type: &str,
    chat_id: &str,
    permission: &str,
) -> CmdResult<()> {
    if chat_type == "dm" {
        if ws.contact(chat_id).is_none() {
            return Err("err.chat.not_found".to_string());
        }
        return Ok(());
    }
    if chat_type != "channel" {
        return Err("err.chat.type".to_string());
    }
    let (server, _) = ws
        .find_channel(chat_id)
        .ok_or_else(|| "err.channel.not_found".to_string())?;
    if member_has_permission(server, &ws.profile.id, permission) {
        Ok(())
    } else {
        Err("err.permission".to_string())
    }
}

fn builtin_role_name(member: &Member) -> Option<String> {
    if member.role == "member" {
        None
    } else {
        Some(member.role.clone())
    }
}

/// Возвращает (бейдж роли, цвет бейджа) для автора в канале.
fn author_role_for(ws: &Workspace, chat_type: &str, chat_id: &str, author_id: &str) -> (Option<String>, Option<String>) {
    if chat_type != "channel" {
        return (None, None);
    }
    let Some((server, _)) = ws.find_channel(chat_id) else {
        return (None, None);
    };
    let Some(member) = server.member(author_id) else {
        return (None, None);
    };
    if let Some(role) = member
        .custom_role_id
        .as_deref()
        .and_then(|role_id| server.role(role_id))
    {
        return (Some(role.name.clone()), Some(role.color.clone()));
    }
    (builtin_role_name(member), None)
}

fn update_member_messages_role(
    server: &mut Server,
    member_id: &str,
    role_name: Option<&str>,
    role_color: Option<&str>,
) {
    for channel in &mut server.channels {
        for message in &mut channel.messages {
            if message.author_id == member_id {
                message.author_role = role_name.map(|value| value.to_string());
                message.author_role_color = role_color.map(|value| value.to_string());
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Вложения
// ---------------------------------------------------------------------------

fn sanitize_attachment_name(raw: &str) -> String {
    let base = raw
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or(raw)
        .trim()
        .trim_matches('.');
    let cleaned: String = base
        .chars()
        .filter(|c| !c.is_control() && *c != '/' && *c != '\\')
        .take(120)
        .collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() {
        "attachment".to_string()
    } else {
        cleaned
    }
}

fn attachment_extension(name: &str) -> Option<String> {
    let (_, ext) = name.rsplit_once('.')?;
    let ext = ext.to_lowercase();
    if (1..=8).contains(&ext.len()) && ext.chars().all(|c| c.is_ascii_alphanumeric()) {
        Some(ext)
    } else {
        None
    }
}

fn mime_for_extension(ext: &str) -> &'static str {
    match ext {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "avif" => "image/avif",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        "txt" | "md" => "text/plain",
        "json" => "application/json",
        "zip" => "application/zip",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

fn normalize_attachment_mime(raw: &str, ext: Option<&str>) -> String {
    let trimmed = raw.trim().to_lowercase();
    if !trimmed.is_empty()
        && trimmed.len() <= 100
        && trimmed.contains('/')
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '/' | '.' | '+' | '-' | '_'))
    {
        return trimmed;
    }
    ext.map(mime_for_extension).unwrap_or("application/octet-stream").to_string()
}

fn is_inline_image_mime(mime: &str) -> bool {
    matches!(
        mime,
        "image/png" | "image/jpeg" | "image/jpg" | "image/gif" | "image/webp" | "image/bmp" | "image/avif"
    )
}

fn prepare_attachments(media_dir: &Path, inputs: &[AttachmentInput]) -> CmdResult<Vec<Attachment>> {
    if inputs.len() > MAX_ATTACHMENTS {
        return Err("err.attachment.count".to_string());
    }
    let mut out: Vec<Attachment> = Vec::new();
    let mut saved: Vec<String> = Vec::new();
    let mut total: usize = 0;

    for input in inputs {
        let result: CmdResult<Attachment> = (|| {
            let name = sanitize_attachment_name(&input.name);
            let raw = input.data_base64.trim();
            let payload = match raw.find(";base64,") {
                Some(index) => &raw[index + 8..],
                None => raw,
            };
            let bytes = STANDARD
                .decode(payload.as_bytes())
                .map_err(|_| "err.attachment.invalid".to_string())?;
            if bytes.is_empty() {
                return Err("err.attachment.invalid".to_string());
            }
            if bytes.len() > MAX_ATTACHMENT_BYTES {
                return Err("err.attachment.too_large".to_string());
            }
            total += bytes.len();
            if total > MAX_TOTAL_ATTACHMENT_BYTES {
                return Err("err.attachment.total".to_string());
            }
            let ext = attachment_extension(&name);
            let mime = normalize_attachment_mime(&input.mime, ext.as_deref());
            let kind = if is_inline_image_mime(&mime) { "image" } else { "file" };
            let id = match &ext {
                Some(extension) => format!("{}.{}", Uuid::new_v4().simple(), extension),
                None => Uuid::new_v4().simple().to_string(),
            };
            fs::create_dir_all(media_dir).map_err(|_| "err.attachment.write".to_string())?;
            fs::write(media_dir.join(&id), &bytes).map_err(|_| "err.attachment.write".to_string())?;
            Ok(Attachment {
                id,
                name,
                mime,
                size: bytes.len() as u64,
                kind: kind.to_string(),
            })
        })();

        match result {
            Ok(attachment) => {
                saved.push(attachment.id.clone());
                out.push(attachment);
            }
            Err(error) => {
                for id in &saved {
                    let _ = fs::remove_file(media_dir.join(id));
                }
                return Err(error);
            }
        }
    }
    Ok(out)
}

fn current_workspace<'a>(guard: &'a StoreState) -> CmdResult<&'a Workspace> {
    guard
        .data
        .current_account()
        .map(|account| &account.workspace)
        .ok_or_else(|| "err.auth.required".to_string())
}

// ---------------------------------------------------------------------------
// Сессия и аутентификация
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn restore_session(state: State<'_, AppState>) -> CmdResult<Option<Workspace>> {
    let guard = lock(&state)?;
    let Some(uid) = guard.data.session_user_id.as_deref() else {
        return Ok(None);
    };
    Ok(guard
        .data
        .accounts
        .iter()
        .find(|a| a.id == uid)
        .map(|a| a.workspace.clone()))
}

#[tauri::command]
pub fn register(input: RegisterInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let username = normalize_username(&input.username);
    validate_username(&username)?;
    let display_name = input.display_name.trim().to_string();
    validate_display_name(&display_name)?;
    validate_password(&input.password)?;
    let email = input.email.trim().to_string();
    validate_email(&email)?;

    let mut guard = lock(&state)?;
    if guard
        .data
        .accounts
        .iter()
        .any(|a| a.username.eq_ignore_ascii_case(&username))
    {
        return Err("err.username.taken".to_string());
    }

    let now = now_ms();
    let profile = profile_for_new_account(&display_name, &username, &email, now);
    let user_id = profile.id.clone();
    let mut workspace = starter_workspace(profile);
    workspace.settings.language = normalize_language(input.language.as_deref().unwrap_or("system"));
    let salt = new_salt();
    let password_hash = hash_password(&input.password, &salt);

    guard.data.accounts.push(Account {
        id: user_id.clone(),
        username: username.clone(),
        display_name: display_name.clone(),
        email: email.clone(),
        password_hash,
        salt,
        created_at: now,
        workspace: workspace.clone(),
    });
    guard.data.session_user_id = Some(user_id);
    guard.save()?;
    Ok(workspace)
}

#[tauri::command]
pub fn login(input: LoginInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let identifier = input.identifier.trim().to_string();
    if identifier.is_empty() {
        return Err("err.login.identifier_required".to_string());
    }
    if input.password.is_empty() {
        return Err("err.login.password_required".to_string());
    }

    let mut guard = lock(&state)?;
    let account = guard
        .data
        .find_account_by_login(&identifier)
        .ok_or_else(|| "err.login.invalid".to_string())?;
    let candidate = hash_password(&input.password, &account.salt);
    if candidate != account.password_hash {
        return Err("err.login.invalid".to_string());
    }
    let user_id = account.id.clone();
    let workspace = account.workspace.clone();
    guard.data.session_user_id = Some(user_id);
    guard.save()?;
    Ok(workspace)
}

#[tauri::command]
pub fn demo_login(state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    ensure_demo_account(&mut guard.data);
    let workspace = {
        let account = guard
            .data
            .accounts
            .iter_mut()
            .find(|a| a.username.eq_ignore_ascii_case("demo"))
            .ok_or_else(|| "err.demo.unavailable".to_string())?;
        account.workspace.clone()
    };
    guard.data.session_user_id = Some("demo-user".to_string());
    guard.save()?;
    Ok(workspace)
}

#[tauri::command]
pub fn logout(state: State<'_, AppState>) -> CmdResult<()> {
    let mut guard = lock(&state)?;
    guard.data.session_user_id = None;
    guard.save()?;
    Ok(())
}

// ---------------------------------------------------------------------------
// Профиль и настройки
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn update_profile(
    input: UpdateProfileInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let display_name = input.display_name.trim().to_string();
    validate_display_name(&display_name)?;
    let username = normalize_username(&input.username);
    validate_username(&username)?;
    let email = input.email.trim().to_string();
    validate_email(&email)?;
    let status = normalize_status(&input.status, false);
    let avatar_color = normalize_color(&input.avatar_color);
    let avatar_emoji = clean_emoji(&input.avatar_emoji);
    let custom_status = clean_text(&input.custom_status, 80);
    let bio = clean_text(&input.bio, 190);

    let mut guard = lock(&state)?;
    let uid = guard
        .data
        .session_user_id
        .clone()
        .ok_or_else(|| "err.auth.required".to_string())?;
    if guard
        .data
        .accounts
        .iter()
        .any(|a| a.id != uid && a.username.eq_ignore_ascii_case(&username))
    {
        return Err("err.username.taken".to_string());
    }

    let workspace = {
        let account = guard.data.account_mut(&uid)?;
        account.username = username.clone();
        account.display_name = display_name.clone();
        account.email = email.clone();

        let ws = &mut account.workspace;
        ws.profile.display_name = display_name.clone();
        ws.profile.username = username.clone();
        ws.profile.email = email.clone();
        ws.profile.bio = bio.clone();
        ws.profile.custom_status = custom_status.clone();
        ws.profile.status = status.clone();
        ws.profile.avatar_color = avatar_color.clone();
        ws.profile.avatar_emoji = avatar_emoji.clone();

        ws.refresh_author_identity(
            &uid,
            &display_name,
            &avatar_color,
            &avatar_emoji,
            None,
        );
        for server in &mut ws.servers {
            for member in &mut server.members {
                if member.id == uid {
                    member.display_name = display_name.clone();
                    member.username = username.clone();
                    member.avatar_color = avatar_color.clone();
                    member.avatar_emoji = avatar_emoji.clone();
                    member.status = status.clone();
                    member.custom_status = custom_status.clone();
                }
            }
        }
        ws.clone()
    };
    guard.save()?;
    Ok(workspace)
}

#[tauri::command]
pub fn change_password(
    input: ChangePasswordInput,
    state: State<'_, AppState>,
) -> CmdResult<()> {
    validate_password(&input.new_password)?;
    if input.current_password == input.new_password {
        return Err("err.password.same".to_string());
    }
    let mut guard = lock(&state)?;
    let account = guard.data.current_account_mut()?;
    let current_hash = hash_password(&input.current_password, &account.salt);
    if current_hash != account.password_hash {
        return Err("err.password.current".to_string());
    }
    let salt = new_salt();
    account.salt = salt.clone();
    account.password_hash = hash_password(&input.new_password, &salt);
    guard.save()?;
    Ok(())
}

#[tauri::command]
pub fn update_settings(
    input: UserSettings,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let settings = sanitize_settings(input);
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        ws.settings = settings;
        Ok(())
    })
}

// ---------------------------------------------------------------------------
// Контакты и личные сообщения
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn create_contact(
    input: CreateContactInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let display_name = input.display_name.trim().to_string();
    validate_display_name(&display_name)?;
    let raw_username = if input.username.trim().is_empty() {
        normalize_generated_username(&display_name)
    } else {
        normalize_username(&input.username)
    };
    validate_username(&raw_username)?;
    let username = raw_username;
    let status = if input.status.trim().is_empty() {
        "offline".to_string()
    } else {
        normalize_status(&input.status, true)
    };
    let custom_status = clean_text(&input.custom_status, 80);
    let avatar_color = normalize_color(&input.avatar_color);
    let avatar_emoji = clean_emoji(&input.avatar_emoji);
    let bio = clean_text(&input.bio, 190);

    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if ws.profile.username.eq_ignore_ascii_case(&username) {
            return Err("err.username.taken_self".to_string());
        }
        if ws
            .contacts
            .iter()
            .any(|c| c.username.eq_ignore_ascii_case(&username))
        {
            return Err("err.username.taken_contact".to_string());
        }
        let contact = Contact {
            id: new_id("c"),
            username,
            display_name,
            avatar_color,
            avatar_emoji,
            status,
            custom_status,
            bio,
            role_label: None,
            created_at: now_ms(),
            messages: Vec::new(),
            unread: 0,
            pinned: false,
            muted: false,
            pinned_message_ids: Vec::new(),
        };
        ws.contacts.insert(0, contact);
        Ok(())
    })
}

#[tauri::command]
pub fn delete_contact(input: IdInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let position = ws
            .contacts
            .iter()
            .position(|c| c.id == input.id)
            .ok_or_else(|| "err.contact.not_found".to_string())?;
        ws.contacts.remove(position);
        Ok(())
    })
}

#[tauri::command]
pub fn send_message(
    input: SendMessageInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content, !input.attachments.is_empty())?;
    let mut guard = lock(&state)?;
    let media_dir = guard.media_dir.clone();
    let attachments = prepare_attachments(&media_dir, &input.attachments)?;
    let saved_files: Vec<String> = attachments.iter().map(|a| a.id.clone()).collect();

    let result = mutate_workspace(&mut guard, |ws| {
        if ws.messages(&input.chat_type, &input.chat_id).is_none() {
            return Err("err.chat.not_found".to_string());
        }
        require_chat_permission(ws, &input.chat_type, &input.chat_id, "send_messages")?;
        let reply_to = if let Some(reply_id) = input.reply_to_id.as_deref() {
            let original = ws
                .messages(&input.chat_type, &input.chat_id)
                .and_then(|list| list.iter().find(|m| m.id == reply_id))
                .ok_or_else(|| "err.reply.not_found".to_string())?;
            let preview: String = original
                .content
                .replace('\n', " ")
                .chars()
                .take(160)
                .collect();
            Some(ReplyInfo {
                message_id: original.id.clone(),
                author_id: original.author_id.clone(),
                author_name: original.author_name.clone(),
                content: preview,
            })
        } else {
            None
        };

        let (author_role, author_role_color) =
            author_role_for(ws, &input.chat_type, &input.chat_id, &ws.profile.id);
        let message = Message {
            id: new_id("msg"),
            author_id: ws.profile.id.clone(),
            author_name: ws.profile.display_name.clone(),
            author_color: ws.profile.avatar_color.clone(),
            author_emoji: ws.profile.avatar_emoji.clone(),
            author_role,
            author_role_color,
            content,
            created_at: now_ms(),
            edited_at: None,
            reactions: Vec::new(),
            reply_to,
            forwarded_from: None,
            attachments,
        };
        clear_unread(ws, &input.chat_type, &input.chat_id);
        ws.messages_mut(&input.chat_type, &input.chat_id)?
            .push(message);
        Ok(())
    });

    if result.is_err() {
        for id in &saved_files {
            let _ = fs::remove_file(media_dir.join(id));
        }
    }
    result
}

#[tauri::command]
pub fn edit_message(
    input: EditMessageInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content, false)?;
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let message = messages
            .iter_mut()
            .find(|m| m.id == input.message_id)
            .ok_or_else(|| "err.msg.not_found".to_string())?;
        if message.author_id != profile_id {
            return Err("err.permission".to_string());
        }
        message.content = content;
        message.edited_at = Some(now_ms());
        Ok(())
    })
}

#[tauri::command]
pub fn delete_message(
    input: MessageRefInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let target = ws
            .messages(&input.chat_type, &input.chat_id)
            .and_then(|list| list.iter().find(|m| m.id == input.message_id))
            .map(|m| m.author_id.clone())
            .ok_or_else(|| "err.msg.not_found".to_string())?;
        if input.chat_type == "channel" && target != profile_id {
            require_chat_permission(ws, "channel", &input.chat_id, "manage_messages")?;
        } else if input.chat_type == "channel" {
            // Собственные сообщения можно удалять всегда.
        } else if input.chat_type != "dm" {
            return Err("err.chat.type".to_string());
        }
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let position = messages
            .iter()
            .position(|m| m.id == input.message_id)
            .ok_or_else(|| "err.msg.not_found".to_string())?;
        messages.remove(position);
        ws.pinned_messages_mut(&input.chat_type, &input.chat_id)?
            .retain(|id| id != &input.message_id);
        Ok(())
    })
}

#[tauri::command]
pub fn toggle_reaction(
    input: ReactionInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let emoji = clean_emoji(&input.emoji);
    if emoji.is_empty() {
        return Err("err.reaction.empty".to_string());
    }
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let message = messages
            .iter_mut()
            .find(|m| m.id == input.message_id)
            .ok_or_else(|| "err.msg.not_found".to_string())?;
        if let Some(index) = message.reactions.iter().position(|r| r.emoji == emoji) {
            if message.reactions[index].reacted_by_me {
                message.reactions[index].reacted_by_me = false;
                message.reactions[index].count =
                    message.reactions[index].count.saturating_sub(1);
                if message.reactions[index].count == 0 {
                    message.reactions.remove(index);
                }
            } else {
                message.reactions[index].reacted_by_me = true;
                message.reactions[index].count += 1;
            }
        } else {
            message.reactions.push(Reaction {
                emoji,
                count: 1,
                reacted_by_me: true,
            });
        }
        Ok(())
    })
}

#[tauri::command]
pub fn mark_read(input: ChatRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if ws.messages(&input.chat_type, &input.chat_id).is_none() {
            return Err("err.chat.not_found".to_string());
        }
        clear_unread(ws, &input.chat_type, &input.chat_id);
        Ok(())
    })
}

#[tauri::command]
pub fn toggle_pin_message(
    input: MessageRefInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let exists = ws
            .messages(&input.chat_type, &input.chat_id)
            .map(|list| list.iter().any(|m| m.id == input.message_id))
            .unwrap_or(false);
        if !exists {
            return Err("err.msg.not_found".to_string());
        }
        require_chat_permission(ws, &input.chat_type, &input.chat_id, "pin_messages")?;
        let pinned = ws.pinned_messages_mut(&input.chat_type, &input.chat_id)?;
        if let Some(index) = pinned.iter().position(|id| id == &input.message_id) {
            pinned.remove(index);
        } else {
            if pinned.len() >= MAX_PINNED_MESSAGES {
                return Err("err.pin.limit".to_string());
            }
            pinned.push(input.message_id.clone());
        }
        Ok(())
    })
}

#[tauri::command]
pub fn forward_message(
    input: ForwardInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let source = ws
            .messages(&input.source_chat_type, &input.source_chat_id)
            .and_then(|list| list.iter().find(|m| m.id == input.message_id))
            .cloned()
            .ok_or_else(|| "err.msg.not_found".to_string())?;
        if ws
            .messages(&input.target_chat_type, &input.target_chat_id)
            .is_none()
        {
            return Err("err.chat.not_found".to_string());
        }
        require_chat_permission(
            ws,
            &input.target_chat_type,
            &input.target_chat_id,
            "send_messages",
        )?;
        let source_label = if input.source_chat_type == "dm" {
            ws.contact(&input.source_chat_id)
                .map(|c| c.display_name.clone())
                .unwrap_or_default()
        } else {
            ws.find_channel(&input.source_chat_id)
                .map(|(server, channel)| format!("{} / #{}", server.name, channel.name))
                .unwrap_or_default()
        };
        let (author_role, author_role_color) = author_role_for(
            ws,
            &input.target_chat_type,
            &input.target_chat_id,
            &ws.profile.id,
        );
        let message = Message {
            id: new_id("msg"),
            author_id: ws.profile.id.clone(),
            author_name: ws.profile.display_name.clone(),
            author_color: ws.profile.avatar_color.clone(),
            author_emoji: ws.profile.avatar_emoji.clone(),
            author_role,
            author_role_color,
            content: source.content.clone(),
            created_at: now_ms(),
            edited_at: None,
            reactions: Vec::new(),
            reply_to: None,
            forwarded_from: Some(ForwardInfo {
                author_name: source.author_name.clone(),
                source_label,
                created_at: source.created_at,
            }),
            attachments: source.attachments.clone(),
        };
        clear_unread(ws, &input.target_chat_type, &input.target_chat_id);
        ws.messages_mut(&input.target_chat_type, &input.target_chat_id)?
            .push(message);
        Ok(())
    })
}

#[tauri::command]
pub fn toggle_chat_pin(input: ChatRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if input.chat_type == "dm" {
            let contact = ws
                .contact_mut(&input.chat_id)
                .ok_or_else(|| "err.chat.not_found".to_string())?;
            contact.pinned = !contact.pinned;
        } else {
            let channel = ws
                .find_channel_mut(&input.chat_id)
                .ok_or_else(|| "err.channel.not_found".to_string())?;
            channel.pinned = !channel.pinned;
        }
        Ok(())
    })
}

#[tauri::command]
pub fn toggle_chat_mute(input: ChatRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if input.chat_type == "dm" {
            let contact = ws
                .contact_mut(&input.chat_id)
                .ok_or_else(|| "err.chat.not_found".to_string())?;
            contact.muted = !contact.muted;
        } else {
            let channel = ws
                .find_channel_mut(&input.chat_id)
                .ok_or_else(|| "err.channel.not_found".to_string())?;
            channel.muted = !channel.muted;
        }
        Ok(())
    })
}

// ---------------------------------------------------------------------------
// Вложения: чтение и сохранение
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn attachment_data_url(
    input: SaveAttachmentInput,
    state: State<'_, AppState>,
) -> CmdResult<String> {
    let guard = lock(&state)?;
    let workspace = current_workspace(&guard)?;
    let attachment = workspace
        .find_attachment(&input.attachment_id)
        .ok_or_else(|| "err.attachment.missing".to_string())?;
    let path = guard.media_dir.join(&attachment.id);
    let bytes = fs::read(&path).map_err(|_| "err.attachment.missing".to_string())?;
    let encoded = STANDARD.encode(bytes);
    Ok(format!("data:{};base64,{}", attachment.mime, encoded))
}

#[tauri::command]
pub fn save_attachment(
    input: SaveAttachmentInput,
    app: AppHandle,
    state: State<'_, AppState>,
) -> CmdResult<String> {
    let guard = lock(&state)?;
    let workspace = current_workspace(&guard)?;
    let attachment = workspace
        .find_attachment(&input.attachment_id)
        .ok_or_else(|| "err.attachment.missing".to_string())?;
    let source = guard.media_dir.join(&attachment.id);
    if !source.exists() {
        return Err("err.attachment.missing".to_string());
    }
    let mut dir = app
        .path()
        .download_dir()
        .unwrap_or_else(|_| guard.data_dir.clone());
    fs::create_dir_all(&dir).map_err(|_| "err.attachment.write".to_string())?;
    let safe_name = sanitize_attachment_name(&attachment.name);
    let mut target = dir.join(&safe_name);
    if target.exists() {
        let (stem, ext) = match safe_name.rsplit_once('.') {
            Some((stem, ext)) if !stem.is_empty() => (stem.to_string(), Some(ext.to_string())),
            _ => (safe_name.clone(), None),
        };
        let mut index = 1;
        loop {
            let candidate_name = match &ext {
                Some(ext) => format!("{stem} ({index}).{ext}"),
                None => format!("{stem} ({index})"),
            };
            target = dir.join(&candidate_name);
            if !target.exists() {
                break;
            }
            index += 1;
        }
    }
    fs::copy(&source, &target).map_err(|_| "err.attachment.write".to_string())?;
    let _ = &mut dir;
    Ok(target.to_string_lossy().to_string())
}

// ---------------------------------------------------------------------------
// Сообщества, каналы, роли и приглашения
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn create_server(
    input: CreateServerInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let name = input.name.trim().to_string();
    let name_len = name.chars().count();
    if !(2..=36).contains(&name_len) {
        return Err("err.server.name".to_string());
    }
    let icon_emoji = {
        let cleaned = clean_emoji(&input.icon_emoji);
        if cleaned.is_empty() {
            "💬".to_string()
        } else {
            cleaned
        }
    };
    let color = normalize_color(&input.color);
    let description = {
        let cleaned = clean_text(&input.description, 160);
        if cleaned.is_empty() {
            "Новое сообщество в Rustcord.".to_string()
        } else {
            cleaned
        }
    };

    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let server = build_new_server(
            &name,
            &icon_emoji,
            &color,
            &description,
            &ws.profile,
            now_ms(),
        );
        ws.servers.push(server);
        Ok(())
    })
}

#[tauri::command]
pub fn join_server(input: InviteInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let code = normalize_invite(&input.invite);
    if code.is_empty() {
        return Err("err.invite.code_required".to_string());
    }
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if ws.servers.iter().any(|s| {
            s.invite_code.eq_ignore_ascii_case(&code)
                || s.invites.iter().any(|i| i.code.eq_ignore_ascii_case(&code))
        }) {
            return Err("err.invite.already_member".to_string());
        }
        let server = seed_invite_server(&code, &ws.profile, now_ms())
            .ok_or_else(|| "err.invite.not_found".to_string())?;
        ws.servers.push(server);
        Ok(())
    })
}

#[tauri::command]
pub fn delete_server(input: IdInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let position = ws
            .servers
            .iter()
            .position(|s| s.id == input.id)
            .ok_or_else(|| "err.server.not_found".to_string())?;
        if ws.servers[position].owner_id != ws.profile.id {
            return Err("err.permission".to_string());
        }
        ws.servers.remove(position);
        Ok(())
    })
}

#[tauri::command]
pub fn update_server(
    input: UpdateServerInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let name = input.name.trim().to_string();
    let name_len = name.chars().count();
    if !(2..=36).contains(&name_len) {
        return Err("err.server.name".to_string());
    }
    let icon_emoji = clean_emoji(&input.icon_emoji);
    let color = normalize_color(&input.color);
    let description = clean_text(&input.description, 160);
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let can = ws
            .server(&input.server_id)
            .map(|s| member_has_permission(s, &profile_id, "manage_server"))
            .unwrap_or(false);
        if ws.server(&input.server_id).is_none() {
            return Err("err.server.not_found".to_string());
        }
        if !can {
            return Err("err.permission".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        server.name = name;
        server.icon_emoji = icon_emoji;
        server.color = color;
        server.description = description;
        Ok(())
    })
}

#[tauri::command]
pub fn create_channel(
    input: CreateChannelInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let name = sanitize_channel_name(&input.name)?;
    let topic = clean_text(&input.topic, 160);
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_channels") {
            return Err("err.permission".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        if server
            .channels
            .iter()
            .any(|c| c.name.eq_ignore_ascii_case(&name))
        {
            return Err("err.channel.duplicate".to_string());
        }
        server.channels.push(Channel {
            id: new_id("ch"),
            name,
            topic,
            kind: "text".to_string(),
            created_at: now_ms(),
            messages: Vec::new(),
            unread: 0,
            pinned: false,
            muted: false,
            pinned_message_ids: Vec::new(),
        });
        Ok(())
    })
}

#[tauri::command]
pub fn update_channel(
    input: UpdateChannelInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let name = sanitize_channel_name(&input.name)?;
    let topic = clean_text(&input.topic, 160);
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_channels") {
            return Err("err.permission".to_string());
        }
        let Some(position) = snapshot
            .channels
            .iter()
            .position(|c| c.id == input.channel_id)
        else {
            return Err("err.channel.not_found".to_string());
        };
        if snapshot.channels.iter().enumerate().any(|(index, channel)| {
            index != position && channel.name.eq_ignore_ascii_case(&name)
        }) {
            return Err("err.channel.duplicate".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        let channel = &mut server.channels[position];
        channel.name = name;
        channel.topic = topic;
        Ok(())
    })
}

#[tauri::command]
pub fn delete_channel(
    input: ChannelRefInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_channels") {
            return Err("err.permission".to_string());
        }
        if snapshot.channels.len() <= 1 {
            return Err("err.channel.last".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        let position = server
            .channels
            .iter()
            .position(|c| c.id == input.channel_id)
            .ok_or_else(|| "err.channel.not_found".to_string())?;
        server.channels.remove(position);
        Ok(())
    })
}

#[tauri::command]
pub fn create_invite(
    input: CreateInviteInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    if input.max_uses > 100 || input.expires_in_days > 365 {
        return Err("err.invite.limits".to_string());
    }
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_invites") {
            return Err("err.permission".to_string());
        }
        let now = now_ms();
        let server = ws.server_mut(&input.server_id).unwrap();
        let code = loop {
            let candidate = Uuid::new_v4().simple().to_string()[..8].to_string();
            if !server.invites.iter().any(|i| i.code == candidate) {
                break candidate;
            }
        };
        let expires_at = if input.expires_in_days > 0 {
            Some(now + i64::from(input.expires_in_days) * 86_400_000)
        } else {
            None
        };
        server.invites.push(Invite {
            code,
            created_at: now,
            expires_at,
            max_uses: input.max_uses,
            uses: 0,
            revoked: false,
            created_by: profile_id,
        });
        Ok(())
    })
}

#[tauri::command]
pub fn revoke_invite(input: InviteRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_invites") {
            return Err("err.permission".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        let invite = server
            .invite_mut(&input.code)
            .ok_or_else(|| "err.invite.not_found".to_string())?;
        invite.revoked = true;
        Ok(())
    })
}

#[tauri::command]
pub fn save_role(input: RoleInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let name = input.name.trim().to_string();
    let name_len = name.chars().count();
    if !(1..=32).contains(&name_len) {
        return Err("err.role.name".to_string());
    }
    let color = normalize_color(&input.color);
    let permissions = sanitize_permissions(input.permissions);
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_roles") {
            return Err("err.permission".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        let now = now_ms();
        let saved_id = if let Some(role_id) = input.role_id.as_deref() {
            let duplicate = server
                .roles
                .iter()
                .any(|r| r.id != role_id && r.name.eq_ignore_ascii_case(&name));
            if duplicate {
                return Err("err.role.duplicate".to_string());
            }
            let role = server
                .role_mut(role_id)
                .ok_or_else(|| "err.role.not_found".to_string())?;
            role.name = name.clone();
            role.color = color.clone();
            role.permissions = permissions;
            role_id.to_string()
        } else {
            if server.roles.len() >= 20 {
                return Err("err.role.limit".to_string());
            }
            if server
                .roles
                .iter()
                .any(|r| r.name.eq_ignore_ascii_case(&name))
            {
                return Err("err.role.duplicate".to_string());
            }
            let role = ServerRole {
                id: new_id("role"),
                name: name.clone(),
                color: color.clone(),
                permissions,
                created_at: now,
            };
            let id = role.id.clone();
            server.roles.push(role);
            id
        };
        let affected: Vec<String> = server
            .members
            .iter()
            .filter(|m| m.custom_role_id.as_deref() == Some(saved_id.as_str()))
            .map(|m| m.id.clone())
            .collect();
        for member_id in affected {
            update_member_messages_role(server, &member_id, Some(&name), Some(&color));
        }
        Ok(())
    })
}

#[tauri::command]
pub fn delete_role(input: DeleteRoleInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_roles") {
            return Err("err.permission".to_string());
        }
        let server = ws.server_mut(&input.server_id).unwrap();
        let position = server
            .roles
            .iter()
            .position(|r| r.id == input.role_id)
            .ok_or_else(|| "err.role.not_found".to_string())?;
        server.roles.remove(position);
        let affected: Vec<(String, Option<String>)> = server
            .members
            .iter()
            .filter(|m| m.custom_role_id.as_deref() == Some(input.role_id.as_str()))
            .map(|m| (m.id.clone(), builtin_role_name(m)))
            .collect();
        for (member_id, builtin) in affected {
            if let Some(member) = server.member_mut(&member_id) {
                member.custom_role_id = None;
            }
            update_member_messages_role(server, &member_id, builtin.as_deref(), None);
        }
        Ok(())
    })
}

#[tauri::command]
pub fn set_member_role(
    input: SetMemberRoleInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let profile_id = ws.profile.id.clone();
        let Some(snapshot) = ws.server(&input.server_id) else {
            return Err("err.server.not_found".to_string());
        };
        if !member_has_permission(snapshot, &profile_id, "manage_roles") {
            return Err("err.permission".to_string());
        }
        let Some(target) = snapshot.member(&input.member_id) else {
            return Err("err.member.not_found".to_string());
        };
        if target.id == snapshot.owner_id || target.role == "owner" {
            return Err("err.member.owner".to_string());
        }
        let builtin = builtin_role_name(target);
        let server = ws.server_mut(&input.server_id).unwrap();
        let (role_name, role_color) = if let Some(role_id) = input.role_id.as_deref() {
            let role = server
                .role(role_id)
                .ok_or_else(|| "err.role.not_found".to_string())?;
            (Some(role.name.clone()), Some(role.color.clone()))
        } else {
            (builtin, None)
        };
        if let Some(member) = server.member_mut(&input.member_id) {
            member.custom_role_id = input.role_id.clone();
        }
        update_member_messages_role(
            server,
            &input.member_id,
            role_name.as_deref(),
            role_color.as_deref(),
        );
        Ok(())
    })
}

// ---------------------------------------------------------------------------
// Резервные копии
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn list_backups(state: State<'_, AppState>) -> CmdResult<Vec<BackupInfo>> {
    let guard = lock(&state)?;
    Ok(guard.list_backups())
}

#[tauri::command]
pub fn create_backup(state: State<'_, AppState>) -> CmdResult<BackupInfo> {
    let guard = lock(&state)?;
    guard.backup_current()
}

#[tauri::command]
pub fn restore_backup(
    input: BackupRestoreInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    guard.restore_backup(&input.filename)
}

#[tauri::command]
pub fn delete_backup(filename: String, state: State<'_, AppState>) -> CmdResult<()> {
    let guard = lock(&state)?;
    guard.delete_backup(&filename)
}

// ---------------------------------------------------------------------------
// Системные интеграции: уведомления, трей, ссылки
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn send_notification(
    title: String,
    body: String,
    app: AppHandle,
) -> CmdResult<bool> {
    use tauri_plugin_notification::NotificationExt;
    app.notification()
        .builder()
        .title(title.chars().take(120).collect::<String>())
        .body(body.chars().take(300).collect::<String>())
        .show()
        .map_err(|e| format!("notification.failed|{e}"))?;
    Ok(true)
}

#[tauri::command]
pub fn update_tray(input: UpdateTrayInput, app: AppHandle) -> CmdResult<()> {
    use tauri::menu::{Menu, MenuItem};
    let Some(tray) = app.tray_by_id("main-tray") else {
        return Ok(());
    };
    let english = input.language == "en";
    let show_label = if english { "Open Rustcord" } else { "Открыть Rustcord" };
    let quit_label = if english { "Quit" } else { "Выход" };
    let show_item = MenuItem::with_id(&app, "show", show_label, true, None::<&str>)
        .map_err(|e| format!("tray.menu|{e}"))?;
    let quit_item = MenuItem::with_id(&app, "quit", quit_label, true, None::<&str>)
        .map_err(|e| format!("tray.menu|{e}"))?;
    let menu = Menu::with_items(&app, &[&show_item, &quit_item])
        .map_err(|e| format!("tray.menu|{e}"))?;
    tray.set_menu(Some(menu))
        .map_err(|e| format!("tray.menu|{e}"))?;
    let tooltip = if input.unread > 0 {
        if english {
            format!("Rustcord — {} unread", input.unread)
        } else {
            format!("Rustcord — {} непрочитанных", input.unread)
        }
    } else {
        "Rustcord".to_string()
    };
    tray.set_tooltip(Some(&tooltip))
        .map_err(|e| format!("tray.tooltip|{e}"))?;
    Ok(())
}

#[tauri::command]
pub fn open_url(url: String) -> CmdResult<()> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://") || trimmed.starts_with("http://")) {
        return Err("err.url.invalid".to_string());
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .creation_flags(0x0800_0000)
            .spawn()
            .map_err(|e| format!("err.url.open|{e}"))?;
        return Ok(());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("err.url.open|{e}"))?;
        return Ok(());
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("err.url.open|{e}"))?;
        Ok(())
    }
}

// ---------------------------------------------------------------------------
// Панель разработчика
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn dev_info(state: State<'_, AppState>) -> CmdResult<DevInfo> {
    let guard = lock(&state)?;
    let data = &guard.data;
    let current = data.current_account();
    let current_workspace = current.map(|a| &a.workspace);

    let accounts = data
        .accounts
        .iter()
        .map(|a| DevAccount {
            id: a.id.clone(),
            username: a.username.clone(),
            display_name: a.display_name.clone(),
            created_at: a.created_at,
            is_current: data.session_user_id.as_deref() == Some(a.id.as_str()),
            contacts_count: a.workspace.contacts.len(),
            servers_count: a.workspace.servers.len(),
            messages_count: a.workspace.message_count(),
        })
        .collect();

    let (contacts_count, servers_count, channels_count, messages_count) = match current_workspace
    {
        Some(ws) => (
            ws.contacts.len(),
            ws.servers.len(),
            ws.servers.iter().map(|s| s.channels.len()).sum(),
            ws.message_count(),
        ),
        None => (0, 0, 0, 0),
    };

    let storage_bytes = fs::metadata(&guard.path).map(|m| m.len()).unwrap_or(0);

    Ok(DevInfo {
        app_version: APP_VERSION.to_string(),
        backend: "Rust · Tauri 2".to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        data_path: guard.data_path(),
        storage_bytes,
        accounts,
        contacts_count,
        servers_count,
        channels_count,
        messages_count,
        store_version: guard.data.version,
        media_count: guard.media_count(),
        backups_count: guard.list_backups().len(),
    })
}

#[tauri::command]
pub fn dev_send_as(input: DevSendInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content, false)?;
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let now = now_ms();
        if input.chat_type == "dm" {
            let contact = ws
                .contact(&input.chat_id)
                .cloned()
                .ok_or_else(|| "err.chat.not_found".to_string())?;

            let (author_id, author_name, author_color, author_emoji, author_role, incoming) =
                if input.author_id == ws.profile.id {
                    (
                        ws.profile.id.clone(),
                        ws.profile.display_name.clone(),
                        ws.profile.avatar_color.clone(),
                        ws.profile.avatar_emoji.clone(),
                        None,
                        false,
                    )
                } else if input.author_id == contact.id {
                    (
                        contact.id.clone(),
                        contact.display_name.clone(),
                        contact.avatar_color.clone(),
                        contact.avatar_emoji.clone(),
                        contact.role_label.clone(),
                        true,
                    )
                } else {
                    return Err("err.author.not_found".to_string());
                };

            let message = Message {
                id: new_id("msg"),
                author_id,
                author_name,
                author_color,
                author_emoji,
                author_role,
                author_role_color: None,
                content,
                created_at: now,
                edited_at: None,
                reactions: Vec::new(),
                reply_to: None,
                forwarded_from: None,
                attachments: Vec::new(),
            };
            let target = ws
                .contact_mut(&input.chat_id)
                .ok_or_else(|| "err.chat.not_found".to_string())?;
            target.messages.push(message);
            if incoming {
                target.unread = target.unread.saturating_add(1);
            }
        } else if input.chat_type == "channel" {
            if ws.find_channel(&input.chat_id).is_none() {
                return Err("err.channel.not_found".to_string());
            }
            let (author_id, author_name, author_color, author_emoji, author_role, author_role_color, incoming) = {
                let (server, _) = ws.find_channel(&input.chat_id).unwrap();
                if input.author_id == ws.profile.id {
                    let (role, color) =
                        author_role_for(ws, "channel", &input.chat_id, &ws.profile.id);
                    (
                        ws.profile.id.clone(),
                        ws.profile.display_name.clone(),
                        ws.profile.avatar_color.clone(),
                        ws.profile.avatar_emoji.clone(),
                        role,
                        color,
                        false,
                    )
                } else {
                    let member = server
                        .member(&input.author_id)
                        .ok_or_else(|| "err.author.not_found".to_string())?;
                    let (role, color) = if let Some(custom) = member
                        .custom_role_id
                        .as_deref()
                        .and_then(|role_id| server.role(role_id))
                    {
                        (Some(custom.name.clone()), Some(custom.color.clone()))
                    } else {
                        (builtin_role_name(member), None)
                    };
                    (
                        member.id.clone(),
                        member.display_name.clone(),
                        member.avatar_color.clone(),
                        member.avatar_emoji.clone(),
                        role,
                        color,
                        true,
                    )
                }
            };

            let message = Message {
                id: new_id("msg"),
                author_id,
                author_name,
                author_color,
                author_emoji,
                author_role,
                author_role_color,
                content,
                created_at: now,
                edited_at: None,
                reactions: Vec::new(),
                reply_to: None,
                forwarded_from: None,
                attachments: Vec::new(),
            };
            ws.messages_mut("channel", &input.chat_id)?.push(message);
            if incoming {
                if let Some(channel) = ws.find_channel_mut(&input.chat_id) {
                    channel.unread = channel.unread.saturating_add(1);
                }
            }
        } else {
            return Err("err.chat.type".to_string());
        }
        Ok(())
    })
}

#[tauri::command]
pub fn dev_clear_chat(input: ChatRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        ws.messages_mut(&input.chat_type, &input.chat_id)?.clear();
        ws.pinned_messages_mut(&input.chat_type, &input.chat_id)?
            .clear();
        clear_unread(ws, &input.chat_type, &input.chat_id);
        Ok(())
    })
}

#[tauri::command]
pub fn dev_reset_workspace(state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    let _ = guard.backup_current();
    mutate_workspace(&mut guard, |ws| {
        let profile = ws.profile.clone();
        let settings = ws.settings.clone();
        let mut fresh = starter_workspace(profile);
        fresh.settings = settings;
        *ws = fresh;
        Ok(())
    })
}

#[tauri::command]
pub fn dev_export_json(state: State<'_, AppState>) -> CmdResult<String> {
    let guard = lock(&state)?;
    let account = guard
        .data
        .current_account()
        .ok_or_else(|| "err.auth.required".to_string())?;
    serde_json::to_string_pretty(&account.workspace)
        .map_err(|e| format!("err.export.serialize|{e}"))
}

#[tauri::command]
pub fn dev_import_json(input: ImportInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut imported: Workspace = serde_json::from_str(&input.json)
        .map_err(|e| format!("err.import.parse|{e}"))?;
    normalize_workspace(&mut imported);

    let username = normalize_username(&imported.profile.username);
    validate_username(&username)?;
    let display_name = imported.profile.display_name.trim().to_string();
    validate_display_name(&display_name)?;
    let email = imported.profile.email.trim().to_string();
    validate_email(&email)?;
    let status = normalize_status(&imported.profile.status, false);
    let color = normalize_color(&imported.profile.avatar_color);
    let emoji = clean_emoji(&imported.profile.avatar_emoji);

    let mut guard = lock(&state)?;
    let uid = guard
        .data
        .session_user_id
        .clone()
        .ok_or_else(|| "err.auth.required".to_string())?;
    if guard
        .data
        .accounts
        .iter()
        .any(|a| a.id != uid && a.username.eq_ignore_ascii_case(&username))
    {
        return Err("err.import.username_taken".to_string());
    }

    let _ = guard.backup_current();
    imported.profile.id = uid.clone();
    imported.profile.username = username.clone();
    imported.profile.display_name = display_name.clone();
    imported.profile.email = email.clone();
    imported.profile.status = status;
    imported.profile.avatar_color = color;
    imported.profile.avatar_emoji = emoji;
    imported.settings = sanitize_settings(imported.settings);

    let workspace = {
        let account = guard.data.account_mut(&uid)?;
        account.username = username;
        account.display_name = display_name;
        account.email = email;
        account.workspace = imported;
        account.workspace.clone()
    };
    guard.save()?;
    Ok(workspace)
}

#[tauri::command]
pub fn dev_delete_account(input: IdInput, state: State<'_, AppState>) -> CmdResult<()> {
    let mut guard = lock(&state)?;
    if guard.data.session_user_id.as_deref() == Some(input.id.as_str()) {
        return Err("err.account.delete_current".to_string());
    }
    let position = guard
        .data
        .accounts
        .iter()
        .position(|a| a.id == input.id)
        .ok_or_else(|| "err.account.not_found".to_string())?;
    guard.data.accounts.remove(position);
    guard.save()?;
    Ok(())
}

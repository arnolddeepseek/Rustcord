use crate::models::*;
use crate::seed::{build_new_server, new_id, now_ms, seed_invite_server, starter_workspace};
use crate::store::{
    ensure_demo_account, hash_password, new_salt, normalize_color, normalize_generated_username,
    normalize_invite, normalize_status, normalize_username, profile_for_new_account,
    sanitize_channel_name, validate_display_name, validate_email, validate_password,
    validate_username, StoreState,
};
use crate::AppState;
use std::fs;
use std::sync::MutexGuard;
use tauri::State;

type CmdResult<T> = Result<T, String>;

fn lock<'a>(state: &'a State<'_, AppState>) -> CmdResult<MutexGuard<'a, StoreState>> {
    state
        .store
        .lock()
        .map_err(|_| "Внутренняя ошибка хранилища".to_string())
}

fn mutate_workspace(
    guard: &mut StoreState,
    f: impl FnOnce(&mut Workspace) -> CmdResult<()>,
) -> CmdResult<Workspace> {
    let uid = guard
        .data
        .session_user_id
        .clone()
        .ok_or_else(|| "Требуется вход в аккаунт".to_string())?;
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

fn validate_message_content(raw: &str) -> CmdResult<String> {
    let content = raw.trim().to_string();
    if content.is_empty() {
        return Err("Сообщение не может быть пустым".to_string());
    }
    if content.chars().count() > 4000 {
        return Err("Сообщение слишком длинное (максимум 4000 символов)".to_string());
    }
    Ok(content)
}

fn role_label(role: &str) -> Option<&'static str> {
    match role {
        "owner" => Some("Основатель"),
        "admin" => Some("Администратор"),
        "bot" => Some("Бот"),
        _ => None,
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
    }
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
        return Err("Это имя пользователя уже занято".to_string());
    }

    let now = now_ms();
    let profile = profile_for_new_account(&display_name, &username, &email, now);
    let user_id = profile.id.clone();
    let workspace = starter_workspace(profile);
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
        return Err("Введите имя пользователя или e-mail".to_string());
    }
    if input.password.is_empty() {
        return Err("Введите пароль".to_string());
    }

    let mut guard = lock(&state)?;
    let account = guard
        .data
        .find_account_by_login(&identifier)
        .ok_or_else(|| "Неверное имя пользователя или пароль".to_string())?;
    let candidate = hash_password(&input.password, &account.salt);
    if candidate != account.password_hash {
        return Err("Неверное имя пользователя или пароль".to_string());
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
            .ok_or_else(|| "Демо-аккаунт недоступен".to_string())?;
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
        .ok_or_else(|| "Требуется вход в аккаунт".to_string())?;
    if guard
        .data
        .accounts
        .iter()
        .any(|a| a.id != uid && a.username.eq_ignore_ascii_case(&username))
    {
        return Err("Это имя пользователя уже занято".to_string());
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
        return Err("Новый пароль должен отличаться от текущего".to_string());
    }
    let mut guard = lock(&state)?;
    let account = guard.data.current_account_mut()?;
    let current_hash = hash_password(&input.current_password, &account.salt);
    if current_hash != account.password_hash {
        return Err("Текущий пароль указан неверно".to_string());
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
            return Err("Это имя пользователя занято вашим профилем".to_string());
        }
        if ws
            .contacts
            .iter()
            .any(|c| c.username.eq_ignore_ascii_case(&username))
        {
            return Err("Контакт с таким именем пользователя уже существует".to_string());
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
            .ok_or_else(|| "Контакт не найден".to_string())?;
        ws.contacts.remove(position);
        Ok(())
    })
}

#[tauri::command]
pub fn send_message(
    input: SendMessageInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content)?;
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if ws.messages(&input.chat_type, &input.chat_id).is_none() {
            return Err("Чат не найден".to_string());
        }
        let author_role = if input.chat_type == "dm" {
            None
        } else {
            ws.find_channel(&input.chat_id)
                .and_then(|(server, _)| {
                    server.members.iter().find(|m| m.id == ws.profile.id)
                })
                .and_then(|m| role_label(&m.role).map(|r| r.to_string()))
        };
        let message = Message {
            id: new_id("msg"),
            author_id: ws.profile.id.clone(),
            author_name: ws.profile.display_name.clone(),
            author_color: ws.profile.avatar_color.clone(),
            author_emoji: ws.profile.avatar_emoji.clone(),
            author_role,
            content,
            created_at: now_ms(),
            edited_at: None,
            reactions: Vec::new(),
        };
        clear_unread(ws, &input.chat_type, &input.chat_id);
        ws.messages_mut(&input.chat_type, &input.chat_id)?
            .push(message);
        Ok(())
    })
}

#[tauri::command]
pub fn edit_message(
    input: EditMessageInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content)?;
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let message = messages
            .iter_mut()
            .find(|m| m.id == input.message_id)
            .ok_or_else(|| "Сообщение не найдено".to_string())?;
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
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let position = messages
            .iter()
            .position(|m| m.id == input.message_id)
            .ok_or_else(|| "Сообщение не найдено".to_string())?;
        messages.remove(position);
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
        return Err("Не выбрана реакция".to_string());
    }
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        let message = messages
            .iter_mut()
            .find(|m| m.id == input.message_id)
            .ok_or_else(|| "Сообщение не найдено".to_string())?;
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
            return Err("Чат не найден".to_string());
        }
        clear_unread(ws, &input.chat_type, &input.chat_id);
        Ok(())
    })
}

// ---------------------------------------------------------------------------
// Сообщества и каналы
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn create_server(
    input: CreateServerInput,
    state: State<'_, AppState>,
) -> CmdResult<Workspace> {
    let name = input.name.trim().to_string();
    let name_len = name.chars().count();
    if !(2..=36).contains(&name_len) {
        return Err("Название сообщества должно содержать от 2 до 36 символов".to_string());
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
        return Err("Введите код приглашения".to_string());
    }
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        if ws
            .servers
            .iter()
            .any(|s| s.invite_code.eq_ignore_ascii_case(&code))
        {
            return Err("Вы уже состоите в этом сообществе".to_string());
        }
        let server = seed_invite_server(&code, &ws.profile, now_ms()).ok_or_else(|| {
            "Приглашение не найдено. Доступные коды: rust, design, rustcord".to_string()
        })?;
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
            .ok_or_else(|| "Сообщество не найдено".to_string())?;
        ws.servers.remove(position);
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
        let server = ws
            .server_mut(&input.server_id)
            .ok_or_else(|| "Сообщество не найдено".to_string())?;
        if server
            .channels
            .iter()
            .any(|c| c.name.eq_ignore_ascii_case(&name))
        {
            return Err("Канал с таким названием уже существует".to_string());
        }
        server.channels.push(Channel {
            id: new_id("ch"),
            name,
            topic,
            kind: "text".to_string(),
            created_at: now_ms(),
            messages: Vec::new(),
            unread: 0,
        });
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
        let server = ws
            .server_mut(&input.server_id)
            .ok_or_else(|| "Сообщество не найдено".to_string())?;
        if server.channels.len() <= 1 {
            return Err("Нельзя удалить единственный канал сообщества".to_string());
        }
        let position = server
            .channels
            .iter()
            .position(|c| c.id == input.channel_id)
            .ok_or_else(|| "Канал не найден".to_string())?;
        server.channels.remove(position);
        Ok(())
    })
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
    })
}

#[tauri::command]
pub fn dev_send_as(input: DevSendInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let content = validate_message_content(&input.content)?;
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let now = now_ms();
        if input.chat_type == "dm" {
            let contact = ws
                .contact(&input.chat_id)
                .cloned()
                .ok_or_else(|| "Диалог не найден".to_string())?;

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
                    return Err("Автор не найден в этом диалоге".to_string());
                };

            let message = Message {
                id: new_id("msg"),
                author_id,
                author_name,
                author_color,
                author_emoji,
                author_role,
                content,
                created_at: now,
                edited_at: None,
                reactions: Vec::new(),
            };
            let target = ws
                .contact_mut(&input.chat_id)
                .ok_or_else(|| "Диалог не найден".to_string())?;
            target.messages.push(message);
            if incoming {
                target.unread = target.unread.saturating_add(1);
            }
        } else if input.chat_type == "channel" {
            let (author_id, author_name, author_color, author_emoji, author_role, incoming) = {
                let (server, _) = ws
                    .find_channel(&input.chat_id)
                    .ok_or_else(|| "Канал не найден".to_string())?;
                if input.author_id == ws.profile.id {
                    let role = server
                        .members
                        .iter()
                        .find(|m| m.id == ws.profile.id)
                        .and_then(|m| role_label(&m.role))
                        .map(|r| r.to_string());
                    (
                        ws.profile.id.clone(),
                        ws.profile.display_name.clone(),
                        ws.profile.avatar_color.clone(),
                        ws.profile.avatar_emoji.clone(),
                        role,
                        false,
                    )
                } else {
                    let member = server
                        .members
                        .iter()
                        .find(|m| m.id == input.author_id)
                        .ok_or_else(|| "Автор не найден среди участников сообщества".to_string())?;
                    (
                        member.id.clone(),
                        member.display_name.clone(),
                        member.avatar_color.clone(),
                        member.avatar_emoji.clone(),
                        role_label(&member.role).map(|r| r.to_string()),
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
                content,
                created_at: now,
                edited_at: None,
                reactions: Vec::new(),
            };
            ws.messages_mut("channel", &input.chat_id)?.push(message);
            if incoming {
                for server in &mut ws.servers {
                    for channel in &mut server.channels {
                        if channel.id == input.chat_id {
                            channel.unread = channel.unread.saturating_add(1);
                        }
                    }
                }
            }
        } else {
            return Err("Неизвестный тип чата".to_string());
        }
        Ok(())
    })
}

#[tauri::command]
pub fn dev_clear_chat(input: ChatRefInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
    mutate_workspace(&mut guard, |ws| {
        let messages = ws.messages_mut(&input.chat_type, &input.chat_id)?;
        messages.clear();
        clear_unread(ws, &input.chat_type, &input.chat_id);
        Ok(())
    })
}

#[tauri::command]
pub fn dev_reset_workspace(state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut guard = lock(&state)?;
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
        .ok_or_else(|| "Требуется вход в аккаунт".to_string())?;
    serde_json::to_string_pretty(&account.workspace)
        .map_err(|e| format!("Не удалось сериализовать данные: {e}"))
}

#[tauri::command]
pub fn dev_import_json(input: ImportInput, state: State<'_, AppState>) -> CmdResult<Workspace> {
    let mut imported: Workspace = serde_json::from_str(&input.json)
        .map_err(|e| format!("Некорректный JSON рабочего пространства: {e}"))?;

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
        .ok_or_else(|| "Требуется вход в аккаунт".to_string())?;
    if guard
        .data
        .accounts
        .iter()
        .any(|a| a.id != uid && a.username.eq_ignore_ascii_case(&username))
    {
        return Err("В импортируемых данных занято имя пользователя".to_string());
    }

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
        return Err("Нельзя удалить аккаунт, в котором выполнен вход".to_string());
    }
    let position = guard
        .data
        .accounts
        .iter()
        .position(|a| a.id == input.id)
        .ok_or_else(|| "Аккаунт не найден".to_string())?;
    guard.data.accounts.remove(position);
    guard.save()?;
    Ok(())
}

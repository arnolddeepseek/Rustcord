use serde::{Deserialize, Serialize};

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
pub const STORE_VERSION: u32 = 2;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Store {
    #[serde(default = "default_store_version")]
    pub version: u32,
    #[serde(default)]
    pub session_user_id: Option<String>,
    #[serde(default)]
    pub accounts: Vec<Account>,
}

fn default_store_version() -> u32 {
    STORE_VERSION
}

impl Default for Store {
    fn default() -> Self {
        Self {
            version: STORE_VERSION,
            session_user_id: None,
            accounts: Vec::new(),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub username: String,
    pub display_name: String,
    #[serde(default)]
    pub email: String,
    pub password_hash: String,
    pub salt: String,
    pub created_at: i64,
    pub workspace: Workspace,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    pub profile: Profile,
    #[serde(default)]
    pub settings: UserSettings,
    #[serde(default)]
    pub contacts: Vec<Contact>,
    #[serde(default)]
    pub servers: Vec<Server>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub username: String,
    pub display_name: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub bio: String,
    #[serde(default)]
    pub custom_status: String,
    #[serde(default = "default_online")]
    pub status: String,
    #[serde(default = "default_color")]
    pub avatar_color: String,
    #[serde(default)]
    pub avatar_emoji: String,
    pub created_at: i64,
}

fn default_online() -> String {
    "online".to_string()
}

fn default_color() -> String {
    "#f97316".to_string()
}

fn default_language() -> String {
    "system".to_string()
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(default, rename_all = "camelCase")]
pub struct UserSettings {
    pub theme_accent: String,
    pub density: String,
    pub font_scale: String,
    pub reduce_motion: bool,
    pub show_member_list: bool,
    pub message_sounds: bool,
    pub desktop_notifications: bool,
    pub mention_only: bool,
    pub language: String,
    pub auto_check_updates: bool,
}

impl Default for UserSettings {
    fn default() -> Self {
        Self {
            theme_accent: "rust".to_string(),
            density: "cozy".to_string(),
            font_scale: "md".to_string(),
            reduce_motion: false,
            show_member_list: true,
            message_sounds: true,
            desktop_notifications: true,
            mention_only: false,
            language: default_language(),
            auto_check_updates: false,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Contact {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub avatar_color: String,
    #[serde(default)]
    pub avatar_emoji: String,
    #[serde(default = "default_offline")]
    pub status: String,
    #[serde(default)]
    pub custom_status: String,
    #[serde(default)]
    pub bio: String,
    #[serde(default)]
    pub role_label: Option<String>,
    pub created_at: i64,
    #[serde(default)]
    pub messages: Vec<Message>,
    #[serde(default)]
    pub unread: u32,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub pinned_message_ids: Vec<String>,
}

fn default_offline() -> String {
    "offline".to_string()
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Server {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub icon_emoji: String,
    #[serde(default = "default_color")]
    pub color: String,
    #[serde(default)]
    pub description: String,
    pub owner_id: String,
    #[serde(default)]
    pub invite_code: String,
    pub created_at: i64,
    #[serde(default)]
    pub channels: Vec<Channel>,
    #[serde(default)]
    pub members: Vec<Member>,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub roles: Vec<ServerRole>,
    #[serde(default)]
    pub invites: Vec<Invite>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ServerRole {
    pub id: String,
    pub name: String,
    #[serde(default = "default_color")]
    pub color: String,
    #[serde(default)]
    pub permissions: Vec<String>,
    pub created_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Invite {
    pub code: String,
    pub created_at: i64,
    #[serde(default)]
    pub expires_at: Option<i64>,
    #[serde(default)]
    pub max_uses: u32,
    #[serde(default)]
    pub uses: u32,
    #[serde(default)]
    pub revoked: bool,
    #[serde(default)]
    pub created_by: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Channel {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub topic: String,
    #[serde(default = "default_text_kind")]
    pub kind: String,
    pub created_at: i64,
    #[serde(default)]
    pub messages: Vec<Message>,
    #[serde(default)]
    pub unread: u32,
    #[serde(default)]
    pub pinned: bool,
    #[serde(default)]
    pub muted: bool,
    #[serde(default)]
    pub pinned_message_ids: Vec<String>,
}

fn default_text_kind() -> String {
    "text".to_string()
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Member {
    pub id: String,
    pub display_name: String,
    #[serde(default)]
    pub username: String,
    pub avatar_color: String,
    #[serde(default)]
    pub avatar_emoji: String,
    /// owner | admin | member | bot
    pub role: String,
    #[serde(default = "default_offline")]
    pub status: String,
    #[serde(default)]
    pub custom_status: String,
    #[serde(default)]
    pub custom_role_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: String,
    pub author_id: String,
    pub author_name: String,
    #[serde(default = "default_color")]
    pub author_color: String,
    #[serde(default)]
    pub author_emoji: String,
    /// Ключ встроенной роли (owner/admin/bot) или название пользовательской роли.
    #[serde(default)]
    pub author_role: Option<String>,
    #[serde(default)]
    pub author_role_color: Option<String>,
    pub content: String,
    pub created_at: i64,
    #[serde(default)]
    pub edited_at: Option<i64>,
    #[serde(default)]
    pub reactions: Vec<Reaction>,
    #[serde(default)]
    pub reply_to: Option<ReplyInfo>,
    #[serde(default)]
    pub forwarded_from: Option<ForwardInfo>,
    #[serde(default)]
    pub attachments: Vec<Attachment>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Reaction {
    pub emoji: String,
    pub count: u32,
    #[serde(default)]
    pub reacted_by_me: bool,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ReplyInfo {
    pub message_id: String,
    pub author_id: String,
    pub author_name: String,
    #[serde(default)]
    pub content: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ForwardInfo {
    #[serde(default)]
    pub author_name: String,
    #[serde(default)]
    pub source_label: String,
    #[serde(default)]
    pub created_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Attachment {
    /// Уникальное имя файла в каталоге media/ (без разделителей пути).
    pub id: String,
    pub name: String,
    #[serde(default = "default_mime")]
    pub mime: String,
    #[serde(default)]
    pub size: u64,
    /// image | file
    #[serde(default = "default_attachment_kind")]
    pub kind: String,
}

fn default_mime() -> String {
    "application/octet-stream".to_string()
}

fn default_attachment_kind() -> String {
    "file".to_string()
}

// ---------------------------------------------------------------------------
// Входные данные команд
// ---------------------------------------------------------------------------

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RegisterInput {
    pub username: String,
    pub display_name: String,
    pub password: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub language: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct LoginInput {
    pub identifier: String,
    pub password: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProfileInput {
    pub display_name: String,
    pub username: String,
    #[serde(default)]
    pub email: String,
    #[serde(default)]
    pub bio: String,
    #[serde(default)]
    pub custom_status: String,
    pub status: String,
    pub avatar_color: String,
    #[serde(default)]
    pub avatar_emoji: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ChangePasswordInput {
    pub current_password: String,
    pub new_password: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CreateContactInput {
    pub display_name: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub custom_status: String,
    #[serde(default)]
    pub avatar_color: String,
    #[serde(default)]
    pub avatar_emoji: String,
    #[serde(default)]
    pub bio: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AttachmentInput {
    pub name: String,
    #[serde(default)]
    pub mime: String,
    pub data_base64: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SendMessageInput {
    pub chat_type: String,
    pub chat_id: String,
    #[serde(default)]
    pub content: String,
    #[serde(default)]
    pub reply_to_id: Option<String>,
    #[serde(default)]
    pub attachments: Vec<AttachmentInput>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct EditMessageInput {
    pub chat_type: String,
    pub chat_id: String,
    pub message_id: String,
    pub content: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct MessageRefInput {
    pub chat_type: String,
    pub chat_id: String,
    pub message_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ForwardInput {
    pub source_chat_type: String,
    pub source_chat_id: String,
    pub message_id: String,
    pub target_chat_type: String,
    pub target_chat_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ReactionInput {
    pub chat_type: String,
    pub chat_id: String,
    pub message_id: String,
    pub emoji: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ChatRefInput {
    pub chat_type: String,
    pub chat_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CreateServerInput {
    pub name: String,
    #[serde(default)]
    pub icon_emoji: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateServerInput {
    pub server_id: String,
    pub name: String,
    #[serde(default)]
    pub icon_emoji: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub description: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CreateInviteInput {
    pub server_id: String,
    #[serde(default)]
    pub max_uses: u32,
    #[serde(default)]
    pub expires_in_days: u32,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct InviteRefInput {
    pub server_id: String,
    pub code: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct RoleInput {
    pub server_id: String,
    #[serde(default)]
    pub role_id: Option<String>,
    pub name: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub permissions: Vec<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DeleteRoleInput {
    pub server_id: String,
    pub role_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SetMemberRoleInput {
    pub server_id: String,
    pub member_id: String,
    #[serde(default)]
    pub role_id: Option<String>,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateChannelInput {
    pub server_id: String,
    pub channel_id: String,
    pub name: String,
    #[serde(default)]
    pub topic: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct InviteInput {
    pub invite: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct IdInput {
    pub id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CreateChannelInput {
    pub server_id: String,
    pub name: String,
    #[serde(default)]
    pub topic: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ChannelRefInput {
    pub server_id: String,
    pub channel_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DevSendInput {
    pub chat_type: String,
    pub chat_id: String,
    pub author_id: String,
    pub content: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ImportInput {
    pub json: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SaveAttachmentInput {
    pub attachment_id: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BackupRestoreInput {
    pub filename: String,
}

#[derive(Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct UpdateTrayInput {
    pub unread: u32,
    pub language: String,
}

// ---------------------------------------------------------------------------
// Ответы панели разработчика и служебных команд
// ---------------------------------------------------------------------------

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DevAccount {
    pub id: String,
    pub username: String,
    pub display_name: String,
    pub created_at: i64,
    pub is_current: bool,
    pub contacts_count: usize,
    pub servers_count: usize,
    pub messages_count: usize,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct DevInfo {
    pub app_version: String,
    pub backend: String,
    pub platform: String,
    pub arch: String,
    pub data_path: String,
    pub storage_bytes: u64,
    pub accounts: Vec<DevAccount>,
    pub contacts_count: usize,
    pub servers_count: usize,
    pub channels_count: usize,
    pub messages_count: usize,
    pub store_version: u32,
    pub media_count: usize,
    pub backups_count: usize,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct BackupInfo {
    pub filename: String,
    pub created_at: i64,
    pub size_bytes: u64,
    pub store_version: u32,
    pub accounts_count: usize,
}

// ---------------------------------------------------------------------------
// Помощники для работы с рабочим пространством
// ---------------------------------------------------------------------------

impl Contact {
    pub fn message_count(&self) -> usize {
        self.messages.len()
    }
}

impl Channel {
    pub fn message_count(&self) -> usize {
        self.messages.len()
    }
}

impl Server {
    pub fn role(&self, role_id: &str) -> Option<&ServerRole> {
        self.roles.iter().find(|r| r.id == role_id)
    }

    pub fn role_mut(&mut self, role_id: &str) -> Option<&mut ServerRole> {
        self.roles.iter_mut().find(|r| r.id == role_id)
    }

    pub fn invite(&self, code: &str) -> Option<&Invite> {
        self.invites.iter().find(|i| i.code.eq_ignore_ascii_case(code))
    }

    pub fn invite_mut(&mut self, code: &str) -> Option<&mut Invite> {
        self.invites
            .iter_mut()
            .find(|i| i.code.eq_ignore_ascii_case(code))
    }

    pub fn member(&self, id: &str) -> Option<&Member> {
        self.members.iter().find(|m| m.id == id)
    }

    pub fn member_mut(&mut self, id: &str) -> Option<&mut Member> {
        self.members.iter_mut().find(|m| m.id == id)
    }

    /// Название роли участника: пользовательская роль или ключ встроенной.
    pub fn display_role(&self, member: &Member) -> String {
        if let Some(role_id) = member.custom_role_id.as_deref() {
            if let Some(role) = self.role(role_id) {
                return role.name.clone();
            }
        }
        member.role.clone()
    }

    /// Цвет пользовательской роли (для бейджа и списка участников).
    pub fn display_role_color(&self, member: &Member) -> Option<String> {
        member
            .custom_role_id
            .as_deref()
            .and_then(|role_id| self.role(role_id))
            .map(|role| role.color.clone())
    }
}

impl Workspace {
    pub fn contact(&self, id: &str) -> Option<&Contact> {
        self.contacts.iter().find(|c| c.id == id)
    }

    pub fn contact_mut(&mut self, id: &str) -> Option<&mut Contact> {
        self.contacts.iter_mut().find(|c| c.id == id)
    }

    pub fn server(&self, id: &str) -> Option<&Server> {
        self.servers.iter().find(|s| s.id == id)
    }

    pub fn server_mut(&mut self, id: &str) -> Option<&mut Server> {
        self.servers.iter_mut().find(|s| s.id == id)
    }

    pub fn channel_exists(&self, id: &str) -> bool {
        self.servers
            .iter()
            .any(|s| s.channels.iter().any(|c| c.id == id))
    }

    pub fn find_channel(&self, channel_id: &str) -> Option<(&Server, &Channel)> {
        for server in &self.servers {
            if let Some(channel) = server.channels.iter().find(|c| c.id == channel_id) {
                return Some((server, channel));
            }
        }
        None
    }

    pub fn find_channel_mut(&mut self, channel_id: &str) -> Option<&mut Channel> {
        for server in &mut self.servers {
            if let Some(channel) = server.channels.iter_mut().find(|c| c.id == channel_id) {
                return Some(channel);
            }
        }
        None
    }

    pub fn messages(&self, chat_type: &str, chat_id: &str) -> Option<&Vec<Message>> {
        if chat_type == "dm" {
            self.contact(chat_id).map(|c| &c.messages)
        } else {
            self.find_channel(chat_id).map(|(_, c)| &c.messages)
        }
    }

    pub fn messages_mut(
        &mut self,
        chat_type: &str,
        chat_id: &str,
    ) -> Result<&mut Vec<Message>, String> {
        if chat_type == "dm" {
            self.contacts
                .iter_mut()
                .find(|c| c.id == chat_id)
                .map(|c| &mut c.messages)
                .ok_or_else(|| "chat.not_found".to_string())
        } else if chat_type == "channel" {
            for server in &mut self.servers {
                for channel in &mut server.channels {
                    if channel.id == chat_id {
                        return Ok(&mut channel.messages);
                    }
                }
            }
            Err("channel.not_found".to_string())
        } else {
            Err("chat.unknown_type".to_string())
        }
    }

    pub fn pinned_messages_mut(
        &mut self,
        chat_type: &str,
        chat_id: &str,
    ) -> Result<&mut Vec<String>, String> {
        if chat_type == "dm" {
            self.contact_mut(chat_id)
                .map(|c| &mut c.pinned_message_ids)
                .ok_or_else(|| "chat.not_found".to_string())
        } else if chat_type == "channel" {
            self.find_channel_mut(chat_id)
                .map(|c| &mut c.pinned_message_ids)
                .ok_or_else(|| "channel.not_found".to_string())
        } else {
            Err("chat.unknown_type".to_string())
        }
    }

    pub fn all_attachments(&self) -> Vec<&Attachment> {
        let dm = self
            .contacts
            .iter()
            .flat_map(|c| c.messages.iter())
            .flat_map(|m| m.attachments.iter());
        let channel = self
            .servers
            .iter()
            .flat_map(|s| s.channels.iter())
            .flat_map(|c| c.messages.iter())
            .flat_map(|m| m.attachments.iter());
        dm.chain(channel).collect()
    }

    pub fn find_attachment(&self, attachment_id: &str) -> Option<&Attachment> {
        self.all_attachments()
            .into_iter()
            .find(|a| a.id == attachment_id)
    }

    pub fn message_count(&self) -> usize {
        let dm: usize = self.contacts.iter().map(|c| c.message_count()).sum();
        let channels: usize = self
            .servers
            .iter()
            .flat_map(|s| s.channels.iter())
            .map(|c| c.message_count())
            .sum();
        dm + channels
    }

    /// Обновляет имя/цвет/эмодзи автора во всех сообщениях пользователя.
    pub fn refresh_author_identity(
        &mut self,
        author_id: &str,
        name: &str,
        color: &str,
        emoji: &str,
        role: Option<&str>,
    ) {
        let contact_msgs = self.contacts.iter_mut().flat_map(|c| c.messages.iter_mut());
        let channel_msgs = self
            .servers
            .iter_mut()
            .flat_map(|s| s.channels.iter_mut())
            .flat_map(|c| c.messages.iter_mut());
        for message in contact_msgs.chain(channel_msgs) {
            if message.author_id == author_id {
                message.author_name = name.to_string();
                message.author_color = color.to_string();
                message.author_emoji = emoji.to_string();
                if role.is_some() {
                    message.author_role = role.map(|r| r.to_string());
                }
            }
        }
    }
}

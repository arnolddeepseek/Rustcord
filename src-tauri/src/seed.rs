use crate::models::*;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn new_id(prefix: &str) -> String {
    let raw = Uuid::new_v4().simple().to_string();
    format!("{prefix}-{}", &raw[..12])
}

const MIN: i64 = 60 * 1000;
const HOUR: i64 = 60 * MIN;
const DAY: i64 = 24 * HOUR;

#[derive(Clone, Copy)]
struct Author<'a> {
    id: &'a str,
    name: &'a str,
    color: &'a str,
    emoji: &'a str,
    role: Option<&'a str>,
}

fn msg(author: Author, content: &str, at: i64) -> Message {
    message_with(author, content, at, &[])
}

fn message_with(author: Author, content: &str, at: i64, reactions: &[(&str, u32)]) -> Message {
    Message {
        id: new_id("msg"),
        author_id: author.id.to_string(),
        author_name: author.name.to_string(),
        author_color: author.color.to_string(),
        author_emoji: author.emoji.to_string(),
        author_role: author.role.map(|r| r.to_string()),
        author_role_color: None,
        content: content.to_string(),
        created_at: at,
        edited_at: None,
        reactions: reactions
            .iter()
            .map(|(emoji, count)| Reaction {
                emoji: (*emoji).to_string(),
                count: *count,
                reacted_by_me: false,
            })
            .collect(),
        reply_to: None,
        forwarded_from: None,
        attachments: Vec::new(),
    }
}

#[allow(clippy::too_many_arguments)]
fn contact(
    id: &str,
    username: &str,
    display_name: &str,
    color: &str,
    emoji: &str,
    status: &str,
    custom_status: &str,
    bio: &str,
    role_label: Option<&str>,
    created_at: i64,
    unread: u32,
    messages: Vec<Message>,
) -> Contact {
    Contact {
        id: id.to_string(),
        username: username.to_string(),
        display_name: display_name.to_string(),
        avatar_color: color.to_string(),
        avatar_emoji: emoji.to_string(),
        status: status.to_string(),
        custom_status: custom_status.to_string(),
        bio: bio.to_string(),
        role_label: role_label.map(|r| r.to_string()),
        created_at,
        messages,
        unread,
        pinned: false,
        muted: false,
        pinned_message_ids: Vec::new(),
    }
}

#[allow(clippy::too_many_arguments)]
fn member(
    id: &str,
    display_name: &str,
    username: &str,
    color: &str,
    emoji: &str,
    role: &str,
    status: &str,
    custom_status: &str,
) -> Member {
    Member {
        id: id.to_string(),
        display_name: display_name.to_string(),
        username: username.to_string(),
        avatar_color: color.to_string(),
        avatar_emoji: emoji.to_string(),
        role: role.to_string(),
        status: status.to_string(),
        custom_status: custom_status.to_string(),
        custom_role_id: None,
    }
}

fn primary_invite(code: &str, owner_id: &str, created_at: i64) -> Vec<Invite> {
    vec![Invite {
        code: code.to_string(),
        created_at,
        expires_at: None,
        max_uses: 0,
        uses: 0,
        revoked: false,
        created_by: owner_id.to_string(),
    }]
}

fn channel(name: &str, topic: &str, created_at: i64, unread: u32, messages: Vec<Message>) -> Channel {
    Channel {
        id: new_id("ch"),
        name: name.to_string(),
        topic: topic.to_string(),
        kind: "text".to_string(),
        created_at,
        messages,
        unread,
        pinned: false,
        muted: false,
        pinned_message_ids: Vec::new(),
    }
}

pub fn starter_workspace(profile: Profile) -> Workspace {
    let now = now_ms();
    let contacts = seed_contacts(&profile, now);
    let servers = vec![
        seed_hq(&profile, now),
        seed_rust_community(&profile, now),
        seed_design_club(&profile, now),
    ];
    Workspace {
        profile,
        settings: UserSettings::default(),
        contacts,
        servers,
    }
}

fn seed_contacts(profile: &Profile, now: i64) -> Vec<Contact> {
    let me = Author {
        id: &profile.id,
        name: &profile.display_name,
        color: &profile.avatar_color,
        emoji: &profile.avatar_emoji,
        role: None,
    };

    let marina = Author {
        id: "c-marina",
        name: "Марина Волкова",
        color: "#ec4899",
        emoji: "🌸",
        role: None,
    };
    let kirill = Author {
        id: "c-kirill",
        name: "Кирилл Соколов",
        color: "#3b82f6",
        emoji: "⚡",
        role: None,
    };
    let bot = Author {
        id: "c-rustcord",
        name: "Rustcord",
        color: "#f97316",
        emoji: "🦀",
        role: Some("bot"),
    };
    let lena = Author {
        id: "c-lena",
        name: "Лена Морозова",
        color: "#a855f7",
        emoji: "🎨",
        role: None,
    };
    let max = Author {
        id: "c-max",
        name: "Максим Орлов",
        color: "#10b981",
        emoji: "🎧",
        role: None,
    };

    let marina_msgs = vec![
        msg(
            marina,
            "Привет! Посмотрела новые макеты карточек сообществ — выглядит очень чисто 🔥",
            now - DAY - 2 * HOUR,
        ),
        msg(
            me,
            "Спасибо! Особенно рад, как получилась тёмная тема. Осталось довести панель разработчика.",
            now - DAY - 2 * HOUR + 9 * MIN,
        ),
        msg(
            marina,
            "Кстати, я добавила иконки для голосовых каналов. Скину, как будет готово.",
            now - DAY - 2 * HOUR + 21 * MIN,
        ),
        msg(
            marina,
            "Как продвигается бета? Уже можно тестить?",
            now - 48 * MIN,
        ),
        msg(
            me,
            "Да, собираю билд. Скоро скину демо — там уже есть ЛС, сервера и DevTools.",
            now - 40 * MIN,
        ),
        msg(
            marina,
            "Жду! Интерфейс правда летает, чувствуется, что на Rust 😄",
            now - 31 * MIN,
        ),
    ];

    let kirill_msgs = vec![
        msg(
            me,
            "Кирилл, глянь PR с оптимизацией списка сообщений?",
            now - DAY - 50 * MIN,
        ),
        msg(
            kirill,
            "Уже. Виртуализация дала −38% по памяти на 10к сообщений.",
            now - DAY - 38 * MIN,
        ),
        msg(kirill, "Можно мержить 🚀", now - DAY - 36 * MIN),
        msg(
            kirill,
            "Собрал релизный профиль: холодный старт 0.4 с.",
            now - 96 * MIN,
        ),
        msg(
            kirill,
            "И да, `cargo build --release` теперь проходит без единого предупреждения.",
            now - 88 * MIN,
        ),
    ];

    let bot_msgs = vec![
        msg(
            bot,
            "Добро пожаловать в **Rustcord Beta**! 🦀\n\nЗдесь всё работает офлайн: аккаунт, сообщения и настройки хранятся локально на твоём устройстве.",
            now - 2 * HOUR - 5 * MIN,
        ),
        msg(
            bot,
            "Что уже можно попробовать:\n• **Личные сообщения** — общайся с контактами и создавай новые\n• **Сообщества** — каналы, роли и участники\n• **Настройки** — профиль, темы и уведомления\n• **Панель разработчика** — `Ctrl + Shift + D` или иконка терминала слева внизу",
            now - 2 * HOUR - 4 * MIN,
        ),
        msg(
            bot,
            "Приятного тестирования! Если что — я всегда на связи. ✨",
            now - 2 * HOUR - 3 * MIN,
            ),
    ];

    let lena_msgs = vec![
        msg(
            lena,
            "Палитра для акцента Rustcord: `#FF7A45` / `#F97316`? Мне нравится, как он сочетается с графитом.",
            now - DAY - 5 * HOUR,
        ),
        msg(
            me,
            "Да, берём терракотовый. Добавлю ещё пару тем в настройках.",
            now - DAY - 5 * HOUR + 6 * MIN,
        ),
        msg(
            lena,
            "Супер, жду скриншотов ✨",
            now - DAY - 5 * HOUR + 9 * MIN,
        ),
    ];

    let max_msgs = vec![
        msg(
            max,
            "Го в пятницу тестить голосовые?",
            now - 2 * DAY - 3 * HOUR,
        ),
        msg(
            me,
            "Го, только сначала Beta :)",
            now - 2 * DAY - 3 * HOUR + 4 * MIN,
        ),
        msg(max, "Я принёс кофе ☕", now - DAY - 7 * HOUR),
    ];

    vec![
        contact(
            "c-marina",
            "marina",
            "Марина Волкова",
            "#ec4899",
            "🌸",
            "online",
            "Дизайн-ревью до 18:00",
            "Продуктовый дизайнер. Люблю аккуратные сетки, тёплый графит и специи в интерфейсах.",
            None,
            now - 12 * DAY,
            0,
            marina_msgs,
        ),
        contact(
            "c-kirill",
            "kirill",
            "Кирилл Соколов",
            "#3b82f6",
            "⚡",
            "online",
            "Компилирую…",
            "Systems engineer. Rust, Tauri и оптимизация всего, что движется.",
            None,
            now - 11 * DAY,
            2,
            kirill_msgs,
        ),
        contact(
            "c-rustcord",
            "rustcord",
            "Rustcord",
            "#f97316",
            "🦀",
            "online",
            "Официальный бот",
            "Помощник Rustcord. Подсказывает, что нового и как всё устроено.",
            Some("bot"),
            now - 12 * DAY,
            1,
            bot_msgs,
        ),
        contact(
            "c-lena",
            "lena",
            "Лена Морозова",
            "#a855f7",
            "🎨",
            "idle",
            "На связи после обеда",
            "UI/UX дизайнер. Собираю палитры, иконки и настроение.",
            None,
            now - 9 * DAY,
            0,
            lena_msgs,
        ),
        contact(
            "c-max",
            "max",
            "Максим Орлов",
            "#10b981",
            "🎧",
            "offline",
            "Отвечу утром",
            "Бэкенд-разработчик и главный по плейлистам в офисе.",
            None,
            now - 7 * DAY,
            0,
            max_msgs,
        ),
    ]
}

fn seed_hq(profile: &Profile, now: i64) -> Server {
    let me = Author {
        id: &profile.id,
        name: &profile.display_name,
        color: &profile.avatar_color,
        emoji: &profile.avatar_emoji,
        role: Some("owner"),
    };
    let marina = Author {
        id: "m-marina",
        name: "Марина Волкова",
        color: "#ec4899",
        emoji: "🌸",
        role: Some("admin"),
    };
    let kirill = Author {
        id: "m-kirill",
        name: "Кирилл Соколов",
        color: "#3b82f6",
        emoji: "⚡",
        role: Some("admin"),
    };
    let lena = Author {
        id: "m-lena",
        name: "Лена Морозова",
        color: "#a855f7",
        emoji: "🎨",
        role: None,
    };
    let max = Author {
        id: "m-max",
        name: "Максим Орлов",
        color: "#10b981",
        emoji: "🎧",
        role: None,
    };
    let bot = Author {
        id: "m-bot",
        name: "Rustcord",
        color: "#f97316",
        emoji: "🦀",
        role: Some("bot"),
    };

    let general = vec![
        message_with(
            bot,
            "Добро пожаловать в **Rustcord HQ** — официальное сообщество Beta-тестирования. Здесь обсуждаем разработку, дизайн и первые впечатления.",
            now - 6 * HOUR,
            &[("🔥", 4), ("🦀", 3)],
        ),
        msg(
            marina,
            "Всем привет! Обновила тему канала «дизайн» — стало просторнее, а палитра теперь тёплая 🧡",
            now - 5 * HOUR - 40 * MIN,
        ),
        message_with(
            kirill,
            "Заметил, что поиск по сообщениям работает мгновенно. Это Rust + локальное состояние?",
            now - 5 * HOUR - 10 * MIN,
            &[("⚡", 2)],
        ),
        message_with(
            me,
            "Ага. Держим состояние в памяти, а на диск пишем атомарно. На 10 000 сообщений фильтрация занимает меньше 10 мс.",
            now - 4 * HOUR - 55 * MIN,
            &[("🚀", 3)],
        ),
        msg(
            lena,
            "Выложила палитру акцентов в «дизайн», посмотрите вечером. Особенно интересно мнение про аметист 🎨",
            now - 4 * HOUR - 20 * MIN,
        ),
        message_with(
            bot,
            "Совет: панель разработчика открывается по `Ctrl + Shift + D` или кнопкой с терминалом на левой панели. Там можно создать контакт, сообщество или отправить сообщение от имени участника.",
            now - 2 * HOUR - 10 * MIN,
            &[("✅", 5), ("🦀", 2)],
        ),
        msg(
            marina,
            "Кстати, кто идёт тестировать звонки в пятницу?",
            now - 54 * MIN,
        ),
        message_with(max, "Я в деле 🎧", now - 42 * MIN, &[("🎧", 1)]),
        msg(
            me,
            "Отлично, тогда фиксируем состав. Сначала Beta, потом звонки.",
            now - 18 * MIN,
        ),
    ];

    let dev = vec![
        message_with(
            kirill,
            "Собрал бенчмарк: холодный старт — 0.4 с, потребление памяти в простое — 38 МБ.",
            now - 3 * HOUR - 30 * MIN,
            &[("🚀", 3), ("⚡", 2)],
        ),
        msg(
            me,
            "Отлично! Добавим эти цифры на экран «О приложении».",
            now - 3 * HOUR - 22 * MIN,
        ),
        msg(
            kirill,
            "Уже. Ещё бы виртуализацию длинных списков сообщений...",
            now - 3 * HOUR - 5 * MIN,
        ),
        msg(
            me,
            "Уже в плане на следующую бету. Пока держим простое и предсказуемое ядро.",
            now - 2 * HOUR - 50 * MIN,
        ),
        message_with(
            bot,
            "CI зелёный: `cargo check` и сборка фронтенда прошли без предупреждений ✅",
            now - HOUR - 5 * MIN,
            &[("✅", 3)],
        ),
        msg(
            kirill,
            "И да, `cargo build --release` теперь укладывается в три минуты на CI.",
            now - 26 * MIN,
        ),
    ];

    let design = vec![
        message_with(
            lena,
            "Собрала три акцента: терракотовый, изумрудный и аметист. Переключаются в настройках → Внешний вид.",
            now - 5 * HOUR,
            &[("🎨", 3)],
        ),
        msg(
            marina,
            "Терракотовый — фаворит. Он буквально цвет Rust 🧡",
            now - 4 * HOUR - 45 * MIN,
        ),
        msg(
            lena,
            "Добавила эмодзи-аватары для профилей. Выглядит живее, чем просто буквы.",
            now - 4 * HOUR - 30 * MIN,
        ),
        msg(
            me,
            "Согласен, оставляем. Ещё бы лёгкий шум на фон чата...",
            now - 4 * HOUR - 10 * MIN,
        ),
        message_with(
            lena,
            "Добавила! Почти незаметно, но интерфейс стал глубже.",
            now - 50 * MIN,
            &[("✨", 2)],
        ),
    ];

    let off_topic = vec![
        msg(
            max,
            "Какой трек у вас играет в фоне во время код-ревью?",
            now - 6 * HOUR,
        ),
        msg(
            kirill,
            "Lo-fi без слов, иначе мозг переключается на текст 😅",
            now - 5 * HOUR - 50 * MIN,
        ),
        msg(
            lena,
            "А я слушаю саундтреки из игр. Идеально для дизайна.",
            now - 5 * HOUR - 30 * MIN,
        ),
        msg(
            max,
            "Забираю в плейлист. С меня подборка к пятнице 🎧",
            now - 5 * HOUR - 5 * MIN,
        ),
    ];

    Server {
        id: "s-hq".to_string(),
        name: "Rustcord HQ".to_string(),
        icon_emoji: "🦀".to_string(),
        color: "#f97316".to_string(),
        description: "Официальное сообщество Beta-тестирования Rustcord.".to_string(),
        owner_id: profile.id.clone(),
        invite_code: "rustcord".to_string(),
        created_at: now - 20 * DAY,
        roles: vec![ServerRole {
            id: "role-hq-moderator".to_string(),
            name: "Модератор".to_string(),
            color: "#f59e0b".to_string(),
            permissions: vec![
                "send_messages".to_string(),
                "pin_messages".to_string(),
                "manage_messages".to_string(),
            ],
            created_at: now - 20 * DAY,
        }],
        invites: primary_invite("rustcord", &profile.id, now - 20 * DAY),
        pinned: false,
        muted: false,
        channels: vec![
            channel(
                "общий",
                "Обсуждаем Rustcord, делимся идеями и помогаем друг другу",
                now - 20 * DAY,
                0,
                general,
            ),
            channel(
                "разработка",
                "Ядро на Rust, UI, релизы и оптимизации",
                now - 18 * DAY,
                2,
                dev,
            ),
            channel(
                "дизайн",
                "Интерфейсы, иконки, темы и всё красивое",
                now - 16 * DAY,
                1,
                design,
            ),
            channel(
                "оффтоп",
                "Мемы, музыка и всё, что не про код",
                now - 12 * DAY,
                0,
                off_topic,
            ),
        ],
        members: vec![
            member(
                &profile.id,
                &profile.display_name,
                &profile.username,
                &profile.avatar_color,
                &profile.avatar_emoji,
                "owner",
                &profile.status,
                &profile.custom_status,
            ),
            member(
                "m-marina",
                "Марина Волкова",
                "marina",
                "#ec4899",
                "🌸",
                "admin",
                "online",
                "Дизайн-ревью до 18:00",
            ),
            member(
                "m-kirill",
                "Кирилл Соколов",
                "kirill",
                "#3b82f6",
                "⚡",
                "admin",
                "online",
                "Компилирую…",
            ),
            member(
                "m-lena",
                "Лена Морозова",
                "lena",
                "#a855f7",
                "🎨",
                "member",
                "idle",
                "На связи после обеда",
            ),
            member(
                "m-max",
                "Максим Орлов",
                "max",
                "#10b981",
                "🎧",
                "member",
                "offline",
                "Отвечу утром",
            ),
            member(
                "m-bot",
                "Rustcord",
                "rustcord",
                "#f97316",
                "🦀",
                "bot",
                "online",
                "Официальный бот",
            ),
        ],
    }
}

fn seed_rust_community(profile: &Profile, now: i64) -> Server {
    let me = Author {
        id: &profile.id,
        name: &profile.display_name,
        color: &profile.avatar_color,
        emoji: &profile.avatar_emoji,
        role: Some("owner"),
    };
    let bot = Author {
        id: "m-rust-bot",
        name: "Rustcord",
        color: "#f97316",
        emoji: "🦀",
        role: Some("bot"),
    };
    let anna = Author {
        id: "m-rust-anna",
        name: "Анна Кузнецова",
        color: "#f43f5e",
        emoji: "🌙",
        role: Some("admin"),
    };
    let dmitry = Author {
        id: "m-rust-dmitry",
        name: "Дмитрий Лебедев",
        color: "#14b8a6",
        emoji: "🧩",
        role: None,
    };
    let igor = Author {
        id: "m-rust-igor",
        name: "Игорь Петров",
        color: "#6366f1",
        emoji: "🛰️",
        role: None,
    };
    let olga = Author {
        id: "m-rust-olga",
        name: "Ольга Смирнова",
        color: "#f59e0b",
        emoji: "🍊",
        role: None,
    };

    let welcome = vec![
        message_with(
            bot,
            "Добро пожаловать в **Rust • Сообщество**! Здесь обсуждают экосистему Rust, делятся проектами и помогают новичкам.",
            now - 8 * HOUR,
            &[("🦀", 6), ("👋", 3)],
        ),
        message_with(
            anna,
            "Всем привет! Я Аня, пишу бэкенды на Rust и иногда собираю небольшие десктопные утилиты.",
            now - 7 * HOUR - 40 * MIN,
            &[("👋", 3)],
        ),
        msg(
            dmitry,
            "Дима, Rust интересуюсь второй год. Сейчас делаю CLI для заметок.",
            now - 7 * HOUR - 15 * MIN,
        ),
        message_with(
            olga,
            "Оля, только начинаю. Пришла за советами по `ownership` 🙂",
            now - 6 * HOUR - 50 * MIN,
            &[("💪", 4)],
        ),
        message_with(
            me,
            "Привет! Я делаю Rustcord — локальный мессенджер на Tauri. Буду рад фидбеку.",
            now - 6 * HOUR - 20 * MIN,
            &[("❤️", 5)],
        ),
        msg(
            igor,
            "Добро пожаловать! По `ownership` рекомендую главу про времена жизни — потом всё щёлкает.",
            now - 5 * HOUR - 50 * MIN,
        ),
    ];

    let news = vec![
        message_with(
            bot,
            "**Дайджест недели:**\n• статья про владение и заимствование на практике\n• крейт `dashmap` для конкурентных словарей\n• доклад «Async Rust без боли»\n\nСсылки закреплены в канале.",
            now - 4 * HOUR,
            &[("📰", 4), ("🦀", 2)],
        ),
        message_with(
            anna,
            "Из интересного: всё больше десктопных приложений выбирают Tauri вместо тяжёлых Electron-обёрток.",
            now - 3 * HOUR - 30 * MIN,
            &[("🔥", 3)],
        ),
        msg(
            dmitry,
            "Плюсую. Бинарник меньше, память экономнее, а UI остаётся привычным.",
            now - 2 * HOUR - 40 * MIN,
        ),
    ];

    let help = vec![
        msg(
            dmitry,
            "Как лучше организовать общее состояние в Tauri-приложении?",
            now - 7 * HOUR,
        ),
        msg(
            anna,
            "Обычно `State<Mutex<...>>` + команды. Если состояние сложнее — `tokio::sync::RwLock` и отдельный слой сервисов.",
            now - 6 * HOUR - 45 * MIN,
        ),
        message_with(
            dmitry,
            "Спасибо! Как раз думал про отдельный слой, теперь попробую.",
            now - 6 * HOUR - 30 * MIN,
            &[("🙌", 2)],
        ),
        msg(
            igor,
            "Ещё совет: не держи блокировку во время записи на диск — готовь данные, отпускай lock, потом сохраняй.",
            now - 5 * HOUR,
        ),
    ];

    let projects = vec![
        message_with(
            olga,
            "Начала маленький трекер привычек на `egui`. Пока просто список и streak-счётчик.",
            now - 3 * HOUR,
            &[("🌱", 3)],
        ),
        msg(
            anna,
            "Классное начало! Покажешь скриншот, когда будет готов интерфейс?",
            now - 2 * HOUR - 50 * MIN,
        ),
    ];

    Server {
        id: "s-rust".to_string(),
        name: "Rust • Сообщество".to_string(),
        icon_emoji: "⚙️".to_string(),
        color: "#3b82f6".to_string(),
        description: "Большое сообщество Rust-разработчиков: новости, помощь и проекты.".to_string(),
        owner_id: profile.id.clone(),
        invite_code: "rust".to_string(),
        created_at: now - 14 * DAY,
        roles: Vec::new(),
        invites: primary_invite("rust", &profile.id, now - 14 * DAY),
        pinned: false,
        muted: false,
        channels: vec![
            channel(
                "приветствие",
                "Представьтесь и расскажите, что вы делаете на Rust",
                now - 14 * DAY,
                0,
                welcome,
            ),
            channel(
                "новости",
                "Релизы, статьи и интересные проекты сообщества",
                now - 12 * DAY,
                1,
                news,
            ),
            channel(
                "помощь",
                "Задавайте вопросы — сообщество подскажет",
                now - 10 * DAY,
                0,
                help,
            ),
            channel(
                "проекты",
                "Покажите, над чем работаете",
                now - 8 * DAY,
                0,
                projects,
            ),
        ],
        members: vec![
            member(
                &profile.id,
                &profile.display_name,
                &profile.username,
                &profile.avatar_color,
                &profile.avatar_emoji,
                "owner",
                &profile.status,
                &profile.custom_status,
            ),
            member(
                "m-rust-anna",
                "Анна Кузнецова",
                "anna",
                "#f43f5e",
                "🌙",
                "admin",
                "online",
                "Пишу на Rust с 2021 года",
            ),
            member(
                "m-rust-dmitry",
                "Дмитрий Лебедев",
                "dmitry",
                "#14b8a6",
                "🧩",
                "member",
                "online",
                "Делаю CLI для заметок",
            ),
            member(
                "m-rust-igor",
                "Игорь Петров",
                "igor",
                "#6366f1",
                "🛰️",
                "member",
                "idle",
                "Читаю RFC по async",
            ),
            member(
                "m-rust-olga",
                "Ольга Смирнова",
                "olga",
                "#f59e0b",
                "🍊",
                "member",
                "online",
                "Учусь у сообщества",
            ),
            member(
                "m-rust-bot",
                "Rustcord",
                "rustcord",
                "#f97316",
                "🦀",
                "bot",
                "online",
                "Официальный бот",
            ),
        ],
    }
}

fn seed_design_club(profile: &Profile, now: i64) -> Server {
    let lena = Author {
        id: "m-dc-lena",
        name: "Лена Морозова",
        color: "#a855f7",
        emoji: "🎨",
        role: Some("admin"),
    };
    let marina = Author {
        id: "m-dc-marina",
        name: "Марина Волкова",
        color: "#ec4899",
        emoji: "🌸",
        role: Some("admin"),
    };
    let sofia = Author {
        id: "m-dc-sofia",
        name: "София Белова",
        color: "#f472b6",
        emoji: "🪐",
        role: None,
    };
    let artem = Author {
        id: "m-dc-artem",
        name: "Артём Волков",
        color: "#38bdf8",
        emoji: "✏️",
        role: None,
    };

    let inspiration = vec![
        message_with(
            lena,
            "Сегодня в подборке: тёмные интерфейсы с тёплым акцентом. Графит + терракота — беспроигрышно.",
            now - 9 * HOUR,
            &[("🧡", 4)],
        ),
        message_with(
            sofia,
            "Обожаю сочетание графита с оранжевым. Главное — не переборщить: 5–8% акцента обычно достаточно.",
            now - 8 * HOUR - 30 * MIN,
            &[("✨", 3)],
        ),
        msg(
            marina,
            "Согласна. Ещё хорошо работают мягкие внутренние свечения на кнопках.",
            now - 8 * HOUR,
        ),
        message_with(
            artem,
            "Добавил в копилку: микровзаимодействия на 120–160 мс ощущаются живее, чем мгновенные переключения.",
            now - 7 * HOUR - 30 * MIN,
            &[("⚡", 2)],
        ),
    ];

    let critique = vec![
        msg(
            sofia,
            "Прислала на ревью новую иконку для сообщества. Слишком много деталей на 32 px, думаю упростить.",
            now - 4 * HOUR,
        ),
        msg(
            lena,
            "Да, оставь только силуэт и один акцент. На маленьком размере детали всё равно пропадут.",
            now - 3 * HOUR - 40 * MIN,
        ),
        message_with(
            marina,
            "И добавь немного воздуха по краям — иконка сразу задышит.",
            now - 3 * HOUR - 15 * MIN,
            &[("👍", 2)],
        ),
        msg(
            sofia,
            "Спасибо! Перерисую и покажу вечером.",
            now - 2 * HOUR - 50 * MIN,
        ),
    ];

    let resources = vec![
        message_with(
            lena,
            "Собрала список полезного: генератор палитр, шпаргалка по типографике и набор бесплатных иконок.",
            now - 6 * HOUR,
            &[("🔖", 5)],
        ),
        msg(
            artem,
            "От себя добавлю кривые ускорения для микровзаимодействий — `ease-out` почти всегда лучше `linear`.",
            now - 5 * HOUR - 30 * MIN,
        ),
        message_with(
            sofia,
            "И не забывайте проверять контраст текста. Особенно серый на тёмном фоне.",
            now - 4 * HOUR - 45 * MIN,
            &[("✅", 3)],
        ),
    ];

    Server {
        id: "s-design".to_string(),
        name: "Design Club".to_string(),
        icon_emoji: "🎨".to_string(),
        color: "#8b5cf6".to_string(),
        description: "Пространство для дизайнеров: вдохновение, критика и ресурсы.".to_string(),
        owner_id: profile.id.clone(),
        invite_code: "design".to_string(),
        created_at: now - 9 * DAY,
        roles: Vec::new(),
        invites: primary_invite("design", &profile.id, now - 9 * DAY),
        pinned: false,
        muted: false,
        channels: vec![
            channel(
                "inspiration",
                "Референсы, находки и красивые интерфейсы",
                now - 9 * DAY,
                0,
                inspiration,
            ),
            channel(
                "критика",
                "Конструктивный фидбек по работам",
                now - 7 * DAY,
                0,
                critique,
            ),
            channel(
                "ресурсы",
                "Полезные ссылки, плагины и инструменты",
                now - 5 * DAY,
                0,
                resources,
            ),
        ],
        members: vec![
            member(
                &profile.id,
                &profile.display_name,
                &profile.username,
                &profile.avatar_color,
                &profile.avatar_emoji,
                "owner",
                &profile.status,
                &profile.custom_status,
            ),
            member(
                "m-dc-lena",
                "Лена Морозова",
                "lena",
                "#a855f7",
                "🎨",
                "admin",
                "idle",
                "На связи после обеда",
            ),
            member(
                "m-dc-marina",
                "Марина Волкова",
                "marina",
                "#ec4899",
                "🌸",
                "admin",
                "online",
                "Дизайн-ревью до 18:00",
            ),
            member(
                "m-dc-sofia",
                "София Белова",
                "sofia",
                "#f472b6",
                "🪐",
                "member",
                "online",
                "Иллюстрации и айдентика",
            ),
            member(
                "m-dc-artem",
                "Артём Волков",
                "artem",
                "#38bdf8",
                "✏️",
                "member",
                "idle",
                "Motion-дизайн",
            ),
        ],
    }
}

/// Создаёт сообщество по шаблону для команды «Создать сервер».
pub fn build_new_server(
    name: &str,
    icon_emoji: &str,
    color: &str,
    description: &str,
    profile: &Profile,
    now: i64,
) -> Server {
    let invite_raw = Uuid::new_v4().simple().to_string();
    let invite_code = invite_raw[..8].to_string();
    let server_id = new_id("srv");
    let bot_id = format!("bot-{server_id}");
    let bot = Author {
        id: &bot_id,
        name: "Rustcord",
        color: "#f97316",
        emoji: "🦀",
        role: Some("bot"),
    };
    let welcome = vec![message_with(
        bot,
        &format!(
            "Добро пожаловать в **{name}**! Это начало вашего сообщества. Пригласите друзей, создайте каналы и настройте всё под себя."
        ),
        now,
        &[("👋", 1)],
    )];
    let ideas_messages = vec![];
    let invites = primary_invite(&invite_code, &profile.id, now);

    Server {
        id: server_id.clone(),
        name: name.to_string(),
        icon_emoji: icon_emoji.to_string(),
        color: color.to_string(),
        description: description.to_string(),
        owner_id: profile.id.clone(),
        invite_code,
        created_at: now,
        roles: Vec::new(),
        invites,
        pinned: false,
        muted: false,
        channels: vec![
            channel(
                "общий",
                "Основной канал сообщества",
                now,
                0,
                welcome,
            ),
            channel("идеи", "Предложения и обсуждения", now, 0, ideas_messages),
            channel("флудилка", "Свободное общение", now, 0, vec![]),
        ],
        members: vec![
            member(
                &profile.id,
                &profile.display_name,
                &profile.username,
                &profile.avatar_color,
                &profile.avatar_emoji,
                "owner",
                &profile.status,
                &profile.custom_status,
            ),
            member(
                &bot_id,
                "Rustcord",
                "rustcord",
                "#f97316",
                "🦀",
                "bot",
                "online",
                "Официальный бот",
            ),
        ],
    }
}

/// Возвращает сообщество по коду приглашения (для повторного входа после удаления).
pub fn seed_invite_server(code: &str, profile: &Profile, now: i64) -> Option<Server> {
    match code {
        "rustcord" => Some(seed_hq(profile, now)),
        "rust" => Some(seed_rust_community(profile, now)),
        "design" => Some(seed_design_club(profile, now)),
        _ => None,
    }
}

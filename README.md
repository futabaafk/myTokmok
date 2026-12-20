# Мой Токмок — городские инициативы

Жители подают проблемы города, голосуют за них, администратор проверяет заявки и оформляет обращения.
Вход по номеру телефона КР (+996) через код из Telegram-бота @tokmokBot.

Структура папок и соответствие темам курса — в файле [TOPICS.md](TOPICS.md).

## Как это устроено
- **Фронтенд** — папка `project/` (чистый HTML, CSS и JavaScript, без фреймворков).
- **Сервер** — Netlify Functions: `netlify/functions/api.js` (API) и `telegram.js` (вебхук бота).
- **База данных** — Supabase (PostgreSQL), схема в `supabase/schema.sql`.

## Запуск (деплой)
1. Supabase → SQL Editor: выполнить `supabase/schema.sql`, затем `supabase/migration_002.sql` (для новой базы достаточно schema.sql).
2. Netlify → Import from Git → этот репозиторий (настройки берутся из `netlify.toml`, публикуется папка `project`).
3. Netlify → Environment variables:
   - `TELEGRAM_BOT_TOKEN` — токен бота от @BotFather;
   - `SUPABASE_URL` — адрес проекта (`https://xxxx.supabase.co`, без `/rest/v1`);
   - `SUPABASE_SERVICE_KEY` — секретный ключ (secret / service_role);
   - `SUPER_ADMIN_PHONE` — номер главного администратора (`+996XXXXXXXXX`).
4. После деплоя один раз открыть `https://ВАШ-САЙТ.netlify.app/.netlify/functions/telegram` — это подключает вебхук бота. Повторять при смене адреса сайта.

Секретные значения хранятся только в переменных Netlify, в коде их нет.

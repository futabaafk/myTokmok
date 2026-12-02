# Мой Токмок

Городские инициативы. Фронтенд — статические файлы (`public/`), сервер — Netlify Functions
(`netlify/functions/`), база — Supabase, вход — код из Telegram-бота @tokmokBot.

## Как работает вход
1. Пользователь вводит номер +996 на сайте.
2. Если бот этот номер ещё не знает — сайт просит открыть @tokmokBot, нажать «Запустить» и «Поделиться номером»
   (бот принимает только свой контакт и только номера +996; имя берётся из Telegram).
3. Сайт просит «Получить код» → бот присылает 6-значный код (действует 5 минут, 5 попыток, повтор раз в минуту).
4. Код введён → сервер создаёт сессию (httpOnly-cookie на 30 дней).

Главный админ: `+996709163194` (меняется переменной `SUPER_ADMIN_PHONE`). Остальных админов он добавляет в «Админ-панель → Администраторы».
Все проверки прав — на сервере.

## Деплой (один раз)

### 1. Supabase
- Supabase → **SQL Editor** → вставьте весь файл `supabase/schema.sql` → **Run**.
- **Project Settings → API**: возьмите `Project URL` и ключ **service_role** (секретный! не публиковать).

### 2. GitHub → Netlify
Netlify Functions не загружаются через drag-and-drop, поэтому деплой через GitHub:
- Залейте содержимое этой папки в репозиторий (замените файлы в `futabaafk/myTokmok`).
- Netlify → **Add new site → Import from Git** → выберите репозиторий. Настройки подхватятся из `netlify.toml`.

### 3. Переменные окружения (Netlify → Site configuration → Environment variables)
| Имя | Значение |
|---|---|
| `TELEGRAM_BOT_TOKEN` | токен от @BotFather |
| `SUPABASE_URL` | Project URL из Supabase |
| `SUPABASE_SERVICE_KEY` | ключ service_role |
| `SUPER_ADMIN_PHONE` | необязательно, по умолчанию +996709163194 |

После добавления переменных сделайте **Deploys → Trigger deploy → Deploy site**.

### 4. Подключить бота к сайту
Откройте в браузере (один раз):

    https://ВАШ-САЙТ.netlify.app/.netlify/functions/telegram

Должен вернуться JSON, где в `telegram` есть `"ok": true`. Готово.

## Заметки
- Фото хранятся в Supabase прямо в таблицах (сжатые до ~900px). Для небольшого города этого хватит;
  при росте нагрузки стоит перенести их в Supabase Storage.
- Токен бота и service_role ключ нигде не лежат в коде — только в переменных Netlify.

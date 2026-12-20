# Соответствие темам курса

Проект: «Мой Токмок» — сайт городских инициатив. Чистый JavaScript (без фреймворков), сервер — Netlify Functions, база — Supabase.
Номера строк указаны для `project/logic/…` на момент сдачи.

## 1. Работа с API
| Что | Где |
|---|---|
| Единая функция запроса `request()` на `fetch` + `async/await` | `logic/api.js` (стр. 35) |
| Все эндпоинты в одном объекте `TokmokAPI` | `logic/api.js` (стр. 70 и далее) |
| Загрузка данных при старте: `/api/me`, `/api/initiatives`, `/api/results` | `logic/app.js`: `loadInitiatives` (640), `syncServer` |
| Серверная часть (REST-маршрутизатор, сессии, Supabase) | `netlify/functions/api.js`, `netlify/lib/db.js` |

## 2. CRUD
| Операция | Клиент | Сервер |
|---|---|---|
| **Create** — новая инициатива, голос, админ | `onAddSubmit` (960), `vote` (803), `addAdmin` (453) | `createInitiative` (119) |
| **Read** — лента, профиль, итоги | `loadInitiatives` (640), `loadMine`, `loadResults` | `listInitiatives` (107) |
| **Update** — правка заявки автором и админом | `saveMyEdit` (926), `saveEdit` (583) | `myEdit` (184), `adminEdit` (263) |
| **Delete** — удаление инициативы, отмена голоса, снятие админа | `handleAdmin` → `delete` (549), `confirmUnvote` (833), `removeAdmin` (465) | `adminDelete` (278), `unvote` (163) |

## 3. Обработка событий на кнопки
- Одна общая точка для кнопок с `data-action` / `data-admin` (делегирование событий): `logic/app.js`, `bind()` (994), обработчик `click` (995).
- Отдельные обработчики кнопок входа, сохранения, отмены голоса и т.д. — там же, в `bind()`.
- Клавиатура: закрытие окон по `Esc` (1097), отправка поиска адреса по `Enter`.

## 4. Модальное окно
- Разметка всех окон (вход, карта, отмена голоса, правка, комментарий модератора…): `layouts/modals.html` (8 окон).
- Открытие/закрытие: `openModal` (141), `closeModal` (145); закрытие по крестику, кнопке «Отмена», фону и `Esc`.
- Пример с подтверждением действия: окно «Отменить голос?» (`askUnvote` → `confirmUnvote`).

## 5. Обработка ошибок
- Собственный класс `ApiError` со статусом HTTP и понятным текстом: `logic/api.js` (12).
- `try / catch / finally` в запросах и обработчиках форм: `request()` (35–55), `verifyCode` (769), `onAddSubmit` (960).
- Показ ошибок пользователю: `setError()` (ошибка под полем) и `toast()` (всплывающее сообщение), `fail()` (99).
- Глобальные ловушки `unhandledrejection` и `error`: `logic/app.js` (1118).
- Ошибка загрузки шаблонов и кнопка «Повторить»: `logic/loader.js` (`showFatal`, 29).
- Серверные ошибки (`HttpError` → корректный HTTP-код): `netlify/functions/api.js` (14, 358).

## 6. Регулярные выражения
Все в одном файле `logic/validators.js`:
| Выражение | Назначение |
|---|---|
| `/^\+996\d{9}$/` | номер телефона КР |
| `/\D/g` + `replace` | очистка ввода от всего, кроме цифр |
| `/^(\d{3})(\d{3})(\d{3})$/` + группы в `replace` | форматирование `+996 XXX XXX XXX` |
| `/^\d{6}$/` | код из Telegram |
| `/<[^>]*>\|https?:\/\/\|www\./i` | запрет HTML-тегов и ссылок в текстах |
| `/(.)\1{6,}/u` | защита от повторов («аааааааа») |
| `/\p{L}/u` | в тексте должна быть хотя бы одна буква |

Используются в `logic/app.js`: `V.title`, `V.description`, `V.address`, `V.comment`, `V.code`, `maskPhone` (451).

## 7. Loading-состояния
- Тонкая полоса сверху при любом запросе к API: событие `api:loading` (`logic/api.js`, 33) → `logic/app.js` (1115), стили `.loadbar`.
- Кнопка блокируется и показывает спиннер и текст («Отправляем…»): `btnLoading` (127), `withBtn` (136), стили `.btn.is-loading`.
- Спиннер на месте контента при первой загрузке: класс `app-loading` (1127), стили `body.app-loading`.
- Экран «Загрузка…», пока подгружаются шаблоны: `#boot`, `logic/loader.js`.

## Структура проекта
```
project/
  index.html          — каркас страницы
  media/images/       — картинки (логотип)
  media/music/        — (пусто, для аудио)
  media/video/        — (пусто, для видео)
  layouts/            — HTML-шаблоны: header, pages, modals
  styles/             — CSS
  logic/              — JavaScript: api, validators, loader, app
netlify/functions/    — серверная часть (API, Telegram-бот)
supabase/             — SQL для базы данных
```

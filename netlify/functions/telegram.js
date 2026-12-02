'use strict';
// Вебхук Telegram-бота @tokmokBot.
// GET  — одноразовая настройка вебхука (открыть в браузере после деплоя).
// POST — обновления от Telegram.
const { TOKEN, WEBHOOK_SECRET, normalizePhone, tgSend } = require('../lib/common');
const db = require('../lib/db');

const json = (code, obj) => ({ statusCode: code, headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(obj) });

const SHARE_KB = {
  reply_markup: { keyboard: [[{ text: '📱 Поделиться номером', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
};

const fullName = (u) => [u.first_name, u.last_name].filter(Boolean).join(' ').trim() || 'Житель';

async function handleMessage(m) {
  if (!m || !m.from || m.chat.type !== 'private') return;
  const chatId = m.chat.id;

  if (m.contact) {
    // Принимаем только СВОЙ контакт, а не пересланный чужой.
    if (m.contact.user_id !== m.from.id) {
      return tgSend(chatId, 'Нужно поделиться именно своим номером — нажмите кнопку «Поделиться номером».', SHARE_KB);
    }
    const phone = normalizePhone(m.contact.phone_number);
    if (!phone) {
      return tgSend(chatId, 'Сервис работает только с номерами Кыргызстана (+996).');
    }
    // один Telegram-аккаунт = один номер
    await db.remove('tg_users', `tg_id=eq.${m.from.id}&phone=neq.${db.q(phone)}`);
    await db.upsert('tg_users', {
      phone, tg_id: m.from.id, chat_id: chatId, name: fullName(m.from), username: m.from.username || null,
    }, 'phone');
    return tgSend(chatId, `Готово, ${fullName(m.from)}! Номер ${phone} подтверждён.\nВернитесь на сайт и нажмите «Получить код» — код придёт сюда.`, { reply_markup: { remove_keyboard: true } });
  }

  const text = (m.text || '').trim();
  if (text.startsWith('/start') || text.startsWith('/help')) {
    return tgSend(chatId, 'Здравствуйте! Это бот «Мой Токмок». Он присылает коды для входа на сайт.\n\nЧтобы начать, поделитесь номером телефона (+996) — нажмите кнопку ниже.', SHARE_KB);
  }
  return tgSend(chatId, 'Код для входа приходит сюда, когда вы запрашиваете его на сайте. Если ещё не делились номером — нажмите /start.');
}

exports.handler = async (event) => {
  if (event.httpMethod === 'GET') {
    const host = event.headers['x-forwarded-host'] || event.headers.host;
    const url = `https://${host}/.netlify/functions/telegram`;
    const res = await fetch(`https://api.telegram.org/bot${TOKEN}/setWebhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, secret_token: WEBHOOK_SECRET, allowed_updates: ['message'] }),
    });
    const data = await res.json().catch(() => ({}));
    return json(200, { webhook: url, telegram: data });
  }

  if (event.httpMethod !== 'POST') return json(405, { error: 'method' });
  if ((event.headers['x-telegram-bot-api-secret-token'] || '') !== WEBHOOK_SECRET) return json(401, { error: 'bad secret' });

  try {
    const update = JSON.parse(event.body || '{}');
    await handleMessage(update.message);
  } catch (e) {
    console.error('telegram webhook error:', e.message);
  }
  return json(200, { ok: true }); // всегда 200, чтобы Telegram не слал повторы
};

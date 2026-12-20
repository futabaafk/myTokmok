'use strict';
const crypto = require('crypto');

const TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
// Номер главного админа задаётся только переменной окружения SUPER_ADMIN_PHONE (в Netlify), в коде его нет.
const SUPER_ADMIN = normalizePhone(process.env.SUPER_ADMIN_PHONE) || '';
if (!SUPER_ADMIN) console.warn('SUPER_ADMIN_PHONE не задан: главного администратора нет');
// Секрет для хэшей и заголовка вебхука выводится из токена бота — отдельных переменных не нужно.
const SECRET = crypto.createHash('sha256').update('tokmok:' + TOKEN).digest('hex');
const WEBHOOK_SECRET = SECRET.slice(0, 48);

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hmac = (s) => crypto.createHmac('sha256', SECRET).update(s).digest('hex');

function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10 && d[0] === '0') d = d.slice(1);
  if (d.length === 9) d = '996' + d;
  return d.length === 12 && d.startsWith('996') ? '+' + d : null;
}

async function tgSend(chatId, text, extra) {
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ chat_id: chatId, text }, extra)),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error('telegram: ' + (data.description || res.status));
  return data;
}

module.exports = { TOKEN, SUPER_ADMIN, WEBHOOK_SECRET, sha, hmac, normalizePhone, tgSend, crypto };

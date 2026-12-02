'use strict';
// Уведомления через Telegram-бота. Любая ошибка здесь не должна ломать основное действие.
const { SUPER_ADMIN, tgSend } = require('./common');
const db = require('./db');

let base = '';
const setBase = (event) => {
  const host = event.headers['x-forwarded-host'] || event.headers.host;
  base = host ? 'https://' + host : '';
};
const link = (hash) => (base ? `\n${base}/#/${hash}` : '');

async function toPhones(phones, text) {
  try {
    const list = Array.from(new Set(phones.filter(Boolean))).slice(0, 300);
    if (!list.length) return;
    const rows = await db.select('tg_users', `phone=in.(${list.map(db.q).join(',')})&select=chat_id`);
    await Promise.allSettled(rows.map((r) => tgSend(r.chat_id, text, { disable_web_page_preview: true })));
  } catch (e) {
    console.error('notify:', e.message);
  }
}

async function adminPhones() {
  const rows = await db.select('admins', 'select=phone');
  return [SUPER_ADMIN].concat(rows.map((r) => r.phone));
}
async function toAdmins(text, exceptPhone) {
  try { await toPhones((await adminPhones()).filter((p) => p !== exceptPhone), text); } catch (e) { console.error('notify:', e.message); }
}
async function toVoters(initiativeId, text) {
  try {
    const v = await db.select('votes', `initiative_id=eq.${initiativeId}&select=phone`);
    await toPhones(v.map((x) => x.phone), text);
  } catch (e) { console.error('notify:', e.message); }
}

module.exports = {
  setBase, link, toPhones, toAdmins, toVoters,
  newPending: (i, author) => toAdmins(`🆕 Новая заявка на модерации: «${i.title}»\nАвтор: ${i.author_name}${link('admin')}`, author),
  resubmitted: (i, author) => toAdmins(`🔁 Автор исправил заявку «${i.title}» и отправил её повторно${link('admin')}`, author),
  approved: (i) => toPhones([i.author_phone], `✅ Ваша инициатива «${i.title}» одобрена и опубликована в ленте. Спасибо!${link('initiatives')}`),
  returned: (i, comment) => toPhones([i.author_phone], `✏️ Заявка «${i.title}» возвращена на доработку.\n\nКомментарий администратора: ${comment}\n\nИсправьте её в профиле и отправьте снова.${link('profile')}`),
  unpublished: (i, comment) => toPhones([i.author_phone], `↩️ Ваша инициатива «${i.title}» снята с публикации и возвращена вам на доработку.\n\nКомментарий администратора: ${comment}\n\nИсправьте её в профиле и отправьте снова — набранные голоса сохранятся.${link('profile')}`),
  rejected: (i, comment) => toPhones([i.author_phone], `❌ Заявка «${i.title}» отклонена.${comment ? '\n\nПричина: ' + comment : ''}`),
  thresholdReached: (i, votes) => Promise.all([
    toPhones([i.author_phone], `🎯 Ваша инициатива «${i.title}» набрала нужное число голосов (${votes}). Администратор подготовит обращение.`),
    toAdmins(`🎯 Инициатива «${i.title}» набрала порог голосов (${votes}). Готова к обращению.${link('admin')}`),
  ]),
  sent: (id, title) => toVoters(id, `📨 По инициативе «${title}» отправлено официальное обращение. Спасибо за вашу поддержку!`),
  resolved: (id, title, comment) => toVoters(id, `🎉 Проблема решена: «${title}»\nЧто сделано: ${comment}${link('results')}`),
};

'use strict';
const { SUPER_ADMIN, sha, hmac, normalizePhone, tgSend, crypto } = require('../lib/common');
const db = require('../lib/db');
const notify = require('../lib/notify');

const CATEGORIES = { hatch: 15, roads: 30, yards: 50, light: 25 };
const SPAM_DAYS = 14;
const DAY = 86400000;
const CODE_TTL = 5 * 60 * 1000;
const SESSION_TTL = 30 * DAY;
const COLS_MY = 'id,title,category,address,description,lat,lng,photo,threshold,moderation,status,created_at,author_name,votes,admin_comment';
const COLS = 'id,title,category,address,description,lat,lng,photo,threshold,moderation,status,created_at,author_name,votes';

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const bad = (msg) => new HttpError(400, msg);
const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s || '');

/* ---------- сессия ---------- */
function getCookie(event, name) {
  const raw = event.headers.cookie || '';
  const m = raw.split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : null;
}
const cookie = (value, maxAge) => `sid=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAge}`;

async function currentUser(event) {
  const token = getCookie(event, 'sid');
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  const rows = await db.select('sessions', `token_hash=eq.${sha(token)}&expires_at=gt.${db.q(new Date().toISOString())}&select=phone`);
  if (!rows.length) return null;
  const phone = rows[0].phone;
  const tg = await db.select('tg_users', `phone=eq.${db.q(phone)}&select=name`);
  const isSuper = phone === SUPER_ADMIN;
  let isAdmin = isSuper;
  if (!isAdmin) isAdmin = (await db.select('admins', `phone=eq.${db.q(phone)}&select=phone`)).length > 0;
  return { phone, name: tg[0] ? tg[0].name : 'Житель', isAdmin, isSuper };
}
const needUser = (u) => { if (!u) throw new HttpError(401, 'Войдите в аккаунт'); return u; };
const needAdmin = (u) => { needUser(u); if (!u.isAdmin) throw new HttpError(403, 'Нет доступа'); return u; };

/* ---------- маппинг ---------- */
const outInit = (r, extra) => Object.assign({
  id: r.id, title: r.title, category: r.category, address: r.address, description: r.description,
  lat: r.lat, lng: r.lng, photo: r.photo, threshold: r.threshold, votes: r.votes,
  moderation: r.moderation, status: r.status, authorName: r.author_name, createdAt: r.created_at,
}, extra);

/* ---------- авторизация ---------- */
async function authRequest(body) {
  const phone = normalizePhone(body.phone);
  if (!phone) throw bad('Введите номер в формате +996 XXX XXX XXX');

  const tg = await db.select('tg_users', `phone=eq.${db.q(phone)}&select=chat_id,name`);
  if (!tg.length) return { status: 'need_bot' }; // бот ещё не знает этот номер

  const prev = await db.select('auth_codes', `phone=eq.${db.q(phone)}&select=created_at`);
  if (prev.length && Date.now() - new Date(prev[0].created_at).getTime() < 60000) {
    throw new HttpError(429, 'Код уже отправлен. Повторить можно через минуту.');
  }
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await db.upsert('auth_codes', {
    phone, code_hash: hmac(phone + ':' + code), attempts: 0,
    expires_at: new Date(Date.now() + CODE_TTL).toISOString(), created_at: new Date().toISOString(),
  }, 'phone');
  try {
    await tgSend(tg[0].chat_id, `Ваш код для входа на «Мой Токмок»: ${code}\nДействует 5 минут. Никому его не сообщайте.`);
  } catch (e) {
    console.error(e.message);
    // пользователь мог заблокировать бота — просим запустить заново
    await db.remove('tg_users', `phone=eq.${db.q(phone)}`);
    return { status: 'need_bot' };
  }
  return { status: 'sent' };
}

async function authVerify(body) {
  const phone = normalizePhone(body.phone);
  const code = String(body.code || '').replace(/\D/g, '');
  if (!phone || code.length !== 6) throw bad('Введите 6-значный код');
  const rows = await db.select('auth_codes', `phone=eq.${db.q(phone)}&select=*`);
  const row = rows[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now()) throw bad('Код устарел. Запросите новый.');
  if (row.attempts >= 5) { await db.remove('auth_codes', `phone=eq.${db.q(phone)}`); throw bad('Слишком много попыток. Запросите новый код.'); }

  const a = Buffer.from(hmac(phone + ':' + code));
  const b = Buffer.from(row.code_hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    await db.update('auth_codes', `phone=eq.${db.q(phone)}`, { attempts: row.attempts + 1 });
    throw bad('Неверный код');
  }
  await db.remove('auth_codes', `phone=eq.${db.q(phone)}`);
  const token = crypto.randomBytes(32).toString('hex');
  await db.insert('sessions', { token_hash: sha(token), phone, expires_at: new Date(Date.now() + SESSION_TTL).toISOString() }, 'return=minimal');
  await db.remove('sessions', `expires_at=lt.${db.q(new Date().toISOString())}`); // уборка старых
  return { token };
}

/* ---------- профиль ---------- */
async function meInfo(u) {
  const last = await db.select('initiatives', `author_phone=eq.${db.q(u.phone)}&select=created_at&order=created_at.desc&limit=1`);
  const out = { name: u.name, phone: u.phone, isAdmin: u.isAdmin, isSuper: u.isSuper, lastSubmit: last[0] ? new Date(last[0].created_at).getTime() : 0 };
  if (u.isSuper) out.superPhone = SUPER_ADMIN;
  return out;
}

/* ---------- инициативы ---------- */
async function listInitiatives(u) {
  const list = await db.select('initiatives_v', `moderation=eq.approved&select=${COLS}&order=created_at.desc`);
  let voted = new Set();
  let mine = [];
  if (u) {
    voted = new Set((await db.select('votes', `phone=eq.${db.q(u.phone)}&select=initiative_id`)).map((v) => v.initiative_id));
    mine = await db.select('initiatives_v', `moderation=in.(pending,returned)&author_phone=eq.${db.q(u.phone)}&select=${COLS_MY}`);
  }
  return list.map((r) => outInit(r, { voted: voted.has(r.id) }))
    .concat(mine.map((r) => outInit(r, { voted: true, mine: true, adminComment: r.admin_comment || null })));
}

async function createInitiative(u, b) {
  const category = String(b.category || '');
  const title = String(b.title || '').trim();
  const description = String(b.description || '').trim();
  const address = String(b.address || '').trim();
  const lat = Number(b.lat), lng = Number(b.lng);
  if (!CATEGORIES[category]) throw bad('Выберите категорию');
  if (title.length < 5 || title.length > 80) throw bad('Заголовок: от 5 до 80 символов');
  if (description.length < 10 || description.length > 600) throw bad('Описание: от 10 до 600 символов');
  if (address.length < 3 || address.length > 120) throw bad('Укажите адрес в Токмоке');
  if (!(lat > 42.5 && lat < 43.2 && lng > 74.9 && lng < 75.7)) throw bad('Точка должна быть в районе Токмока');
  let photo = null;
  if (b.photo) {
    if (typeof b.photo !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(b.photo)) throw bad('Недопустимое изображение');
    if (b.photo.length > 1500000) throw bad('Фото слишком большое');
    photo = b.photo;
  }
  const since = new Date(Date.now() - SPAM_DAYS * DAY).toISOString();
  const recent = await db.select('initiatives', `author_phone=eq.${db.q(u.phone)}&created_at=gt.${db.q(since)}&select=id&limit=1`);
  if (recent.length) throw new HttpError(429, 'Вы уже подавали инициативу недавно. Попробуйте позже.');

  const [row] = await db.insert('initiatives', {
    title, category, address, description, lat, lng, photo, threshold: CATEGORIES[category],
    author_phone: u.phone, author_name: u.name,
  });
  await db.insert('votes', { initiative_id: row.id, phone: u.phone }, 'return=minimal'); // голос автора
  await notify.newPending(row, u.phone);
  return { id: row.id };
}

async function vote(u, id) {
  if (!isUuid(id)) throw bad('Некорректный id');
  const rows = await db.select('initiatives', `id=eq.${id}&moderation=eq.approved&status=eq.open&select=id,title,threshold,author_phone`);
  if (!rows.length) throw new HttpError(404, 'Голосование по этой инициативе закрыто');
  try {
    await db.insert('votes', { initiative_id: id, phone: u.phone }, 'return=minimal');
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Вы уже поддержали эту инициативу');
    throw e;
  }
  const r = await db.select('initiatives_v', `id=eq.${id}&select=votes`);
  return { ok: true, votes: r[0].votes };
}

async function unvote(u, id) {
  if (!isUuid(id)) throw bad('Некорректный id');
  const rows = await db.select('initiatives', `id=eq.${id}&moderation=eq.approved&status=eq.open&select=id`);
  if (!rows.length) throw new HttpError(409, 'Голосование по этой инициативе закрыто, голос отменить нельзя');
  await db.remove('votes', `initiative_id=eq.${id}&phone=eq.${db.q(u.phone)}`);
  const r = await db.select('initiatives_v', `id=eq.${id}&select=votes`);
  if (r[0].votes === rows[0].threshold) await notify.thresholdReached(rows[0], r[0].votes);
  return { ok: true, votes: r[0].votes };
}

async function listMine(u) {
  const rows = await db.select('initiatives_v', `author_phone=eq.${db.q(u.phone)}&select=${COLS_MY}&order=created_at.desc`);
  return rows.map((r) => outInit(r, { mine: true, voted: true, adminComment: r.admin_comment || null }));
}

function validPhoto(v) {
  if (typeof v !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(v)) throw bad('Недопустимое изображение');
  if (v.length > 1500000) throw bad('Фото слишком большое');
  return v;
}

async function myEdit(u, id, b) {
  if (!isUuid(id)) throw bad('Некорректный id');
  const rows = await db.select('initiatives', `id=eq.${id}&author_phone=eq.${db.q(u.phone)}&select=id,moderation`);
  if (!rows.length) throw new HttpError(404, 'Инициатива не найдена');
  if (rows[0].moderation !== 'returned') throw new HttpError(403, 'Редактировать можно только заявку, которую вернул администратор');
  const category = String(b.category || '');
  const title = String(b.title || '').trim();
  const description = String(b.description || '').trim();
  const address = String(b.address || '').trim();
  if (!CATEGORIES[category]) throw bad('Выберите категорию');
  if (title.length < 5 || title.length > 80) throw bad('Заголовок: от 5 до 80 символов');
  if (description.length < 10 || description.length > 600) throw bad('Описание: от 10 до 600 символов');
  if (address.length < 3 || address.length > 120) throw bad('Укажите адрес в Токмоке');
  const patch = { title, category, address, description, threshold: CATEGORIES[category], moderation: 'pending', admin_comment: null };
  if (b.photo) patch.photo = validPhoto(b.photo);
  await db.update('initiatives', `id=eq.${id}`, patch);
  await notify.resubmitted({ title }, u.phone);
  return { ok: true };
}

async function listResults() {
  const rows = await db.select('results', 'select=*&order=created_at.desc');
  return rows.map((r) => ({
    id: r.id, title: r.title, address: r.address, category: r.category, comment: r.comment,
    before: r.before_photo, after: r.after_photo, date: new Date(r.created_at).getTime(),
  }));
}

/* ---------- админ ---------- */
async function adminPending() {
  const rows = await db.select('initiatives_v', `moderation=eq.pending&select=${COLS},author_phone&order=created_at.asc`);
  return rows.map((r) => outInit(r, { authorPhone: r.author_phone }));
}

async function adminSetStatus(id, b) {
  if (!isUuid(id)) throw bad('Некорректный id');
  const rows = await db.select('initiatives_v', `id=eq.${id}&select=*`);
  const i = rows[0];
  if (!i) throw new HttpError(404, 'Инициатива не найдена');
  const status = b.status;

  if (status === 'approved' || status === 'rejected' || status === 'returned') {
    if (i.moderation !== 'pending') throw bad('Заявка уже обработана');
    const comment = String(b.comment || '').trim();
    if (comment.length > 500) throw bad('Комментарий: до 500 символов');
    if (status === 'returned' && comment.length < 5) throw bad('Напишите, что нужно исправить (минимум 5 символов)');
    await db.update('initiatives', `id=eq.${id}`, { moderation: status, admin_comment: status === 'approved' ? null : (comment || null) });
    if (status === 'approved') await notify.approved(i);
    else if (status === 'returned') await notify.returned(i, comment);
    else await notify.rejected(i, comment);
  } else if (status === 'unpublish') {
    if (i.moderation !== 'approved' || i.status !== 'open') throw bad('Снять с публикации можно только открытую инициативу');
    const comment = String(b.comment || '').trim();
    if (comment.length < 5 || comment.length > 500) throw bad('Напишите, что нужно исправить (5–500 символов)');
    await db.update('initiatives', `id=eq.${id}`, { moderation: 'returned', admin_comment: comment });
    await notify.unpublished(i, comment);
  } else if (status === 'sent') {
    if (i.moderation !== 'approved' || i.votes < i.threshold) throw bad('Порог голосов ещё не набран');
    await db.update('initiatives', `id=eq.${id}`, { status: 'sent' });
    await notify.sent(id, i.title);
  } else if (status === 'resolved') {
    if (i.moderation !== 'approved') throw bad('Инициатива не опубликована');
    if (i.status === 'resolved') throw bad('Уже перенесено в «Итоги»');
    const comment = String(b.comment || '').trim();
    if (comment.length < 5 || comment.length > 400) throw bad('Опишите, что сделано (5–400 символов)');
    let after = null;
    if (b.afterPhoto) {
      if (typeof b.afterPhoto !== 'string' || !/^data:image\/(jpeg|png|webp|gif);base64,/.test(b.afterPhoto) || b.afterPhoto.length > 1500000) throw bad('Недопустимое фото');
      after = b.afterPhoto;
    }
    await db.insert('results', { initiative_id: id, title: i.title, address: i.address, category: i.category, comment, before_photo: i.photo, after_photo: after }, 'return=minimal');
    await db.update('initiatives', `id=eq.${id}`, { status: 'resolved' });
    await notify.resolved(id, i.title, comment);
  } else {
    throw bad('Неизвестный статус');
  }
  return { ok: true };
}

async function adminEdit(id, b) {
  if (!isUuid(id)) throw bad('Некорректный id');
  const category = String(b.category || '');
  const title = String(b.title || '').trim();
  const description = String(b.description || '').trim();
  const address = String(b.address || '').trim();
  if (!CATEGORIES[category]) throw bad('Выберите категорию');
  if (title.length < 5 || title.length > 80) throw bad('Заголовок: от 5 до 80 символов');
  if (description.length < 10 || description.length > 600) throw bad('Описание: от 10 до 600 символов');
  if (address.length < 3 || address.length > 120) throw bad('Укажите адрес в Токмоке');
  const rows = await db.update('initiatives', `id=eq.${id}`, { title, category, address, description, threshold: CATEGORIES[category] });
  if (!rows.length) throw new HttpError(404, 'Инициатива не найдена');
  return { ok: true, threshold: CATEGORIES[category] };
}

async function adminDelete(id) {
  if (!isUuid(id)) throw bad('Некорректный id');
  await db.remove('initiatives', `id=eq.${id}`); // голоса удаляются каскадом
  return { ok: true };
}

async function adminList() {
  const rows = await db.select('admins', 'select=phone&order=created_at.asc');
  return { admins: rows.map((r) => r.phone) };
}

/* ---------- роутер ---------- */
async function route(event) {
  const path = event.path.replace(/^\/(\.netlify\/functions\/api|api)/, '').replace(/\/+$/, '') || '/';
  const method = event.httpMethod;
  notify.setBase(event);
  let body = {};
  if (event.body) { try { body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString() : event.body); } catch (e) { throw bad('Некорректный JSON'); } }
  let m;

  if (method === 'GET' && path === '/health') {
    const env = { TELEGRAM_BOT_TOKEN: !!process.env.TELEGRAM_BOT_TOKEN, SUPABASE_URL: !!process.env.SUPABASE_URL, SUPABASE_SERVICE_KEY: !!process.env.SUPABASE_SERVICE_KEY };
    let dbStatus = 'ok';
    try { await db.select('results', 'select=id&limit=1'); } catch (e) { dbStatus = e.message + (e.code ? ' [' + e.code + ']' : ''); }
    return { data: { env, db: dbStatus } };
  }
  if (method === 'POST' && path === '/auth/request') return { data: await authRequest(body) };
  if (method === 'POST' && path === '/auth/verify') {
    const { token } = await authVerify(body);
    const u = await currentUserFromToken(token);
    return { data: { user: u }, cookie: cookie(token, SESSION_TTL / 1000) };
  }
  if (method === 'POST' && path === '/auth/logout') {
    const t = getCookie(event, 'sid');
    if (t && /^[0-9a-f]{64}$/.test(t)) await db.remove('sessions', `token_hash=eq.${sha(t)}`);
    return { data: { ok: true }, cookie: cookie('', 0) };
  }

  const u = await currentUser(event);
  if (method === 'GET' && path === '/me') return { data: { user: u ? await meInfo(u) : null } };
  if (method === 'GET' && path === '/initiatives') return { data: await listInitiatives(u) };
  if (method === 'GET' && path === '/results') return { data: await listResults() };
  if (method === 'POST' && path === '/initiatives') return { data: await createInitiative(needUser(u), body) };
  if (method === 'POST' && (m = path.match(/^\/initiatives\/([^/]+)\/vote$/))) return { data: await vote(needUser(u), m[1]) };
  if (method === 'DELETE' && (m = path.match(/^\/initiatives\/([^/]+)\/vote$/))) return { data: await unvote(needUser(u), m[1]) };
  if (method === 'GET' && path === '/my/initiatives') return { data: await listMine(needUser(u)) };
  if (method === 'PATCH' && (m = path.match(/^\/my\/initiatives\/([^/]+)$/))) return { data: await myEdit(needUser(u), m[1], body) };

  if (path.startsWith('/admin/')) {
    needAdmin(u);
    if (method === 'GET' && path === '/admin/pending') return { data: await adminPending() };
    if (method === 'PATCH' && (m = path.match(/^\/admin\/initiatives\/([^/]+)\/status$/))) return { data: await adminSetStatus(m[1], body) };
    if (method === 'PATCH' && (m = path.match(/^\/admin\/initiatives\/([^/]+)$/))) return { data: await adminEdit(m[1], body) };
    if (method === 'DELETE' && (m = path.match(/^\/admin\/initiatives\/([^/]+)$/))) return { data: await adminDelete(m[1]) };
    if (method === 'GET' && path === '/admin/admins') { if (!u.isSuper) throw new HttpError(403, 'Нет доступа'); return { data: await adminList() }; }
    if (method === 'POST' && path === '/admin/admins') {
      if (!u.isSuper) throw new HttpError(403, 'Нет доступа');
      const phone = normalizePhone(body.phone);
      if (!phone) throw bad('Введите номер в формате +996 XXX XXX XXX');
      if (phone === SUPER_ADMIN) throw bad('Это главный админ');
      await db.upsert('admins', { phone }, 'phone');
      return { data: { ok: true } };
    }
    if (method === 'DELETE' && (m = path.match(/^\/admin\/admins\/(.+)$/))) {
      if (!u.isSuper) throw new HttpError(403, 'Нет доступа');
      const phone = normalizePhone(decodeURIComponent(m[1]));
      if (!phone || phone === SUPER_ADMIN) throw bad('Нельзя удалить');
      await db.remove('admins', `phone=eq.${db.q(phone)}`);
      return { data: { ok: true } };
    }
  }
  throw new HttpError(404, 'Не найдено');
}

async function currentUserFromToken(token) {
  const fake = { headers: { cookie: 'sid=' + token } };
  const u = await currentUser(fake);
  return u ? meInfo(u) : null;
}

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  try {
    const r = await route(event);
    if (r.cookie) headers['Set-Cookie'] = r.cookie;
    return { statusCode: 200, headers, body: JSON.stringify(r.data) };
  } catch (e) {
    if (!(e instanceof HttpError)) console.error(e);
    const status = e instanceof HttpError ? e.status : 500;
    return { statusCode: status, headers, body: JSON.stringify({ error: e instanceof HttpError ? e.message : 'Ошибка сервера' }) };
  }
};

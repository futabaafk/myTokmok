'use strict';
// Минимальный клиент Supabase (PostgREST) на fetch — без зависимостей.
const URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_SERVICE_KEY || '';

async function sb(method, table, { query = '', body, prefer } = {}) {
  if (!URL || !KEY) throw Object.assign(new Error('Supabase не настроен'), { status: 500 });
  // Новые ключи Supabase (sb_secret_...) — не JWT, их передают только в apikey.
  const headers = { apikey: KEY, 'Content-Type': 'application/json', Prefer: prefer || 'return=representation' };
  if (!KEY.startsWith('sb_')) headers.Authorization = 'Bearer ' + KEY;
  let res;
  try {
    res = await fetch(`${URL}/rest/v1/${table}${query}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (e) {
    throw Object.assign(new Error('Не удалось подключиться к Supabase (проверьте SUPABASE_URL): ' + e.message), { status: 500 });
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.message) || 'Ошибка базы данных');
    err.code = data && data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

module.exports = {
  q: encodeURIComponent,
  select: (table, query) => sb('GET', table, { query: '?' + query }),
  insert: (table, row, prefer) => sb('POST', table, { body: row, prefer }),
  upsert: (table, row, onConflict) =>
    sb('POST', table, { query: '?on_conflict=' + onConflict, body: row, prefer: 'resolution=merge-duplicates,return=minimal' }),
  update: (table, query, patch) => sb('PATCH', table, { query: '?' + query, body: patch }),
  remove: (table, query) => sb('DELETE', table, { query: '?' + query, prefer: 'return=minimal' }),
};

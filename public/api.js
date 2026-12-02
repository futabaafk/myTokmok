/* =====================================================================
   api.js — все запросы к серверу (Netlify Functions, база — Supabase).
   Сессия хранится в httpOnly-cookie, токена бота в браузере нет.
   ===================================================================== */
(() => {
  'use strict';

  async function request(method, path, body) {
    let res;
    try {
      res = await fetch('/api' + path, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        credentials: 'same-origin',
      });
    } catch (e) {
      throw new Error('Нет связи с сервером. Проверьте интернет.');
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.error) || 'Ошибка ' + res.status);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const enc = encodeURIComponent;

  window.TokmokAPI = {
    // Вход по коду из Telegram-бота
    requestCode: (phone) => request('POST', '/auth/request', { phone }),      // -> { status: 'sent' | 'need_bot' }
    verifyCode: (phone, code) => request('POST', '/auth/verify', { phone, code }), // -> { user }
    me: () => request('GET', '/me'),                                           // -> { user | null }
    logout: () => request('POST', '/auth/logout'),

    // Инициативы
    listInitiatives: () => request('GET', '/initiatives'),
    listResults: () => request('GET', '/results'),
    createInitiative: (payload) => request('POST', '/initiatives', payload),
    vote: (id) => request('POST', '/initiatives/' + enc(id) + '/vote'),
    unvote: (id) => request('DELETE', '/initiatives/' + enc(id) + '/vote'),
    myInitiatives: () => request('GET', '/my/initiatives'),
    myEdit: (id, payload) => request('PATCH', '/my/initiatives/' + enc(id), payload),

    // Админ
    adminPending: () => request('GET', '/admin/pending'),
    adminSetStatus: (id, status, extra) => request('PATCH', '/admin/initiatives/' + enc(id) + '/status', Object.assign({ status }, extra)),
    adminEdit: (id, payload) => request('PATCH', '/admin/initiatives/' + enc(id), payload),
    adminDelete: (id) => request('DELETE', '/admin/initiatives/' + enc(id)),
    adminList: () => request('GET', '/admin/admins'),
    adminAdd: (phone) => request('POST', '/admin/admins', { phone }),
    adminRemove: (phone) => request('DELETE', '/admin/admins/' + enc(phone)),
  };
})();

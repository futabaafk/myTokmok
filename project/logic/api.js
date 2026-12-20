/* =====================================================================
   api.js — РАБОТА С API: все запросы к серверу (Netlify Functions + Supabase).
   Сессия хранится в httpOnly-cookie, токена бота в браузере нет.

   • ApiError — своя ошибка с HTTP-статусом и понятным текстом;
   • события api:loading — по ним интерфейс показывает полосу загрузки;
   • CRUD: Create (POST), Read (GET), Update (PATCH), Delete (DELETE).
   ===================================================================== */
(() => {
  'use strict';

  class ApiError extends Error {
    constructor(message, status) {
      super(message);
      this.name = 'ApiError';
      this.status = status || 0;
    }
  }

  // Человекочитаемые сообщения по HTTP-статусу (если сервер не прислал свой текст)
  const STATUS_TEXT = {
    400: 'Проверьте введённые данные',
    401: 'Войдите в аккаунт',
    403: 'Нет доступа',
    404: 'Не найдено',
    409: 'Действие уже выполнено',
    429: 'Слишком часто. Попробуйте чуть позже',
    500: 'Ошибка сервера. Попробуйте позже',
  };

  // Счётчик активных запросов: пока он > 0, показываем индикатор загрузки.
  let pending = 0;
  const notify = () => document.dispatchEvent(new CustomEvent('api:loading', { detail: { pending } }));

  async function request(method, path, body) {
    pending++; notify();
    try {
      let res;
      try {
        res = await fetch('/api' + path, {
          method,
          headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          credentials: 'same-origin',
        });
      } catch (e) {
        throw new ApiError('Нет связи с сервером. Проверьте интернет.', 0);
      }
      const data = await res.json().catch(() => null); // тело может быть не JSON
      if (!res.ok) {
        throw new ApiError((data && data.error) || STATUS_TEXT[res.status] || 'Ошибка ' + res.status, res.status);
      }
      return data;
    } finally {
      pending--; notify(); // выполняется и при успехе, и при ошибке
    }
  }

  const enc = encodeURIComponent;

  window.TokmokAPI = {
    ApiError,

    // --- Вход по коду из Telegram-бота ---
    requestCode: (phone) => request('POST', '/auth/request', { phone }),
    verifyCode: (phone, code) => request('POST', '/auth/verify', { phone, code }),
    me: () => request('GET', '/me'),
    logout: () => request('POST', '/auth/logout'),

    // --- CRUD инициатив ---
    listInitiatives: () => request('GET', '/initiatives'),                                   // Read
    createInitiative: (payload) => request('POST', '/initiatives', payload),                  // Create
    myInitiatives: () => request('GET', '/my/initiatives'),                                   // Read (свои)
    myEdit: (id, payload) => request('PATCH', '/my/initiatives/' + enc(id), payload),         // Update (автор)
    adminEdit: (id, payload) => request('PATCH', '/admin/initiatives/' + enc(id), payload),   // Update (админ)
    adminDelete: (id) => request('DELETE', '/admin/initiatives/' + enc(id)),                  // Delete
    adminSetStatus: (id, status, extra) =>
      request('PATCH', '/admin/initiatives/' + enc(id) + '/status', Object.assign({ status }, extra)),
    listResults: () => request('GET', '/results'),

    // --- Голоса: создать и удалить ---
    vote: (id) => request('POST', '/initiatives/' + enc(id) + '/vote'),
    unvote: (id) => request('DELETE', '/initiatives/' + enc(id) + '/vote'),

    // --- Администраторы ---
    adminPending: () => request('GET', '/admin/pending'),
    adminList: () => request('GET', '/admin/admins'),
    adminAdd: (phone) => request('POST', '/admin/admins', { phone }),
    adminRemove: (phone) => request('DELETE', '/admin/admins/' + enc(phone)),
  };
})();

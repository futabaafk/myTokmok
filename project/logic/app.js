(() => {
  'use strict';

  /* =====================================================================
     Константы
     ===================================================================== */
  const API = window.TokmokAPI;
  const V = window.Validators; // регулярные выражения и проверки: logic/validators.js
  const CENTER = [42.8419, 75.3015];
  const SPAM_DAYS = 14;
  const DAY = 24 * 60 * 60 * 1000;

  const CATEGORIES = {
    hatch: { label: 'ЖКХ/Люки',        icon: '🕳️', threshold: 15, colors: ['#475569', '#94a3b8'] },
    roads: { label: 'Дороги',          icon: '🛣️', threshold: 30, colors: ['#b45309', '#fbbf24'] },
    yards: { label: 'Дворы/Площадки',  icon: '🌳', threshold: 50, colors: ['#15803d', '#86efac'] },
    light: { label: 'Освещение',       icon: '💡', threshold: 25, colors: ['#1d4ed8', '#93c5fd'] },
  };
  const STATUSES = {
    collecting: { label: 'Сбор голосов', tone: 'blue' },
    ready:      { label: 'Порог набран', tone: 'green' },
    sent:       { label: 'Отправлено',   tone: 'violet' },
    resolved:   { label: 'Решено',       tone: 'gray' },
  };
  const CAT_FILTERS = [['all', 'Все'], ['hatch', 'ЖКХ/Люки'], ['roads', 'Дороги'], ['yards', 'Дворы/Площадки'], ['light', 'Освещение']];
  const STATUS_FILTERS = [['all', 'Все'], ['collecting', 'Сбор голосов'], ['ready', 'Порог набран'], ['sent', 'Отправлено'], ['resolved', 'Решено']];

  const FAQ = [
    ['Нужен ли аккаунт?', 'Читать ленту и «Итоги» можно без входа. Чтобы добавить инициативу или поддержать чужую, нужно войти: вход подтверждается номером телефона +996 через Telegram-бота.'],
    ['Зачем нужен Telegram-бот?', 'Бот @tokmokBot присылает код для входа и подтверждает, что за аккаунтом стоит реальный номер телефона. Так мы защищаемся от спама и накрутки голосов: один номер — один голос.'],
    ['Как добавить инициативу?', 'Нажмите «Добавить инициативу» на главной странице, выберите категорию, опишите проблему, приложите фото, укажите адрес и отметьте точку на карте.'],
    ['Что происходит после отправки?', 'Заявку проверяет администратор. Если всё в порядке, она публикуется в ленте и жители начинают голосовать. Спам и нецензурные заявки отклоняются.'],
    ['Почему у разных проблем разный порог голосов?', 'Порог зависит от категории: ЖКХ/Люки — 15 голосов, Освещение — 25, Дороги — 30, Дворы/Площадки — 50.'],
    ['Что происходит, когда порог набран?', 'Администратор оформляет официальное коллективное обращение в мэрию г. Токмок на основании Закона КР «О порядке рассмотрения обращений граждан» и отмечает инициативу как «Отправлено».'],
    ['Можно ли голосовать несколько раз?', 'Нет. Один человек — один голос за каждую инициативу.'],
    ['Почему можно подавать только одну инициативу в 14 дней?', 'Это защита от спама: так карта не забивается однотипными заявками. Правило действует для каждого номера телефона.'],
    ['Что такое «Итоги»?', 'Раздел, где публикуются решённые проблемы в формате «Было / Стало» — с фото, датой и комментарием о проделанной работе.'],
    ['Проблема опасна прямо сейчас — что делать?', 'Если есть угроза жизни или здоровью, звоните в экстренную службу по номеру 112. Платформа не заменяет срочный вызов.'],
    ['Где хранятся мои данные?', 'Инициативы и голоса хранятся на сервере проекта. Публично показывается только ваше имя из Telegram; номер телефона видят лишь администраторы.'],
  ];

  /* =====================================================================
     Утилиты
     ===================================================================== */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtDate = (ts) => new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });

  const ICON_GUEST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-3.3 3.6-5.5 8-5.5s8 2.2 8 5.5" stroke-linecap="round"/></svg>';

  /** Картинка-заглушка (kind: problem | before | after) */
  function ph(cat, kind = 'problem') {
    const c = CATEGORIES[cat] || CATEGORIES.hatch;
    const grad = kind === 'after' ? ['#16a34a', '#bbf7d0'] : kind === 'before' ? ['#334155', '#94a3b8'] : c.colors;
    const icon = kind === 'after' ? '✅' : c.icon;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
      `<stop offset="0" stop-color="${grad[0]}"/><stop offset="1" stop-color="${grad[1]}"/></linearGradient></defs>` +
      `<rect width="800" height="600" fill="url(#g)"/><text x="400" y="360" font-size="190" text-anchor="middle">${icon}</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function resizeImage(file, max = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('read'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('image'));
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k);
          c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* =====================================================================
     Состояние (данные приходят с сервера)
     ===================================================================== */
  let state = { initiatives: [], results: [], user: null, adminPhones: [], mine: [] };
  const ui = { cat: 'all', status: 'all', next: null, point: null, photo: null, adminTab: 'pending', resultFor: null, prevHash: '#/', authPhone: null, busy: false };

  /* =====================================================================
     Доменная логика
     ===================================================================== */
  /* ---------- Телефоны и роли ---------- */
  const normalizePhone = V.normalizePhone;
  const fmtPhone = (p) => V.formatPhone(p) || p || '';
  const isSuper = () => !!state.user && !!state.user.isSuper;
  const isAdmin = () => !!state.user && !!state.user.isAdmin;
  const superPhone = () => (state.user && state.user.superPhone) || '';
  const fail = (e) => toast(e && e.message ? e.message : 'Ошибка', 'error');

  const find = (id) => state.initiatives.find((i) => i.id === id);
  function statusOf(i) {
    if (i.status === 'sent' || i.status === 'resolved') return i.status;
    return i.votes >= i.threshold ? 'ready' : 'collecting';
  }
  const hasVoted = (id) => { const i = find(id); return !!state.user && !!i && !!i.voted; };
  const approved = () => state.initiatives.filter((i) => i.moderation === 'approved');
  function spamWait() {
    const last = state.user && state.user.lastSubmit;
    if (!last) return 0;
    const left = SPAM_DAYS * DAY - (Date.now() - last);
    return left > 0 ? Math.ceil(left / DAY) : 0;
  }

  /* =====================================================================
     Уведомления и модалки
     ===================================================================== */
  function toast(msg, type = 'info') {
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.textContent = msg;
    $('#toasts').appendChild(t);
    requestAnimationFrame(() => t.classList.add('show'));
    setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, 3300);
  }
  /* ---------- LOADING: состояние загрузки кнопки (блокировка + спиннер) ---------- */
  function btnLoading(target, text) {
    const b = typeof target === 'string' ? $(target) : target;
    if (!b) return () => {};
    const old = b.textContent;
    b.disabled = true;
    b.classList.add('is-loading');
    if (text) b.textContent = text;
    return () => { b.disabled = false; b.classList.remove('is-loading'); b.textContent = old; };
  }
  async function withBtn(target, text, fn) {
    const done = btnLoading(target, text);
    try { await fn(); } finally { done(); }
  }

  function openModal(name) {
    $('#modal-' + name).hidden = false;
    document.body.classList.add('modal-open');
  }
  function closeModal(name) {
    const m = $('#modal-' + name);
    if (!m || m.hidden) return;
    m.hidden = true;
    if (!$$('.modal-backdrop').some((x) => !x.hidden)) document.body.classList.remove('modal-open');
    if (name === 'mapview') destroyMap('view');
    if (name === 'mappick') destroyMap('pick');
  }
  const setError = (id, msg) => { $('#' + id + '-error').textContent = msg || ''; };

  /* =====================================================================
     Карты (открываются только в модальных окнах)
     ===================================================================== */
  const maps = { view: null, pick: null };

  function makeMap(kind, elId, center, zoom) {
    const el = $('#' + elId);
    el.innerHTML = '';
    if (typeof L === 'undefined') {
      el.innerHTML = '<div class="map-error">Не удалось загрузить карту. Проверьте интернет-соединение и обновите страницу.</div>';
      return null;
    }
    const m = L.map(elId).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    maps[kind] = m;
    setTimeout(() => m.invalidateSize(), 60);
    return m;
  }
  function destroyMap(kind) {
    if (maps[kind]) { maps[kind].remove(); maps[kind] = null; }
  }
  function pinIcon(tone, icon) {
    return L.divIcon({
      className: 'pin-icon',
      html: `<div class="pin pin-${tone}"><span>${icon}</span></div>`,
      iconSize: [34, 34], iconAnchor: [17, 42], popupAnchor: [0, -40],
    });
  }

  function openMapView(id) {
    const i = find(id);
    if (!i) return;
    $('#mapview-title').textContent = i.title;
    $('#mapview-addr').textContent = '📍 ' + i.address + ', г. Токмок';
    openModal('mapview');
    const m = makeMap('view', 'map-view', [i.lat, i.lng], 16);
    if (m) L.marker([i.lat, i.lng], { icon: pinIcon(STATUSES[statusOf(i)].tone, CATEGORIES[i.category].icon) }).addTo(m);
  }

  let pickMarker = null;
  let pickTemp = null;
  let pickApi = null;
  function openMapPick() {
    pickTemp = ui.point ? { ...ui.point } : null;
    $('#btn-confirm-point').disabled = !pickTemp;
    openModal('mappick');
    const m = makeMap('pick', 'map-pick', pickTemp ? [pickTemp.lat, pickTemp.lng] : CENTER, pickTemp ? 17 : 14);
    if (!m) return;
    approved().forEach((i) => {
      L.marker([i.lat, i.lng], { icon: pinIcon('gray', CATEGORIES[i.category].icon), title: i.title, interactive: true })
        .bindTooltip(esc(i.title)).addTo(m);
    });
    pickMarker = null;
    const put = (ll) => {
      pickTemp = { lat: +ll.lat.toFixed(6), lng: +ll.lng.toFixed(6) };
      if (pickMarker) pickMarker.setLatLng(ll);
      else pickMarker = L.marker(ll, { icon: pinIcon('amber', '📍'), zIndexOffset: 1000 }).addTo(m);
      $('#btn-confirm-point').disabled = false;
    };
    if (pickTemp) put(pickTemp);
    m.on('click', (e) => put(e.latlng));
    pickApi = { m, put };
    $('#addr-q').value = '';
    $('#addr-results').innerHTML = '';
    $('#addr-results').hidden = true;
  }

  // Поиск адреса через Nominatim (геокодер OpenStreetMap, бесплатный, без ключа).
  async function nominatim(params) {
    const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams(Object.assign({ format: 'jsonv2', limit: '6', 'accept-language': 'ru', countrycodes: 'kg' }, params));
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('search');
    return res.json();
  }
  async function searchAddress() {
    const q = $('#addr-q').value.trim();
    const box = $('#addr-results');
    if (q.length < 3 || !pickApi) return;
    box.hidden = false;
    box.innerHTML = '<div class="addr-empty">Ищем…</div>';
    try {
      // сначала внутри Токмока, затем шире по запросу «… Токмок»
      let list = await nominatim({ q, viewbox: '75.15,42.95,75.45,42.73', bounded: '1' });
      if (!list.length) list = await nominatim({ q: /токмок/i.test(q) ? q : q + ', Токмок' });
      if (!list.length) { box.innerHTML = '<div class="addr-empty">Ничего не найдено. Попробуйте иначе (например, только улицу) или отметьте точку на карте вручную.</div>'; return; }
      box.innerHTML = list.map((r, n) => `<button type="button" class="addr-item" data-n="${n}">${esc(r.display_name.split(', ').slice(0, 4).join(', '))}</button>`).join('');
      box.onclick = (e) => {
        const b = e.target.closest('.addr-item');
        if (!b || !pickApi) return;
        const r = list[+b.dataset.n];
        const ll = L.latLng(+r.lat, +r.lon);
        pickApi.m.setView(ll, 18);
        pickApi.put(ll);
        box.hidden = true;
      };
    } catch (e) {
      box.innerHTML = '<div class="addr-empty">Поиск сейчас недоступен. Отметьте точку на карте вручную.</div>';
    }
  }
  function confirmPoint() {
    if (!pickTemp) return;
    ui.point = pickTemp;
    closeModal('mappick');
    updatePointStatus();
    setError('add', '');
  }
  function updatePointStatus() {
    const el = $('#point-status');
    el.classList.toggle('ok', !!ui.point);
    el.textContent = ui.point ? `Точка выбрана: ${ui.point.lat.toFixed(5)}, ${ui.point.lng.toFixed(5)}` : 'Точка не выбрана';
    $('#btn-pick').textContent = ui.point ? 'Изменить точку на карте' : 'Указать точку на карте';
  }

  /* =====================================================================
     Рендеринг
     ===================================================================== */
  function renderHeader() {
    const u = state.user;
    const btn = $('#profile-btn');
    btn.classList.toggle('is-user', !!u);
    btn.classList.toggle('is-admin', isAdmin());
    btn.innerHTML = u ? esc(u.name.trim().charAt(0).toUpperCase()) : ICON_GUEST;
    btn.setAttribute('aria-label', u ? 'Профиль: ' + u.name : 'Войти');
    $('#admin-pill').hidden = !isAdmin();
    $('#admin-pill').textContent = isSuper() ? 'Главный админ' : 'Админ';

    $('#profile-menu').innerHTML =
      (u
        ? `<div class="who">${esc(u.name)}<small>${esc(fmtPhone(u.phone))}${isAdmin() ? ' · ' + (isSuper() ? 'главный админ' : 'админ') : ''}</small></div>`
        : '<div class="who">Гость<small>Вы не вошли</small></div>') +
      (u
        ? '<button class="item" type="button" data-user="logout">Выйти</button>'
        : '<button class="item" type="button" data-auth>Войти</button>') +
      (u ? '<a class="item" href="#/profile">Мой профиль</a>' : '') +
      (isAdmin() ? '<a class="item" href="#/admin">Админ-панель</a>' : '');
  }

  function renderHome() {
    $('#hero').innerHTML = state.user
      ? `<h1>Здравствуйте, ${esc(state.user.name)}</h1>
         <p>Отметьте проблему в Токмоке или поддержите инициативы соседей.</p>
         <div class="hero-actions">
           <a class="hero-btn primary" href="#/add">Добавить инициативу</a>
           <a class="hero-btn" href="#/initiatives">Смотреть инициативы</a>
         </div>`
      : `<h1>Город меняется, когда его жители говорят вместе</h1>
         <p>«Мой Токмок» — платформа городских инициатив: отметьте проблему, соберите голоса соседей и добейтесь решения.</p>
         <div class="hero-actions">
           <button class="hero-btn primary" type="button" data-auth>Войти</button>
         </div>`;
  }

  function renderChips() {
    $('#cat-chips').innerHTML = CAT_FILTERS.map(([k, l]) => `<button type="button" class="chip${ui.cat === k ? ' active' : ''}" data-cat="${k}">${l}</button>`).join('');
    $('#status-chips').innerHTML = STATUS_FILTERS.map(([k, l]) => `<button type="button" class="chip${ui.status === k ? ' active' : ''}" data-status="${k}">${l}</button>`).join('');
  }

  function cardHTML(i) {
    const st = statusOf(i);
    const s = STATUSES[st];
    const c = CATEGORIES[i.category];
    const pct = Math.min(100, Math.round((i.votes / i.threshold) * 100));
    const id = esc(i.id);
    const open = st === 'collecting' || st === 'ready';
    const voteBtn = !open
      ? '<button class="btn" type="button" disabled>Голосование закрыто</button>'
      : hasVoted(i.id)
        ? `<button class="btn voted" type="button" data-action="unvote" data-id="${id}" title="Нажмите, чтобы отменить голос">Вы поддержали ✓</button>`
        : `<button class="btn primary" type="button" data-action="vote" data-id="${id}">Поддержать</button>`;
    return `<article class="card tone-${s.tone}">
      <div class="card-top">
        <div class="badges"><span class="badge">${esc(c.label)}</span><span class="badge ${s.tone}">${esc(s.label)}</span></div>
        <p class="addr">${esc(i.address)}, г. Токмок</p>
      </div>
      <div class="card-photo"><img src="${i.photo ? i.photo : ph(i.category)}" alt="Фото: ${esc(i.title)}" loading="lazy"></div>
      <div class="card-body">
        <h3>${esc(i.title)}</h3>
        <p class="desc">${esc(i.description)}</p>
        <div class="bar"><span style="width:${pct}%"></span></div>
        <div class="progress-text">${i.votes} из ${i.threshold} голосов</div>
        <div class="actions">${voteBtn}<button class="btn" type="button" data-action="map" data-id="${id}">Посмотреть на карте</button></div>
      </div></article>`;
  }

  function renderFeed() {
    const items = approved()
      .filter((i) => ui.cat === 'all' || i.category === ui.cat)
      .filter((i) => ui.status === 'all' || statusOf(i) === ui.status)
      .sort((a, b) => b.createdAt - a.createdAt);
    $('#feed').innerHTML = items.length
      ? items.map(cardHTML).join('')
      : `<div class="empty">${approved().length ? 'По выбранным фильтрам инициатив нет.' : 'Пока нет ни одной инициативы.<br>Станьте первым: на главной нажмите «Добавить инициативу».'}</div>`;

    const mineList = state.user ? state.initiatives.filter((i) => i.mine) : [];
    const pend = mineList.filter((i) => i.moderation === 'pending').length;
    const ret = mineList.filter((i) => i.moderation === 'returned').length;
    $('#my-pending').innerHTML =
      (pend ? `<div class="pending-note">Ваших заявок на проверке у администратора: <b>${pend}</b>. После одобрения они появятся в ленте.</div>` : '') +
      (ret ? `<div class="pending-note warn">Администратор вернул заявку на доработку: <b>${ret}</b>. <a href="#/profile">Открыть профиль</a></div>` : '');
  }

  function renderResults() {
    const cards = state.results.slice().sort((a, b) => b.date - a.date).map((r) => `
      <article class="result">
        <div class="ba">
          <figure><img src="${r.before || ph(r.category, 'before')}" alt="Было: ${esc(r.title)}" loading="lazy"><figcaption>Было</figcaption></figure>
          <figure><img src="${r.after || ph(r.category, 'after')}" alt="Стало: ${esc(r.title)}" loading="lazy"><figcaption>Стало</figcaption></figure>
        </div>
        <div class="result-body">
          <div class="result-meta">${esc(fmtDate(r.date))} · ${esc(r.address)}, г. Токмок</div>
          <h3>${esc(r.title)}</h3>
          <p>${esc(r.comment)}</p>
        </div>
      </article>`).join('');
    $('#results').innerHTML = cards +
      '<div class="placeholder-card"><b>Здесь появятся новые итоги</b>Как только очередная проблема будет решена, мы покажем её в формате «Было / Стало».</div>';
  }

  function renderFaq() {
    $('#faq-list').innerHTML = FAQ.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('');
  }

  /* ---------- Админ ---------- */
  const adminLists = () => ({
    pending: state.initiatives.filter((i) => i.moderation === 'pending'),
    ready: approved().filter((i) => ['ready', 'sent'].includes(statusOf(i))),
    approved: approved(),
  });

  function renderAdmin() {
    const lists = adminLists();
    if (ui.adminTab === 'admins' && !isSuper()) ui.adminTab = 'pending';
    const tabs = [['pending', 'На модерации'], ['ready', 'Набрали порог (Готово к работе)'], ['approved', 'Одобренные']];
    if (isSuper()) tabs.push(['admins', 'Администраторы']);
    $('#admin-tabs').innerHTML = tabs.map(([k, l]) => {
      const n = k === 'admins' ? 1 + state.adminPhones.length : lists[k].length;
      return `<button type="button" class="tab${ui.adminTab === k ? ' active' : ''}" data-tab="${k}" role="tab">${l}<span class="count">${n}</span></button>`;
    }).join('');

    if (ui.adminTab === 'admins') { $('#admin-list').innerHTML = adminsHTML(); return; }
    const items = lists[ui.adminTab];
    const empty = { pending: 'Новых заявок нет.', ready: 'Пока ни одна инициатива не набрала нужное число голосов.', approved: 'Одобренных инициатив пока нет.' }[ui.adminTab];
    $('#admin-list').innerHTML = items.length ? items.map((i) => adminCardHTML(i, ui.adminTab)).join('') : `<div class="empty">${empty}</div>`;
  }

  function adminCardHTML(i, tab) {
    const c = CATEGORIES[i.category];
    const id = esc(i.id);
    let actions = '';
    if (i.moderation === 'pending') {
      actions =
        `<button class="btn success" type="button" data-admin="approve" data-id="${id}">Одобрить и опубликовать</button>` +
        `<button class="btn" type="button" data-admin="return" data-id="${id}">Вернуть на доработку</button>` +
        `<button class="btn danger" type="button" data-admin="reject" data-id="${id}">Отклонить</button>`;
    } else if (tab === 'approved') {
      actions = '';
    } else {
      actions =
        `<button class="btn primary" type="button" data-admin="copy" data-id="${id}">Скопировать данные для обращения</button>` +
        `<button class="btn" type="button" data-admin="download" data-id="${id}">Скачать фото</button>` +
        (statusOf(i) === 'ready' ? `<button class="btn" type="button" data-admin="sent" data-id="${id}">Отметить: отправлено</button>` : '') +
        `<button class="btn" type="button" data-admin="toresult" data-id="${id}">Перенести в «Итоги»</button>`;
    }
    if (i.moderation !== 'pending') {
      if (i.status === 'open') actions += `<button class="btn" type="button" data-admin="unpublish" data-id="${id}">Снять с публикации</button>`;
      actions += `<button class="btn" type="button" data-admin="edit" data-id="${id}">Изменить</button>` +
        `<button class="btn danger" type="button" data-admin="delete" data-id="${id}">Удалить</button>`;
    }
    return `<article class="admin-card">
      <img src="${i.photo ? i.photo : ph(i.category)}" alt="">
      <div>
        <div class="badges"><span class="badge">${esc(c.label)}</span><span class="badge ${STATUSES[statusOf(i)].tone}">${esc(STATUSES[statusOf(i)].label)}</span><span class="badge">${i.votes} из ${i.threshold} голосов</span></div>
        <h3>${esc(i.title)}</h3>
        <p class="addr">${esc(i.address)}, г. Токмок · ${i.lat}, ${i.lng}</p>
        <p class="desc">${esc(i.description)}</p>
        <div class="admin-actions">${actions}</div>
      </div></article>`;
  }

  function adminsHTML() {
    const rows = [superPhone()].concat(state.adminPhones).map((p) => `<li class="admin-row">
      <div><b>${esc(fmtPhone(p))}</b>${p === superPhone() ? '<span class="badge blue">Главный админ</span>' : '<span class="badge">Админ</span>'}</div>
      ${p === superPhone() ? '' : `<button class="btn danger" type="button" data-admin-remove="${esc(p)}">Удалить права</button>`}</li>`).join('');
    return `<form class="admin-form" id="admin-add-form" novalidate>
        <label class="field">Добавить администратора по номеру телефона
          <input id="admin-phone" inputmode="tel" value="+996 " placeholder="+996 XXX XXX XXX" autocomplete="off">
        </label>
        <p class="form-error" id="admin-error" role="alert"></p>
        <button class="btn primary" type="submit">Добавить администратора</button>
      </form>
      <ul class="admin-rows">${rows}</ul>`;
  }

  function maskPhone(el) { el.value = V.maskPhone(el.value); }

  async function addAdmin(e) {
    e.preventDefault();
    if (!isSuper()) return;
    const phone = normalizePhone($('#admin-phone').value);
    if (!phone) return setError('admin', 'Введите номер в формате +996 XXX XXX XXX');
    if (phone === superPhone() || state.adminPhones.includes(phone)) return setError('admin', 'Этот номер уже есть в списке администраторов');
    try { await API.adminAdd(phone); } catch (err) { return setError('admin', err.message); }
    state.adminPhones.push(phone);
    renderAdmin();
    toast('Администратор добавлен', 'success');
  }

  async function removeAdmin(phone) {
    if (!isSuper() || phone === superPhone()) return;
    if (!confirm('Удалить права администратора у ' + fmtPhone(phone) + '?')) return;
    try { await API.adminRemove(phone); } catch (err) { return fail(err); }
    state.adminPhones = state.adminPhones.filter((p) => p !== phone);
    renderAdmin();
    toast('Права администратора удалены');
  }

  function appealText(i) {
    const c = CATEGORIES[i.category];
    return [
      'ДАННЫЕ ДЛЯ ОБРАЩЕНИЯ В МЭРИЮ Г. ТОКМОК',
      '(платформа «Мой Токмок»)', '',
      `Суть проблемы: ${i.title}`,
      `Категория: ${c.label}`,
      `Адрес: ${i.address}, г. Токмок`,
      `Координаты: ${i.lat}, ${i.lng}`,
      `Карта: https://www.openstreetmap.org/?mlat=${i.lat}&mlon=${i.lng}#map=18/${i.lat}/${i.lng}`,
      `Поддержало жителей: ${i.votes} (порог для категории — ${i.threshold})`,
      `Дата подачи: ${fmtDate(i.createdAt)}`, '',
      `Описание: ${i.description}`, '',
      'Основание: Закон Кыргызской Республики «О порядке рассмотрения обращений граждан».',
    ].join('\n');
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fallback */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function downloadPhoto(i) {
    const url = i.photo || ph(i.category);
    const ext = url.startsWith('data:image/svg') ? 'svg' : 'jpg';
    const a = document.createElement('a');
    a.href = url;
    a.download = `tokmok-${i.id}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (!i.photo) toast('У этой заявки нет фото, скачана заглушка');
  }

  async function setStatus(id, status, extra) {
    try { await API.adminSetStatus(id, status, extra); } catch (err) { fail(err); return false; }
    return true;
  }

  async function handleAdmin(action, id) {
    if (!isAdmin()) return;
    const i = find(id);
    if (!i) return;
    if (action === 'approve') {
      if (await setStatus(id, 'approved')) { i.moderation = 'approved'; renderAdmin(); toast('Инициатива опубликована в ленте', 'success'); }
    } else if (action === 'reject' || action === 'return' || action === 'unpublish') {
      ui.modId = id;
      ui.modMode = action;
      $('#mod-title').textContent = action === 'unpublish' ? 'Снять с публикации и вернуть автору' : action === 'return' ? 'Вернуть на доработку' : 'Отклонить заявку';
      $('#mod-name').textContent = i.title;
      $('#mod-label').firstChild.textContent = action === 'reject' ? 'Причина отклонения (необязательно)' : 'Что нужно исправить (увидит автор)';
      $('#mod-comment').value = '';
      $('#btn-mod-ok').textContent = action === 'unpublish' ? 'Снять и вернуть автору' : action === 'return' ? 'Вернуть автору' : 'Отклонить';
      $('#btn-mod-ok').className = 'btn ' + (action === 'reject' ? 'danger' : 'primary');
      setError('mod', '');
      openModal('mod');
    } else if (action === 'copy') copyText(appealText(i)).then((ok) => toast(ok ? 'Данные для обращения скопированы' : 'Не удалось скопировать', ok ? 'success' : 'error'));
    else if (action === 'download') downloadPhoto(i);
    else if (action === 'sent') {
      if (await setStatus(id, 'sent')) { i.status = 'sent'; renderAdmin(); toast('Статус: отправлено', 'success'); }
    } else if (action === 'edit') {
      ui.editId = id;
      $('#edit-category').innerHTML = Object.keys(CATEGORIES).map((k) => `<option value="${k}">${esc(CATEGORIES[k].label)}</option>`).join('');
      $('#edit-category').value = i.category;
      $('#edit-title-input').value = i.title;
      $('#edit-desc').value = i.description;
      $('#edit-address').value = i.address;
      setError('edit', '');
      openModal('edit');
    } else if (action === 'delete') {
      if (!confirm(`Удалить инициативу «${i.title}»? Её голоса тоже будут удалены, это нельзя отменить.`)) return;
      try { await API.adminDelete(id); } catch (err) { return fail(err); }
      state.initiatives = state.initiatives.filter((x) => x.id !== id);
      renderAdmin(); renderFeed();
      toast('Инициатива удалена');
    } else if (action === 'toresult') {
      ui.resultFor = id;
      $('#toresult-name').textContent = i.title;
      $('#toresult-comment').value = '';
      $('#toresult-photo').value = '';
      setError('toresult', '');
      openModal('toresult');
    }
  }

  async function submitModComment() {
    const i = find(ui.modId);
    if (!i || ui.busy) return;
    const comment = $('#mod-comment').value.trim();
    const isReturn = ui.modMode !== 'reject';
    const badComment = isReturn || comment ? V.comment(comment) : '';
    if (badComment) return setError('mod', badComment);
    ui.busy = true;
    const ok = await setStatus(i.id, ui.modMode === 'unpublish' ? 'unpublish' : isReturn ? 'returned' : 'rejected', { comment });
    ui.busy = false;
    if (!ok) return;
    closeModal('mod');
    state.initiatives = state.initiatives.filter((x) => x.id !== i.id);
    renderAdmin();
    renderFeed();
    toast(ui.modMode === 'unpublish' ? 'Инициатива снята с публикации и возвращена автору' : isReturn ? 'Заявка возвращена автору на доработку' : 'Заявка отклонена', 'success');
  }

  async function saveEdit() {
    const i = find(ui.editId);
    if (!i || ui.busy) return;
    const payload = {
      category: $('#edit-category').value, title: $('#edit-title-input').value.trim(),
      description: $('#edit-desc').value.trim(), address: $('#edit-address').value.trim(),
    };
    const bad = V.title(payload.title) || V.description(payload.description) || V.address(payload.address);
    if (bad) return setError('edit', bad);
    ui.busy = true;
    try {
      const res = await API.adminEdit(i.id, payload);
      Object.assign(i, payload, { threshold: res.threshold });
    } catch (err) { ui.busy = false; return setError('edit', err.message); }
    ui.busy = false;
    closeModal('edit');
    renderAdmin(); renderFeed();
    toast('Изменения сохранены', 'success');
  }

  async function publishResult() {
    const i = find(ui.resultFor);
    if (!i || ui.busy) return;
    const comment = $('#toresult-comment').value.trim();
    const badResult = V.comment(comment);
    if (badResult) return setError('toresult', badResult);
    let afterPhoto = null;
    const file = $('#toresult-photo').files[0];
    if (file) {
      try { afterPhoto = await resizeImage(file); } catch (e) { return setError('toresult', 'Не удалось прочитать изображение'); }
    }
    ui.busy = true;
    try { await API.adminSetStatus(i.id, 'resolved', { comment, afterPhoto }); }
    catch (err) { ui.busy = false; return setError('toresult', err.message); }
    ui.busy = false;
    i.status = 'resolved';
    closeModal('toresult');
    await loadResults();
    renderAdmin(); renderFeed(); renderResults();
    toast('Опубликовано в «Итогах»', 'success');
  }

  /* =====================================================================
     Загрузка данных с сервера
     ===================================================================== */
  function normalizeInitiative(x) {
    const cat = CATEGORIES[x.category] ? x.category : 'hatch';
    return {
      id: String(x.id), title: x.title || '', category: cat, address: x.address || '', description: x.description || '',
      lat: +x.lat || CENTER[0], lng: +x.lng || CENTER[1], votes: +x.votes || 0,
      threshold: +x.threshold || CATEGORIES[cat].threshold,
      status: x.status === 'sent' || x.status === 'resolved' ? x.status : 'open',
      moderation: x.moderation || 'approved', adminComment: x.adminComment || null, authorName: x.authorName || 'Житель', authorPhone: x.authorPhone || null,
      photo: x.photo || null, voted: !!x.voted, mine: !!x.mine,
      createdAt: x.createdAt ? new Date(x.createdAt).getTime() : Date.now(),
    };
  }
  async function loadInitiatives() {
    try {
      const list = await API.listInitiatives();
      if (Array.isArray(list)) state.initiatives = list.map(normalizeInitiative);
    } catch (e) { fail(e); }
  }
  async function loadResults() {
    try {
      const list = await API.listResults();
      if (Array.isArray(list)) state.results = list;
    } catch (e) { fail(e); }
  }
  async function syncServer() {
    await Promise.all([loadInitiatives(), loadResults()]);
    if (isAdmin()) await syncAdmin(true);
    route();
  }
  async function syncAdmin(silent) {
    if (!isAdmin()) return;
    try {
      const pend = await API.adminPending();
      if (Array.isArray(pend)) {
        state.initiatives = state.initiatives.filter((i) => i.moderation !== 'pending')
          .concat(pend.map((x) => Object.assign(normalizeInitiative(x), { moderation: 'pending' })));
        if (!silent) renderAdmin();
      }
    } catch (e) { if (!silent) fail(e); }
    if (!isSuper()) return;
    try {
      const res = await API.adminList();
      const arr = Array.isArray(res) ? res : res && res.admins;
      if (Array.isArray(arr)) { state.adminPhones = arr.map(normalizePhone).filter((p) => p && p !== superPhone()); if (!silent) renderAdmin(); }
    } catch (e) { if (!silent) fail(e); }
  }

  /* =====================================================================
     Маршрутизация
     ===================================================================== */
  const PAGES = ['home', 'initiatives', 'add', 'results', 'about', 'faq', 'admin', 'profile'];

  function route() {
    let name = (location.hash || '#/').replace(/^#\/?/, '') || 'home';
    if (!PAGES.includes(name)) name = 'home';

    if (name === 'add' && !state.user) {
      ui.next = '#/add';
      history.replaceState(null, '', ui.prevHash === '#/add' ? '#/' : ui.prevHash);
      toast('Войдите, чтобы добавить инициативу');
      openAuth();
      name = (ui.prevHash.replace(/^#\/?/, '') || 'home');
      if (!PAGES.includes(name) || name === 'add' || name === 'admin') name = 'home';
    }
    if (name === 'profile' && !state.user) {
      ui.next = '#/profile';
      history.replaceState(null, '', ui.prevHash === '#/profile' ? '#/' : ui.prevHash);
      openAuth();
      name = (ui.prevHash.replace(/^#\/?/, '') || 'home');
      if (!PAGES.includes(name) || name === 'profile' || name === 'admin' || name === 'add') name = 'home';
    }
    if (name === 'admin' && !isAdmin()) {
      history.replaceState(null, '', '#/');
      name = 'home';
    }
    ui.prevHash = '#/' + (name === 'home' ? '' : name);
    show(name);
  }

  function show(name) {
    $$('.page').forEach((p) => { p.hidden = p.dataset.page !== name; });
    $$('#nav [data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
    $('#profile-menu').hidden = true;
    $('#profile-btn').setAttribute('aria-expanded', 'false');

    if (name === 'home') renderHome();
    if (name === 'initiatives') { renderChips(); renderFeed(); }
    if (name === 'add') resetAdd();
    if (name === 'results') renderResults();
    if (name === 'admin') { renderAdmin(); syncAdmin(); }
    if (name === 'profile') { renderProfile(); loadMine().then(renderProfile); }
    window.scrollTo(0, 0);
  }

  /* =====================================================================
     Вход: номер -> код из Telegram -> сессия (cookie)
     ===================================================================== */
  const authStep = (n) => { [1, 2, 3].forEach((k) => { $('#auth-step' + k).hidden = k !== n; }); };

  function openAuth() {
    ui.authPhone = null;
    authStep(1);
    $('#auth-phone').value = '+996 ';
    ['auth', 'wait', 'code'].forEach((k) => setError(k, ''));
    $('#auth-code').value = '';
    openModal('auth');
    setTimeout(() => { const el = $('#auth-phone'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 40);
  }

  let resendTimer = null;
  function startResendCooldown() {
    const btn = $('#btn-resend');
    let left = 60;
    clearInterval(resendTimer);
    btn.disabled = true;
    const tick = () => { btn.textContent = left > 0 ? `Отправить код ещё раз (${left} с)` : 'Отправить код ещё раз'; if (left-- <= 0) { clearInterval(resendTimer); btn.disabled = false; } };
    tick();
    resendTimer = setInterval(tick, 1000);
  }

  async function getCode(errId) {
    if (ui.busy) return;
    const phone = ui.authPhone || normalizePhone($('#auth-phone').value);
    if (!phone) return setError('auth', 'Введите номер в формате +996 XXX XXX XXX');
    ui.authPhone = phone;
    setError('auth', ''); setError('wait', ''); setError('code', '');
    ui.busy = true;
    try {
      const res = await API.requestCode(phone);
      if (res.status === 'need_bot') { authStep(2); }
      else {
        authStep(3);
        $('#code-hint').textContent = `Мы отправили 6-значный код в Telegram-бот для номера ${fmtPhone(phone)}.`;
        $('#auth-code').value = '';
        startResendCooldown();
        setTimeout(() => $('#auth-code').focus(), 40);
      }
    } catch (err) { setError(errId, err.message); }
    finally { ui.busy = false; }
  }

  async function verifyCode() {
    if (ui.busy || !ui.authPhone) return;
    const code = $('#auth-code').value.replace(/\D/g, '');
    const badCode = V.code(code);
    if (badCode) return setError('code', badCode);
    ui.busy = true;
    try {
      const res = await API.verifyCode(ui.authPhone, code);
      state.user = res.user;
      ui.authPhone = null;
      closeModal('auth');
      toast(`Добро пожаловать, ${state.user.name}!`, 'success');
      renderHeader();
      await syncServer();
      const next = ui.next;
      ui.next = null;
      if (next && location.hash !== next) location.hash = next;
    } catch (err) { setError('code', err.message); }
    finally { ui.busy = false; }
  }

  async function logout() {
    try { await API.logout(); } catch (e) { /* cookie всё равно сбросим при следующем входе */ }
    state.user = null;
    state.adminPhones = [];
    renderHeader();
    toast('Вы вышли из аккаунта');
    await loadInitiatives();
    if (location.hash === '#/add' || location.hash === '#/admin') location.hash = '#/'; else route();
  }

  /* =====================================================================
     Голосование и создание инициативы
     ===================================================================== */
  async function vote(id) {
    if (!state.user) {
      toast('Войдите, чтобы поддержать инициативу');
      ui.next = null;
      return openAuth();
    }
    const i = find(id);
    if (!i || i.voted || ui.busy) return;
    ui.busy = true;
    try {
      const res = await API.vote(id);
      const was = statusOf(i);
      i.voted = true;
      i.votes = res.votes;
      renderFeed();
      toast(was === 'collecting' && statusOf(i) === 'ready' ? 'Порог набран! Инициатива передана администратору' : 'Спасибо! Ваш голос учтён', 'success');
    } catch (err) {
      if (err.status === 409) { i.voted = true; renderFeed(); }
      fail(err);
    } finally { ui.busy = false; }
  }

  /* ---------- Отмена голоса ---------- */
  function askUnvote(id) {
    const i = find(id);
    if (!i) return;
    ui.unvoteId = id;
    $('#unvote-name').textContent = i.title;
    openModal('unvote');
  }
  async function confirmUnvote() {
    const i = find(ui.unvoteId);
    if (!i || ui.busy) return;
    ui.busy = true;
    try {
      const res = await API.unvote(i.id);
      i.voted = false;
      i.votes = res.votes;
      closeModal('unvote');
      renderFeed();
      if (!$('[data-page="profile"]').hidden) renderProfile();
      toast('Ваш голос отменён');
    } catch (err) { closeModal('unvote'); fail(err); }
    finally { ui.busy = false; }
  }

  /* ---------- Профиль ---------- */
  const MOD_LABELS = { pending: ['На проверке', 'blue'], returned: ['Нужны правки', 'amber'], rejected: ['Отклонено', 'gray'] };
  async function loadMine() {
    if (!state.user) return;
    try {
      const list = await API.myInitiatives();
      if (Array.isArray(list)) state.mine = list.map(normalizeInitiative);
    } catch (e) { fail(e); }
  }
  function myCardHTML(i) {
    const id = esc(i.id);
    const c = CATEGORIES[i.category];
    const lab = i.moderation === 'approved' ? [STATUSES[statusOf(i)].label, STATUSES[statusOf(i)].tone] : (MOD_LABELS[i.moderation] || ['', 'gray']);
    const note = i.adminComment && i.moderation !== 'approved'
      ? `<div class="mod-note"><b>${i.moderation === 'rejected' ? 'Причина отклонения' : 'Комментарий администратора'}:</b><br>${esc(i.adminComment)}</div>` : '';
    const actions = (i.moderation === 'returned'
      ? `<button class="btn primary" type="button" data-action="myedit" data-id="${id}">Исправить и отправить снова</button>` : '') +
      (i.moderation === 'approved' ? `<button class="btn" type="button" data-action="map" data-id="${id}">Посмотреть на карте</button>` : '');
    return `<article class="admin-card">
      <img src="${i.photo ? i.photo : ph(i.category)}" alt="">
      <div>
        <div class="badges"><span class="badge">${esc(c.label)}</span><span class="badge ${lab[1]}">${esc(lab[0])}</span>${i.moderation === 'approved' ? `<span class="badge">${i.votes} из ${i.threshold} голосов</span>` : ''}</div>
        <h3>${esc(i.title)}</h3>
        <p class="addr">${esc(i.address)}, г. Токмок</p>
        <p class="desc">${esc(i.description)}</p>
        ${note}
        ${i.moderation === 'pending' ? '<p class="muted small">Заявка у администратора. Пока она на проверке, изменить её нельзя.</p>' : ''}
        <div class="admin-actions">${actions}</div>
      </div></article>`;
  }
  function renderProfile() {
    const u = state.user;
    if (!u) return;
    const supported = approved().filter((i) => i.voted && !i.mine && !state.mine.some((m) => m.id === i.id));
    const supHTML = supported.map((i) => {
      const open = ['collecting', 'ready'].includes(statusOf(i));
      return `<article class="admin-card">
        <img src="${i.photo ? i.photo : ph(i.category)}" alt="">
        <div>
          <div class="badges"><span class="badge">${esc(CATEGORIES[i.category].label)}</span><span class="badge ${STATUSES[statusOf(i)].tone}">${esc(STATUSES[statusOf(i)].label)}</span><span class="badge">${i.votes} из ${i.threshold} голосов</span></div>
          <h3>${esc(i.title)}</h3>
          <p class="addr">${esc(i.address)}, г. Токмок</p>
          <div class="admin-actions">
            <button class="btn" type="button" data-action="map" data-id="${esc(i.id)}">Посмотреть на карте</button>
            ${open ? `<button class="btn danger" type="button" data-action="unvote" data-id="${esc(i.id)}">Отменить голос</button>` : ''}
          </div>
        </div></article>`;
    }).join('');
    $('#profile-body').innerHTML = `
      <div class="profile-head">
        <div class="avatar">${esc(u.name.trim().charAt(0).toUpperCase())}</div>
        <div><h1>${esc(u.name)}</h1><p class="muted">${esc(fmtPhone(u.phone))}${isAdmin() ? ' · ' + (isSuper() ? 'главный админ' : 'админ') : ''}</p></div>
      </div>
      <h2>Мои инициативы</h2>
      <div class="admin-list">${state.mine.length ? state.mine.map(myCardHTML).join('') : '<div class="empty">Вы пока не добавляли инициатив.</div>'}</div>
      <h2>Поддержанные мной</h2>
      <div class="admin-list">${supHTML || '<div class="empty">Вы пока не голосовали за чужие инициативы.</div>'}</div>`;
  }

  /* ---------- Исправление своей заявки ---------- */
  async function openMyEdit(id) {
    const i = state.mine.find((x) => x.id === id);
    if (!i) return;
    ui.myEditId = id;
    ui.myEditPhoto = null;
    $('#myedit-category').innerHTML = Object.keys(CATEGORIES).map((k) => `<option value="${k}">${esc(CATEGORIES[k].label)}</option>`).join('');
    $('#myedit-category').value = i.category;
    $('#myedit-title').value = i.title;
    $('#myedit-desc').value = i.description;
    $('#myedit-address').value = i.address;
    $('#myedit-photo').value = '';
    $('#myedit-preview').src = i.photo || ph(i.category);
    $('#myedit-comment').hidden = !i.adminComment;
    $('#myedit-comment').innerHTML = i.adminComment ? `<b>Комментарий администратора:</b><br>${esc(i.adminComment)}` : '';
    setError('myedit', '');
    openModal('myedit');
  }
  async function saveMyEdit() {
    if (ui.busy || !ui.myEditId) return;
    const payload = {
      category: $('#myedit-category').value, title: $('#myedit-title').value.trim(),
      description: $('#myedit-desc').value.trim(), address: $('#myedit-address').value.trim(),
    };
    const bad = V.title(payload.title) || V.description(payload.description) || V.address(payload.address);
    if (bad) return setError('myedit', bad);
    if (ui.myEditPhoto) payload.photo = ui.myEditPhoto;
    ui.busy = true;
    try { await API.myEdit(ui.myEditId, payload); }
    catch (err) { ui.busy = false; return setError('myedit', err.message); }
    ui.busy = false;
    closeModal('myedit');
    await Promise.all([loadMine(), loadInitiatives()]);
    renderProfile();
    toast('Заявка отправлена на повторную проверку', 'success');
  }

  function resetAdd() {
    ui.point = null;
    ui.photo = null;
    $('#add-form').reset();
    $('#photo-preview').hidden = true;
    $('#add-threshold').value = '—';
    setError('add', '');
    updatePointStatus();
    const wait = spamWait();
    $('#spam-note').innerHTML = wait
      ? `Вы уже подавали инициативу. Следующую можно подать через <b>${wait} дн.</b>`
      : `Антиспам: одна инициатива с одного номера не чаще, чем раз в <b>${SPAM_DAYS} дней</b>. После отправки заявку проверит администратор.`;
    $('#add-submit').disabled = wait > 0;
  }

  async function onAddSubmit(e) {
    e.preventDefault();
    if (!state.user) { ui.next = '#/add'; return openAuth(); }
    if (ui.busy) return;
    const fd = new FormData(e.target);
    const title = String(fd.get('title') || '').trim();
    const cat = String(fd.get('category') || '');
    const address = String(fd.get('address') || '').trim();
    const description = String(fd.get('description') || '').trim();

    if (!CATEGORIES[cat]) return setError('add', 'Выберите категорию');
    const bad = V.title(title) || V.description(description) || V.address(address);
    if (bad) return setError('add', bad);
    if (!ui.point) return setError('add', 'Отметьте точку на карте — кнопка «Указать точку на карте»');
    if (spamWait() > 0) return setError('add', 'Вы уже подавали инициативу недавно. Попробуйте позже.');

    ui.busy = true;
    const doneLoading = btnLoading('#add-submit', 'Отправляем…');
    try {
      await API.createInitiative({ title, category: cat, address, description, lat: ui.point.lat, lng: ui.point.lng, photo: ui.photo });
    } catch (err) {
      ui.busy = false; doneLoading();
      return setError('add', err.message);
    }
    ui.busy = false; doneLoading();
    state.user.lastSubmit = Date.now();
    await loadInitiatives();
    toast('Инициатива отправлена на проверку администратору', 'success');
    location.hash = '#/initiatives';
  }

  /* =====================================================================
     События
     ===================================================================== */
  function bind() {
    document.addEventListener('click', (e) => {
      const rm = e.target.closest('[data-admin-remove]');
      if (rm) { removeAdmin(rm.dataset.adminRemove); return; }
      const authBtn = e.target.closest('[data-auth]');
      if (authBtn) { ui.next = null; $('#profile-menu').hidden = true; openAuth(); return; }
      if (e.target.closest('[data-user="logout"]')) { logout(); return; }

      const act = e.target.closest('[data-action]');
      if (act) {
        if (act.dataset.action === 'vote') withBtn(act, 'Голосуем…', () => vote(act.dataset.id));
        else if (act.dataset.action === 'map') openMapView(act.dataset.id);
        else if (act.dataset.action === 'unvote') askUnvote(act.dataset.id);
        else if (act.dataset.action === 'myedit') openMyEdit(act.dataset.id);
        return;
      }
      const adm = e.target.closest('[data-admin]');
      if (adm) { handleAdmin(adm.dataset.admin, adm.dataset.id); return; }

      if (!e.target.closest('.profile-wrap')) {
        $('#profile-menu').hidden = true;
        $('#profile-btn').setAttribute('aria-expanded', 'false');
      }
    });

    $('#profile-btn').addEventListener('click', () => {
      const m = $('#profile-menu');
      m.hidden = !m.hidden;
      $('#profile-btn').setAttribute('aria-expanded', String(!m.hidden));
    });
    $('#profile-menu').addEventListener('click', (e) => { if (e.target.closest('a')) $('#profile-menu').hidden = true; });
    // Вход
    $('#btn-getcode').addEventListener('click', () => withBtn('#btn-getcode', 'Отправляем код…', () => { ui.authPhone = null; return getCode('auth'); }));
    $('#btn-retry').addEventListener('click', () => withBtn('#btn-retry', 'Проверяем…', () => getCode('wait')));
    $('#btn-resend').addEventListener('click', () => getCode('code'));
    $('#btn-verify').addEventListener('click', () => withBtn('#btn-verify', 'Проверяем код…', verifyCode));
    $('#auth-phone').addEventListener('input', (e) => maskPhone(e.target));
    $('#auth-phone').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ui.authPhone = null; getCode('auth'); } });
    $('#auth-code').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) verifyCode(); });
    $$('[data-auth-back]').forEach((b) => b.addEventListener('click', () => { ui.authPhone = null; setError('wait', ''); setError('code', ''); authStep(1); }));
    document.addEventListener('submit', (e) => { if (e.target.id === 'admin-add-form') addAdmin(e); });
    document.addEventListener('input', (e) => { if (e.target.id === 'admin-phone') maskPhone(e.target); });
    document.addEventListener('focusin', (e) => { // курсор всегда в конце, чтобы префикс +996 не сбивался
      if (e.target.id === 'admin-phone') { const el = e.target; setTimeout(() => el.setSelectionRange(el.value.length, el.value.length), 0); }
    });

    // Фильтры
    $('#cat-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (b) { ui.cat = b.dataset.cat; renderChips(); renderFeed(); }
    });
    $('#status-chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-status]');
      if (b) { ui.status = b.dataset.status; renderChips(); renderFeed(); }
    });

    // Админ
    $('#admin-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-tab]');
      if (b) { ui.adminTab = b.dataset.tab; renderAdmin(); }
    });
    $('#btn-edit-ok').addEventListener('click', () => withBtn('#btn-edit-ok', 'Сохраняем…', saveEdit));
    $('#btn-unvote-ok').addEventListener('click', () => withBtn('#btn-unvote-ok', 'Отменяем…', confirmUnvote));
    $('#btn-myedit-ok').addEventListener('click', () => withBtn('#btn-myedit-ok', 'Отправляем…', saveMyEdit));
    $('#btn-mod-ok').addEventListener('click', () => withBtn('#btn-mod-ok', 'Отправляем…', submitModComment));
    $('#myedit-photo').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try { ui.myEditPhoto = await resizeImage(f); $('#myedit-preview').src = ui.myEditPhoto; setError('myedit', ''); }
      catch (err) { setError('myedit', 'Не удалось прочитать изображение'); }
    });
    $('#btn-toresult-ok').addEventListener('click', () => withBtn('#btn-toresult-ok', 'Публикуем…', publishResult));

    // Форма
    $('#add-form').addEventListener('submit', onAddSubmit);
    $('#add-category').addEventListener('change', (e) => {
      const c = CATEGORIES[e.target.value];
      $('#add-threshold').value = c ? `${c.threshold} голосов` : '—';
    });
    $('#btn-pick').addEventListener('click', openMapPick);
    $('#btn-confirm-point').addEventListener('click', confirmPoint);
    $('#addr-btn').addEventListener('click', searchAddress);
    $('#addr-q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchAddress(); } });
    $('#photo-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      const prev = $('#photo-preview');
      ui.photo = null; prev.hidden = true;
      if (!file) return;
      if (!file.type.startsWith('image/')) { e.target.value = ''; return setError('add', 'Выберите файл-изображение'); }
      if (file.size > 10 * 1024 * 1024) { e.target.value = ''; return setError('add', 'Файл больше 10 МБ'); }
      try {
        ui.photo = await resizeImage(file);
        prev.src = ui.photo; prev.hidden = false; setError('add', '');
      } catch (err) { e.target.value = ''; setError('add', 'Не удалось прочитать изображение'); }
    });

    // Модалки
    $$('.modal-backdrop').forEach((bd) => {
      const name = bd.id.replace('modal-', '');
      bd.addEventListener('mousedown', (e) => { if (e.target === bd) closeModal(name); });
      bd.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeModal(name); });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = $$('.modal-backdrop').filter((m) => !m.hidden).pop();
      if (open) closeModal(open.id.replace('modal-', ''));
      else $('#profile-menu').hidden = true;
    });

    window.addEventListener('hashchange', route);
  }

  /* =====================================================================
     Старт
     ===================================================================== */
  $('#add-category').innerHTML = '<option value="">Выберите категорию…</option>' +
    Object.entries(CATEGORIES).map(([k, c]) => `<option value="${k}">${esc(c.label)}</option>`).join('');
  renderFaq();
  bind();
  renderHeader();
  // LOADING: тонкая полоса сверху, пока идёт хотя бы один запрос к API
  document.addEventListener('api:loading', (e) => $('#loadbar').classList.toggle('on', e.detail.pending > 0));

  // ОБРАБОТКА ОШИБОК: всё, что не поймано через try/catch, показываем пользователем и пишем в консоль
  window.addEventListener('unhandledrejection', (e) => {
    console.error(e.reason);
    toast(e.reason && e.reason.message ? e.reason.message : 'Что-то пошло не так', 'error');
    e.preventDefault();
  });
  window.addEventListener('error', (e) => {
    if (e.error) { console.error(e.error); toast('Произошла ошибка. Обновите страницу.', 'error'); }
  });

  document.body.classList.add('app-loading'); // спиннер на месте контента, пока не пришли данные
  (async () => {
    try { const r = await API.me(); state.user = r.user; } catch (e) { /* гость */ }
    renderHeader();
    try { await syncServer(); } finally { document.body.classList.remove('app-loading'); }
  })();
})();

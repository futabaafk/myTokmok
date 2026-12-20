/* =====================================================================
   loader.js — загрузка HTML-шаблонов из папки layouts/ и запуск приложения.
   Элементы с атрибутом data-include="путь" заменяются содержимым файла.
   ===================================================================== */
(() => {
  'use strict';

  const boot = () => document.getElementById('boot');

  async function include(el) {
    const url = el.dataset.include;
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`Не удалось загрузить шаблон ${url} (${res.status})`);
    const html = await res.text();
    if (el.tagName === 'MAIN') el.innerHTML = html; // <main> оставляем, наполняем содержимым
    else el.outerHTML = html;                        // остальные заглушки заменяем целиком
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Не удалось загрузить ' + src));
      document.body.appendChild(s);
    });
  }

  function showFatal(err) {
    console.error(err);
    boot().innerHTML = `<div class="boot-error">Не удалось загрузить сайт.<br><small>${String(err.message || err)}</small><br>
      <button class="btn primary" type="button" onclick="location.reload()">Повторить</button></div>`;
  }

  async function start() {
    try {
      // 1. все шаблоны загружаются параллельно
      await Promise.all([...document.querySelectorAll('[data-include]')].map(include));
      // 2. после вставки разметки запускаем основной скрипт
      await loadScript('logic/app.js');
      boot().remove();
    } catch (err) {
      showFatal(err);
    }
  }

  start();
})();

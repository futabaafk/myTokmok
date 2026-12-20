/* =====================================================================
   validators.js — РЕГУЛЯРНЫЕ ВЫРАЖЕНИЯ: проверка и форматирование данных форм.
   Каждая функция возвращает строку с ошибкой или '' (если всё хорошо).
   ===================================================================== */
(() => {
  'use strict';

  // Телефон КР в итоговом виде: +996 и ещё 9 цифр
  const RE_PHONE = /^\+996\d{9}$/;
  // Код из Telegram: ровно 6 цифр
  const RE_CODE = /^\d{6}$/;
  // Текст без HTML-тегов и ссылок (защита от спама и вставки разметки)
  const RE_MARKUP = /<[^>]*>|https?:\/\/|www\./i;
  // «Слишком много одинаковых символов подряд»: аааааааа, !!!!!!!!
  const RE_REPEAT = /(.)\1{6,}/u;
  // В тексте должна быть хотя бы одна буква (а не только цифры и знаки)
  const RE_HAS_LETTER = /\p{L}/u;

  /** Приводит ввод к виду +996XXXXXXXXX или возвращает null. */
  function normalizePhone(raw) {
    let digits = String(raw || '').replace(/\D/g, ''); // выбрасываем всё, кроме цифр
    if (digits.length === 10 && digits[0] === '0') digits = digits.slice(1); // 0555123456 -> 555123456
    if (digits.length === 9) digits = '996' + digits;   // 555123456 -> 996555123456
    const phone = '+' + digits;
    return RE_PHONE.test(phone) ? phone : null;
  }

  /** Красивый вид: +996 555 123 456 (группы через replace с захватом). */
  function formatPhone(phone) {
    return String(phone || '').replace(/^\+996(\d{3})(\d{3})(\d{3})$/, '+996 $1 $2 $3');
  }

  /** Маска при вводе: оставляет цифры и подставляет пробелы по ходу набора. */
  function maskPhone(value) {
    let d = String(value || '').replace(/\D/g, '');
    if (d.startsWith('996')) d = d.slice(3);
    d = d.slice(0, 9);
    const parts = d.match(/^(\d{0,3})(\d{0,3})(\d{0,3})$/).slice(1).filter(Boolean);
    return '+996' + (parts.length ? ' ' + parts.join(' ') : ' ');
  }

  const phone = (raw) => (normalizePhone(raw) ? '' : 'Введите номер в формате +996 XXX XXX XXX');
  const code = (raw) => (RE_CODE.test(String(raw || '').replace(/\s/g, '')) ? '' : 'Код состоит из 6 цифр');

  /** Общая проверка текстового поля: длина, буквы, ссылки/теги, повторы. */
  function text(raw, { label, min, max }) {
    const v = String(raw || '').trim();
    if (v.length < min) return `${label}: минимум ${min} симв.`;
    if (v.length > max) return `${label}: максимум ${max} симв.`;
    if (!RE_HAS_LETTER.test(v)) return `${label} должен содержать буквы`;
    if (RE_MARKUP.test(v)) return `${label}: ссылки и HTML-теги не допускаются`;
    if (RE_REPEAT.test(v)) return `${label}: слишком много одинаковых символов подряд`;
    return '';
  }

  window.Validators = {
    RE_PHONE, RE_CODE,
    normalizePhone, formatPhone, maskPhone,
    phone, code,
    title: (v) => text(v, { label: 'Заголовок', min: 5, max: 80 }),
    description: (v) => text(v, { label: 'Описание', min: 10, max: 600 }),
    address: (v) => text(v, { label: 'Адрес', min: 3, max: 120 }),
    comment: (v) => text(v, { label: 'Комментарий', min: 5, max: 500 }),
  };
})();

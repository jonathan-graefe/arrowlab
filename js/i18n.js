'use strict';
/* Language layer. The app is written in English. When another language is active, every text that
   reaches the page through U.h / U.s is looked up here, so the views need no translation calls.

   Dictionary keys are the English texts. Two placeholders stand for the changing parts:
     {n}  a number           '{n} arrows shot'            → '{n} Pfeile geschossen'
     {s}  any text           'No {s} rounds in this period' (the text itself is translated too)
   A text made of parts joined with ' · ' is translated part by part. */
const I18n = (() => {
  const NUM = /[+−±]?(?:\d+(?:[.,]\d+)*|\{n\})/g;
  const NUM_SRC = '[+−±]?\\d+(?:[.,]\\d+)*';
  const HAS_LETTER = /[A-Za-zÀ-ÿ]/;
  const LANGS = { en: { name: 'English', locale: 'en-GB' }, de: { name: 'Deutsch', locale: 'de-DE' } };
  const dicts = {};
  const cache = new Map();
  const missing = new Set();
  let lang = 'en';

  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dictOf = code => dicts[code] || (dicts[code] = { exact: new Map(), norm: new Map(), pats: [] });

  /** Adds texts for a language; may be called several times. */
  function register(code, entries) {
    const d = dictOf(code);
    for (const [key, value] of Object.entries(entries)) {
      if (key.includes('{s}')) {
        const types = [];
        const src = key.split(/(\{s\}|[+−±]?\{n\})/).map(part => {
          if (part === '{s}') { types.push('s'); return '(.+?)'; }
          if (/^[+−±]?\{n\}$/.test(part)) { types.push('n'); return `(${NUM_SRC})`; }
          return esc(part);
        }).join('');
        d.pats.push({ re: new RegExp(`^${src}$`), types, value, weight: key.replace(/\{[sn]\}/g, '').length });
        continue;
      }
      d.exact.set(key, value);
      const toks = key.match(NUM);
      if (toks && toks.some(t => t.includes('{n}'))) {
        const norm = key.replace(NUM, '{n}');
        if (!d.norm.has(norm)) d.norm.set(norm, []);
        d.norm.get(norm).push({ slots: toks.map(t => (t.includes('{n}') ? null : t)), value });
      }
    }
    d.pats.sort((a, b) => b.weight - a.weight);
    cache.clear();
  }

  const fill = (value, nums, texts) => {
    let ni = 0, si = 0;
    return value
      .replace(/[+−±]?\{n(\d?)\}/g, (_, i) => nums[i ? i - 1 : ni++])
      .replace(/\{s(\d?)\}/g, (_, i) => texts[i ? i - 1 : si++]);
  };

  function lookup(core, d) {
    const hit = d.exact.get(core);
    if (hit !== undefined) return hit;
    const toks = core.match(NUM);
    if (toks) {
      const list = d.norm.get(core.replace(NUM, '{n}'));
      if (list) {
        for (const e of list) {
          if (e.slots.length === toks.length && e.slots.every((s, i) => s == null || s === toks[i])) {
            return fill(e.value, toks.filter((_, i) => e.slots[i] == null), []);
          }
        }
      }
    }
    for (const p of d.pats) {
      const m = p.re.exec(core);
      if (!m) continue;
      const nums = [], texts = [];
      p.types.forEach((type, i) => (type === 'n' ? nums.push(m[i + 1]) : texts.push(t(m[i + 1]))));
      return fill(p.value, nums, texts);
    }
    if (core.includes(' · ')) return core.split(' · ').map(part => t(part)).join(' · ');
    return null;
  }

  /** Translates one text into the active language; unknown texts come back unchanged. */
  function t(str) {
    if (lang === 'en' || typeof str !== 'string' || !HAS_LETTER.test(str)) return str;
    const cached = cache.get(str);
    if (cached !== undefined) return cached;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
    let out = lookup(m[2], dicts[lang]);
    if (out == null) { missing.add(m[2]); out = m[2]; }
    out = m[1] + out + m[3];
    if (cache.size > 8000) cache.clear();
    cache.set(str, out);
    return out;
  }

  /** For an English word with two meanings: c('Light', 'theme') looks up 'Light|theme' first. */
  function c(text, context) {
    if (lang === 'en') return text;
    const v = dicts[lang].exact.get(`${text}|${context}`);
    return v !== undefined ? v : t(text);
  }

  /** 'auto' follows the phone's language. */
  const resolve = pref => (LANGS[pref] ? pref : (navigator.language || 'en').toLowerCase().startsWith('de') ? 'de' : 'en');

  function set(pref) {
    const next = resolve(pref);
    lang = dicts[next] || next === 'en' ? next : 'en';
    cache.clear();
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      if (!el.dataset.i18nEn) el.dataset.i18nEn = el.textContent;
      const d = dicts[lang];
      el.textContent = lang === 'en' ? el.dataset.i18nEn : (d.exact.get(el.dataset.i18n) || t(el.dataset.i18nEn));
    });
    document.querySelectorAll('[data-i18n-label]').forEach(el => {
      if (!el.dataset.i18nLabelEn) el.dataset.i18nLabelEn = el.getAttribute('aria-label');
      el.setAttribute('aria-label', t(el.dataset.i18nLabelEn));
    });
  }

  return {
    t, c, set, register, missing, LANGS,
    get lang() { return lang; },
    get locale() { return LANGS[lang].locale; },
  };
})();

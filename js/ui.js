'use strict';
/* Shared interface pieces: tiles, sheets, toasts, form controls. */
const UI = (() => {
  const { h } = U;

  const tile = (label, value, sub, cls) => h('div', { class: 'tile' + (cls ? ' ' + cls : '') },
    h('div', { class: 'tile-label' }, label), h('div', { class: 'tile-value' }, value), sub != null && sub !== '' && h('div', { class: 'tile-sub' }, sub));
  const tiles = (...t) => h('div', { class: 'tiles' }, t);

  /** A line icon by name; anything else is shown as it is. */
  const icon = x => (typeof x === 'string' && Icon.has(x) ? Icon(x) : x);

  const chip = a => h('span', { class: 'chip ' + Rounds.ringClass(a.s) }, Rounds.label(a));

  const btn = (label, onclick, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', onclick }, label);

  function progress(value, target, cls = '') {
    const p = target > 0 ? U.clamp(value / target, 0, 1) : 0;
    return h('div', { class: 'progress ' + cls, role: 'progressbar', 'aria-valuenow': Math.round(p * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 },
      h('div', { class: 'progress-fill' + (p >= 1 ? ' full' : ''), style: { width: (p * 100).toFixed(1) + '%' } }));
  }

  /** Segmented control. options: [{value, label}] */
  function seg(options, value, onChange, cls = '') {
    const el = h('div', { class: 'seg ' + cls, role: 'tablist' });
    const draw = v => el.replaceChildren(...options.map(o => h('button', {
      type: 'button', class: 'seg-btn' + (o.value === v ? ' on' : ''), role: 'tab', 'aria-selected': o.value === v ? 'true' : 'false',
      onclick: () => { draw(o.value); onChange(o.value); },
    }, o.label)));
    draw(value);
    return el;
  }

  /** Row of numbered buttons for 1..max ratings. */
  function rating(max, value, onChange, lowLabel, highLabel) {
    const row = h('div', { class: 'rating' });
    const draw = v => row.replaceChildren(...Array.from({ length: max }, (_, i) => h('button', {
      type: 'button', class: 'rate-btn' + (i + 1 === v ? ' on' : ''), 'aria-pressed': i + 1 === v ? 'true' : 'false',
      onclick: () => { const nv = i + 1 === v ? null : i + 1; draw(nv); onChange(nv); },
    }, String(i + 1))));
    draw(value);
    return h('div', null, row, (lowLabel || highLabel) && h('div', { class: 'rating-ends' }, h('span', null, lowLabel), h('span', null, highLabel)));
  }

  let fieldIds = 0;
  function field(label, control, hint) {
    // a dropdown opens a list of its own: it takes the field label as the list's title, and is not wrapped in a
    // <label>, so that a tap on the hint text does not open it
    const picker = !!(label && control && control.classList && control.classList.contains('select-btn'));
    const name = label && h('span', { class: 'field-label' }, label);
    if (picker) {
      if (typeof label === 'string') control.dataset.title = label;
      name.id = `field-${++fieldIds}`;
      control.id = `${name.id}-value`;
      control.setAttribute('aria-labelledby', `${name.id} ${control.id}`);
    }
    return h(label && !picker ? 'label' : 'div', { class: 'field' }, name, control, hint && h('span', { class: 'field-hint' }, hint));
  }

  const input = (props) => h('input', { class: 'input', ...props });
  /** Dropdown. options: [{value, label}], or grouped as [{group, options: [{value, label}]}]; onchange gets the value as text.
   *  It opens the app's own list instead of the phone's built-in one, which cannot be styled: here the group
   *  headings stand out and a long entry wraps with the same indent on every line. */
  function select(options, value, onchange, title) {
    const all = options.flatMap(o => (o.options ? o.options : [o]));
    const grouped = options.some(o => o.options);
    let current = String((all.find(o => String(o.value) === String(value)) || all[0] || { value: '' }).value);
    const is = o => String(o.value) === current;
    const button = h('button', { type: 'button', class: 'input select-btn', 'aria-haspopup': 'listbox', onclick: open });
    const show = () => { const o = all.find(is); button.replaceChildren(h('span', { class: 'select-text' }, o ? o.label : ''), Icon('down')); };

    function open() {
      const pick = o => {
        sh.close();
        button.focus({ preventScroll: true });
        if (!is(o)) { current = String(o.value); show(); onchange(current); }
      };
      const row = o => h('button', { type: 'button', class: 'menu-row' + (is(o) ? ' on' : ''), role: 'option', 'aria-selected': is(o) ? 'true' : 'false', onclick: () => pick(o) },
        h('span', { class: 'menu-label' }, o.label), is(o) && Icon('check'));
      const list = h('div', { class: 'menu-list' + (grouped ? '' : ' flat'), role: 'listbox' },
        options.map(o => (o.options ? [h('div', { class: 'menu-group' }, o.group), o.options.map(row)] : row(o))));
      const sh = sheet({ title: button.dataset.title || title || 'Choose', body: list });
      sh.panel.classList.add('menu-sheet');
      // open with the current choice in view
      const on = list.querySelector('.menu-row.on'), box = list.parentNode;
      if (on) {
        const b = box.getBoundingClientRect(), r = on.getBoundingClientRect();
        box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
        on.focus({ preventScroll: true });
      }
    }

    show();
    return button;
  }

  function toggle(label, checked, onChange) {
    const box = h('input', { type: 'checkbox', checked, onchange: e => onChange(e.target.checked) });
    return h('label', { class: 'toggle' }, box, h('span', { class: 'toggle-track' }), h('span', null, label));
  }

  // ---------------------------------------------------------------- sheet
  function sheet({ title, body, actions }) {
    const close = () => {
      backdrop.remove();
      document.removeEventListener('keydown', onKey);
      // a dropdown list can sit on top of another sheet: the page stays locked until the last one is gone
      if (!document.querySelector('.sheet-backdrop')) document.body.classList.remove('sheet-open');
    };
    const onKey = e => { if (e.key === 'Escape' && backdrop === document.body.querySelector('.sheet-backdrop:last-of-type')) { e.stopPropagation(); close(); } };
    // a title can be an element, for text somebody typed that must not be translated
    const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': typeof title === 'string' ? title : null },
      h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onclick: () => close() }, Icon('close'))),
      h('div', { class: 'sheet-body' }, body),
      actions && h('div', { class: 'sheet-actions' }, actions));
    if (typeof title !== 'string') panel.setAttribute('aria-label', title.textContent);
    const backdrop = h('div', { class: 'sheet-backdrop', onclick: e => { if (e.target === backdrop) close(); } }, panel);
    document.body.append(backdrop);
    document.body.classList.add('sheet-open');
    document.addEventListener('keydown', onKey);
    return { close, panel };
  }

  function confirm(title, text, okLabel, onOk, danger) {
    const sh = sheet({
      title, body: h('p', { class: 'muted' }, text),
      actions: [btn('Cancel', () => sh.close(), 'ghost'), btn(okLabel, () => { sh.close(); onOk(); }, danger ? 'danger' : 'primary')],
    });
  }

  // ---------------------------------------------------------------- toast
  let toastBox = null;
  function toast(content, ms = 3800) {
    if (!toastBox) { toastBox = h('div', { class: 'toasts', 'aria-live': 'polite' }); document.body.append(toastBox); }
    const t = h('div', { class: 'toast' }, content);
    toastBox.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms);
  }

  /** Celebrates whatever Rewards.sync() found: badges, plan week, level-up. */
  function celebrate(fresh, xpGained) {
    if (xpGained) toast(h('span', null, h('b', null, `+${U.fmt(xpGained)} XP`), ' earned'));
    if (fresh.levelUp) toast(h('span', null, h('b', null, `Level ${fresh.levelUp.level}`), ` — ${fresh.levelUp.title}`), 5000);
    if (fresh.planWeek) toast(h('span', null, h('b', null, 'Plan week complete'), ` · +${Rewards.XP.planWeek} XP`), 5000);
    fresh.badges.slice(0, 3).forEach(b => toast(h('span', null, 'Badge earned: ', h('b', null, b.name)), 5500));
    if (fresh.badges.length > 3) toast(`…and ${fresh.badges.length - 3} more badges`, 5500);
  }

  const empty = (icon, title, text, action) => h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, UI.icon(icon)), h('h3', null, title), h('p', null, text), action);

  const header = (title, sub, right) => h('header', { class: 'page-head' }, h('div', null, h('h1', null, title), sub && h('p', { class: 'sub' }, sub)), right);

  const backHeader = (title, sub, right, backTo) => h('header', { class: 'page-head back' },
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Back', onclick: () => { if (backTo) location.hash = backTo; else history.back(); } }, Icon('back')),
    h('div', { class: 'grow' }, h('h1', null, title), sub && h('p', { class: 'sub' }, sub)), right);

  /** Label / value rows. */
  const rows = list => h('dl', { class: 'rows' }, list.filter(Boolean).map(([k, v, note]) =>
    h('div', { class: 'row' }, h('dt', null, k), h('dd', null, v, note && h('span', { class: 'row-note' }, note)))));

  return { icon, tile, tiles, chip, btn, progress, seg, rating, field, input, select, toggle, sheet, confirm, toast, celebrate, empty, header, backHeader, rows };
})();

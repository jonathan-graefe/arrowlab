'use strict';
/* Equipment: bows with sight, stabilisers and sight marks, arrow sets, and a log of what was changed.
   Every field saves as soon as it is left; nothing here needs a save button. */
const GearView = (() => {
  const { h } = U;

  // [key, label, 'text' | 'num', extra input attributes]
  const BOW = [
    ['Bow', [
      ['name', 'Name', 'text', { placeholder: 'e.g. Indoor bow' }],
      ['model', 'Make and model', 'text'],
      ['drawWeightLbs', 'Peak draw weight (lbs)', 'num', { step: 0.5 }],
      ['holdingLbs', 'Holding weight (lbs)', 'num', { step: 0.5 }],
      ['drawLengthIn', 'Draw length (in)', 'num', { step: 0.125 }],
      ['ataIn', 'Axle to axle (in)', 'num', { step: 0.125 }],
      ['braceIn', 'Brace height (in)', 'num', { step: 0.125 }],
      ['massG', 'Mass, ready to shoot (g)', 'num', { step: 10 }],
      ['cams', 'Cams, modules, timing', 'text'],
      ['strings', 'String and cables', 'text', { placeholder: 'maker, material, fitted on' }],
    ]],
    ['Nocking point, peep and rest', [
      ['dloop', 'Nocking point and D-loop', 'text', { placeholder: 'height, loop length' }],
      ['peep', 'Peep sight', 'text', { placeholder: 'height above the nock, aperture, clarifier' }],
      ['rest', 'Arrow rest', 'text'],
      ['centreShot', 'Centre shot and rest height', 'text'],
    ]],
    ['Sight and scope', [
      ['sight', 'Sight', 'text'],
      ['scope', 'Scope and lens', 'text', { placeholder: 'e.g. 35 mm, 0.75 dpt' }],
      ['dot', 'Dot, ring or fibre', 'text'],
      ['sightSetup', 'Extension, 2nd and 3rd axis, notes', 'text'],
    ]],
    ['Stabilisers', [
      ['stabFront', 'Front rod', 'text', { placeholder: 'length, weights' }],
      ['stabBack', 'Back bars', 'text', { placeholder: 'length, weights, angles' }],
    ]],
    ['Release aid', [
      ['release', 'Release aid', 'text'],
      ['releaseSetup', 'Settings', 'text', { placeholder: 'tension, travel, click' }],
    ]],
  ];

  const ARROWS = [
    ['name', 'Name', 'text', { placeholder: 'e.g. Indoor arrows' }],
    ['shaft', 'Shaft', 'text', { placeholder: 'make, model, spine' }],
    ['diaMm', 'Outer diameter (mm)', 'num', { step: 0.1 }],
    ['count', 'Arrows in the set', 'num', { step: 1 }],
    ['lengthIn', 'Length (in)', 'num', { step: 0.125 }],
    ['pointGr', 'Point weight (gr)', 'num', { step: 5 }],
    ['weightGr', 'Total weight (gr)', 'num', { step: 1 }],
    ['speedFps', 'Speed (fps)', 'num', { step: 1 }],
    ['vanes', 'Vanes', 'text', { placeholder: 'type, length, offset' }],
    ['nocks', 'Nocks, pins, bushings', 'text'],
  ];

  const MARKS = [{ value: 'scale', label: 'To scale' }, { value: 'small', label: 'Small dots' }, { value: 'large', label: 'Large dots' }];

  /** Inputs that save on change. Two number fields in a row share a line. */
  function fields(defs, item, save) {
    const one = ([key, label, type, extra]) => UI.field(label, UI.input({
      type: type === 'num' ? 'number' : 'text', ...(type === 'num' ? { inputmode: 'decimal', min: 0 } : {}), ...(extra || {}),
      value: item[key] == null ? '' : item[key],
      onchange: e => save(key, type === 'num' ? (e.target.value === '' ? null : +e.target.value) : e.target.value.trim()),
    }));
    const out = [];
    for (let i = 0; i < defs.length; i++) {
      if (defs[i][2] === 'num' && defs[i + 1] && defs[i + 1][2] === 'num') { out.push(h('div', { class: 'grid2' }, one(defs[i]), one(defs[i + 1]))); i++; }
      else out.push(one(defs[i]));
    }
    return out;
  }

  const notesCard = (item, save) => h('section', { class: 'card form-card' },
    h('div', { class: 'card-head' }, h('h3', null, 'Notes')),
    h('textarea', { class: 'input', rows: 4, placeholder: 'Tuning results, what works, what to try next…', onchange: e => save('notes', e.target.value.trim()) }, item.notes || ''));

  const notFound = () => h('div', { class: 'page' }, UI.backHeader('Equipment', null, null, '#/gear'), UI.empty('info', 'Not found', 'This item may have been deleted.'));

  /** Removes a bow or arrow set; sessions keep the draw weight and shaft diameter they were shot with. */
  function removeButton(kind, id, word) {
    const list = Store.state.gear[kind];
    if (list.length < 2) return h('p', { class: 'muted small' }, `This is your only ${word}, so it cannot be deleted.`);
    return UI.btn(`Delete ${word}`, () => UI.confirm(`Delete this ${word}?`, 'Sessions shot with it keep their scores, draw weight and shaft diameter. This cannot be undone.', 'Delete', () => {
      Store.update(x => { x.gear[kind] = x.gear[kind].filter(i => i.id !== id); });
      location.hash = '#/gear';
    }, true), 'ghost danger-text block');
  }

  function duplicate(kind, item, path) {
    const copy = JSON.parse(JSON.stringify(item));
    copy.id = U.uid(); copy.name = `${item.name || 'Copy'} (copy)`;
    (copy.marks || []).forEach(m => { m.id = U.uid(); });
    Store.update(x => { x.gear[kind].push(copy); });
    location.hash = `#/gear/${path}/${copy.id}`;
  }

  // ---------------------------------------------------------------- bow

  function marksCard(id) {
    const list = h('div', { class: 'stack' });
    const touch = fn => Store.update(x => { const b = Gear.bow(x, id); b.marks = b.marks || []; fn(b.marks); });
    const add = dist => { touch(ms => ms.push({ id: U.uid(), dist, mark: '' })); draw(); };
    const draw = () => {
      const far = 1e9;
      const marks = [...(Gear.bow(Store.state, id).marks || [])].sort((a, b) => (a.dist == null ? far : a.dist) - (b.dist == null ? far : b.dist));
      list.replaceChildren(
        marks.length ? h('div', { class: 'mark-row head' }, h('span', null, 'Metres'), h('span', null, 'Sight mark'), h('span'))
          : h('p', { class: 'muted' }, 'No sight marks yet.'),
        ...marks.map(m => h('div', { class: 'mark-row' },
          UI.input({ type: 'number', inputmode: 'decimal', min: 0, value: m.dist == null ? '' : m.dist, placeholder: 'm', 'aria-label': 'Distance in metres',
            onchange: e => touch(ms => { ms.find(x => x.id === m.id).dist = e.target.value === '' ? null : +e.target.value; }) }),
          UI.input({ type: 'text', value: m.mark || '', placeholder: 'e.g. 4.35 · indoor arrows', 'aria-label': 'Sight mark',
            onchange: e => touch(ms => { ms.find(x => x.id === m.id).mark = e.target.value.trim(); }) }),
          h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Remove this sight mark',
            onclick: () => { touch(ms => { ms.splice(ms.findIndex(x => x.id === m.id), 1); }); draw(); } }, Icon('close')))));
    };
    draw();
    return h('section', { class: 'card form-card' },
      h('div', { class: 'card-head' }, h('h3', null, 'Sight marks'), h('p', { class: 'sub' }, 'One line per distance. Note the arrows or conditions in the mark when they differ.')),
      list,
      h('div', { class: 'controls wrap' }, [18, 25, 30, 50, 70].map(d => UI.btn(`+ ${d} m`, () => add(d), 'ghost small')), UI.btn('+ Other', () => add(null), 'ghost small')));
  }

  function bowPage(id) {
    const bow = Gear.bow(Store.state, id);
    if (!bow) return notFound();
    const save = (key, value) => Store.update(x => { Gear.bow(x, id)[key] = value; });
    const cards = BOW.map(([title, defs]) => h('section', { class: 'card form-card' }, h('div', { class: 'card-head' }, h('h3', null, title)), fields(defs, bow, save)));
    cards.splice(3, 0, marksCard(id));                       // sight marks follow the sight
    const used = Gear.sessionsWith(Store.state, 'bowId', id);
    return h('div', { class: 'page' },
      UI.backHeader(bow.name || 'Bow', used ? `Used in ${used} session${used === 1 ? '' : 's'}` : 'Bow, sight and sight marks', null, '#/gear'),
      cards,
      notesCard(bow, save),
      h('div', { class: 'controls wrap' },
        UI.btn('Note a change', () => logSheet('bow:' + id), 'ghost grow'),
        UI.btn('Duplicate', () => duplicate('bows', bow, 'bow'), 'ghost grow')),
      removeButton('bows', id, 'bow'));
  }

  // ---------------------------------------------------------------- arrows

  /** Sample arrows on the two goal faces, drawn the way the scoring screen draws them. The first one just touches the 10 line. */
  function markPreview(dia) {
    const pic = (face, text) => {
      const w = Rounds.ringWidth(face), edge = face.compoundInner ? w / 2 : w;        // radius of the 10 zone
      const touchR = edge + dia / 20 - 0.02, a = Math.PI * 0.3;
      const arrows = [{ px: touchR * Math.cos(a), py: touchR * Math.sin(a), cur: true }, { px: -w * 1.45, py: w * 0.35 }, { px: w * 0.3, py: -w * 1.9 }, { px: -w * 0.25, py: -w * 0.1 }];
      return h('figure', null, h('div', { class: 'target-wrap' }, Target.render(face, { arrows, dia, zoom: 'gold', plotting: true })), h('figcaption', null, text));
    };
    return h('div', { class: 'mark-preview' }, pic(Rounds.FACES.wa40_c, '40 cm spot, 18 m'), pic(Rounds.FACES.wa80_6, '80 cm face, gold zone'));
  }

  function arrowsPage(id) {
    const set = Gear.arrows(Store.state, id);
    if (!set) return notFound();
    const preview = h('div');
    const drawPreview = () => preview.replaceChildren(markPreview(Gear.diaOf(Gear.arrows(Store.state, id), 'outdoor')));
    const save = (key, value) => { Store.update(x => { Gear.arrows(x, id)[key] = value; }); if (key === 'diaMm') drawPreview(); };
    drawPreview();
    const used = Gear.sessionsWith(Store.state, 'arrowsId', id);
    return h('div', { class: 'page' },
      UI.backHeader(set.name || 'Arrow set', used ? `Used in ${used} session${used === 1 ? '' : 's'}` : 'Shafts, points and vanes', null, '#/gear'),
      h('section', { class: 'card form-card' }, h('div', { class: 'card-head' }, h('h3', null, 'Arrow set')), fields(ARROWS, set, save)),
      h('section', { class: 'card form-card' },
        h('div', { class: 'card-head' }, h('h3', null, 'On the target'),
          h('p', { class: 'sub' }, 'The outer diameter decides line cutters and how large the arrow marks are drawn. The green arrow just touches the 10 line, so it scores 10.')),
        preview,
        UI.field('Arrow marks', UI.seg(MARKS, Store.state.profile.arrowMarks, v => { Store.update(x => { x.profile.arrowMarks = v; }); drawPreview(); }),
          'To scale shows the real shaft size. On a whole outdoor face, thin shafts are drawn slightly larger so they stay visible; the magnifier always shows the true size.')),
      notesCard(set, save),
      h('div', { class: 'controls wrap' },
        UI.btn('Note a change', () => logSheet('arrows:' + id), 'ghost grow'),
        UI.btn('Duplicate', () => duplicate('arrows', set, 'arrows'), 'ghost grow')),
      removeButton('arrows', id, 'arrow set'));
  }

  // ---------------------------------------------------------------- change log

  const refName = (st, ref) => {
    const [kind, id] = (ref || '').split(':');
    const item = kind === 'bow' ? Gear.bow(st, id) : kind === 'arrows' ? Gear.arrows(st, id) : null;
    return item ? item.name : ref ? 'Removed item' : 'General';
  };

  function logSheet(ref) {
    const st = Store.state;
    const form = { id: U.uid(), date: U.today(), ref: ref || '', text: '' };
    const targets = [{ value: '', label: 'General' }, ...st.gear.bows.map(b => ({ value: 'bow:' + b.id, label: b.name })), ...st.gear.arrows.map(a => ({ value: 'arrows:' + a.id, label: a.name }))];
    const sh = UI.sheet({
      title: 'Note a change',
      body: [
        h('div', { class: 'grid2' },
          UI.field('Date', UI.input({ type: 'date', value: form.date, max: U.today(), onchange: e => form.date = e.target.value || U.today() })),
          UI.field('Applies to', UI.select(targets, form.ref, v => form.ref = v))),
        UI.field('What changed?', h('textarea', { class: 'input', rows: 3, placeholder: 'e.g. peep raised 1 mm · new string · 2 oz more on the back bar', oninput: e => form.text = e.target.value }),
          'Dated notes let you check later whether a change went with better or worse scores.'),
      ],
      actions: [UI.btn('Save note', () => {
        if (!form.text.trim()) { UI.toast('Write down what you changed.'); return; }
        form.text = form.text.trim();
        Store.update(x => { x.gear.log.push(form); });
        sh.close(); App.render();
      }, 'primary block')],
    });
  }

  function logCard(st) {
    const log = [...st.gear.log].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0);
    return h('section', { class: 'card flush' },
      h('div', { class: 'card-head pad row-head' },
        h('div', null, h('h3', null, 'Change log'), h('p', { class: 'sub' }, log.length ? `${log.length} note${log.length === 1 ? '' : 's'}` : 'Write down every change to your setup, with the date')),
        UI.btn('+ Note', () => logSheet(), 'ghost small')),
      log.map(e => h('div', { class: 'log-row' },
        h('div', { class: 'grow' }, h('small', null, `${U.fmtDateLong(e.date)} · ${refName(st, e.ref)}`), h('p', null, e.text)),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Delete this note',
          onclick: () => UI.confirm('Delete this note?', e.text, 'Delete', () => { Store.update(x => { x.gear.log = x.gear.log.filter(y => y.id !== e.id); }); App.render(); }, true) }, Icon('close')))));
  }

  // ---------------------------------------------------------------- overview

  function listPage() {
    const st = Store.state, g = st.gear;
    const use = (env, key, list, word) => UI.field(`${env === 'indoor' ? 'Indoor' : 'Outdoor'} ${word}`,
      UI.select(list.map(i => ({ value: i.id, label: i.name || 'Unnamed' })), Gear.inUse(st, env)[key === 'bowId' ? 'bow' : 'arrows'].id,
        v => Store.update(x => { x.gear.use[env] = { ...x.gear.use[env], [key]: v }; })));
    const add = (kind, path, item) => { Store.update(x => { x.gear[kind].push(item); }); location.hash = `#/gear/${path}/${item.id}`; };
    const sessions = n => n ? ` · ${n} session${n === 1 ? '' : 's'}` : '';

    return h('div', { class: 'page' },
      UI.backHeader('Equipment', 'Bows, sight marks, arrows and what you changed', null, '#/me'),

      h('section', { class: 'card form-card' },
        h('div', { class: 'card-head' }, h('h3', null, 'In use'), h('p', { class: 'sub' }, 'New sessions start with these. You can still pick other arrows or another bow when you start a round.')),
        h('div', { class: 'grid2' }, use('indoor', 'bowId', g.bows, 'bow'), use('indoor', 'arrowsId', g.arrows, 'arrows')),
        h('div', { class: 'grid2' }, use('outdoor', 'bowId', g.bows, 'bow'), use('outdoor', 'arrowsId', g.arrows, 'arrows')),
        UI.field('Arrow marks on the target', UI.seg(MARKS, st.profile.arrowMarks, v => Store.update(x => { x.profile.arrowMarks = v; })),
          'To scale draws every arrow with the shaft diameter of its arrow set. Open an arrow set to see a preview.')),

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Bows'),
          UI.btn('+ Add', () => add('bows', 'bow', { id: U.uid(), name: 'New bow', drawWeightLbs: Gear.drawWeight(st) || null, marks: [] }), 'ghost small')),
        g.bows.map(b => h('a', { class: 'list-row', href: `#/gear/bow/${b.id}` },
          h('span', { class: 'list-icon' }, Icon('bow')),
          h('span', { class: 'grow' }, h('b', null, b.name || 'Unnamed bow'),
            h('small', null, (Gear.bowLine(b) || 'Tap to add details') + ((b.marks || []).length ? ` · ${b.marks.length} sight mark${b.marks.length === 1 ? '' : 's'}` : '') + sessions(Gear.sessionsWith(st, 'bowId', b.id)))),
          h('span', { class: 'muted' }, Icon('next'))))),

      h('section', { class: 'card flush' },
        h('div', { class: 'card-head pad row-head' }, h('h3', null, 'Arrow sets'),
          UI.btn('+ Add', () => add('arrows', 'arrows', { id: U.uid(), name: 'New arrows', diaMm: 5.5 }), 'ghost small')),
        g.arrows.map(a => h('a', { class: 'list-row', href: `#/gear/arrows/${a.id}` },
          h('span', { class: 'list-icon' }, Icon('arrows')),
          h('span', { class: 'grow' }, h('b', null, a.name || 'Unnamed arrows'), h('small', null, (Gear.arrowLine(a) || 'Tap to add details') + sessions(Gear.sessionsWith(st, 'arrowsId', a.id)))),
          h('span', { class: 'muted' }, Icon('next'))))),

      logCard(st));
  }

  function view(arg) {
    const [kind, id] = (arg || '').split('/');
    return kind === 'bow' ? bowPage(id) : kind === 'arrows' ? arrowsPage(id) : listPage();
  }

  return { view, logSheet };
})();

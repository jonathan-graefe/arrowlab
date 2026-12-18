'use strict';
/* Paper output without a library. One drawing interface with two backends: Pdf.file() writes a real PDF
   (A4, Helvetica, vector lines and signatures) and Pdf.preview() draws the same commands as SVG pages for
   the screen, so the preview and the exported file cannot drift apart.

   Coordinates are in points from the top left corner of the page; text is placed by its baseline.

     g.page()                                   start a new page
     g.text(str, x, y, { size, bold, align, color, spacing, max })
     g.line(x1, y1, x2, y2, { w, color, dash })
     g.rect(x, y, w, h, { fill, stroke, w })
     g.strokes(list, x, y, w, h, { color, w, box })   pen strokes, each a flat [x0, y0, x1, y1, ...] in a box[0] × box[1] frame
     g.width(str, size, bold)                   width of a text in points
*/
const Pdf = (() => {
  const W = 595.28, H = 841.89;       // A4

  // ---------------------------------------------------------------- text: encoding and widths
  // Advance widths of Helvetica and Helvetica-Bold for the characters 32–126, in 1/1000 of the font size.
  const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
    1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
    333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
    975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
    333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
  // Characters beyond ASCII that are not an accented letter: [regular, bold]. Accented letters are as wide as their base letter.
  const OTHER = { 'ß': [611, 611], '·': [278, 278], '×': [584, 584], '÷': [584, 584], '±': [584, 584], '°': [400, 400], '½': [834, 834], '¼': [834, 834], '¾': [834, 834],
    'Ø': [778, 778], 'ø': [611, 611], 'Æ': [1000, 1000], 'æ': [889, 889], '§': [556, 556], 'µ': [556, 611], '«': [556, 556], '»': [556, 556], '©': [737, 737], '®': [737, 737],
    '–': [556, 556], '—': [1000, 1000], '‘': [222, 278], '’': [222, 278], '‚': [222, 278], '“': [333, 500], '”': [333, 500], '„': [333, 500], '…': [1000, 1000], '•': [350, 350],
    '€': [556, 556], '\u00a0': [278, 278] };
  // Where the characters outside Latin-1 sit in the Windows code page the PDF fonts are addressed with.
  const CP1252 = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151 };
  // Characters the fonts do not have, and what stands in for them.
  const STAND_IN = { '−': '–', '‑': '-', '‐': '-', '≥': '>=', '≤': '<=', '→': '->', '←': '<-', 'σ': 's', 'Ø': 'Ø', '\u202f': ' ', '\u2009': ' ', '\u2007': ' ', '\u200b': '' };

  const base = ch => ch.normalize('NFD')[0];
  /** The text as the fonts can show it: every character either in the code page or replaced. */
  function clean(str) {
    let out = '';
    for (const ch of String(str == null ? '' : str)) {
      const c = STAND_IN[ch] != null ? STAND_IN[ch] : ch;
      for (const x of c) {
        const code = x.codePointAt(0);
        if ((code >= 32 && code < 127) || (code >= 160 && code <= 255) || CP1252[x]) out += x;
        else if (base(x) !== x && base(x).codePointAt(0) < 127) out += base(x);
        else if (code >= 32) out += '?';
      }
    }
    return out;
  }
  function charWidth(ch, bold) {
    const code = ch.codePointAt(0);
    if (code >= 32 && code < 127) return (bold ? BOLD : REGULAR)[code - 32];
    if (OTHER[ch]) return OTHER[ch][bold ? 1 : 0];
    const b = base(ch).codePointAt(0);
    return b >= 32 && b < 127 ? (bold ? BOLD : REGULAR)[b - 32] : 556;
  }
  /** Width of a text in points. */
  function width(str, size, bold, spacing) {
    let w = 0, n = 0;
    for (const ch of clean(str)) { w += charWidth(ch, bold); n++; }
    return w / 1000 * size + (spacing || 0) * n;
  }
  /** Makes a text fit a width: first a smaller size (down to 72%), then cut with an ellipsis. Returns { str, size }. */
  function fit(str, size, bold, max, spacing) {
    let s = clean(str);
    if (!max || width(s, size, bold, spacing) <= max) return { str: s, size };
    const small = Math.max(size * 0.72, size * max / width(s, size, bold, spacing) * 0.998);
    if (width(s, small, bold, spacing) <= max) return { str: s, size: small };
    while (s.length > 1 && width(s + '…', small, bold, spacing) > max) s = s.slice(0, -1);
    return { str: s.trimEnd() + '…', size: small };
  }

  const num = v => (Math.round(v * 100) / 100).toString();
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const textOpts = o => ({ size: 10, bold: false, align: 'left', color: '#111111', spacing: 0, max: 0, ...(o || {}) });
  const anchorX = (x, w, align) => (align === 'right' ? x - w : align === 'center' ? x - w / 2 : x);
  /** Pen strokes fitted into a box, keeping their proportions and centred. What was drawn fills the box, whatever part
      of the pad it was written on; a small mark is enlarged at most 2.5 times. Returns lists of [x, y] points. */
  function placed(list, x, y, w, h, box) {
    const all = (list || []).filter(s => s && s.length >= 2);
    if (!all.length) return [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of all) for (let i = 0; i + 1 < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); }
    const whole = Math.min(w / box[0], h / box[1]);
    const k = Math.min(w / Math.max(1, x1 - x0), h / Math.max(1, y1 - y0), whole * 2.5);
    const ox = x + (w - (x1 - x0) * k) / 2 - x0 * k, oy = y + (h - (y1 - y0) * k) / 2 - y0 * k;
    return all.map(s => { const pts = []; for (let i = 0; i + 1 < s.length; i += 2) pts.push([ox + s[i] * k, oy + s[i + 1] * k]); return pts; });
  }

  // ---------------------------------------------------------------- PDF
  /** meta: { title, author, subject } */
  function file(meta = {}) {
    const pages = [];
    let ops = null;
    const col = (hex, op) => `${rgb(hex).map(v => num(v / 255)).join(' ')} ${op}`;
    // text strings stay plain ASCII in the file: everything else is written as an octal escape
    const esc = s => { let o = ''; for (const ch of s) { const c = CP1252[ch] || ch.codePointAt(0); o += c === 40 || c === 41 || c === 92 ? '\\' + ch : c < 127 ? ch : '\\' + c.toString(8).padStart(3, '0'); } return o; };
    const hex16 = s => { let o = 'FEFF'; for (let i = 0; i < s.length; i++) o += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0'); return `<${o}>`; };

    const g = {
      width,
      page() { ops = []; pages.push(ops); },
      text(str, x, y, o) {
        o = textOpts(o);
        const f = fit(str, o.size, o.bold, o.max, o.spacing);
        if (!f.str) return;
        const tx = anchorX(x, width(f.str, f.size, o.bold, o.spacing), o.align);
        ops.push(`q BT ${col(o.color, 'rg')} /${o.bold ? 'F2' : 'F1'} ${num(f.size)} Tf ${num(o.spacing)} Tc ${num(tx)} ${num(H - y)} Td (${esc(f.str)}) Tj ET Q`);
      },
      line(x1, y1, x2, y2, o) {
        o = { w: 0.5, color: '#888888', dash: null, ...(o || {}) };
        ops.push(`q ${num(o.w)} w ${col(o.color, 'RG')}${o.dash ? ` [${o.dash.map(num).join(' ')}] 0 d` : ''} ${num(x1)} ${num(H - y1)} m ${num(x2)} ${num(H - y2)} l S Q`);
      },
      rect(x, y, w, h, o) {
        o = { fill: null, stroke: null, w: 0.5, ...(o || {}) };
        if (!o.fill && !o.stroke) return;
        ops.push(`q ${o.fill ? col(o.fill, 'rg') + ' ' : ''}${o.stroke ? `${num(o.w)} w ${col(o.stroke, 'RG')} ` : ''}${num(x)} ${num(H - y - h)} ${num(w)} ${num(h)} re ${o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S'} Q`);
      },
      strokes(list, x, y, w, h, o) {
        o = { color: '#16245c', w: 1.1, box: [1000, 500], ...(o || {}) };
        const paths = placed(list, x, y, w, h, o.box);
        if (!paths.length) return;
        ops.push(`q 1 J 1 j ${num(o.w)} w ${col(o.color, 'RG')} ` + paths.map(p => {
          const q = p.length === 1 ? [p[0], [p[0][0] + 0.01, p[0][1]]] : p;       // a single dot still leaves a mark
          return q.map(([px, py], i) => `${num(px)} ${num(H - py)} ${i ? 'l' : 'm'}`).join(' ') + ' S';
        }).join(' ') + ' Q');
      },
      /** The finished file as text. It contains only ASCII, so one character is one byte. */
      string() {
        if (!pages.length) g.page();
        const objs = [];
        const add = body => { objs.push(body); return objs.length; };
        const catalog = add(''), tree = add('');
        const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        const stamp = (() => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; })();
        const info = add(`<< /Title ${hex16(meta.title || 'Document')}${meta.author ? ` /Author ${hex16(meta.author)}` : ''}${meta.subject ? ` /Subject ${hex16(meta.subject)}` : ''} /Creator ${hex16('ArrowLab')} /Producer ${hex16('ArrowLab')} /CreationDate (${stamp}) >>`);
        const kids = pages.map(list => {
          const stream = list.join('\n');
          const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
          return add(`<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`);
        });
        objs[catalog - 1] = `<< /Type /Catalog /Pages ${tree} 0 R >>`;
        objs[tree - 1] = `<< /Type /Pages /Kids [${kids.map(k => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
        let out = '%PDF-1.4\n';
        const at = [];
        objs.forEach((body, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
        const xref = out.length;
        out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
        out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
        return out;
      },
      blob() { return new Blob([g.string()], { type: 'application/pdf' }); },
    };
    return g;
  }

  // ---------------------------------------------------------------- SVG pages for the screen
  function preview() {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
    const pages = [];
    let svg = null;
    const g = {
      width, pages,
      page() {
        svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'paper-page', role: 'img' });
        svg.append(el('rect', { x: 0, y: 0, width: W, height: H, fill: '#ffffff' }));
        pages.push(svg);
      },
      text(str, x, y, o) {
        o = textOpts(o);
        const f = fit(str, o.size, o.bold, o.max, o.spacing);
        if (!f.str) return;
        // placed by the same widths as in the PDF, so that both break and align alike whatever font the screen uses
        const w = width(f.str, f.size, o.bold, o.spacing);
        svg.append(el('text', { x: num(anchorX(x, w, o.align)), y: num(y), 'font-size': num(f.size), 'font-weight': o.bold ? 700 : 400, fill: o.color, textLength: num(w), lengthAdjust: 'spacingAndGlyphs',
          'font-family': 'Helvetica, Arial, "Liberation Sans", sans-serif' }, f.str));
      },
      line(x1, y1, x2, y2, o) {
        o = { w: 0.5, color: '#888888', dash: null, ...(o || {}) };
        svg.append(el('line', { x1: num(x1), y1: num(y1), x2: num(x2), y2: num(y2), stroke: o.color, 'stroke-width': o.w, 'stroke-dasharray': o.dash ? o.dash.join(' ') : null }));
      },
      rect(x, y, w, h, o) {
        o = { fill: null, stroke: null, w: 0.5, ...(o || {}) };
        if (!o.fill && !o.stroke) return;
        svg.append(el('rect', { x: num(x), y: num(y), width: num(w), height: num(h), fill: o.fill || 'none', stroke: o.stroke, 'stroke-width': o.stroke ? o.w : null }));
      },
      strokes(list, x, y, w, h, o) {
        o = { color: '#16245c', w: 1.1, box: [1000, 500], ...(o || {}) };
        for (const p of placed(list, x, y, w, h, o.box)) {
          const q = p.length === 1 ? [p[0], [p[0][0] + 0.01, p[0][1]]] : p;
          svg.append(el('polyline', { points: q.map(([px, py]) => `${num(px)},${num(py)}`).join(' '), fill: 'none', stroke: o.color, 'stroke-width': o.w, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
        }
      },
    };
    return g;
  }

  return { W, H, file, preview, width, clean };
})();

'use strict';
/* Line icons: one stroke weight, drawn on a 24 x 24 grid, coloured by the surrounding text. Icon('timer') returns an <svg>. */
const Icon = (() => {
  // each entry: path data, or a list of [tag, attributes] shapes
  const c = (cx, cy, r) => ['circle', { cx, cy, r }];
  const p = d => ['path', { d }];
  const SHAPES = {
    // navigation and actions
    home: [p('M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z')],
    calendar: [['rect', { x: 4, y: 5, width: 16, height: 15, rx: 2 }], p('M4 10h16M8 3v4M16 3v4')],
    target: [c(12, 12, 9), c(12, 12, 5), c(12, 12, 1.3)],
    chart: [p('M4 20V10M10 20V4M16 20v-7M21 20H3')],
    user: [c(12, 8, 4), p('M4 20c1.5-4 5-5.5 8-5.5s6.5 1.5 8 5.5')],
    users: [c(9, 8, 3.5), p('M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M15.5 4.7a3.5 3.5 0 0 1 0 6.6M18 15.4c1.8.8 3 2.300 3.500 4.600')],
    back: [p('M15 5l-7 7 7 7')],
    next: [p('M9 5l7 7-7 7')],
    down: [p('M5 9l7 7 7-7')],
    up: [p('M5 15l7-7 7 7')],
    close: [p('M6 6l12 12M18 6L6 18')],
    check: [p('M5 12.5l4.500 4.500L19 7.500')],
    plus: [p('M12 5v14M5 12h14')],
    minus: [p('M5 12h14')],
    away: [['rect', { x: 4, y: 8, width: 16, height: 11, rx: 2 }], p('M9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 13h16')],
    share: [p('M12 15V4M8 8l4-4 4 4M5 13v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5')],
    fit: [p('M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4')],
    expand: [p('M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7')],
    edit: [p('M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4')],
    trash: [p('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13')],
    settings: [p('M4 7h9M17 7h3M4 17h3M11 17h9'), c(15, 7, 2), c(9, 17, 2)],
    download: [p('M12 4v11M7.500 10.500L12 15l4.500-4.500M5 20h14')],
    upload: [p('M12 15V4M7.500 8.500L12 4l4.500 4.500M5 20h14')],
    info: [c(12, 12, 9), p('M12 11v6M12 7.300v.400')],
    warning: [p('M12 4l9 16H3zM12 10v4.500M12 17.300v.400')],
    globe: [c(12, 12, 9), p('M3 12h18M12 3c3.200 3 3.200 15 0 18M12 3c-3.200 3-3.200 15 0 18')],
    undo: [p('M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3')],
    refresh: [p('M20 4v5h-5M4 20v-5h5M5.2 9a7.5 7.5 0 0 1 12.6-2.6L20 9M4 15l2.2 2.6A7.5 7.5 0 0 0 18.800 15')],
    // timer
    timer: [c(12, 13, 8), p('M12 9v4l2.500 2.500M9.500 2h5M12 2v3')],
    play: [p('M8 5l11 7-11 7z')],
    pause: [p('M8 5v14M16 5v14')],
    skip: [p('M6 5l9 7-9 7zM18 5v14')],
    stop: [['rect', { x: 6, y: 6, width: 12, height: 12, rx: 1.5 }]],
    bell: [p('M6 16v-5a6 6 0 0 1 12 0v5l1.500 2.500h-15zM10 21h4')],
    // archery and training
    bow: [p('M7 3c7.500 2 11 6.500 11 9s-3.500 7-11 9M7 3v18M3 12h16M16.500 9.500L19.500 12l-3 2.500')],
    arrows: [p('M4 20L20 4M14 4h6v6M4 15v5h5')],
    crosshair: [c(12, 12, 8), p('M12 2v5M12 17v5M2 12h5M17 12h5')],
    layers: [p('M12 4l9 5-9 5-9-5zM3 14l9 5 9-5')],
    scope: [c(11, 11, 6.500), p('M16 16l5 5M11 8v6M8 11h6')],
    card: [p('M8 4h8v3H8zM8 5.500H5v15h14v-15h-3M9 12h6M9 16h6')],
    stadium: [p('M4 20V9l8-5 8 5v11M2.500 20h19M9.500 20v-6h5v6')],
    bolt: [p('M13 3L5 13.500h6L10 21l8.500-11H12.500z')],
    wind: [p('M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6')],
    feather: [p('M5 19L16 8M19 5c-5-1-10 2-11 8l-1 4 4-1c6-1 9-6 8-11zM9 15h5')],
    dumbbell: [p('M6.500 6.500v11M17.500 6.500v11M3.500 9v6M20.500 9v6M6.500 12h11')],
    pulse: [p('M3 12h4l2-6 4 12 2-6h6')],
    indoor: [p('M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6')],
    outdoor: [c(12, 12, 4), p('M12 2v3M12 19v3M2 12h3M19 12h3M4.900 4.900L7 7M17 17l2.100 2.100M4.900 19.100L7 17M17 7l2.100-2.100')],
    note: [p('M5 4h14v16H5zM8.500 9h7M8.500 13h7M8.500 17h4')],
    // rewards
    trophy: [p('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7M10 17h4')],
    medal: [c(12, 15, 5), p('M9 3l3 7 3-7M7.500 3h9')],
    star: [p('M12 3l2.600 5.600 6 .700-4.500 4.100 1.200 6-5.300-3-5.300 3 1.200-6L3.400 9.300l6-.700z')],
    flame: [p('M12 21a6 6 0 0 0 6-6c0-4-3-5.500-4-10-2.500 2-3.200 4.300-3.200 6-1-.500-1.600-1.400-1.900-2.400C7.300 10.200 6 12.600 6 15a6 6 0 0 0 6 6z')],
    lock: [['rect', { x: 5, y: 11, width: 14, height: 9, rx: 2 }], p('M8 11V8a4 4 0 0 1 8 0v3')],
    flag: [p('M6 21V4M6 5h11l-2 3.500 2 3.500H6')],
    filter: [p('M4 7h16M7 12h10M10 17h4')],
    search: [c(11, 11, 6.5), p('M16 16l4.5 4.5')],
  };

  function icon(name, cls) {
    const svg = U.s('svg', { viewBox: '0 0 24 24', class: 'icon' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor',
      'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    for (const [tag, attrs] of SHAPES[name] || SHAPES.target) svg.append(U.s(tag, attrs));
    return svg;
  }
  icon.has = name => !!SHAPES[name];
  return icon;
})();

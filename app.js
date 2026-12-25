(function () {
  'use strict';
  const E = window.Engine;
  const $ = id => document.getElementById(id);
  const STORE = 'mahjong-save-v1';
  const RATIO = 1.32; // tile height compared with width
  const SLOTS = 4;    // tray size: fill it without a match and the level starts over
  const RULES = 2;    // goes up when the way levels are dealt changes
  const still = window.matchMedia('(prefers-reduced-motion: reduce)'); // iPhone "Reduce Motion"

  // ---------- Saved data (stays on this phone) ----------
  function fresh() {
    const bytes = crypto.getRandomValues(new Uint32Array(2));
    return {
      salt: bytes[0].toString(36) + bytes[1].toString(36), // makes this phone's levels its own
      level: 1, seen: [], themes: [], board: null, history: [], days: [], haptics: true,
      totals: { cleared: 0, time: 0, pairs: 0, hints: 0, undos: 0, shuffles: 0, restarts: 0,
        perfect: 0, streak: 0, bestStreak: 0, stars: 0, fastest: null, fails: 0 }
    };
  }
  let save, saveBroken = false;
  try {
    const raw = localStorage.getItem(STORE);
    save = raw ? Object.assign(fresh(), JSON.parse(raw)) : fresh();
  } catch (e) {
    // Keep a copy of unreadable data instead of silently overwriting it.
    try { localStorage.setItem(STORE + '-damaged', localStorage.getItem(STORE)); } catch (_) {}
    save = fresh();
  }
  function persist() {
    try { localStorage.setItem(STORE, JSON.stringify(save)); }
    catch (e) { if (!saveBroken) { saveBroken = true; toast('This browser is not saving progress'); } }
  }

  // ---------- Tile pictures ----------
  const C = { red: '#d12f3f', green: '#12805c', blue: '#1f5fbf', ink: '#1c2433', gold: '#c98a00', plum: '#8a3ea8' };
  const text = (x, y, size, color, s, weight) =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight || 700}" text-anchor="middle" font-family="'PingFang SC','Songti SC',serif">${s}</text>`;
  const PIPS = {
    1: [[15, 20]], 2: [[15, 11], [15, 29]], 3: [[8, 9], [15, 20], [22, 31]],
    4: [[9, 11], [21, 11], [9, 29], [21, 29]], 5: [[8, 9], [22, 9], [15, 20], [8, 31], [22, 31]],
    6: [[9, 9], [21, 9], [9, 20], [21, 20], [9, 31], [21, 31]],
    7: [[7, 7], [15, 11], [23, 15], [9, 25], [21, 25], [9, 34], [21, 34]],
    8: [[9, 7], [21, 7], [9, 15.5], [21, 15.5], [9, 24.500], [21, 24.500], [9, 33], [21, 33]],
    9: [[7, 9], [15, 9], [23, 9], [7, 20], [15, 20], [23, 20], [7, 31], [15, 31], [23, 31]]
  };
  const colorAt = (n, i) => [C.blue, C.green, C.red][n === 1 ? 2 : (n % 2 ? i : Math.floor(i / 2)) % 3];
  const petals = (cx, cy, color) => [0, 72, 144, 216, 288].map(a =>
    `<ellipse cx="${cx}" cy="${cy - 6}" rx="3.800" ry="6" fill="${color}" transform="rotate(${a} ${cx} ${cy})"/>`).join('') +
    `<circle cx="${cx}" cy="${cy}" r="2.800" fill="${C.gold}"/>`;

  function art(face) {
    const s = face[0], n = +face[1];
    let out = '';
    if (s === 'd') {
      const r = n === 1 ? 10 : n <= 3 ? 5 : n <= 6 ? 4.600 : 3.500;
      out = PIPS[n].map(([x, y], i) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="${colorAt(n, i)}"/><circle cx="${x}" cy="${y}" r="${r * .42}" fill="#fffdf6"/>` +
        (n === 1 ? `<circle cx="${x}" cy="${y}" r="2.200" fill="${C.green}"/>` : '')).join('');
    } else if (s === 'b') {
      if (n === 1) { // a single stalk with leaves
        out = `<rect x="12.500" y="7" width="5" height="27" rx="2.500" fill="${C.green}"/>` +
          `<path d="M12.500 17Q4 16 4 8Q12 9 12.500 17M17.500 27Q26 26 26 18Q18 19 17.500 27" fill="${C.green}"/>` +
          `<path d="M11.500 16h7M11.500 25h7" stroke="${C.red}" stroke-width="2"/>`;
      } else {
        const h = n <= 3 ? 13 : n <= 6 ? 9 : 7.400;
        out = PIPS[n].map(([x, y], i) => {
          const col = (n === 5 && i === 2) || (n === 7 && i < 3) || (n === 9 && i % 3 === 1) ? C.red : C.green;
          return `<rect x="${x - 2.200}" y="${y - h / 2}" width="4.400" height="${h}" rx="2" fill="${col}"/>` +
            `<path d="M${x - 3} ${y}h6" stroke="${col}" stroke-width="1.800"/>`;
        }).join('');
      }
    } else if (s === 'c') {
      out = text(15, 18, 18, C.ink, '一二三四五六七八九'[n - 1]) + text(15, 36, 16, C.red, '萬');
    } else if (s === 'w') {
      out = text(15, 29, 23, C.ink, '東南西北'[n - 1]);
    } else if (s === 'g') {
      out = n === 1 ? text(15, 29, 25, C.red, '中') : n === 2 ? text(15, 29, 23, C.green, '發')
        : `<rect x="6" y="7" width="18" height="26" rx="2" fill="none" stroke="${C.blue}" stroke-width="2.600"/><rect x="10" y="11" width="10" height="18" fill="none" stroke="${C.blue}" stroke-width="1.200"/>`;
    } else if (s === 'f') {
      out = petals(15, 23, [C.red, C.plum, C.blue, '#e0662a'][n - 1]);
    } else {
      out = [
        `<path d="M15 33V20M15 22Q5 21 6 11Q15 12 15 22M15 19Q24 18 24 9Q15 10 15 19" fill="${C.green}" stroke="${C.green}" stroke-width="2"/>`,
        `<circle cx="15" cy="22" r="6.500" fill="${C.gold}"/><path d="M15 9v4M15 31v4M2 22h4M24 22h4M6 13l3 3M21 28l3 3M24 13l-3 3M9 28l-3 3" stroke="${C.gold}" stroke-width="2.200" stroke-linecap="round"/>`,
        `<path d="M15 8l3 8 7-2-3 8 4 4-9 2v7h-2v-7l-9-2 4-4-3-8 7 2z" fill="#d2571e"/>`,
        `<path d="M15 9v26M4 16l22 12M4 28l22-12M11 11l4 4 4-4M11 33l4-4 4 4" fill="none" stroke="${C.blue}" stroke-width="2" stroke-linecap="round"/>`
      ][n - 1];
    }
    // Small corner letter for tiles that are hard to read by picture alone.
    const tag = s === 'w' ? 'ESWN'[n - 1] : s === 'c' ? n : s === 'f' ? 'FL' : s === 's' ? 'SE' : '';
    return `<svg viewBox="0 0 30 40">${out}${tag ? `<text x="3" y="7" font-size="6.500" font-weight="700" fill="#6d6a60">${tag}</text>` : ''}</svg>`;
  }

  // ---------- Haptics ----------
  // iPhone web pages cannot start a vibration from code. The one thing that still
  // ticks is a real finger tap on a native iOS switch, so an invisible switch is
  // laid over each thing you tap. Only Safari on iOS has this kind of switch.
  const canTick = 'switch' in HTMLInputElement.prototype;
  function addTicker(host) {
    if (!canTick || !save.haptics) return;
    const s = document.createElement('input');
    s.type = 'checkbox';
    s.setAttribute('switch', '');
    s.className = 'ticker';
    s.tabIndex = -1;
    s.setAttribute('aria-hidden', 'true');
    host.appendChild(s);
  }
  // The bottom buttons get a wrapper, so the switch can sit on top of the button.
  const navWraps = [...document.querySelectorAll('nav button')].map(button => {
    const wrap = document.createElement('span');
    wrap.className = 'wrap';
    button.replaceWith(wrap);
    wrap.appendChild(button);
    wrap.addEventListener('click', e => { if (e.target.classList.contains('ticker')) button.click(); });
    return wrap;
  });
  function setNavTickers() {
    navWraps.forEach(w => { w.querySelector('.ticker')?.remove(); addTicker(w); });
  }

  // ---------- Scenery ----------
  // Every level gets its own theme, drawn here from shapes. No picture files.
  const n1 = v => Math.round(v * 10) / 10;

  // Faint background pattern: [width, height, drawing]
  const TILES = {
    waves: [56, 28, '<circle cx="0" cy="28" r="27"/><circle cx="0" cy="28" r="17"/><circle cx="56" cy="28" r="27"/><circle cx="56" cy="28" r="17"/><circle cx="28" cy="14" r="13"/>'],
    rings: [48, 48, '<circle cx="24" cy="24" r="18"/><circle cx="24" cy="24" r="8"/>'],
    hexes: [42, 72, '<path d="M21 0 42 12V36L21 48 0 36V12zM21 48v24"/>'],
    diamonds: [36, 52, '<path d="M18 2 34 26 18 50 2 26zM18 16l7 10-7 10-7-10z"/>'],
    dots: [30, 30, '<circle cx="8" cy="8" r="3"/><circle cx="23" cy="23" r="1.500"/>'],
    zigzag: [40, 24, '<path d="M0 18 10 6 20 18 30 6 40 18"/>'],
    arches: [44, 44, '<path d="M2 44V24a20 20 0 0 1 40 0v20M12 44V26a10 10 0 0 1 20 0v18"/>'],
    crosses: [40, 40, '<path d="M14 20h12M20 14v12M0 0l5 5M40 0l-5 5M0 40l5-5M40 40l-5-5"/>']
  };

  // One layer of scenery across a 400 by 160 strip.
  function land(kind, r, base, height) {
    let d = `M0 160V${base}`, x = 0;
    const up = () => n1(base - height * (0.3 + r() * 0.7));
    while (x < 400) {
      if (kind === 'peaks') { const w = 50 + r() * 70; d += `L${n1(x + w / 2)} ${up()}L${n1(x + w)} ${n1(base - r() * 14)}`; x += w; }
      else if (kind === 'hills') { const w = 90 + r() * 90; d += `Q${n1(x + w / 2)} ${n1(base - height * (0.5 + r()))} ${n1(x + w)} ${base}`; x += w; }
      else if (kind === 'dunes') { const w = 140 + r() * 100, top = up(); d += `Q${n1(x + w * .55)} ${top} ${n1(x + w * .7)} ${top}Q${n1(x + w * .75)} ${base} ${n1(x + w)} ${base}`; x += w; }
      else if (kind === 'skyline') { const w = 18 + r() * 30, top = up(); d += `V${top}H${n1(x + w * .4)}v${-n1(r() * 10)}h${n1(w * .2)}V${top}H${n1(x + w)}V${base}`; x += w; }
      else if (kind === 'pines') { const w = 16 + r() * 20, top = up(), h = base - top; d += `L${n1(x + w * .3)} ${n1(base - h * .5)}h${-n1(w * .1)}L${n1(x + w / 2)} ${top}L${n1(x + w * .8)} ${n1(base - h * .5)}h${-n1(w * .1)}L${n1(x + w)} ${base}`; x += w; }
      else if (kind === 'sea') { const w = 36 + r() * 24; d += `q${n1(w * .5)} ${-n1(8 + r() * height * .25)} ${n1(w)} 0`; x += w; }
      else { const w = 60 + r() * 80, top = up(); d += `L${n1(x + w * .15)} ${top}H${n1(x + w * .7)}L${n1(x + w * .85)} ${base}H${n1(x + w)}`; x += w; }
    }
    return d + `V160z`;
  }

  function skyObject(t, glow) {
    const at = `left:${t.orbX}%;top:${t.orbY}%`;
    if (t.orb === 'aurora') return [0, 1, 2].map(k => `<div class="aurora" style="top:${t.orbY - 6 + k * 7}%;animation-delay:-${k * 4}s;--a:hsl(${(t.hue + 60 + k * 45) % 360} 90% 65%)"></div>`).join('');
    if (t.orb === 'twins') return `<div class="orb" style="${at};--orb:${glow}"></div><div class="orb small" style="left:${(t.orbX + 26) % 80}%;top:${t.orbY + 7}%;--orb:${glow}"></div>`;
    return `<div class="orb ${t.orb}" style="${at};--orb:${glow}"></div>`;
  }

  const FACE = { ivory: '#fbf6e8', porcelain: '#ffffff', mint: '#e2f6e6', blush: '#ffeae8', butter: '#fff2bd', lilac: '#eee6ff', ice: '#e0f2ff' };
  const EDGE = { bone: ['#e3d8b9', '#a8986c'], jade: ['#3fae7c', '#17674a'], lacquer: ['#d8434f', '#8c1c2b'], gold: ['#f0c24a', '#a87812'],
    cobalt: ['#4a7be0', '#22448f'], bamboo: ['#d9a15b', '#8a5a24'], plum: ['#a75cc0', '#642c7c'], teal: ['#34b9c4', '#12707a'], onyx: ['#4a4f5c', '#14161c'] };
  const CORNER = { soft: '16% / 12%', square: '5% / 4%', round: '30% / 22%', leaf: '34% 6% / 26% 5%' };
  const FONT = { rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold"', serif: 'ui-serif, "New York", Georgia',
    futura: 'Futura, "Trebuchet MS"', copperplate: 'Copperplate, "Copperplate Gothic Light", serif',
    typewriter: '"American Typewriter", "Courier New"', didot: 'Didot, "Bodoni 72", serif' };
  const GRAIN = {
    plain: 'none',
    linen: 'repeating-linear-gradient(0deg, #8a6d3b12 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, #8a6d3b12 0 1px, transparent 1px 3px)',
    marble: 'linear-gradient(115deg, transparent 30%, #6b7a9a26 33%, transparent 37%, transparent 62%, #6b7a9a1f 64%, transparent 71%)',
    wood: 'repeating-radial-gradient(ellipse at 120% 50%, #a0692a1c 0 2px, transparent 2px 7px)',
    speckle: 'radial-gradient(#6d573533 .7px, transparent 1px)'
  };

  // Colors and shapes of the tiles themselves. Set on the page so the tray matches.
  function styleTiles(t) {
    const root = document.documentElement, set = (k, v) => root.style.setProperty(k, v);
    set('--face', FACE[t.face]);
    set('--side1', EDGE[t.edge][0]);
    set('--side2', EDGE[t.edge][1]);
    set('--radius', CORNER[t.corner]);
    set('--grain', GRAIN[t.grain]);
    set('--grain-size', t.grain === 'speckle' ? '6px 6px' : 'auto');
    set('--title-font', FONT[t.font]);
    root.dataset.frame = t.frame;
  }

  function setScene(t) {
    styleTiles(t);
    const root = document.documentElement.style, second = (t.hue + t.shift + 360) % 360;
    const mid = (t.hue + t.shift / 2 + 360) % 360, third = (t.hue + 180) % 360;
    root.setProperty('--hue', t.hue);
    const glow = `hsl(${second} 100% 88%)`;
    root.setProperty('--bit', glow);
    const r = E.rng('scene' + t.seed);
    const hsl = (h, s, l, a) => `hsl(${Math.round((h + 360) % 360)} ${s}% ${l}% / ${a === undefined ? 1 : a})`;

    // Each style paints the whole background in its own way.
    let paint, extra = '', patternOpacity = 0, patternScale = 1;
    if (t.style === 'scenic') {
      paint = `linear-gradient(180deg, ${hsl(t.hue, 65, 10 + t.light / 2)}, ${hsl(mid, 62, 30 + t.light)} 50%, ${hsl(second, 85, 58 + t.light / 2)})`;
      extra = skyObject(t, glow) + `<svg class="land" viewBox="0 0 400 160" preserveAspectRatio="none">
        <path fill="${hsl(second, 50, 30)}" d="${land(t.land, r, 100, 75)}"/><path fill="${hsl(t.hue, 60, 13)}" d="${land(t.land, r, 135, 55)}"/></svg>`;
    } else if (t.style === 'felt') { // one rich color with a big bold pattern
      paint = `radial-gradient(circle at 50% 40%, ${hsl(mid, 80, 38)}, ${hsl(mid, 85, 16)})`;
      patternOpacity = .22; patternScale = 2;
    } else if (t.style === 'sunburst') {
      paint = `repeating-conic-gradient(from ${t.seed % 30}deg at ${20 + t.orbX}% ${t.orbY + 8}%, ${hsl(t.hue, 75, 46)} 0 9deg, ${hsl(t.hue, 75, 34)} 9deg 18deg)`;
      extra = `<div class="disc" style="left:${20 + t.orbX}%;top:${t.orbY + 8}%;background:${hsl(second, 95, 70)}"></div>`;
    } else if (t.style === 'stripes') {
      const angle = 25 + t.seed % 130, w = 34 + t.seed % 40;
      paint = `repeating-linear-gradient(${angle}deg, ${hsl(t.hue, 70, 28)} 0 ${w}px, ${hsl(mid, 72, 40)} ${w}px ${w * 2}px, ${hsl(second, 78, 52)} ${w * 2}px ${w * 2 + 10}px, ${hsl(mid, 72, 40)} ${w * 2 + 10}px ${w * 3}px)`;
    } else if (t.style === 'blobs') { // bright splashes of color
      paint = `${hsl(t.hue, 75, 34)}`;
      extra = [second, third, mid, second + 60, t.hue - 50].map((h, k) =>
        `<div class="blob" style="left:${Math.floor(r() * 90) - 25}%;top:${k * 21 - 10}%;background:${hsl(h, 90, 60)};animation-delay:-${k * 3}s"></div>`).join('');
    } else if (t.style === 'circles') { // huge rings
      paint = `repeating-radial-gradient(circle at ${t.orbX}% ${20 + t.orbY * 2}%, ${hsl(t.hue, 68, 24)} 0 38px, ${hsl(second, 70, 46)} 38px 52px, ${hsl(mid, 65, 34)} 52px 76px)`;
    } else if (t.style === 'tartan') {
      const w = 48 + t.seed % 36;
      paint = `repeating-linear-gradient(0deg, transparent 0 ${w}px, ${hsl(second, 85, 60, .45)} ${w}px ${w * 1.5}px, transparent ${w * 1.5}px ${w * 2}px, #0005 ${w * 2}px ${w * 2 + 6}px),
        repeating-linear-gradient(90deg, transparent 0 ${w}px, ${hsl(third, 80, 55, .45)} ${w}px ${w * 1.5}px, transparent ${w * 1.5}px ${w * 2}px, #0005 ${w * 2}px ${w * 2 + 6}px), ${hsl(t.hue, 60, 26)}`;
    } else { // spotlight: near black with one vivid glow and a neon pattern
      paint = `radial-gradient(ellipse 80% 45% at 50% 52%, ${hsl(t.hue, 95, 42)}, ${hsl(second, 80, 12)} 70%, #05060a)`;
      patternOpacity = .16; patternScale = 1.4;
    }

    const [w, h, shapes] = TILES[t.pattern];
    const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" fill="none" stroke="white" stroke-width="1.500">${shapes}</svg>`;
    const pattern = patternOpacity ? `<div class="pattern" style="opacity:${patternOpacity};background-image:url('data:image/svg+xml,${encodeURIComponent(tile).replace(/'/g, '%27')}');background-size:${w * patternScale}px ${h * patternScale}px"></div>` : '';
    let bits = '';
    for (let k = 0; k < 18; k++) {
      bits += `<i class="bit ${t.bits}" style="left:${Math.floor(r() * 100)}%;top:${Math.floor(r() * 100)}%;animation-delay:-${n1(r() * 14)}s;animation-duration:${11 + k % 7}s;--size:${5 + Math.floor(r() * 7)}px"></i>`;
    }
    const scene = $('scene');
    scene.style.background = paint;
    scene.innerHTML = pattern + extra + bits;
  }

  // The theme is picked once per level and remembered, so it never comes round again.
  function themeFor(boardNow) {
    if (!boardNow.theme || !boardNow.theme.style) { // older themes had no tile style
      boardNow.theme = E.makeTheme(save.salt, save.level, new Set(save.themes));
      save.themes.push(boardNow.theme.key, boardNow.theme.name);
      persist();
    }
    return boardNow.theme;
  }

  // ---------- Game ----------
  let board, alive, els = [], sheetOpen = false;

  const trayFull = () => board.tray.length >= SLOTS;
  const keyOf = i => E.matchKey(board.tiles[i].f);

  function loadLevel() {
    // A level that was dealt the old way and not yet started is dealt again.
    const b = save.board;
    if (b && b.rules !== RULES && !(b.gone && b.gone.length) && !(b.tray && b.tray.length) && !b.removed) save.board = null;
    if (!save.board) {
      const made = E.makeLevel(save.salt, save.level, new Set(save.seen));
      save.seen.push(made.shapeHash);
      save.board = { rules: RULES, tiles: made.tiles, original: made.tiles.map(t => t.f), gone: [], tray: [], moves: [], time: 0, hints: 0, undos: 0, shuffles: 0, restarts: 0 };
      persist();
    }
    // A level saved before the tray existed keeps its cleared tiles.
    const old = save.board;
    if (old.removed) {
      old.gone = old.removed.concat(old.locked || []).flat();
      old.tray = []; old.moves = [];
      delete old.removed; delete old.locked;
    }
    board = save.board;
    const off = new Set(board.gone.concat(board.tray)); // cleared, or waiting in the tray
    alive = new Set(board.tiles.map((_, i) => i).filter(i => !off.has(i)));
    const theme = themeFor(board);
    setScene(theme);
    $('levelName').textContent = 'Level ' + save.level;
    $('sub').textContent = theme.name;
    build();
    dealIn();
    if (trayFull()) failed();
    else if (!alive.size) finish();
  }

  function build() {
    const host = $('board');
    host.textContent = '';
    els = board.tiles.map((t, i) => {
      const b = document.createElement('div'); // a div, because a switch cannot sit inside a button
      b.setAttribute('role', 'button');
      b.tabIndex = 0;
      b.className = 'tile' + (alive.has(i) ? '' : ' gone');
      b.innerHTML = art(t.f);
      b.setAttribute('aria-label', describe(t.f));
      addTicker(b);
      b.addEventListener('click', () => tap(i));
      b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(i); } });
      host.appendChild(b);
      return b;
    });
    layout();
    update();
  }

  function describe(f) {
    const names = { d: 'dots', b: 'bamboo', c: 'characters' };
    if (names[f[0]]) return f[1] + ' ' + names[f[0]];
    if (f[0] === 'w') return ['east', 'south', 'west', 'north'][f[1] - 1] + ' wind';
    if (f[0] === 'g') return ['red', 'green', 'white'][f[1] - 1] + ' dragon';
    return (f[0] === 'f' ? 'flower ' : 'season ') + f[1];
  }

  function layout() {
    if (!board) return;
    const area = $('area'), W = area.clientWidth, H = area.clientHeight;
    const xs = board.tiles.map(t => t.x), ys = board.tiles.map(t => t.y);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    const cols = (Math.max(...xs) - minX + 2) / 2, rows = (Math.max(...ys) - minY + 2) / 2;
    const layers = Math.max(...board.tiles.map(t => t.z));
    const LIFT = 0.05; // how far each layer is raised, in tile widths
    const tw = Math.min(62, (W - 14) / (cols + layers * LIFT + 0.1), (H - 14) / (rows * RATIO + layers * LIFT + 0.1));
    const th = tw * RATIO, lift = tw * LIFT;
    const ox = (W - cols * tw - layers * lift) / 2 + layers * lift;
    const oy = (H - rows * th - layers * lift) / 2 + layers * lift;
    $('board').style.setProperty('--d', lift + 'px'); // thickness of one tile
    board.tiles.forEach((t, i) => {
      const s = els[i].style;
      s.left = ox + (t.x - minX) * tw / 2 - t.z * lift + 'px';
      s.top = oy + (t.y - minY) * th / 2 - t.z * lift + 'px';
      s.width = tw - 1.500 + 'px';
      s.height = th - 1.500 + 'px';
      s.zIndex = t.z * 100 + t.x + t.y;
      els[i].style.setProperty('--z', t.z); // higher tiles cast a wider shadow
    });
  }

  // ---------- Movement ----------
  const incoming = new Set(); // tiles still flying to the tray

  // Tiles drop into place, bottom layer first.
  function dealIn() {
    if (still.matches) return;
    els.forEach((el, i) => {
      if (!alive.has(i)) return;
      const t = board.tiles[i];
      el.animate([
        { opacity: 0, transform: 'translateY(-34px) scale(1.12) rotate(' + (i % 2 ? 7 : -7) + 'deg)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 340, delay: t.z * 110 + (t.x + t.y) * 9, easing: 'cubic-bezier(.25,1.4,.5,1)', fill: 'backwards' });
    });
  }

  // A copy of a tile that floats above the screen while it moves.
  function ghost(i, box) {
    const g = document.createElement('div');
    g.className = 'tile ghost';
    g.innerHTML = art(board.tiles[i].f);
    g.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
    document.body.appendChild(g);
    return g;
  }

  // Sends a tapped tile to its tray space. A matching pair then bursts.
  function fly(i, from, slot, mate) {
    const to = $('tray').children[slot].getBoundingClientRect();
    if (still.matches) { incoming.delete(i); return; }
    const waiting = mate === undefined ? null : ghost(mate, to);
    const g = ghost(i, from);
    g.animate([
      { transform: 'none' },
      { transform: `translate(${(to.left - from.left) * .5}px, ${(to.top - from.top) * .5 - 34}px) scale(1.18) rotate(${to.left > from.left ? 9 : -9}deg)` },
      { transform: `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(${to.width / from.width}, ${to.height / from.height})` }
    ], { duration: 260, easing: 'ease-in-out', fill: 'forwards' }).onfinish = () => {
      incoming.delete(i);
      $('tray').querySelector(`[data-i="${i}"]`)?.classList.remove('incoming');
      g.remove();
      if (!waiting) return;
      sparks(to);
      const flash = ghost(i, to);
      [waiting, flash].forEach((el, n) => el.animate([
        { transform: 'none', opacity: 1, filter: 'brightness(1.5)' },
        { transform: `translateX(${n ? 12 : -12}px) scale(1.45) rotate(${n ? 14 : -14}deg)`, opacity: 0, filter: 'brightness(2)' }
      ], { duration: 300, easing: 'ease-out', fill: 'forwards' }).onfinish = () => el.remove());
    };
  }

  // Now and then a light glides across a tile. Any tile, so it gives nothing away.
  setInterval(() => {
    if (document.hidden || sheetOpen || still.matches || !board) return;
    const up = [...alive];
    const el = els[up[Math.floor(Math.random() * up.length)]];
    if (!el) return;
    el.classList.add('sheen');
    setTimeout(() => el.classList.remove('sheen'), 900);
  }, 1100);

  // Colored confetti when a level is cleared.
  function celebrate() {
    if (still.matches) return;
    for (let k = 0; k < 70; k++) {
      const c = document.createElement('i');
      c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}vw;background:hsl(${Math.random() * 360} 85% 62%)`;
      document.body.appendChild(c);
      c.animate([
        { transform: 'translateY(-6vh) rotate(0deg)', opacity: 1 },
        { transform: `translate(${(Math.random() - .5) * 140}px, ${70 + Math.random() * 40}vh) rotate(${Math.random() * 720 - 360}deg)`, opacity: 0 }
      ], { duration: 1400 + Math.random() * 1200, delay: Math.random() * 350, easing: 'cubic-bezier(.2,.6,.6,1)', fill: 'both' })
        .onfinish = () => c.remove();
    }
  }

  function update() {
    const free = new Set(E.freeIndexes(board.tiles, alive));
    els.forEach((el, i) => {
      el.classList.toggle('blocked', !free.has(i));
      el.classList.toggle('gone', !alive.has(i));
    });
    $('left').textContent = alive.size;
    const held = new Set(board.tray.map(keyOf));
    const forTray = new Set([...free].map(keyOf).filter(k => held.has(k)));
    $('moves').textContent = forTray.size + E.availablePairs(board.tiles, alive).filter(p => !held.has(keyOf(p[0]))).length;
    $('undo').disabled = !board.moves.length;
    renderTray();
    $('time').textContent = clock(board.time);
  }

  function renderTray() {
    const slots = $('tray').children;
    for (let n = 0; n < SLOTS; n++) {
      const i = board.tray[n];
      slots[n].innerHTML = i === undefined ? '' :
        `<div class="tile${incoming.has(i) ? ' incoming' : ''}" data-i="${i}" role="img" aria-label="in tray: ${describe(board.tiles[i].f)}">${art(board.tiles[i].f)}</div>`;
    }
    $('tray').classList.toggle('warn', board.tray.length === SLOTS - 1);
  }

  // Tapping an open tile sends it to the tray. A matching pair there clears itself.
  function tap(i) {
    if (!alive.has(i) || trayFull()) return;
    els.forEach(e => e.classList.remove('hint', 'nope'));
    if (!E.freeIndexes(board.tiles, alive).includes(i)) {
      void els[i].offsetWidth; // restart the wiggle
      els[i].classList.add('nope');
      return toast('That tile is blocked');
    }
    const from = els[i].getBoundingClientRect();
    alive.delete(i);
    const at = board.tray.findIndex(h => keyOf(h) === keyOf(i));
    let mateFound;
    if (at < 0) {
      board.tray.push(i);
      board.moves.push({ i });
      incoming.add(i);
    } else {
      const mate = board.tray.splice(at, 1)[0];
      board.gone.push(mate, i);
      board.moves.push({ i, mate, at });
      save.totals.pairs++;
      mateFound = mate;
    }
    if (trayFull()) { save.totals.fails = (save.totals.fails || 0) + 1; save.totals.streak = 0; }
    persist();
    update();
    fly(i, from, at < 0 ? board.tray.length - 1 : at, mateFound);
    if (trayFull()) setTimeout(failed, 450);
    else if (!alive.size) setTimeout(() => { if (save.board && !alive.size) finish(); }, 350);
  }

  function sparks(box) {
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    for (let k = 0; k < 14; k++) {
      const d = document.createElement('i'), a = Math.random() * 6.28, r = 30 + Math.random() * 40;
      d.className = 'spark';
      d.style.cssText = `left:${x - 4}px;top:${y - 4}px;background:hsl(${k * 26} 90% 65%);--dx:${Math.cos(a) * r}px;--dy:${Math.sin(a) * r}px`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 650);
    }
  }

  // Takes back the last tap.
  function undo() {
    if (trayFull()) return;
    const move = board.moves.pop();
    if (!move) return;
    if (move.mate === undefined) {
      board.tray.splice(board.tray.indexOf(move.i), 1);
    } else {
      board.gone = board.gone.filter(g => g !== move.i && g !== move.mate);
      board.tray.splice(move.at, 0, move.mate);
      save.totals.pairs--;
    }
    alive.add(move.i);
    board.undos++; save.totals.undos++;
    persist(); update();
  }

  function hint() {
    if (trayFull()) return;
    const free = E.freeIndexes(board.tiles, alive);
    let best = null;
    // 1. A tile that matches one in the tray.
    const match = free.find(i => board.tray.some(h => keyOf(h) === keyOf(i)));
    if (match !== undefined) best = [match, board.tray.find(h => keyOf(h) === keyOf(match))];
    // The other ideas use a tray space for a moment, so they need two to spare.
    if (!best && board.tray.length <= SLOTS - 2) {
      let score = -1;
      for (const p of E.availablePairs(board.tiles, alive)) {
        const rest = new Set(alive); p.forEach(i => rest.delete(i));
        const s = E.freeIndexes(board.tiles, rest).length + (board.tiles[p[0]].z + board.tiles[p[1]].z) / 2;
        if (s > score) { score = s; best = p; }
      }
      // 2. A tile that uncovers its own partner.
      for (let n = 0; !best && n < free.length; n++) {
        const rest = new Set(alive); rest.delete(free[n]);
        const partner = E.freeIndexes(board.tiles, rest).find(j => keyOf(j) === keyOf(free[n]));
        if (partner !== undefined) best = [free[n], partner];
      }
    }
    if (!best) return toast('No safe match. Try Undo or Shuffle');
    board.hints++; save.totals.hints++;
    persist();
    els.forEach(e => e.classList.remove('hint'));
    best.forEach(i => {
      const el = alive.has(i) ? els[i] : $('tray').querySelector(`[data-i="${i}"]`);
      void el.offsetWidth; el.classList.add('hint');
    });
  }

  function shuffleBoard() {
    if (trayFull() || !alive.size) return;
    const result = E.reshuffle(board.tiles, alive, save.salt + Date.now(), board.tray.map(i => board.tiles[i].f));
    for (const i of alive) board.tiles[i].f = result.faces[i];
    // Earlier matches no longer fit the new deal, so undo history ends here.
    board.shuffles++; save.totals.shuffles++;
    board.moves = [];
    persist(); build(); dealIn();
  }

  // Back to the start of the level.
  function restart() {
    const wasFull = trayFull(); // a full tray is counted as that, not also as a restart
    save.totals.pairs -= board.gone.length / 2;
    board.gone = []; board.tray = []; board.moves = [];
    board.original.forEach((f, i) => { board.tiles[i].f = f; });
    board.restarts++; if (!wasFull) save.totals.restarts++; save.totals.streak = 0;
    persist(); close(); loadLevel();
  }

  function failed() {
    if (!save.board || !trayFull()) return;
    show(`<h2>Tray is full</h2><p>No match among the ${SLOTS} tiles, so level ${save.level} starts over.</p>
      <div class="actions"><button class="btn primary" data-do="restart">Start level again</button></div>`, false);
  }

  function finish() {
    const helps = board.hints + board.undos + board.shuffles + board.restarts;
    const stars = helps === 0 ? 3 : (helps <= 3 && !board.shuffles && !board.restarts) ? 2 : 1;
    const t = save.totals, secs = Math.round(board.time), count = board.tiles.length;
    const level = save.level;
    const record = !t.fastest || secs / count < t.fastest.secs / t.fastest.tiles;
    if (record) t.fastest = { secs, tiles: count, level };
    t.cleared++; t.time += secs; t.stars += stars;
    if (stars === 3) { t.perfect++; t.streak++; t.bestStreak = Math.max(t.bestStreak, t.streak); }
    else t.streak = 0;
    const today = dayNumber(new Date());
    if (!save.days.includes(today)) save.days.push(today);
    save.history.push({ level, secs, tiles: count, stars, at: Date.now() });
    save.history = save.history.slice(-200);
    save.level++; save.board = null;
    persist();
    show(`<h2>Level ${level} cleared</h2>
      <div class="stars">${'★'.repeat(stars)}<i>${'★'.repeat(3 - stars)}</i></div>
      <p>${stars === 3 ? 'No help used.' : 'Clear a level without help for 3 stars.'}${record && t.cleared > 1 ? ' Your quickest pace yet.' : ''}</p>
      <div class="grid">${stat(clock(secs), 'time')}${stat((secs / (count / 2)).toFixed(1) + 's', 'per match')}${stat(t.streak, 'clean streak')}</div>
      <div class="actions"><button class="btn primary" data-do="next">Level ${level + 1}</button>
      <button class="btn" data-do="stats">See all stats</button></div>`, false);
    celebrate();
  }

  // ---------- Stats ----------
  const dayNumber = d => Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  function dayStreak() {
    const days = new Set(save.days);
    let d = dayNumber(new Date()), n = 0;
    if (!days.has(d)) d--; // today is not over yet
    while (days.has(d)) { n++; d--; }
    return n;
  }
  function clock(s) {
    s = Math.floor(s);
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  }
  const stat = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`;

  function statsScreen(afterWin) {
    if (!afterWin && save.board && trayFull()) return failed();
    const t = save.totals, h = save.history;
    const recent = h.slice(-20);
    const pace = recent.map(r => r.secs / (r.tiles / 2));
    const top = Math.max(...pace, 1);
    show(`<h2>Your stats</h2>
      <div class="grid">
        ${stat(t.cleared, 'levels cleared')}${stat(t.stars, 'stars')}${stat(t.perfect, '3 star clears')}
        ${stat(t.streak, 'clean streak')}${stat(t.bestStreak, 'best streak')}${stat(dayStreak(), 'days in a row')}
        ${stat(clock(t.time), 'time on cleared levels')}${stat(t.cleared ? clock(t.time / t.cleared) : '-', 'average level')}${stat(save.days.length, 'days played')}
        ${stat(t.fastest ? (t.fastest.secs / (t.fastest.tiles / 2)).toFixed(1) + 's' : '-', t.fastest ? 'best per match (level ' + t.fastest.level + ')' : 'best per match')}
        ${stat(t.pairs, 'matches made')}${stat(t.restarts, 'restarts')}${stat(t.fails || 0, 'full trays')}
        ${stat(t.hints, 'hints')}${stat(t.undos, 'undos')}${stat(t.shuffles, 'shuffles')}
      </div>
      ${recent.length ? `<h3>Seconds per match, last ${recent.length} levels (shorter is faster)</h3>
      <div class="bars">${pace.map(p => `<div style="height:${p / top * 100}%"></div>`).join('')}</div>
      <h3>Recent levels</h3><table><tr><th>Level</th><th>Tiles</th><th>Time</th><th>Stars</th></tr>
      ${h.slice(-10).reverse().map(r => `<tr><td>${r.level}</td><td>${r.tiles}</td><td>${clock(r.secs)}</td><td>${'★'.repeat(r.stars)}</td></tr>`).join('')}</table>` : ''}
      <div class="actions">${afterWin
        ? `<button class="btn primary" data-do="next">Play level ${save.level}</button>`
        : `<button class="btn primary" data-do="close">Back to the game</button>
        ${canTick ? `<button class="btn" data-do="haptics">Turn haptics ${save.haptics ? 'off' : 'on'}</button>` : ''}
        <button class="btn" data-do="restart">Restart this level</button>`}
      </div>`, !afterWin);
  }

  // ---------- Sheet, toast, timer ----------
  let dismissable = false;
  function show(html, canClose) {
    dismissable = canClose; sheetOpen = true;
    $('panel').innerHTML = html;
    $('panel').scrollTop = 0;
    $('sheet').hidden = false;
  }
  function close() { sheetOpen = false; $('sheet').hidden = true; }
  const actions = {
    close,
    next() { close(); loadLevel(); },
    stats() { statsScreen(true); },
    restart,
    haptics() { save.haptics = !save.haptics; persist(); setNavTickers(); build(); statsScreen(); }
  };
  $('sheet').addEventListener('click', e => {
    const b = e.target.closest('[data-do]');
    if (b) actions[b.dataset.do]();
    else if (e.target.id === 'sheet' && dismissable) close();
  });

  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 1600);
  }

  // The clock only runs while the game is on screen with nothing covering it.
  let last = performance.now(), ticks = 0;
  setInterval(() => {
    const now = performance.now(), step = Math.min(1, (now - last) / 1000);
    last = now;
    if (document.hidden || sheetOpen || !save.board) return;
    save.board.time += step;
    $('time').textContent = clock(save.board.time);
    if (++ticks % 20 === 0) persist();
  }, 250);
  document.addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) persist(); });
  window.addEventListener('pagehide', persist);

  $('undo').onclick = undo;
  $('hint').onclick = hint;
  $('shuffle').onclick = shuffleBoard;
  $('menu').onclick = () => statsScreen(false);
  new ResizeObserver(layout).observe($('area'));

  setNavTickers();
  loadLevel();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();

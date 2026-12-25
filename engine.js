// Game logic only (no screen code), so it can be tested with Node.
// Positions use half-tile units: a tile is 2 wide and 2 tall. z is the layer.
(function (root) {
  'use strict';

  const MAX_W = 8;   // tiles across: keeps tiles big enough to tap on an iPhone
  const MAX_H = 10;  // tiles down

  function hash(str) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  function rng(seedText) {
    let s = 0;
    for (let i = 0; i < seedText.length; i++) s = Math.imul(s ^ seedText.charCodeAt(i), 0x5bd1e995) ^ (s >>> 15);
    return function () {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  function shuffle(r, list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // How many tiles a level has: ramps up, then breathes (easier and harder levels alternate).
  function tileCount(level) {
    if (level <= 11) return 48 + (level - 1) * 6;
    const wave = [116, 128, 104, 136, 120, 144, 100, 132, 140, 112, 152];
    return wave[(level - 12) % wave.length];
  }

  const key = (x, y, z) => x + ',' + y + ',' + z;

  function makeShape(r, count) {
    const width = MAX_W;
    const mirror = x => 2 * (width - 1) - x;
    const baseTarget = Math.min(MAX_W * MAX_H - 8, Math.round(count * (0.34 + r() * 0.12)));

    // Ground layer: left-right mirrored rows of varying width, some with a gap in the middle.
    const rows = Math.max(5, Math.min(MAX_H, Math.round(baseTarget / 5.5) + int(r, 0, 2)));
    const phase = r() * 6.28, freq = 0.4 + r() * 1.3, swing = r() * 3;
    const mid = baseTarget / rows;
    const widths = [];
    for (let i = 0; i < rows; i++) {
      let n = Math.round(mid + Math.sin(phase + i * freq) * swing + (r() - 0.5) * 2.5);
      widths.push(Math.max(2, Math.min(MAX_W, n)));
    }
    const top = MAX_H - rows; // half units, centres the block vertically
    const base = [];
    widths.forEach((n, i) => {
      const y = top + i * 2;
      const gap = n <= 6 && r() < 0.3 ? int(r, 1, Math.min(2, MAX_W - n)) : 0; // half-units each side
      for (let k = 0; k < n; k++) {
        let x = (MAX_W - n) + k * 2;
        if (gap) x += (k < n / 2 ? -gap : gap);
        if (n % 2 && gap && k === (n - 1) / 2) x = MAX_W - 1;
        base.push({ x, y, z: 0 });
      }
    });

    const tiles = base.slice();
    let below = base;
    for (let z = 1; tiles.length < count && z < 7; z++) {
      const cover = new Set();
      below.forEach(t => {
        for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) cover.add((t.x + dx) + ',' + (t.y + dy));
      });
      const spots = [];
      for (let x = 0; x <= 2 * (width - 1); x++) {
        for (let y = 0; y <= 2 * (MAX_H - 1); y++) {
          if (x > mirror(x)) continue;
          if (cover.has(x + ',' + y) && cover.has((x + 1) + ',' + y) &&
              cover.has(x + ',' + (y + 1)) && cover.has((x + 1) + ',' + (y + 1))) spots.push({ x, y });
        }
      }
      shuffle(r, spots);
      const want = Math.min(count - tiles.length, Math.ceil((count - tiles.length) * (0.55 + r() * 0.45)));
      const layer = [];
      const clash = (x, y) => layer.some(t => Math.abs(t.x - x) < 2 && Math.abs(t.y - y) < 2);
      for (const s of spots) {
        if (layer.length >= want) break;
        const m = mirror(s.x);
        if (clash(s.x, s.y)) continue;
        if (m === s.x) layer.push({ x: s.x, y: s.y, z });
        else if (m - s.x >= 2 && !clash(m, s.y)) layer.push({ x: s.x, y: s.y, z }, { x: m, y: s.y, z });
      }
      if (!layer.length) break;
      tiles.push(...layer);
      below = layer;
    }

    // Trim or top up to the exact count, keeping every tile supported.
    const supported = () => {
      const top = tiles.filter(t => !tiles.some(u => u.z === t.z + 1 && Math.abs(u.x - t.x) < 2 && Math.abs(u.y - t.y) < 2));
      return top;
    };
    while (tiles.length > count) {
      const c = supported();
      const t = c[int(r, 0, c.length - 1)];
      tiles.splice(tiles.indexOf(t), 1);
    }
    return tiles.length === count ? tiles : null;
  }

  function freeIndexes(tiles, alive) {
    const at = new Map();
    for (const i of alive) at.set(key(tiles[i].x, tiles[i].y, tiles[i].z), i);
    const has = (x, y, z) => at.has(key(x, y, z));
    const out = [];
    for (const i of alive) {
      const { x, y, z } = tiles[i];
      let covered = false, left = false, right = false;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (has(x + dx, y + dy, z + 1)) covered = true;
      if (covered) continue;
      for (let dy = -1; dy <= 1; dy++) {
        if (has(x - 2, y + dy, z)) left = true;
        if (has(x + 2, y + dy, z)) right = true;
      }
      if (!left || !right) out.push(i);
    }
    return out;
  }

  // Deals faces by "playing the game backwards": pick two open spots, give them a
  // matching pair, remove them, repeat. The same order therefore solves the board.
  function deal(r, tiles, indexes, pairs, attempts) {
    for (let a = 0; a < attempts; a++) {
      const alive = new Set(indexes);
      const order = [];
      while (alive.size) {
        const free = freeIndexes(tiles, alive);
        if (free.length < 2) break;
        // Favour high layers and long rows so the deal rarely paints itself into a corner.
        const weight = i => 1 + tiles[i].z * 3;
        const pick = () => {
          let total = free.reduce((s, i) => s + weight(i), 0) * r();
          let n = 0;
          while (n < free.length - 1 && (total -= weight(free[n])) > 0) n++;
          return free.splice(n, 1)[0];
        };
        const p = [pick(), pick()];
        p.forEach(i => alive.delete(i));
        order.push(p);
      }
      if (!alive.size) {
        const mixed = shuffle(r, pairs.slice());
        const faces = {};
        order.forEach((p, n) => { faces[p[0]] = mixed[n][0]; faces[p[1]] = mixed[n][1]; });
        return { faces, order };
      }
    }
    return null;
  }

  // The level deal. It plays the game backwards one tap at a time, letting some
  // tiles wait in the tray, so partners are often buried and not both on show.
  // The same taps, in order, clear the board with at most "hold" tiles waiting.
  function dealTaps(r, tiles, pairs, hold, bury) {
    const alive = new Set(tiles.map((_, i) => i));
    const spare = shuffle(r, pairs.slice()), held = [], faces = {}, solution = [], since = new Map();
    while (alive.size) {
      const free = freeIndexes(tiles, alive);
      let total = free.reduce((s, i) => s + 1 + tiles[i].z * 3, 0) * r(), n = 0;
      while (n < free.length - 1 && (total -= 1 + tiles[free[n]].z * 3) > 0) n++;
      let i = free[n];
      for (const f of free) if (!since.has(f)) since.set(f, solution.length); // when it opened up
      // A new face must differ from those waiting, or it would match them instead.
      const next = spare.findIndex(p => !held.some(f => matchKey(f) === matchKey(p[0])));
      const canOpen = next >= 0 && held.length < hold && alive.size - held.length >= 2;
      if (canOpen && (!held.length || r() < 0.8)) {
        const [first, second] = spare.splice(next, 1)[0];
        faces[i] = first;
        held.push(second);
      } else {
        // Bury partners: often use the tile that has only just been uncovered.
        if (r() < bury) i = free.reduce((a, b) => since.get(b) > since.get(a) ? b : a);
        // Oldest first more often than not, which keeps partners far apart.
        faces[i] = held.splice(r() < 0.6 ? 0 : Math.floor(r() * held.length), 1)[0];
      }
      alive.delete(i);
      solution.push(i);
    }
    return { faces, solution };
  }

  // How many tiles the deal may leave waiting. The tray has 4 spaces.
  const holdFor = level => level <= 1 ? 1 : level <= 3 ? 2 : 3;
  const buryFor = level => Math.min(0.65, 0.25 + level * 0.03);

  // Faces: d=dots b=bamboo c=characters (1-9), w=winds, g=dragons, f=flowers, s=seasons.
  const matchKey = face => (face[0] === 'f' || face[0] === 's') ? face[0] : face;

  function pairPool(r, level, pairCount) {
    const kinds = [];
    for (const s of 'dbc') for (let n = 1; n <= 9; n++) kinds.push(s + n);
    for (let n = 1; n <= 4; n++) kinds.push('w' + n);
    for (let n = 1; n <= 3; n++) kinds.push('g' + n);
    shuffle(r, kinds);
    const pool = [];
    const fl = shuffle(r, ['f1', 'f2', 'f3', 'f4']), se = shuffle(r, ['s1', 's2', 's3', 's4']);
    const bonus = [[fl[0], fl[1]], [fl[2], fl[3]], [se[0], se[1]], [se[2], se[3]]];
    // As many different faces as possible: fewer twins means fewer easy matches.
    const variety = Math.min(kinds.length, pairCount);
    for (let round = 0; pool.length < pairCount && round < 2; round++) {
      for (let i = 0; i < variety && pool.length < pairCount; i++) pool.push([kinds[i], kinds[i]]);
      if (round === 0 && level > 2) for (const b of bonus) if (pool.length < pairCount) pool.push(b);
    }
    for (let i = 0; pool.length < pairCount; i++) pool.push([kinds[i % kinds.length], kinds[i % kinds.length]]);
    return pool;
  }

  const shapeHash = tiles => hash(tiles.map(t => key(t.x, t.y, t.z)).sort().join(';'));

  // seen = Set of shape fingerprints already played on this phone.
  function makeLevel(salt, level, seen) {
    const count = tileCount(level);
    for (let variant = 0; variant < 5000; variant++) {
      const r = rng(salt + ':' + level + ':' + variant);
      const shape = makeShape(r, count);
      if (!shape) continue;
      const print = shapeHash(shape);
      if (seen && seen.has(print)) continue;
      shape.sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
      const dealt = dealTaps(r, shape, pairPool(r, level, count / 2), holdFor(level), buryFor(level));
      return {
        level, shapeHash: print, solution: dealt.solution,
        tiles: shape.map((t, i) => ({ x: t.x, y: t.y, z: t.z, f: dealt.faces[i] }))
      };
    }
    throw new Error('Could not build level ' + level);
  }

  // Re-deals the faces still on the board so it can be finished. "held" is the faces
  // waiting in the tray: a partner for each is placed where it can be taken first.
  // Solution: take "singles" in order, then each pair in "order" one after the other.
  function reshuffle(tiles, alive, seed, held) {
    const r = rng(seed);
    const groups = {};
    for (const i of alive) (groups[matchKey(tiles[i].f)] = groups[matchKey(tiles[i].f)] || []).push(tiles[i].f);
    Object.values(groups).forEach(g => shuffle(r, g));
    const lead = shuffle(r, (held || []).map(f => groups[matchKey(f)].pop()));
    const pairs = [];
    for (const g of Object.values(groups)) for (let i = 0; i + 1 < g.length; i += 2) pairs.push([g[i], g[i + 1]]);

    const takeOne = (rest, list) => {
      const free = freeIndexes(tiles, rest);
      const i = free[Math.floor(r() * free.length)];
      rest.delete(i);
      list.push(i);
      return i;
    };
    // First choice: both tiles of every pair are open at the same time.
    for (let attempt = 0; attempt < 200; attempt++) {
      const rest = new Set(alive), singles = [], faces = {};
      lead.forEach(f => { faces[takeOne(rest, singles)] = f; });
      const d = deal(r, tiles, [...rest], pairs, 2);
      if (d) return { faces: Object.assign(faces, d.faces), singles, order: d.order };
    }
    // Awkward leftovers (such as two stacked tiles): the tray lets you take one, then the other.
    const rest = new Set(alive), sequence = [], faces = {};
    while (rest.size) takeOne(rest, sequence);
    const mixed = lead.concat(shuffle(r, pairs).flat());
    sequence.forEach((i, n) => { faces[i] = mixed[n]; });
    const singles = sequence.slice(0, lead.length), order = [];
    for (let n = lead.length; n < sequence.length; n += 2) order.push([sequence[n], sequence[n + 1]]);
    return { faces, singles, order };
  }

  function availablePairs(tiles, alive) {
    const first = {}, out = [];
    for (const i of freeIndexes(tiles, alive)) {
      const k = matchKey(tiles[i].f);
      if (k in first) out.push([first[k], i]); else first[k] = i;
    }
    return out;
  }

  // ---------- Themes ----------
  // A theme is only a short list of choices; the screen code draws it. Nothing is downloaded.
  const PATTERNS = ['waves', 'rings', 'hexes', 'diamonds', 'dots', 'zigzag', 'arches', 'crosses'];
  const LANDS = ['peaks', 'hills', 'dunes', 'skyline', 'pines', 'sea', 'mesas'];
  const ORBS = ['moon', 'crescent', 'sun', 'ringed', 'twins', 'aurora'];
  const BITS = ['firefly', 'bubble', 'petal', 'leaf', 'star', 'snow', 'lantern', 'confetto'];
  // Background layouts that look nothing like each other.
  const STYLES = ['scenic', 'felt', 'sunburst', 'stripes', 'blobs', 'circles', 'tartan', 'spotlight'];
  // Tile looks. The symbols never change; only the tile around them does.
  const FACES = ['ivory', 'porcelain', 'mint', 'blush', 'butter', 'lilac', 'ice'];
  const EDGES = ['bone', 'jade', 'lacquer', 'gold', 'cobalt', 'bamboo', 'plum', 'teal', 'onyx'];
  const CORNERS = ['soft', 'square', 'round', 'leaf'];
  const FRAMES = ['none', 'line', 'double', 'brackets', 'dashed', 'inlay', 'band'];
  const GRAINS = ['plain', 'linen', 'marble', 'wood', 'speckle'];
  const FONTS = ['rounded', 'serif', 'futura', 'copperplate', 'typewriter', 'didot'];
  const NOUNS = {
    peaks: ['Peaks', 'Summit', 'Ridge', 'Range', 'Crags', 'Pass'],
    hills: ['Hills', 'Meadow', 'Downs', 'Valley', 'Orchard', 'Fields'],
    dunes: ['Dunes', 'Desert', 'Sands', 'Mirage', 'Oasis', 'Drift'],
    skyline: ['City', 'Harbor', 'Rooftops', 'Avenue', 'District', 'Lights'],
    pines: ['Forest', 'Pines', 'Grove', 'Woods', 'Hollow', 'Timberline'],
    sea: ['Tide', 'Lagoon', 'Bay', 'Reef', 'Cove', 'Shore'],
    mesas: ['Mesa', 'Canyon', 'Plateau', 'Bluffs', 'Gorge', 'Outpost']
  };
  // Twelve color families, 30 degrees each, starting at red.
  const TINTS = [
    ['Crimson', 'Ruby', 'Scarlet', 'Garnet'], ['Copper', 'Ember', 'Rust', 'Tangerine'], ['Amber', 'Golden', 'Honey', 'Saffron'],
    ['Citron', 'Olive', 'Lime', 'Chartreuse'], ['Fern', 'Clover', 'Moss', 'Jade'], ['Emerald', 'Mint', 'Malachite', 'Spruce'],
    ['Teal', 'Aqua', 'Turquoise', 'Lagoon'], ['Azure', 'Cerulean', 'Glacier', 'Sky'], ['Sapphire', 'Cobalt', 'Indigo', 'Midnight'],
    ['Violet', 'Iris', 'Amethyst', 'Twilight'], ['Orchid', 'Plum', 'Mulberry', 'Magenta'], ['Rose', 'Coral', 'Blush', 'Peony']
  ];

  // seen = Set of theme fingerprints and names already used on this phone.
  function makeTheme(salt, level, seen) {
    // Neighbouring levels jump far around the color wheel, and never share pattern or scenery.
    const start = rng(salt + ':themes');
    const turn = (size, step, offset) => (level * step + offset) % size;
    const offsets = [int(start, 0, 359)].concat([1, 2, 3, 4, 5, 6, 7].map(() => int(start, 0, 2519)));
    for (let variant = 0; ; variant++) {
      const r = rng(salt + ':theme:' + level + ':' + variant);
      const pick = list => list[Math.floor(r() * list.length)];
      const hue = Math.round(offsets[0] + level * 137.5 + int(r, -20, 20)) % 360;
      const theme = {
        hue,
        shift: pick([-1, 1]) * int(r, 30, 150), // second color of the sky
        light: int(r, 0, 14),
        pattern: PATTERNS[turn(PATTERNS.length, 3, offsets[1])],
        land: LANDS[turn(LANDS.length, 2, offsets[2])],
        orb: pick(ORBS), bits: pick(BITS),
        style: STYLES[turn(STYLES.length, 3, offsets[3])],
        face: FACES[turn(FACES.length, 2, offsets[4])],
        edge: EDGES[turn(EDGES.length, 4, offsets[5])],
        corner: CORNERS[turn(CORNERS.length, 1, offsets[6])],
        frame: FRAMES[turn(FRAMES.length, 3, offsets[7])],
        grain: pick(GRAINS), font: pick(FONTS),
        orbX: int(r, 8, 68), orbY: int(r, 14, 24),
        seed: int(r, 1, 1e9)
      };
      theme.key = [theme.hue, theme.shift, theme.light, theme.pattern, theme.land, theme.orb, theme.bits,
        theme.style, theme.face, theme.edge, theme.corner, theme.frame, theme.grain, theme.font].join('.');
      if (seen && seen.has(theme.key)) continue;
      const name = pick(TINTS[Math.floor(((hue + theme.shift / 2 + 360) % 360) / 30)]) + ' ' + pick(NOUNS[theme.land]);
      if (seen && seen.has(name) && variant < 40) continue;
      theme.name = name;
      // Once the plain names run out, they get a number.
      for (let n = 2; seen && seen.has(theme.name); n++) theme.name = name + ' ' + n;
      return theme;
    }
  }

  const api = { rng, makeTheme, makeLevel, reshuffle, freeIndexes, availablePairs, matchKey, tileCount, shapeHash, hash, MAX_W, MAX_H };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(this);

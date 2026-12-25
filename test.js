// Run: node mahjong/test.js [number of levels]
const E = require('./engine.js');
const assert = require('assert');
const N = Number(process.argv[2] || 3000);
const seen = new Set(), deals = new Set();
let worst = 0;
for (let level = 1; level <= N; level++) {
  const start = Date.now();
  const L = E.makeLevel('test', level, seen);
  worst = Math.max(worst, Date.now() - start);
  assert(!seen.has(L.shapeHash), 'repeated shape at ' + level);
  seen.add(L.shapeHash);
  deals.add(E.hash(JSON.stringify(L.tiles)));
  assert.strictEqual(L.tiles.length, E.tileCount(level));
  L.tiles.forEach((t, i) => {
    assert(t.x >= 0 && t.x <= 2 * (E.MAX_W - 1) && t.y >= 0 && t.y <= 2 * (E.MAX_H - 1), 'off board ' + level);
    L.tiles.forEach((u, j) => assert(i === j || u.z !== t.z || Math.abs(u.x - t.x) > 1 || Math.abs(u.y - t.y) > 1, 'overlap ' + level));
  });
  // Replay the solution under the real game rules.
  const alive = new Set(L.tiles.map((_, i) => i));
  const waiting = [];
  for (const i of L.solution) {
    assert(E.freeIndexes(L.tiles, alive).includes(i), 'blocked tile in solution ' + level);
    alive.delete(i);
    const at = waiting.findIndex(h => E.matchKey(L.tiles[h].f) === E.matchKey(L.tiles[i].f));
    if (at < 0) waiting.push(i); else waiting.splice(at, 1);
    assert(waiting.length < 4, 'tray overflow ' + level);
  }
  assert.strictEqual(alive.size + waiting.length, 0, 'not cleared ' + level);
}
assert.strictEqual(deals.size, N);
// Shuffle with tiles held in the tray: the promised solution must really clear the board.
let shuffles = 0;
for (let level = 1; level <= 600; level++) {
  const L = E.makeLevel('tray', level, null);
  const alive = new Set(L.tiles.map((_, i) => i)), tray = [];
  let n = 0;
  const random = k => (Math.imul(level * 7919 + ++n, 2654435761) >>> 8) % k;
  // Take random open tiles, clearing matches, until the board is partly played.
  const stopAt = random(L.tiles.length - 2);
  while (alive.size > stopAt) {
    const free = E.freeIndexes(L.tiles, alive);
    const match = free.find(i => tray.some(h => E.matchKey(L.tiles[h].f) === E.matchKey(L.tiles[i].f)));
    if (match === undefined && tray.length === 3) break;
    const i = match === undefined ? free[random(free.length)] : match;
    const at = tray.findIndex(h => E.matchKey(L.tiles[h].f) === E.matchKey(L.tiles[i].f));
    alive.delete(i);
    if (at < 0) tray.push(i); else tray.splice(at, 1);
  }
  const s = E.reshuffle(L.tiles, alive, 'x' + level, tray.map(i => L.tiles[i].f));
  const copy = L.tiles.map((t, i) => ({ ...t, f: alive.has(i) ? s.faces[i] : t.f }));
  const faces = list => list.map(i => i.f).sort().join();
  assert.strictEqual(faces([...alive].map(i => copy[i])), faces([...alive].map(i => L.tiles[i])), 'faces changed ' + level);
  const held = tray.slice();
  for (const i of s.singles.concat(s.order.flat())) {
    assert(E.freeIndexes(copy, alive).includes(i), 'blocked after shuffle ' + level);
    alive.delete(i);
    const at = held.findIndex(h => E.matchKey(copy[h].f) === E.matchKey(copy[i].f));
    if (at < 0) held.push(i); else held.splice(at, 1);
    assert(held.length < 4, 'tray overflow ' + level);
  }
  assert.strictEqual(alive.size + held.length, 0, 'not cleared ' + level);
  shuffles++;
}
// Tile looks: never the same twice, and neighbours always differ.
const used = new Set();
let before = null;
for (let level = 1; level <= N * 3; level++) {
  const t = E.makeTheme('test', level, used);
  assert(!used.has(t.key), 'repeated theme at ' + level);
  used.add(t.key);
  if (before) assert(['face', 'edge', 'corner', 'frame'].every(k => before[k] !== t[k]), 'neighbours alike ' + level);
  before = t;
}
// Places: every level has its own name, and every drawing is well formed.
const Scenes = require('./scenes.js');
const names = new Set();
for (let level = 1; level <= N; level++) {
  const view = Scenes.pick('test', level, E.rng);
  assert(!names.has(view.name), 'repeated place at ' + level);
  names.add(view.name);
}
for (const place of Scenes.PLACES) {
  const art = Scenes.draw(place, '', E.rng('x' + place[0]));
  assert(!/NaN|undefined|\[object/.test(art), 'bad drawing: ' + place[0]);
}
for (const [name, kind] of Scenes.GENERATED) for (let n = 0; n < 6; n++) {
  const art = Scenes.draw(Scenes.compose(name, kind, E.rng(name + n)), '', E.rng(n + name));
  assert(!/NaN|undefined|Infinity|\[object/.test(art), 'bad drawing: ' + name + ' ' + n);
}
console.log(`OK: ${Scenes.PLACES.length} drawn and ${Scenes.GENERATED.length} generated places draw cleanly; ${N} level names all different.`);
console.log(`OK: ${shuffles} shuffles with a part-filled tray were all solvable.`);
console.log(`OK: ${N} levels, all solvable, all shapes and deals different. Slowest build ${worst} ms.`);

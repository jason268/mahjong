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
  for (const [a, b] of L.solution) {
    const free = E.freeIndexes(L.tiles, alive);
    assert(free.includes(a) && free.includes(b), 'blocked tile in solution ' + level);
    assert.strictEqual(E.matchKey(L.tiles[a].f), E.matchKey(L.tiles[b].f));
    alive.delete(a); alive.delete(b);
    if (level % 100 === 0 && alive.size === Math.floor(L.tiles.length / 4) * 2) {
      const s = E.reshuffle(L.tiles, alive, 'x' + level);
      if (s) {
        const copy = L.tiles.map((t, i) => ({ ...t, f: alive.has(i) ? s.faces[i] : t.f }));
        const rest = new Set(alive);
        for (const [c, d] of s.order) {
          const f = E.freeIndexes(copy, rest);
          assert(f.includes(c) && f.includes(d) && E.matchKey(copy[c].f) === E.matchKey(copy[d].f), 'bad shuffle ' + level);
          rest.delete(c); rest.delete(d);
        }
      }
    }
  }
  assert.strictEqual(alive.size, 0);
}
assert.strictEqual(deals.size, N);
console.log(`OK: ${N} levels, all solvable, all shapes and deals different. Slowest build ${worst} ms.`);

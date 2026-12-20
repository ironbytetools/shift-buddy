const test = require('node:test');
const assert = require('node:assert');
const LM = require('../src/js/loadmap.js');
const M = require('../src/js/model.js');

test('fill to here fills every position from the nose and clears past it', () => {
  let c = LM.blank(20);
  c = LM.fill(c, 7, 'A');
  assert.equal(LM.count(c), 8);
  assert.deepEqual(c.slice(0, 9), ['A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', null]);
  c = LM.fill(c, 10, 'B');
  assert.deepEqual(LM.runs(c), [{ lot: 'A', n: 8, from: null }, { lot: 'B', n: 3, from: null }]);
  c = LM.fill(c, 4, 'B');
  assert.deepEqual(LM.runs(c), [{ lot: 'A', n: 5, from: null }]);
  c = LM.fill(c, 19, 'A');
  assert.equal(LM.count(c), 20);
});

test('one at a time adds, relabels and removes a single position', () => {
  let c = LM.fill(LM.blank(20), 5, 'A');
  c = LM.toggle(c, 3, 'A');
  assert.equal(LM.count(c), 5);
  assert.equal(LM.gaps(c), 1);
  c = LM.toggle(c, 9, 'A');
  assert.equal(LM.gaps(c), 4);
  c = LM.toggle(c, 2, 'B');
  assert.deepEqual(LM.runs(c).map(s => s.lot + s.n), ['A2', 'B1', 'A3']);
  c = LM.toggle(c, 2, 'B');
  assert.equal(c[2], null);
});

test('segments carry the next sticker back onto the last lot run', () => {
  const c = LM.fill(LM.fill(LM.blank(20), 5, '0301'), 9, '0302');
  assert.equal(LM.defaultNext(c), 5);
  assert.deepEqual(LM.toSegs(c, 5), [{ lot: '0301', n: 6, from: null }, { lot: '0302', n: 4, from: 1 }]);
  assert.deepEqual(LM.toSegs(c, 12)[1], { lot: '0302', n: 4, from: 8 });
  assert.equal(LM.toSegs(c, 3)[1].from, null);
  assert.equal(LM.toSegs(c, '')[1].from, null);
});

test('map segments start a carried trailer with model semantics', () => {
  const L = M.fresh();
  const c = LM.toggle(LM.fill(LM.blank(L.tsz), 8, '0410'), 4, '0410');
  const r = M.startLoaded(L, { trailer: 7, segs: LM.toSegs(c, 9), next: 9 }, 1000);
  assert.ok(r.ok);
  assert.deepEqual([L.trailer, L.cnt, L.carried, L.lotLabel, L.used, M.shiftPallets(L)], [7, 8, 8, '0410', 8, 0]);
  assert.deepEqual(L.segs, [{ lot: '0410', n: 8, from: 1 }]);
});

test('lot choices keep list order, then lots on the map, then the current entry', () => {
  const c = LM.fill(LM.blank(20), 2, '9');
  assert.deepEqual(LM.lotList(c, ['3', '4'], '5'), ['3', '4', '9', '5']);
  assert.deepEqual(LM.lotList(LM.blank(20), [], ''), []);
});

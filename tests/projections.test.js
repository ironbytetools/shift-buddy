const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const PJ = require('../src/js/projections.js');
global.WSHMaterials = require('../src/js/materials.js');
const X = require('../src/js/migrate.js');

const CHART = [1654, 3308, 4961, 6615, 8269, 9923, 11576, 13230, 14884, 16538, 18191, 19845, 21499, 23153, 24806, 26460, 28114, 29768, 31421, 33075];

test('per-pallet weight reproduces every row of a 20-row chart', () => {
  const c = PJ.normChart({ bags: '30', lbs: '1653.75' });
  assert.deepEqual(PJ.table(c, 20).map(r => r.lbs), CHART);
  assert.equal(PJ.table(c, 20)[19].bags, 600);
  assert.equal(PJ.normChart({ bags: 0, lbs: 5 }), null);
  assert.equal(PJ.normChart(null), null);
});

test('projection fills the open trailer from the lot list', () => {
  const L = M.fresh(); L.lots = ['A', 'B']; L.lotLabel = 'A';
  M.add(L, 32 + 4, 1);
  assert.equal(L.trailer, 2); assert.equal(L.cnt, 16);
  const p = PJ.project(L, 5);
  assert.equal(p.added, 4); assert.equal(p.unknown, 0);
  assert.deepEqual(PJ.byLot(p.segs).map(x => [x.lot, x.pallets]), [['A', 12], ['B', 8]]);
  assert.equal(L.cnt, 16, 'projection never touches the live shift');
  const c = { bags: 30, lbs: 1653.75 };
  const b = PJ.bols(p.segs, 2, '2026-12-18', c);
  assert.deepEqual(b.map(x => [x.lot, x.trailer, x.pallets, x.bags, x.lbs]), [['A', 2, 12, 360, 19845], ['B', 2, 8, 240, 13230]]);
  assert.match(PJ.bolText(b[0]), /Total weight: 19,845 lbs/);
});

test('projection stops where the lot list runs out', () => {
  const L = M.fresh(); L.lots = ['A']; L.lotLabel = 'A';
  M.add(L, 30, 1);
  const p = PJ.project(L, 2);
  assert.equal(p.added, 2); assert.equal(p.unknown, 8);
});

test('next trailer number is used when the trailer finishes, then cleared', () => {
  const L = M.fresh(); L.lsz = 100; L.trailer = 1041; L.nextTrailer = 1077;
  M.add(L, 20, 1);
  assert.equal(L.trailer, 1077); assert.equal(L.nextTrailer, null);
  M.add(L, 20, 2);
  assert.equal(L.trailer, 1078);
  const n = X.normLive(Object.assign({}, L, { nextTrailer: '1090' }));
  assert.equal(n.nextTrailer, 1090);
  assert.equal(X.normLive(Object.assign({}, L, { nextTrailer: undefined })).nextTrailer, null);
});

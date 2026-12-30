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

test('forecast spills 32-pallet lots across 20-pallet trailers', () => {
  const L = M.fresh(); L.lots = ['A', 'B', 'C', 'D']; L.lotLabel = 'A';
  const f = PJ.forecast(L, 6, 1);
  const rows = f.map(t => [t.trailer, PJ.byLot(t.segs).map(x => x.lot + x.pallets).join(' ')]);
  assert.deepEqual(rows, [[1, 'A20'], [2, 'A12 B8'], [3, 'B20'], [4, 'B4 C16'], [5, 'C16 D4'], [6, 'D20']]);
  assert.equal(L.cnt, 0); assert.equal(L.log.length, 0);
  const b = PJ.bols(f[1].segs, f[1].trailer, '2026-12-18', { bags: 30, lbs: 1653.75 });
  assert.deepEqual(b.map(x => [x.lot, x.pallets, x.bags, x.lbs]), [['A', 12, 360, 19845], ['B', 8, 240, 13230]]);
});

test('forecast starts mid-trailer and mid-lot, uses next trailer number, and fills unknown lots', () => {
  const L = M.fresh(); L.lots = ['A', 'B']; L.lotLabel = 'A'; L.trailer = 50;
  M.add(L, 25, 1);
  L.nextTrailer = 90;
  const f = PJ.forecast(L, 6, 2);
  assert.equal(f.length, 6);
  assert.deepEqual(f.map(t => t.trailer), [51, 90, 91, 92, 93, 94]);
  assert.equal(f[0].loaded, 5); assert.equal(f[0].current, true);
  const by = f.map(t => PJ.bols(t.segs, t.trailer, 'd', null).map(x => PJ.lotName(x) + ' ' + x.pallets).join(', '));
  assert.deepEqual(by, ['A 12, B 8', 'B 20', 'B 4, Next lot 16', 'Next lot 16, Next lot +1 4', 'Next lot +1 20', 'Next lot +1 8, Next lot +2 12']);
  const t3 = PJ.bols(f[2].segs, 91, 'd', null);
  assert.match(PJ.bolText(t3[1]), /Lot #: \(not entered yet\)/);
  assert.equal(L.cnt, 5); assert.equal(L.nextTrailer, 90);
});

test('forecast with no lots at all still projects pallets as unknown lots', () => {
  const L = M.fresh(); L.lots = []; L.needLot = true;
  const f = PJ.forecast(L, 2, 1);
  assert.equal(f.length, 2);
  assert.ok(PJ.bols(f[0].segs, 1, 'd', null).every(x => x.unknown));
});

test('built-in chart matches the 20-row photo with no setup', () => {
  assert.deepEqual(PJ.table(PJ.DEFAULT_CHART, 20).map(r => r.lbs), CHART);
  assert.equal(PJ.table(PJ.DEFAULT_CHART, 20)[19].bags, 600);
});

test('plan matches loaded pallets to the bills of lading for the open trailer', () => {
  const L = M.fresh(); L.lots = ['A', 'B']; L.lotLabel = 'A';
  M.add(L, 28, 1);
  const before = JSON.stringify(L);
  const p = PJ.plan(L, { bags: 30, lbs: 1653.75 }, 2);
  assert.equal(p.trailer, 2); assert.equal(p.size, 20); assert.equal(p.loaded, 8); assert.equal(p.left, 12);
  assert.deepEqual(p.bills.map(b => [b.lot, b.loaded, b.pallets, b.left, b.lbs]), [['A', 8, 12, 4, 19845], ['B', 0, 8, 8, 13230]]);
  assert.deepEqual([p.bags, p.lbs, p.next], [600, 33075, false]);
  assert.equal(p.unknown, false);
  assert.equal(JSON.stringify(L), before, 'plan never touches the live shift');
});

test('plan flags the lot list running out, and an empty trailer plans from zero', () => {
  const L = M.fresh(); L.lots = ['A']; L.lotLabel = 'A';
  M.add(L, 32, 1);
  assert.equal(L.needLot, true);
  const p = PJ.plan(L, PJ.DEFAULT_CHART, 2);
  assert.equal(p.unknown, true);
  assert.deepEqual(p.bills.map(b => [PJ.lotName(b), b.loaded, b.pallets]), [['A', 12, 12], ['Next lot', 0, 8]]);
  const E = M.fresh(); E.lots = ['A']; E.lotLabel = 'A';
  assert.deepEqual(PJ.plan(E, PJ.DEFAULT_CHART, 2).bills.map(b => [b.lot, b.loaded, b.pallets]), [['A', 0, 20]]);
  E.tsz = 0;
  assert.equal(PJ.plan(E, PJ.DEFAULT_CHART, 2), null);
});

test('plan one ahead covers the whole next trailer, even when a lot spans both', () => {
  const L = M.fresh(); L.lots = ['A', 'B', 'C']; L.lotLabel = 'A'; L.nextTrailer = 77;
  M.add(L, 8, 1);
  const p = PJ.plan(L, PJ.DEFAULT_CHART, 2, 1);
  assert.equal(p.trailer, 77); assert.equal(p.next, true); assert.equal(p.loaded, 0); assert.equal(p.left, 20);
  assert.deepEqual(p.bills.map(b => [b.lot, b.loaded, b.pallets, b.ranges]), [['A', 0, 12, ['#21–32']], ['B', 0, 8, ['#1–8']]]);
  assert.equal(L.nextTrailer, 77);
});

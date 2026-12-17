const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const X = require('../src/js/migrate.js');

function shiftWith3() {
  const L = M.fresh();
  L.lots = ['0101', '0102']; L.lotLabel = '0101';
  let t = 1000;
  for (let i = 0; i < 60; i++) { M.add(L, 1, t); t += 60000; }
  return L;
}

test('trailer map lays pallets front to back in pairs', () => {
  const rows = M.trailerMap([{ lot: 'A', from: 21, n: 12 }, { lot: 'B', from: 1, n: 5 }], 20);
  assert.equal(rows.length, 10);
  assert.deepEqual(rows[0].map(c => c.num), [21, 22]);
  assert.deepEqual(rows[5].map(c => c.lot + c.num), ['A31', 'A32']);
  assert.deepEqual(rows[6].map(c => c.lot + c.num), ['B1', 'B2']);
  assert.equal(rows[8][0].num, 5); assert.equal(rows[8][1], null);
  assert.equal(rows[9][0], null);
  assert.equal(M.trailerMap([{ lot: 'A', from: 1, n: 23 }], 20).length, 12);
});

test('edit keeps the old version and recomputes the total', () => {
  const L = shiftWith3();
  const t0 = L.log[1];
  const r = M.editTrailer(t0, { trailer: 7, segs: [{ lot: '0101', from: 21, n: 12 }, { lot: '0102', from: 1, n: 7 }, { lot: 'x', from: 1, n: 0 }], note: 'short one' }, 5);
  assert.equal(r.trailer.trailer, 7);
  assert.equal(r.trailer.total, 19);
  assert.equal(r.trailer.segs.length, 2);
  assert.equal(r.trailer.edits.length, 1);
  assert.deepEqual(r.trailer.edits[0].before.segs, t0.segs);
  assert.equal(t0.trailer, 2, 'original object untouched');
  assert.ok(M.editTrailer(t0, { segs: [{ lot: '1', from: 1, n: 0 }] }, 5).error);
  assert.ok(M.editTrailer(t0, { segs: [{ lot: ' ', from: 1, n: 3 }] }, 5).error);
  assert.ok(M.editTrailer(t0, {}, 5).same);
});

test('remove moves a trailer aside and restore puts it back in time order', () => {
  const L = shiftWith3();
  const before = M.stats(L.log).tot;
  const gone = M.removeTrailer(L.log, L.removed, 1, 9);
  assert.equal(gone.trailer, 2); assert.equal(gone.removedAt, 9);
  assert.equal(L.log.length, 2); assert.equal(L.removed.length, 1);
  assert.equal(M.stats(L.log).tot, before - 20);
  M.restoreTrailer(L.log, L.removed, 0, 10);
  assert.deepEqual(L.log.map(t => t.trailer), [1, 2, 3]);
  assert.equal(L.log[1].removedAt, undefined);
  assert.deepEqual(L.log[1].edits.map(e => e.kind), ['removed', 'restored']);
  assert.equal(M.stats(L.log).tot, before);
});

test('saved shift edit refreshes totals and survives normalise and backup', () => {
  const L = shiftWith3();
  const sh = M.toRecord(L, 99999999, 'saved');
  M.removeTrailer(sh.trailers, sh.removed, 0, 50);
  M.refreshShift(sh, 50);
  assert.equal(sh.pallets, 40); assert.deepEqual(sh.revs, [50]);
  const back = X.readIncoming(JSON.parse(JSON.stringify(X.buildBackup({}, L, [sh], [], 60, '0.9'))));
  const n = back.shifts[0];
  assert.equal(n.removed.length, 1); assert.equal(n.removed[0].removedAt, 50);
  assert.deepEqual(n.revs, [50]);
  const lv = X.normLive(JSON.parse(JSON.stringify(Object.assign({}, L, { removed: [Object.assign({}, L.log[0], { removedAt: 3, edits: [{ at: 3, kind: 'removed' }] })] }))));
  assert.equal(lv.removed[0].removedAt, 3); assert.equal(lv.removed[0].edits.length, 1);
});

test('schema 1 backups migrate forward and v0.8 records still merge as identical', () => {
  const L = shiftWith3();
  const sh = M.toRecord(L, 99999999, 'saved');
  delete sh.removed;
  const old = { format: X.FORMAT, schemaVersion: 1, live: Object.assign({}, L, { removed: undefined }), shifts: [sh], notes: [] };
  const inc = X.readIncoming(JSON.parse(JSON.stringify(old)));
  assert.equal(inc.schemaVersion, X.SCHEMA);
  assert.deepEqual(inc.live.removed, []);
  assert.deepEqual(inc.shifts[0].removed, []);
  const plan = X.planMerge([sh], inc.shifts, 5);
  assert.equal(plan.add.length, 0);
});

test('importing an older copy of an edited shift adds nothing; a diverged copy is kept', () => {
  const L = shiftWith3();
  const orig = X.normShift(M.toRecord(L, 99999999, 'saved'));
  const edited = JSON.parse(JSON.stringify(orig));
  edited.trailers[0] = M.editTrailer(edited.trailers[0], { trailer: 9 }, 70).trailer;
  M.refreshShift(edited, 70);
  let plan = X.planMerge([edited], [orig], 80);
  assert.equal(plan.add.length, 0); assert.equal(plan.older, 1);
  const other = JSON.parse(JSON.stringify(orig));
  other.trailers[0] = M.editTrailer(other.trailers[0], { trailer: 8 }, 71).trailer;
  M.refreshShift(other, 71);
  plan = X.planMerge([edited], [other], 80);
  assert.equal(plan.add.length, 1); assert.equal(plan.conflicts, 1);
});

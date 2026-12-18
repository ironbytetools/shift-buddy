const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
global.WSHMaterials = require('../src/js/materials.js');
const LG = require('../src/js/logs.js');
const X = require('../src/js/migrate.js');
const MIN = 60000;

test('downtime: start, end, and totals clipped to the shift by reason', () => {
  const a = LG.startDown('Break', 10 * MIN);
  assert.equal(LG.openDown([a]).id, a.id);
  const a2 = LG.endDown(a, 40 * MIN);
  assert.equal(a2.end, 40 * MIN); assert.equal(a2.revs.length, 1); assert.equal(a.end, null);
  const b = LG.startDown('No forklift', 50 * MIN);
  const s = LG.downIn([a2, b], 20 * MIN, 60 * MIN);
  assert.equal(s.total, 30 * MIN);
  assert.deepEqual(s.byReason.map(x => [x.reason, x.ms / MIN]), [['Break', 20], ['No forklift', 10]]);
  assert.equal(LG.openDown([a2]), null);
  assert.equal(LG.startDown('nonsense', 1).reason, 'Other');
});

test('equipment check: pass only when every item is OK', () => {
  const all = {}; LG.EQUIP_ITEMS.forEach(d => { all[d[0]] = true; });
  assert.equal(LG.equipResult(LG.equipCheck('Forklift 12', all, '', 1)).pass, true);
  const r = LG.equipCheck('Forklift 12', Object.assign({}, all, { horn: false, belt: null }), 'horn weak', 2);
  const res = LG.equipResult(r);
  assert.equal(res.pass, false); assert.deepEqual(res.problems.map(i => i.id), ['horn']); assert.deepEqual(res.skipped.map(i => i.id), ['belt']);
});

test('reject log: open, resolve, reopen, and never touches counts', () => {
  const r = LG.reject({ lot: '0202', sticker: '14', reason: 'Out of spec', held: 'Warehouse bay 3' }, 5);
  assert.equal(r.status, 'open');
  const done = LG.setResolved(r, true, 9);
  assert.equal(done.status, 'resolved'); assert.equal(done.resolvedAt, 9); assert.deepEqual(done.revs, [9]);
  assert.equal(LG.setResolved(done, false, 11).status, 'open');
  assert.equal(Object.keys(r).some(k => /cnt|total|pallets/.test(k)), false);
});

test('schema 4 backups migrate to 5 with an empty log list; logs ride in backups and merge', () => {
  const inc4 = X.readIncoming({ format: X.FORMAT, schemaVersion: 4, shifts: [], notes: [], materials: [], inventories: [] });
  assert.equal(X.SCHEMA, 5); assert.deepEqual(inc4.logs, []);
  const r = LG.reject({ lot: '1', sticker: '2', reason: 'Damaged', held: 'W' }, 5);
  const d = LG.endDown(LG.startDown('Break', 1), 3);
  const bk = X.buildBackup({}, null, [], [], 10, '0.21', [], [], [r, d]);
  const back = X.readIncoming(JSON.parse(JSON.stringify(bk)));
  assert.equal(back.logs.length, 2);
  assert.equal(X.planMerge([r, d], back.logs, 12).add.length, 0);
  const resolved = LG.setResolved(r, true, 20);
  assert.equal(X.planMerge([resolved], [r], 21).add.length, 0, 'older copy of an edited record is skipped');
  assert.equal(X.normLog({ id: 'x', kind: 'bogus' }), null);
});

test('deleted shifts: tombstones union and imports skip them and their copies', () => {
  const X = require('../src/js/migrate.js');
  const t = X.tombstones(['a'], { deletedShifts: ['b', 'a', 5] });
  assert.deepEqual(t, ['a', 'b']);
  const r = X.dropDeleted([{ id: 'a' }, { id: 'b-c1', conflictOf: 'b' }, { id: 'c' }], t);
  assert.deepEqual(r.kept.map(x => x.id), ['c']);
  assert.equal(r.dropped, 2);
  assert.deepEqual(X.tombstones(undefined, null), []);
});

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const M = require('../src/js/model.js');
global.WSHModel = M;
const X = require('../src/js/migrate.js');
const fx = n => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', n), 'utf8'));

test('real prototype localStorage dump converts to schema 1', () => {
  const inc = X.readIncoming(fx('prototype-localstorage.json'));
  assert.equal(inc.kind, 'prototype');
  assert.equal(inc.shifts.length, 1);
  const sh = inc.shifts[0];
  assert.equal(sh.pallets, 50);
  assert.equal(sh.trailers.length, 3);
  assert.deepEqual(sh.trailers.map(t => t.total), [20, 20, 3]);
  assert.equal(sh.trailers[2].note, 'closed early');
  assert.ok(sh.trailers[0].start <= sh.trailers[2].start);
  assert.equal(sh.open.cnt, 7);
  assert.deepEqual(Object.keys(sh.checks.pre).sort(), ['pre-magazine', 'pre-top-sheets']);
  assert.deepEqual(Object.keys(sh.checks.post), ['post-brief']);
  assert.equal(sh.source, 'prototype'); assert.equal(sh.status, 'saved'); assert.equal(sh.archivedAt, null);
  assert.equal(sh.synced, undefined);
  const L = inc.live;
  assert.equal(L.lotLabel, 'C-7'); assert.equal(L.needLot, true); assert.equal(L.cnt, 12);
  assert.equal(L.log.length, 1);
  assert.equal(L.undo, undefined); assert.equal(L.shifts, undefined);
  const r = M.add(L, 1, Date.now());
  assert.equal(r.blocked, true);
  M.switchLot(L, 'C-8', 0);
  M.add(L, 1, Date.now());
  assert.equal(L.cnt, 13);
});

test('oldest prototype live format (numeric lot, no lotLabel, segs without from, newest-first log)', () => {
  const L = X.fromPrototypeLive(fx('prototype-old-live.json'));
  assert.equal(L.lotLabel, '3');
  assert.deepEqual(L.segs, [{ lot: '3', from: null, n: 6 }]);
  assert.deepEqual(L.log.map(t => t.trailer), [2, 3]);
  assert.equal(L.log[1].segs[0].lot, '2');
  assert.deepEqual(L.checks.pre, { 'pre-stretch-wrap': true, 'pre-film': true });
  assert.equal(L.lotUsed['3'], 14);
  M.add(L, 1, 1765900100000);
  assert.deepEqual(L.segs[1], { lot: '3', from: 15, n: 1 });
});

test('wrapped prototype export and bare shift array are accepted', () => {
  const raw = fx('prototype-localstorage.json');
  const wrapped = { format: 'flaker-tracker-export', live: JSON.parse(raw['flaker-tracker-v1']), shifts: raw['flaker-tracker-shifts-v1'] };
  assert.equal(X.readIncoming(wrapped).shifts.length, 1);
  assert.equal(X.readIncoming(JSON.parse(raw['flaker-tracker-shifts-v1'])).shifts.length, 1);
});

test('unknown files and newer schemas are refused', () => {
  assert.throws(() => X.readIncoming({ hello: 1 }), /not a backup/);
  assert.throws(() => X.readIncoming({ format: X.FORMAT, schemaVersion: 99 }), /newer version/);
  assert.throws(() => X.readIncoming('x'), /not a backup/);
});

test('hub backup round trip and merge never overwrites', () => {
  const inc = X.readIncoming(fx('prototype-localstorage.json'));
  const existing = inc.shifts.map(s => Object.assign({}, s));
  const b = X.buildBackup({}, inc.live, existing, [], 5, '0.1');
  const back = X.readIncoming(JSON.parse(JSON.stringify(b)));
  assert.equal(back.kind, 'hub');
  let plan = X.planMerge(existing, back.shifts, 10);
  assert.equal(plan.add.length, 0); assert.equal(plan.same, 1);
  existing[0].archivedAt = 99;
  plan = X.planMerge(existing, back.shifts, 10);
  assert.equal(plan.add.length, 0, 'archiving locally is not a conflict');
  const edited = JSON.parse(JSON.stringify(back.shifts[0])); edited.pallets = 51;
  plan = X.planMerge(existing, [edited], 10);
  assert.equal(plan.add.length, 1); assert.equal(plan.conflicts, 1);
  assert.notEqual(plan.add[0].id, existing[0].id);
  assert.equal(plan.add[0].conflictOf, existing[0].id);
  const after = existing.concat(plan.add);
  const again = X.planMerge(after, [edited], 11);
  assert.equal(again.add.length, 0, 're-import of the same file adds nothing');
  const fresh = X.planMerge([], back.shifts, 12);
  assert.equal(fresh.add.length, 1); assert.equal(fresh.add[0].importedAt, 12);
});

test('live record id is stable so the same unfinished shift is not imported twice', () => {
  const inc = X.readIncoming(fx('prototype-localstorage.json'));
  const a = X.liveRecord(inc.live, 1, 'prototype'), b = X.liveRecord(inc.live, 2, 'prototype');
  assert.equal(a.id, b.id);
  const plan = X.planMerge([a], [b], 3);
  assert.equal(plan.add.length, 0);
});

test('file saved by the prototype export snippet imports', () => {
  const inc = X.readIncoming(fx('prototype-export-snippet.json'));
  assert.equal(inc.kind, 'prototype');
  assert.equal(inc.shifts.length, 1);
  assert.equal(inc.live.lotLabel, 'C-7');
});

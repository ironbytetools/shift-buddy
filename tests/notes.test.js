const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const N = require('../src/js/notes.js');
const X = require('../src/js/migrate.js');

test('snapshot from a shift in progress: open trailer, current lot, queue, unchecked items', () => {
  const L = M.fresh(); M.saveList(L, 'A\nB\nC');
  M.add(L, 27, 1000);
  L.checks.pre['pre-film'] = true;
  const s = N.snapshot(L, []);
  assert.equal(s.source, 'live');
  assert.deepEqual(s.trailer, { trailer: 2, cnt: 7, tsz: 20 });
  assert.deepEqual(s.lot, { lot: 'A', next: 28, lsz: 32 });
  assert.deepEqual(s.queue.map(q => q.lot), ['A', 'B', 'C']);
  assert.equal(s.unchecked.pre.length, 7); assert.ok(!s.unchecked.pre.includes('Film (bags)'));
  assert.equal(s.unchecked.post.length, 6);
  assert.equal(s.pallets, 27);
});

test('after End shift (live empty) snapshot comes from the newest saved shift', () => {
  const L = M.fresh(); M.saveList(L, 'A\nB'); M.add(L, 45, 1000);
  const rec = M.toRecord(L, 5000, 'saved');
  const older = Object.assign({}, rec, { id: 'old', endedAt: 10 });
  const s = N.snapshot(M.fresh(L), [older, rec, Object.assign({}, rec, { id: 'arch', endedAt: 9999, archivedAt: 1 })]);
  assert.equal(s.source, 'shift'); assert.equal(s.shiftId, rec.id);
  assert.deepEqual(s.trailer, { trailer: 3, cnt: 5, tsz: 20 });
  assert.deepEqual(s.lot, { lot: 'B', next: 14, lsz: 32 });
  assert.deepEqual(s.queue.map(q => q.lot), ['B']);
});

test('needLot shows as no current lot', () => {
  const L = M.fresh(); M.saveList(L, 'Z'); M.add(L, 32, 1000);
  const s = N.snapshot(L, []);
  assert.equal(s.needLot, true); assert.equal(s.lot, null); assert.deepEqual(s.queue, []);
});

test('build trims text, validates equipment, starts unread', () => {
  const n = N.build({ equip: 'bogus', issues: '  dock 3 plate sticks \n', left: '', equipText: '' }, null, 100);
  assert.equal(n.equip, 'ok'); assert.equal(n.issues, 'dock 3 plate sticks'); assert.equal(n.readAt, null);
  assert.ok(N.isBlank(N.blankDraft())); assert.ok(!N.isBlank({ equip: 'down' }));
});

test('latest unread is only the newest non-archived note', () => {
  const a = { id: 'a', createdAt: 1, readAt: null, archivedAt: null };
  const b = { id: 'b', createdAt: 2, readAt: 5, archivedAt: null };
  const c = { id: 'c', createdAt: 3, readAt: null, archivedAt: 9 };
  assert.equal(N.latestUnread([a, b, c]), null);
  assert.equal(N.latestUnread([a]).id, 'a');
});

test('note merge ignores local read state and never duplicates', () => {
  const n = N.build({ equip: 'issue', issues: 'x' }, null, 100);
  const mine = Object.assign({}, n, { readAt: 200 });
  let p = X.planMerge([mine], [N.normNote(n)], 300, ['readAt']);
  assert.equal(p.add.length, 0);
  const edited = Object.assign({}, n, { issues: 'y' });
  p = X.planMerge([mine], [edited], 300, ['readAt']);
  assert.equal(p.add.length, 1); assert.equal(p.add[0].conflictOf, n.id);
});

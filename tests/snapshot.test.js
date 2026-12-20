const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/js/snapshot.js');
const M = require('../src/js/model.js');


test('build carries counts, trailers, lots and pace for the dashboard', () => {
  const L = M.fresh();
  L.shiftStart = 1000; L.trailer = 3; L.cnt = 5; L.tStart = 9000; L.lotLabel = 'A2'; L.lots = ['A1', 'A2']; L.lotUsed = { A1: 32, A2: 13 };
  L.segs = [{ lot: 'A2', from: 9, n: 5 }];
  L.log = [
    { trailer: 1, total: 20, start: 1000, end: 1000 + 3600000, dur: 3600000, segs: [{ lot: 'A1', from: 1, n: 20 }] },
    { trailer: 2, total: 20, start: 3601000, end: 3601000 + 1800000, dur: 1800000, segs: [{ lot: 'A1', from: 21, n: 12 }, { lot: 'A2', from: 1, n: 8 }] }
  ];
  const s = S.build(L, { now: 5000000, app: '0.25', seq: 4, src: 'p1', goal: 80, hours: 12 });
  assert.equal(s.format, 'shift-buddy-snapshot');
  assert.equal(s.v, 1.1);
  assert.equal(s.panels.pace, true);
  assert.equal(s.panels.hours, false);
  assert.equal(s.shift.key, 'sh-1000');
  assert.equal(s.shift.pallets, 45);
  assert.equal(s.shift.trailers.length, 2);
  assert.deepEqual(s.shift.open, { n: 3, cnt: 5, carried: 0, start: 9000, segs: [{ lot: 'A2', n: 5, from: 9 }] });
  assert.equal(s.shift.pph, Math.round(40 / 1.5 * 10) / 10);
  assert.equal(s.shift.avgMs, 2700000);
  assert.deepEqual(s.shift.lots, [{ lot: 'A1', used: 32 }, { lot: 'A2', used: 13 }]);
  assert.equal(s.shift.goal, 80);
  assert.ok(S.check(JSON.parse(JSON.stringify(s))).ok);
});

test('carried-in pallets count toward the trailer, not the shift', () => {
  const L = M.fresh();
  L.shiftStart = 1; L.cnt = 6; L.carried = 4; L.segs = [{ lot: 'X', from: null, n: 6 }];
  const s = S.build(L, { now: 2 });
  assert.equal(s.shift.pallets, 2);
  assert.equal(s.shift.open.carried, 4);
});

test('build does not change the live state', () => {
  const L = M.fresh(); L.shiftStart = 1; L.cnt = 2; L.segs = [{ lot: 'A', from: 1, n: 2 }];
  const before = JSON.stringify(L);
  S.build(L, { now: 3 });
  assert.equal(JSON.stringify(L), before);
});

test('check rejects foreign files, newer versions and empty shifts', () => {
  assert.ok(S.check({ format: 'warehouse-shift-hub-backup' }).error);
  assert.ok(S.check(null).error);
  assert.match(S.check({ format: S.FORMAT, v: 2, shift: { key: 'k', trailers: [], pallets: 0 } }).error, /newer/);
  assert.ok(S.check({ format: S.FORMAT, v: 1, shift: { key: '', trailers: [], pallets: 0 } }).error);
  assert.ok(S.check({ format: S.FORMAT, v: 1.1, shift: { key: 'k', trailers: [], pallets: 0 } }).ok);
});

test('newer: same phone uses sequence, different sources use time', () => {
  assert.equal(S.newer({ src: 'a', seq: 5, at: 1 }, { src: 'a', seq: 4, at: 9 }), true);
  assert.equal(S.newer({ src: 'a', seq: 3, at: 99 }, { src: 'a', seq: 4, at: 9 }), false);
  assert.equal(S.newer({ src: 'file', seq: 1, at: 10 }, { src: 'a', seq: 40, at: 9 }), true);
  assert.equal(S.newer({ src: 'a', seq: 1, at: 1 }, null), true);
});

test('file name is dated', () => {
  assert.match(S.file({ at: new Date(2026, 11, 20, 7, 5).getTime() }), /^shift-buddy-snapshot-2026-12-20-0705\.json$/);
});

test('panel choices merge over defaults and ignore junk', () => {
  const p = S.panels({ hours: true, pace: false, bogus: true, next: 'yes' });
  assert.equal(p.hours, true);
  assert.equal(p.pace, false);
  assert.equal(p.next, true);
  assert.equal(p.bogus, undefined);
  assert.equal(Object.keys(p).length, S.PANELS.length);
});

test('extra panel data rides along without changing the core', () => {
  const L = M.fresh(); L.shiftStart = 1; L.cnt = 1; L.segs = [{ lot: 'A', from: 1, n: 1 }];
  const s = S.build(L, { now: 2, extra: { down: { total: 5 } }, panels: { rec: true } });
  assert.deepEqual(s.x, { down: { total: 5 } });
  assert.equal(s.panels.rec, true);
  assert.ok(S.check(s).ok);
});

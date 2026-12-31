const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
const X = require('../src/js/migrate.js');
const S = require('../src/js/schedule.js');
const N = require('../src/js/snapshot.js');
const TR = require('../src/js/trends.js');
const T = 1800000000000, H = 3600000, MIN = 60000;

function shift(before, after, gap) {
  const L = M.fresh();
  L.lots = ['A', 'B', 'C']; L.lotLabel = 'A'; L.shiftStart = T;
  for (let i = 0; i < before; i++) M.add(L, 1, T + 11 * H + i * MIN);
  for (let i = 0; i < after; i++) M.add(L, 1, T + 12 * H + (gap || MIN) + i * MIN);
  return L;
}
const END = T + 12 * H;

test('setTimes corrects both times and keeps what they were', () => {
  const L = shift(5, 0);
  assert.deepEqual(M.setTimes(L, T - H, T + 13 * H, END), { ok: true, over: false });
  assert.deepEqual([L.shiftStart, L.shiftEnd], [T - H, T + 13 * H]);
  assert.deepEqual(L.timeEdits, [{ at: END, start: T, end: null }]);
  assert.equal(M.setTimes(L, T, END, END + 1).over, true);
  assert.equal(L.timeEdits.length, 2);
});

test('setTimes refuses bad ranges and changes nothing', () => {
  const L = shift(2, 0), was = JSON.stringify(L);
  [[NaN, END], [END, T], [T, T], [END + H, END + 2 * H], [T, T + 25 * H]].forEach(p => assert.ok(M.setTimes(L, p[0], p[1], END).error));
  assert.equal(JSON.stringify(L), was);
});

test('undo of a pallet keeps corrected times', () => {
  const L = shift(2, 0), before = JSON.parse(M.snapshot(L));
  M.setTimes(L, T - H, END, END);
  assert.equal(M.keepTimes(before, L).shiftStart, T - H);
});

test('overtime counts only pallets after the end', () => {
  const L = shift(10, 14);
  assert.equal(M.overtime(L, END), 14);
  assert.equal(M.overtime(L, END + 8 * MIN), 6);
  assert.equal(L.log.length, 1);
});

test('kept overtime is flagged on the shift, the trailer and the CSV, and nothing is lost', () => {
  const L = shift(10, 14), r = M.closeOut(L, END, { status: 'saved', stop: END }).rec;
  assert.deepEqual([r.pallets, r.ot, r.trailers[0].ot, r.open.ot, r.endedAt, r.ended], [24, 14, 10, 4, END, 'schedule']);
  assert.ok(!('times' in r.trailers[0]));
  assert.match(M.csv([r]).split('\n')[1], /,10,schedule$/);
});

test('move splits a trailer at the end time and every pallet is in exactly one shift', () => {
  const L = shift(10, 30), was = JSON.stringify(L), c = M.closeOut(L, END, { status: 'saved', stop: END, move: true });
  assert.equal(JSON.stringify(L), was);
  assert.deepEqual([c.rec.pallets, c.rec.trailers.length, c.rec.open.cnt, c.rec.open.trailer, c.rec.ot], [10, 0, 10, 1, undefined]);
  assert.deepEqual([M.shiftPallets(c.next), c.next.log.length, c.next.log[0].carried, c.next.shiftStart], [30, 2, 10, END + MIN]);
  assert.equal(c.rec.lotUsed.A, 10);
  assert.equal(c.next.lotUsed.A, 32);
  assert.equal(c.next.log[0].dur, 9 * MIN);
});

test('move at a trailer boundary leaves no open trailer behind', () => {
  const c = M.closeOut(shift(20, 3), END, { status: 'saved', stop: END, move: true });
  assert.deepEqual([c.rec.pallets, c.rec.trailers.length, c.rec.open], [20, 1, null]);
  assert.deepEqual([c.next.cnt, c.next.carried, M.shiftPallets(c.next), c.next.trailer], [3, 0, 3, 2]);
});

test('move keeps pallets loaded by an earlier crew out of both totals', () => {
  const L = M.fresh();
  M.startLoaded(L, { segs: [{ lot: 'A', from: 1, n: 6 }], trailer: 1 }, T);
  M.add(L, 4, T + H); M.add(L, 5, END + MIN);
  const c = M.closeOut(L, END, { status: 'saved', stop: END, move: true });
  assert.deepEqual([c.rec.pallets, c.rec.open.cnt, c.rec.open.carried, M.shiftPallets(c.next), c.next.carried], [4, 10, 6, 5, 10]);
});

test('how a shift ended: on schedule, late, corrected or unmarked', () => {
  const kind = (at, stop, fix) => { const L = shift(3, 0); if (fix) M.setTimes(L, T, END, END + H); return M.closeOut(L, at, { status: 'saved', stop }).rec.ended; };
  assert.equal(kind(END, END), 'schedule');
  assert.equal(kind(END + 10 * MIN, END), 'schedule');
  assert.equal(kind(END + 3 * H, END), 'late');
  assert.equal(kind(END - 3 * H, END), undefined);
  assert.equal(kind(END, null), undefined);
  assert.equal(kind(END, END, true), 'corrected');
});

test('hours of a late end stop at the schedule, or at the last pallet when work ran over', () => {
  assert.equal(M.workEnd(M.closeOut(shift(3, 0), END + 10 * H, { status: 'saved', stop: END }).rec), END);
  assert.equal(M.workEnd(M.closeOut(shift(3, 31), END + 10 * H, { status: 'saved', stop: END }).rec), END + 31 * MIN);
  assert.equal(M.workEnd({ endedAt: 5 }), 5);
});

test('a trailer left overnight does not count in Trends times', () => {
  const r = M.closeOut(shift(10, 10, 12 * H), END, { status: 'saved', stop: END }).rec;
  assert.equal(r.trailers[0].idle, true);
  assert.equal(TR.shiftStats(r).avgFullMs, null);
  assert.equal(r.avgMs, null);
  assert.equal(M.closeOut(shift(10, 10), END, { status: 'saved', stop: END }).rec.trailers[0].idle, undefined);
});

test('a corrected end drives the prompt, even with auto off or no schedule', () => {
  const o = { cfg: null, off: true, running: true, shiftStart: T, shiftEnd: END };
  assert.equal(S.auto(Object.assign({ now: END - 1 }, o)), null);
  assert.equal(S.auto(Object.assign({ now: END }, o)).win.end, END);
  assert.equal(S.auto(Object.assign({ now: END, snooze: END + 1 }, o)), null);
});

test('stale needs 24 hours past both the end and the last pallet', () => {
  assert.ok(!S.stale(END, 0, END + 24 * H));
  assert.ok(S.stale(END, 0, END + 24 * H + 1));
  assert.ok(!S.stale(END, END + 10 * H, END + 30 * H));
});

test('schema 6 backup upgrades; new fields survive a backup and restore', () => {
  const old = { format: X.FORMAT, schemaVersion: 6, live: M.fresh(), shifts: [], notes: [], logs: [] };
  const inc = X.readIncoming(old);
  assert.equal(inc.schemaVersion, X.SCHEMA);
  assert.ok(!('times' in inc.live) && !('shiftEnd' in inc.live));
  const L = shift(10, 12); M.setTimes(L, T, END, END + H); L.noAuto = true;
  const r = M.closeOut(L, END, { status: 'saved', stop: END }).rec;
  const back = X.readIncoming(JSON.parse(JSON.stringify(X.buildBackup({}, L, [r], [], T, '0.39', [], [], []))));
  assert.deepEqual(back.live, L);
  assert.equal(X.planMerge([r], back.shifts, T).same, 1);
});

test('correcting the start keeps the same shift on the laptop', () => {
  const L = shift(2, 0), k = N.build(L, { now: END }).shift.key;
  M.setTimes(L, T - H, END, END);
  assert.equal(N.build(L, { now: END }).shift.key, k);
});

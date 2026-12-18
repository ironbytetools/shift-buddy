const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const PC = require('../src/js/pace.js');
const H = 3600000, T0 = Date.UTC(2026, 11, 18, 7, 0, 0);

function shift() {
  const L = M.fresh(); L.lsz = 1000; L.lots = ['A']; L.lotLabel = 'A';
  M.add(L, 1, T0); L.log = []; L.cnt = 0; L.segs = []; L.used = 0; L.tStart = null; L.shiftStart = T0;
  M.add(L, 20, T0 + 0.25 * H);
  L.log[0].start = T0; L.log[0].end = T0 + H; L.log[0].dur = H;
  L.tStart = T0 + H; M.add(L, 20, T0 + 1.5 * H);
  L.log[1].start = T0 + H; L.log[1].end = T0 + 1.5 * H; L.log[1].dur = 0.5 * H;
  L.tStart = T0 + 1.5 * H; M.add(L, 5, T0 + 1.6 * H); L.tStart = T0 + 1.5 * H;
  return L;
}

test('rate and end-of-shift projection over a 12 hour shift', () => {
  const L = shift(), now = T0 + 2 * H;
  const r = PC.rate(L, now);
  assert.equal(r.pallets, 45); assert.equal(Math.round(r.perHour), 23);
  const e = PC.projectEnd(L, now, 12);
  assert.equal(e.end, T0 + 12 * H); assert.equal(e.projected, 45 + Math.round(22.5 * 10));
});

test('time to goal: clock time at this rate, and whether it lands before shift end', () => {
  const L = shift(), now = T0 + 2 * H;
  const g = PC.timeToGoal(L, now, 80, 12);
  assert.equal(Math.round((g.at - now) / 60000), Math.round(35 / 22.5 * 60));
  assert.equal(g.byEnd, true);
  assert.equal(PC.timeToGoal(L, now, 40, 12).met, true);
  const far = PC.timeToGoal(L, now, 1000, 12);
  assert.equal(far.byEnd, false); assert.ok(far.needRate > 90);
});

test('open trailer against the average full trailer time', () => {
  const L = shift(), now = T0 + 1.75 * H;
  const v = PC.trailerVsAvg(L, now);
  assert.equal(v.avg, 0.75 * H);
  assert.equal(v.expected, 0.75 * H * 5 / 20);
  assert.equal(v.diff, 0.25 * H - 0.75 * H / 4);
  assert.equal(v.projected, 0.25 * H / 5 * 20);
});

test('pallets by clock hour spread trailers across the hours they span', () => {
  const L = shift(), now = T0 + 1.75 * H;
  const h = PC.byHour(L, now, 0);
  assert.deepEqual(h.map(x => (x.start - T0) / H), [0, 1]);
  assert.equal(Math.round(h[0].pallets), 20);
  assert.equal(Math.round(h[1].pallets), 25);
});

test('no shift started gives no projection', () => {
  const L = M.fresh();
  assert.equal(PC.projectEnd(L, T0, 12), null);
  assert.equal(PC.trailerVsAvg(L, T0), null);
});

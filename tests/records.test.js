const test = require('node:test');
const assert = require('node:assert');
global.WSHModel = require('../src/js/model.js');
global.WSHTrends = require('../src/js/trends.js');
const R = require('../src/js/records.js');

const sh = (id, day, pallets, durs, extra) => Object.assign({ id, tsz: 20, startedAt: day * 864e5, endedAt: day * 864e5 + 432e5, pallets, trailers: durs.map((d, i) => ({ trailer: i + 1, dur: d, total: 20, start: day * 864e5 + i * d, end: day * 864e5 + (i + 1) * d, segs: [{ lot: '1', n: 20 }] })), lots: ['1'], lotUsed: { 1: pallets } }, extra || {});

test('records: best shift, fastest full trailer, most trailers, goal streaks', () => {
  const list = [sh('a', 1, 80, [3600e3, 3000e3, 3300e3, 3400e3]), sh('b', 2, 60, [2400e3, 4000e3, 4000e3]), sh('c', 3, 85, [3500e3, 3500e3, 3500e3, 3500e3]), sh('d', 4, 90, [3500e3, 3500e3, 3500e3, 3500e3, 3500e3]), sh('x', 5, 200, [100e3], { archivedAt: 1 })];
  const r = R.compute(list, 80);
  assert.equal(r.shifts, 4);
  assert.equal(r.best.value, 90);
  assert.equal(r.fastest.value, 2400e3);
  assert.equal(r.most.value, 5);
  assert.equal(r.streak, 2);
  assert.equal(r.bestStreak, 2);
  assert.equal(r.pallets, 315);
});

test('carried-in and closed-early trailers do not set the fastest time', () => {
  const s = sh('a', 1, 40, [3000e3, 3000e3]);
  s.trailers.push({ trailer: 9, dur: 60e3, total: 20, carried: 5 }, { trailer: 10, dur: 60e3, total: 20, note: 'closed early' }, { trailer: 11, dur: 60e3, total: 12 });
  assert.equal(R.compute([s], 80).fastest.value, 3000e3);
});

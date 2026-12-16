const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const T = require('../src/js/trends.js');
const sample = require('./fixtures/sample-backup-24-shifts.json').shifts;

function shift(id, startedAt, trailers, extra) {
  return Object.assign({ id, startedAt, endedAt: startedAt + 3600000, tsz: 20, lsz: 32, trailers, open: null, lots: ['A'], lotUsed: { A: 20 }, checks: { pre: {}, post: {} }, pallets: trailers.reduce((a, t) => a + t.total, 0), status: 'saved', archivedAt: null }, extra || {});
}
const tr = (total, min, note) => ({ trailer: 1, segs: [], total, start: 1, end: 2, dur: min * 60000, note: note || '' });

test('range filter drops archived, discarded and old shifts', () => {
  const now = Date.UTC(2026, 11, 16);
  const list = [
    shift('a', now - 2 * 86400000, [tr(20, 30)]),
    shift('b', now - 10 * 86400000, [tr(20, 30)]),
    shift('c', now - 1 * 86400000, [tr(20, 30)], { archivedAt: 5 }),
    shift('d', now - 1 * 86400000, [tr(20, 30)], { status: 'discarded' })
  ];
  assert.deepEqual(T.inRange(list, '7', now).map(s => s.id), ['a']);
  assert.deepEqual(T.inRange(list, 'all', now).map(s => s.id), ['b', 'a']);
});

test('pallets/hr uses timed trailers; avg trailer time uses full trailers only', () => {
  const s = T.shiftStats(shift('a', 0, [tr(20, 30), tr(20, 50), tr(5, 10, 'closed early')]));
  assert.equal(Math.round(s.pph), Math.round(45 / (90 / 60)));
  assert.equal(s.avgFullMs, 40 * 60000);
  assert.equal(s.fullCount, 2);
});

test('shift with no timed trailers has null pph, not zero', () => {
  const s = T.shiftStats(shift('a', 0, [Object.assign(tr(20, 0), { dur: null })]));
  assert.equal(s.pph, null); assert.equal(s.avgFullMs, null);
});

test('weekday buckets by start day, Monday first', () => {
  const mon = Date.UTC(2026, 11, 14, 12);
  const rows = [T.shiftStats(shift('a', mon, [tr(20, 30)])), T.shiftStats(shift('b', mon + 86400000, [tr(20, 60)]))];
  const w = T.byWeekday(rows);
  assert.equal(w[0].day, 'Mon'); assert.equal(w[0].pph, 40); assert.equal(w[1].pph, 20); assert.equal(w[2].pph, null);
});

test('spread bins every full trailer exactly once', () => {
  const s = T.spread([shift('a', 0, [tr(20, 31), tr(20, 44), tr(20, 38), tr(3, 5, 'closed early')])]);
  assert.equal(s.n, 3);
  assert.equal(s.bins.reduce((a, b) => a + b.n, 0), 3);
  assert.equal(s.median, 38);
  assert.ok(s.bins[0].from <= 31 && s.bins[s.bins.length - 1].to > 44);
});

test('checklist completion and most-missed items', () => {
  const a = shift('a', 0, [], { checks: { pre: { 'pre-film': true }, post: { 'post-sweep': true } } });
  const b = shift('b', 0, [], { checks: { pre: { 'pre-film': true }, post: {} } });
  const c = T.checklist([a, b]);
  assert.equal(c.prePct, 2 / 16);
  assert.equal(c.mostMissed[0].missed, 2);
  assert.ok(!c.mostMissed.some(m => m.id === 'pre-film'));
});

test('best and worst never overlap', () => {
  const rows = [10, 20, 30, 40, 50].map((p, i) => ({ id: 'r' + i, pph: p }));
  const r = T.rank(rows);
  assert.deepEqual(r.best.map(x => x.pph), [50, 40]);
  assert.deepEqual(r.worst.map(x => x.pph), [10, 20]);
  assert.deepEqual(T.rank([{ pph: 5 }]).worst, []);
});

test('summary on 24 sample shifts is consistent', () => {
  const s = T.summary(sample, 'all', Date.UTC(2026, 11, 16));
  assert.equal(s.count, 24);
  assert.equal(s.pallets, sample.reduce((a, x) => a + x.pallets, 0));
  assert.ok(s.pph > 15 && s.pph < 60, String(s.pph));
  assert.equal(s.spread.bins.reduce((a, b) => a + b.n, 0), s.spread.n);
  assert.equal(s.weekday.reduce((a, d) => a + d.shifts, 0), 24);
  assert.ok(s.checklist.mostMissed[0].id === 'post-sweep');
});

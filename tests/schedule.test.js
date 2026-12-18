const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/js/schedule.js');

const cfg = S.norm({ anchor: '2026-12-07', anchorDay: 0 });

test('rotation follows the 4-week chart from Week 1 Monday', () => {
  const t = []; for (let i = 0; i < 28; i++) t.push(S.plan(cfg, {}, S.add('2026-12-07', i)).type[0].toUpperCase());
  assert.equal(t.join(''), 'DDDDOOOOOONNNNOOOODDDNNNOOOO');
  assert.equal(S.plan(cfg, {}, S.add('2026-12-07', 28)).type, 'day');
  assert.equal(S.plan(cfg, {}, '2026-12-17').start, '19:00');
  assert.equal(S.plan(cfg, {}, '2026-12-17').end, '07:00');
});

test('starting on another rotation day shifts the pattern', () => {
  const c = S.norm({ anchor: '2026-12-18', anchorDay: 11 });
  assert.equal(S.rotLabel(11), 'Week 2 Fri · Night');
  assert.equal(S.plan(c, {}, '2026-12-18').type, 'night');
  assert.equal(S.plan(c, {}, '2026-12-21').type, 'off');
  assert.equal(S.rotIndex(c, '2026-12-07'), 0);
  assert.equal(S.periodStart(c, '2026-12-18'), '2026-12-07');
});

test('edits override one day, newest wins, reset goes back to the rotation', () => {
  const recs = [S.editRec('2026-12-12', { type: 'otday', start: '07:00', end: '15:00' }, 1), S.editRec('2026-12-08', { type: 'off' }, 2)];
  let o = S.overrides(recs);
  assert.equal(S.plan(cfg, o, '2026-12-12').type, 'otday');
  assert.equal(S.span(S.plan(cfg, o, '2026-12-12')).hours, 8);
  assert.equal(S.plan(cfg, o, '2026-12-08').type, 'off');
  o = S.overrides(recs.concat([S.editRec('2026-12-08', { type: 'rot' }, 3)]));
  assert.equal(S.plan(cfg, o, '2026-12-08').type, 'day');
  assert.equal(S.plan(cfg, o, '2026-12-08').src, 'rot');
});

test('scheduled and worked hours split regular and OT', () => {
  const o = S.overrides([S.editRec('2026-12-12', { type: 'otday', start: '07:00', end: '19:00' }, 1)]);
  const at = (k, h) => S.parse(k).getTime() + h * 3600000;
  const shifts = [
    { startedAt: at('2026-12-07', 7), endedAt: at('2026-12-07', 19) },
    { startedAt: at('2026-12-08', 6.75), endedAt: at('2026-12-08', 19.25) },
    { startedAt: at('2026-12-12', 7), endedAt: at('2026-12-12', 17) },
    { startedAt: at('2026-12-13', 7), endedAt: at('2026-12-13', 11) }
  ];
  const s = S.summary(cfg, o, shifts, S.weekStart('2026-12-09'), 7);
  assert.equal(s.total.sched, 48);
  assert.equal(s.total.schedOT, 12);
  assert.equal(s.total.worked, 24.5);
  assert.equal(s.total.workedOT, 14);
});

test('next shift: on shift now, then the next one', () => {
  const now = S.parse('2026-12-17').getTime() + 20 * 3600000;
  const n = S.next(cfg, {}, now);
  assert.ok(n.now);
  assert.equal(n.plan.date, '2026-12-17');
  const later = S.next(cfg, {}, S.parse('2026-12-21').getTime() + 8 * 3600000);
  assert.equal(later.plan.date, '2026-12-25');
  assert.equal(later.plan.type, 'day');
});

test('bad config is rejected', () => {
  assert.equal(S.norm({ anchor: 'x' }), null);
  assert.equal(S.norm({ anchor: '2026-12-07', anchorDay: 40 }).anchorDay, 0);
});

test('schedule edits survive normLog for backups', () => {
  const X = require('../src/js/migrate.js');
  const r = X.normLog(S.editRec('2026-12-12', { type: 'otnight', start: '19:00', end: '07:00', note: 'cover' }, 5));
  assert.equal(r.kind, 'sched'); assert.equal(r.type, 'otnight'); assert.equal(r.date, '2026-12-12'); assert.equal(r.note, 'cover');
  assert.equal(X.normLog({ id: 'x', kind: 'sched', date: 'bad' }), null);
});

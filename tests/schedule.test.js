const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/js/schedule.js');

const PATTERN = 'DDDOOOOOOONNNO';
const cfg = S.norm({ pattern: PATTERN, anchor: '2026-12-07', anchorDay: 0, dayStart: '07:00', nightStart: '19:00', hours: 12 });

test('rotation follows the saved pattern from Week 1 Monday and repeats', () => {
  const t = []; for (let i = 0; i < 14; i++) t.push(S.plan(cfg, {}, S.add('2026-12-07', i)).type[0].toUpperCase());
  assert.equal(t.join(''), PATTERN);
  assert.equal(S.plan(cfg, {}, S.add('2026-12-07', 14)).type, 'day');
  assert.equal(S.plan(cfg, {}, '2026-12-17').start, '19:00');
  assert.equal(S.plan(cfg, {}, '2026-12-17').end, '07:00');
});

test('starting on another rotation day shifts the pattern', () => {
  const c = S.norm({ pattern: PATTERN, anchor: '2026-12-18', anchorDay: 11 });
  assert.equal(S.rotLabel(11, PATTERN), 'Week 2 Fri · Night');
  assert.equal(S.plan(c, {}, '2026-12-18').type, 'night');
  assert.equal(S.plan(c, {}, '2026-12-20').type, 'off');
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
  assert.equal(s.total.sched, 36);
  assert.equal(s.total.schedOT, 12);
  assert.equal(s.total.worked, 24.5);
  assert.equal(s.total.workedOT, 14);
});

test('next shift: on shift now, then the next one', () => {
  const now = S.parse('2026-12-17').getTime() + 20 * 3600000;
  const n = S.next(cfg, {}, now);
  assert.ok(n.now);
  assert.equal(n.plan.date, '2026-12-17');
  const later = S.next(cfg, {}, S.parse('2026-12-23').getTime() + 20 * 3600000);
  assert.equal(later.plan.date, '2026-12-31');
  assert.equal(later.plan.type, 'night');
});

test('bad config is rejected', () => {
  assert.equal(S.norm({ anchor: 'x' }), null);
  assert.equal(S.norm({ pattern: PATTERN, anchor: '2026-12-07', anchorDay: 40 }).anchorDay, 0);
});

test('schedule edits survive normLog for backups', () => {
  const X = require('../src/js/migrate.js');
  const r = X.normLog(S.editRec('2026-12-12', { type: 'otnight', start: '19:00', end: '07:00', note: 'cover' }, 5));
  assert.equal(r.kind, 'sched'); assert.equal(r.type, 'otnight'); assert.equal(r.date, '2026-12-12'); assert.equal(r.note, 'cover');
  assert.equal(X.normLog({ id: 'x', kind: 'sched', date: 'bad' }), null);
});

test('the app ships no rotation: settings saved before v0.34 wait for a pattern and keep the rest', () => {
  assert.equal(S.PATTERN, undefined);
  const old = { anchor: '2026-12-07', anchorDay: 20, dayStart: '05:30', nightStart: '17:30', hours: 12 };
  assert.equal(S.norm(old), null);
  assert.deepEqual(S.partial(old), old);
  assert.equal(S.norm(Object.assign({}, old, { pattern: 'DDDOOOO' })).anchorDay, 0);
});

test('patterns must be whole weeks with at least one shift', () => {
  ['', 'DDD', 'OOOOOOO', 'DDDXOOO', null, 'D'.repeat(63)].forEach(p => assert.equal(S.validPattern(p), false, String(p)));
  assert.ok(S.validPattern('NNNOOOO')); assert.ok(S.validPattern('D'.repeat(56)));
});

test('import fills a missing rotation and never replaces a saved one', () => {
  const old = { anchor: '2026-12-07', anchorDay: 3, dayStart: '05:30', nightStart: '17:30', hours: 12 };
  const full = Object.assign({ pattern: 'NNNOOOO' }, old, { anchorDay: 1 });
  assert.equal(S.adopt(cfg, full), null);
  assert.deepEqual(S.adopt(old, { pattern: PATTERN }), Object.assign({ pattern: PATTERN }, old));
  assert.deepEqual(S.adopt(old, full), full);
  assert.deepEqual(S.adopt(undefined, old), old);
  assert.equal(S.adopt(old, old), null);
  assert.equal(S.adopt(undefined, { pattern: PATTERN }), null);
  assert.equal(S.adopt(old, null), null);
});

test('setup shows real dates from this Monday and saves them as marked, whatever today is', () => {
  for (const today of ['2026-12-28', '2026-12-31', '2027-01-03']) {
    const d = S.draft(null, today, null);
    assert.equal(d.from, '2026-12-28');
    assert.equal(d.len, 28);
    d.len = 14;
    [0, 1, 2].forEach(i => { d.days[i] = 'D'; });
    [10, 11, 12].forEach(i => { d.days[i] = 'N'; });
    const c = S.commit(null, d);
    assert.equal(S.plan(c, {}, '2026-12-28').type, 'day');
    assert.equal(S.plan(c, {}, '2026-12-31').type, 'off');
    assert.equal(S.plan(c, {}, '2027-01-07').type, 'night');
    assert.equal(S.plan(c, {}, '2027-01-11').type, 'day');
    assert.deepEqual(S.after(d, 2), [{ date: '2027-01-11', type: 'day' }, { date: '2027-01-12', type: 'day' }]);
  }
});

test('opening and saving an existing rotation changes no date, whichever day it was anchored on', () => {
  for (const anchor of ['2026-12-07', '2026-12-10', '2027-03-02']) for (const anchorDay of [0, 5, 13]) {
    const c = S.norm({ pattern: PATTERN, anchor, anchorDay, dayStart: '05:30', nightStart: '17:30', hours: 10 });
    const d = S.draft(c, '2026-12-31', null);
    assert.deepEqual(S.commit(c, d), c);
    d.days[3] = 'N';
    const e = S.commit(c, d);
    assert.equal(S.plan(e, {}, '2026-12-31').type, 'night');
    assert.equal(S.periodStart(e, '2026-12-31'), S.periodStart(c, '2026-12-31'));
  }
});

test('changing the number of weeks restarts the rotation at this Monday; no shifts is refused', () => {
  const d = S.draft(cfg, '2026-12-31', null);
  d.len = 7;
  const c = S.commit(cfg, d);
  assert.equal(c.anchor, '2026-12-28');
  assert.equal(c.anchorDay, 0);
  assert.equal(c.pattern.length, 7);
  assert.equal(S.commit(null, S.draft(null, '2026-12-31', null)), null);
  assert.deepEqual(S.after(S.draft(null, '2026-12-31', null), 3), []);
  assert.equal(S.draft(null, '2026-12-31', { dayStart: '05:30', nightStart: '17:30', hours: 12 }).dayStart, '05:30');
});

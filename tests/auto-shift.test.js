const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/js/schedule.js');

const PATTERN = 'DDDOOOOOOONNNO';
const cfg = S.norm({ pattern: PATTERN, anchor: '2026-12-07', anchorDay: 0, dayStart: '07:00', nightStart: '19:00', hours: 12 });
const at = (k, h) => S.parse(k).getTime() + h * 3600000;
const H = 3600000;

test('window: day shift from an hour before start to its end', () => {
  assert.equal(S.windowAt(cfg, {}, at('2026-12-07', 5.9), H), null);
  const w = S.windowAt(cfg, {}, at('2026-12-07', 6.25), H);
  assert.equal(w.date, '2026-12-07'); assert.equal(w.type, 'day');
  assert.equal(w.start, at('2026-12-07', 7)); assert.equal(w.end, at('2026-12-07', 19));
  assert.equal(S.windowAt(cfg, {}, at('2026-12-07', 19), 0), null);
  assert.equal(S.windowAt(cfg, {}, at('2026-12-12', 9), H), null);
});

test('window: night shift crosses midnight', () => {
  const w = S.windowAt(cfg, {}, at('2026-12-18', 3), H);
  assert.equal(w.date, '2026-12-17'); assert.equal(w.end, at('2026-12-18', 7));
});

test('window: overlap at changeover picks the shift that starts next', () => {
  const o = S.overrides([S.editRec('2026-12-18', { type: 'otday', start: '07:00', end: '19:00' }, 1)]);
  assert.equal(S.windowAt(cfg, o, at('2026-12-18', 6.5), H).date, '2026-12-18');
  assert.equal(S.windowAt(cfg, o, at('2026-12-18', 6.5), 0).date, '2026-12-17');
});

test('window: edited days and off days follow the edits', () => {
  const o = S.overrides([S.editRec('2026-12-08', { type: 'off' }, 1), S.editRec('2026-12-13', { type: 'otday', start: '06:00', end: '14:00' }, 2)]);
  assert.equal(S.windowAt(cfg, o, at('2026-12-08', 9), H), null);
  assert.equal(S.windowAt(cfg, o, at('2026-12-13', 5.5), H).type, 'otday');
});

test('auto start: inside the window with no shift running', () => {
  const r = S.auto({ cfg, ovr: {}, now: at('2026-12-07', 6.75), running: false, shifts: [] });
  assert.equal(r.act, 'start'); assert.equal(r.win.key, '2026-12-07@07:00'); assert.equal(r.seen, false);
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 6.75), running: false, shifts: [], seen: '2026-12-07@07:00' }).seen, true);
});

test('auto start: not on off days, not in the last hour, not when switched off', () => {
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-12', 7), running: false }), null);
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 18.5), running: false }), null);
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 8), running: false, off: true }), null);
  assert.equal(S.auto({ cfg: null, ovr: {}, now: at('2026-12-07', 8), running: false }), null);
});

test('auto start: skipped when a shift was already saved in this window', () => {
  const shifts = [{ startedAt: at('2026-12-07', 6.9), endedAt: at('2026-12-07', 9) }];
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 10), running: false, shifts }), null);
  const arch = [{ startedAt: at('2026-12-07', 6.9), endedAt: at('2026-12-07', 9), archivedAt: 1 }];
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 10), running: false, shifts: arch }).act, 'start');
  const yday = [{ startedAt: at('2026-12-06', 7), endedAt: at('2026-12-06', 19) }];
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-07', 7), running: false, shifts: yday }).act, 'start');
});

test('auto end: after the scheduled end of the window the shift started in', () => {
  const o = { cfg, ovr: {}, running: true, shiftStart: at('2026-12-07', 6.8) };
  assert.equal(S.auto(Object.assign({ now: at('2026-12-07', 18.9) }, o)), null);
  const r = S.auto(Object.assign({ now: at('2026-12-07', 19) }, o));
  assert.equal(r.act, 'end'); assert.equal(r.win.end, at('2026-12-07', 19));
  assert.equal(S.auto(Object.assign({ now: at('2026-12-07', 19.2), snooze: at('2026-12-07', 19.5) }, o)), null);
  assert.equal(S.auto(Object.assign({ now: at('2026-12-08', 9) }, o)).act, 'end');
});

test('auto end: night shift ends the next morning', () => {
  const o = { cfg, ovr: {}, running: true, shiftStart: at('2026-12-17', 19.1) };
  assert.equal(S.auto(Object.assign({ now: at('2026-12-18', 6) }, o)), null);
  assert.equal(S.auto(Object.assign({ now: at('2026-12-18', 7.1) }, o)).act, 'end');
});

test('auto end: never for a shift started off the schedule', () => {
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-13', 20), running: true, shiftStart: at('2026-12-13', 8) }), null);
  assert.equal(S.auto({ cfg, ovr: {}, now: at('2026-12-13', 20), running: true, shiftStart: null }), null);
});

test('alert time is minutes before shift start', () => {
  assert.equal(S.alertTime('07:00', 15), '06:45');
  assert.equal(S.alertTime('00:10', 15), '23:55');
  assert.equal(S.alertTime('bad', 15), null);
});

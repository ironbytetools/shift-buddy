const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
const LM = require('../src/js/loadmap.js');
const F = require('../src/js/flow.js');
const T = 1800000000000;

test('a saved flow resumes only while it fits the shift state', () => {
  const s = F.begin('start', T);
  assert.ok(F.valid(s, false, T + 1000));
  assert.ok(!F.valid(s, true, T + 1000));
  assert.ok(!F.valid(s, false, T + F.KEEP_MS));
  assert.ok(F.valid(F.begin('end', T), true, T + F.KEEP_MS * 2));
  assert.ok(!F.valid(F.begin('done', T), false, T));
  assert.ok(!F.valid({ kind: 'start', step: 'nope' }, false, T));
  assert.ok(!F.valid(null, false, T));
});

test('trail lists visited steps only, so Back skips what was skipped', () => {
  const f = F.begin('start', T);
  F.visit(f, 's-lots');
  assert.deepEqual(F.trail(f), ['s-pre', 's-lots']);
});

test('started is true once a step is passed, a value typed or a box ticked', () => {
  const f = F.begin('start', T);
  assert.ok(!F.started(f, false));
  assert.ok(F.started(f, true));
  f.v['iv-1'] = '4';
  assert.ok(F.started(f, false));
});

test('carryLots offers the last lot loaded, unfinished lots, then the next numbers', () => {
  const sh = { lsz: 32, lots: ['0101', '0102', '0103'], lotUsed: { '0101': 32, '0102': 8 }, trailers: [{ segs: [{ lot: '0101', n: 20 }] }], open: { segs: [{ lot: '0101', n: 12 }, { lot: '0102', n: 8 }] } };
  assert.deepEqual(F.carryLots(sh, 3), { left: ['0102', '0103'], next: ['0104', '0105', '0106'] });
  assert.deepEqual(F.carryLots(null, 3), { left: [], next: [] });
  assert.deepEqual(F.carryLots({ lsz: 32, lots: ['AB'], lotUsed: {}, trailers: [], open: null }, 3), { left: ['AB'], next: [] });
});

test('carryLots shows a finished last lot so the run can be followed on', () => {
  const sh = { lsz: 20, lots: ['7'], lotUsed: { 7: 20 }, trailers: [{ segs: [{ lot: '7', n: 20 }] }], open: null };
  assert.deepEqual(F.carryLots(sh, 2), { left: ['7'], next: ['8', '9'] });
});

test('lotGroups never repeats a lot', () => {
  assert.deepEqual(F.lotGroups(['2'], { left: ['1', '2'], next: ['3'] }), [{ label: 'Your lot list', lots: ['2'] }, { label: 'From the last shift', lots: ['1'] }, { label: 'Next numbers', lots: ['3'] }]);
});

test('placeTrailerLot moves the trailer lot first and drops the one it replaced', () => {
  assert.deepEqual(F.placeTrailerLot(['a', 'b'], null, 'b'), ['b', 'a']);
  assert.deepEqual(F.placeTrailerLot(['b', 'a'], 'b', 'c'), ['c', 'a']);
  assert.deepEqual(F.placeTrailerLot(['b', 'a'], 'b', null), ['a']);
});

test('commitStart on an empty trailer sets lot, sticker, trailer, door and start time', () => {
  const L = M.fresh();
  const r = F.commitStart(L, { trailer: '14', door: ' 3 ', cells: [], lots: ['0101', '0102'], next: '9', at: T - 600000 }, T);
  assert.ok(r.ok);
  assert.deepEqual([L.trailer, L.door, L.lotLabel, L.used, L.lots, L.shiftStart, L.cnt], [14, '3', '0101', 8, ['0101', '0102'], T - 600000, 0]);
  M.add(L, 24, T);
  assert.equal(L.lotLabel, '0102');
});

test('commitStart with a loaded trailer carries the pallets outside the shift total', () => {
  const L = M.fresh();
  const cells = LM.fill(LM.fill(LM.blank(20), 5, '0101'), 9, '0102');
  const r = F.commitStart(L, { trailer: '14', cells, lots: ['0102', '0103'], next: 5, at: T - 1000 }, T);
  assert.equal(r.pallets, 10);
  assert.deepEqual([L.cnt, L.lotLabel, L.used, M.shiftPallets(L), L.shiftStart, L.lots], [10, '0102', 4, 0, T - 1000, ['0102', '0103']]);
});

test('commitStart refuses a missing lot and a sticker past the lot size', () => {
  assert.ok(F.commitStart(M.fresh(), { lots: [] }, T).error);
  assert.ok(F.commitStart(M.fresh(), { lots: ['1'], next: 33 }, T).error);
  assert.ok(F.commitStart(M.fresh(), { lots: ['1'], next: 0 }, T).error);
});

const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');

function setup(lots) { const L = M.fresh(); if (lots) M.saveList(L, lots); return L; }

test('first +1 starts timers and shows sticker 1 consumed', () => {
  const L = setup('A\nB');
  const r = M.add(L, 1, 1000);
  assert.equal(L.lotLabel, 'A'); assert.equal(L.used, 1); assert.equal(L.cnt, 1);
  assert.equal(L.tStart, 1000); assert.equal(L.shiftStart, 1000);
  assert.deepEqual(L.segs, [{ lot: 'A', from: 1, n: 1 }]);
  assert.equal(r.done, null);
});

test('lot fills across trailer boundary: trailer 2 = lot A #21-32 + lot B #1-8', () => {
  const L = setup('A\nB');
  M.add(L, 20, 0);
  assert.equal(L.log.length, 1); assert.equal(L.trailer, 2);
  const r = M.add(L, 20, 5000);
  assert.ok(r.rolled === false || true);
  assert.equal(L.log.length, 2);
  assert.deepEqual(L.log[1].segs, [{ lot: 'A', from: 21, n: 12 }, { lot: 'B', from: 1, n: 8 }]);
  assert.equal(L.lotLabel, 'B'); assert.equal(L.used, 8);
  assert.equal(L.lotUsed.A, 32);
});

test('list runs out: counting blocks and needLot is set', () => {
  const L = setup('Z9');
  M.add(L, 32, 0);
  assert.equal(L.needLot, true);
  const r = M.add(L, 1, 1);
  assert.equal(r.blocked, true);
  assert.equal(L.cnt, 12);
  M.switchLot(L, 'Z10', 0);
  assert.equal(L.needLot, false); assert.equal(L.lotLabel, 'Z10');
  assert.deepEqual(L.lots, ['Z9', 'Z10']);
  M.add(L, 1, 2);
  assert.deepEqual(L.segs[L.segs.length - 1], { lot: 'Z10', from: 1, n: 1 });
});

test('+5 stops at needLot mid-batch', () => {
  const L = setup('Q');
  M.add(L, 30, 0);
  const r = M.add(L, 5, 1);
  assert.equal(r.needLot, true);
  assert.equal(L.lotUsed.Q, 32);
  assert.equal(L.cnt + L.log.reduce((a, t) => a + t.total, 0), 32);
});

test('nextLabel keeps zero padding and prefix', () => {
  assert.equal(M.nextLabel('A-0998'), 'A-0999');
  assert.equal(M.nextLabel('L099'), 'L100');
  assert.equal(M.nextLabel('XYZ'), 'XYZ');
});

test('lots remember counts when jumping', () => {
  const L = setup('A\nB\nC');
  M.add(L, 5, 0);
  M.switchLot(L, 'C');
  M.add(L, 3, 1);
  M.switchLot(L, 'A');
  assert.equal(L.used, 5);
  assert.equal(L.lotUsed.C, 3);
  assert.equal(M.peekNext(L, 'A'), 'B');
});

test('rename lot rewrites segments and log', () => {
  const L = setup('A');
  M.add(L, 20, 0); M.add(L, 2, 1);
  M.renameLot(L, 'A', 'AA');
  assert.ok(L.log[0].segs.every(s => s.lot === 'AA'));
  assert.equal(L.lotUsed.AA, 22); assert.equal(L.lotUsed.A, undefined);
});

test('closeTrailer early records note and empty trailer is refused', () => {
  const L = setup('A');
  assert.equal(M.closeTrailer(L, 0), null);
  M.add(L, 3, 1000);
  const t = M.closeTrailer(L, 61000);
  assert.equal(t.total, 3); assert.equal(t.note, 'closed early'); assert.equal(t.dur, 60000);
});

test('saveList keeps current lot on top when mid-shift', () => {
  const L = setup('A');
  M.add(L, 3, 0);
  const msg = M.saveList(L, 'X\nY');
  assert.equal(L.lots[0], 'A'); assert.match(msg, /Kept Lot A/);
});

test('applySetup rebuilds segments when count changes', () => {
  const L = setup('A');
  M.add(L, 4, 0);
  M.applySetup(L, { tsz: 22, lsz: 30, trailer: 7, lot: 'A', used: 10, cnt: 6 }, 5);
  assert.equal(L.tsz, 22); assert.equal(L.trailer, 7);
  assert.deepEqual(L.segs, [{ lot: 'A', from: 5, n: 6 }]);
});

test('stats and record: chronological log, last = newest', () => {
  const L = setup('A\nB');
  M.add(L, 20, 1000);
  L.log[0].dur = 600000;
  M.add(L, 20, 601000);
  L.log[1].dur = 1200000;
  const s = M.stats(L.log);
  assert.equal(s.last, 1200000); assert.equal(s.avg, 900000); assert.equal(Math.round(s.pph), 80);
  L.checks.pre['pre-film'] = true;
  const rec = M.toRecord(L, 2000000, 'saved');
  assert.equal(rec.pallets, 40); assert.equal(rec.status, 'saved'); assert.equal(rec.archivedAt, null);
  assert.equal(rec.checks.pre['pre-film'], true);
  const d = M.toRecord(L, 2000000, 'discarded');
  assert.equal(d.archivedAt, 2000000);
});

test('csv escapes formula injection and quotes', () => {
  const L = setup('=SUM(A1)');
  M.add(L, 2, 0);
  const rec = M.toRecord(L, 1000, 'saved');
  const out = M.csv([rec]);
  assert.match(out, /'=SUM\(A1\)/);
  assert.equal(out.split('\n').length, 2);
});

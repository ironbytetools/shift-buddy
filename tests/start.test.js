const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const MAT = require('../src/js/materials.js');
global.WSHMaterials = MAT;
const X = require('../src/js/migrate.js');
const TR = require('../src/js/trends.js');

test('start with a partly loaded trailer carries its pallets without counting them', () => {
  const L = M.fresh();
  const r = M.startLoaded(L, { trailer: 14, segs: [{ lot: '0301', n: 6, from: 27 }, { lot: '0302', n: 4, from: '' }], next: 5 }, 1000);
  assert.ok(r.ok);
  assert.deepEqual([L.trailer, L.cnt, L.carried, L.lotLabel, L.used], [14, 10, 10, '0302', 4]);
  assert.equal(L.shiftStart, 1000);
  assert.equal(M.shiftPallets(L), 0);
  M.add(L, 3, 2000);
  assert.equal(M.shiftPallets(L), 3);
  M.add(L, 7, 3000);
  assert.equal(L.log[0].total, 20); assert.equal(L.log[0].carried, 10);
  assert.equal(M.stats(L.log).tot, 10);
  assert.equal(M.shiftPallets(L), 10);
  M.add(L, 1, 4000);
  assert.equal(L.carried, 0); assert.equal(M.shiftPallets(L), 11);
  const rec = M.toRecord(L, 5000, 'saved');
  assert.equal(rec.pallets, 11);
  const sh = X.normShift(JSON.parse(JSON.stringify(rec)));
  assert.equal(sh.trailers[0].carried, 10);
  const sum = TR.summary([sh], 'all', 6000);
  assert.equal(sum.rows[0].fullCount, 0, 'a carried trailer is not a full-trailer time');
});

test('start with loaded trailer validates', () => {
  const L = M.fresh();
  assert.ok(M.startLoaded(L, { segs: [] }, 1).error);
  assert.ok(M.startLoaded(L, { segs: [{ lot: '', n: 3 }] }, 1).error);
  assert.ok(M.startLoaded(L, { segs: [{ lot: '1', n: 20 }] }, 1).error);
  assert.ok(M.startLoaded(L, { segs: [{ lot: '1', n: 2 }], next: 40 }, 1).error);
  assert.ok(M.isEmpty(L), 'nothing changed after errors');
  const r = M.startLoaded(L, { segs: [{ lot: '9', n: 2, from: 3 }] }, 1);
  assert.equal(L.used, 4, 'next sticker defaults to after the last row');
  assert.equal(L.lots[0], '9');
  assert.ok(r.ok);
});

test('order suggestions compare counts to minimums', () => {
  const s = MAT.suggest([
    { name: 'Wrap', unit: 'rolls', min: 6, warehouse: 2, machine: 1 },
    { name: 'Film', unit: 'rolls', min: 2, warehouse: 4, machine: null },
    { name: 'Sheets', unit: '', min: null, warehouse: 10, machine: null },
    { name: 'Pallets', unit: '', min: 40, warehouse: null, machine: null }
  ]);
  assert.deepEqual(s.order.map(o => [o.name, o.have, o.short]), [['Wrap', 3, 3]]);
  assert.deepEqual(s.ok.map(o => o.name), ['Film', 'Sheets']);
  assert.deepEqual(s.skipped.map(o => o.name), ['Pallets']);
  assert.match(MAT.orderText(s, 'Thu'), /Wrap: need 3 rolls \(have 3, minimum 6\)/);
});

test('inventories ride in backups and schema 3 backups migrate', () => {
  const inc3 = X.readIncoming({ format: X.FORMAT, schemaVersion: 3, shifts: [], notes: [], materials: [] });
  assert.deepEqual(inc3.inventories, []);
  const rec = { id: 'i1', at: 5, kind: 'start', counts: [{ materialId: 'm1', name: 'Wrap', unit: 'rolls', min: 6, place: 'both', warehouse: 2, machine: '' }], updatedAt: 5 };
  const bk = JSON.parse(JSON.stringify(X.buildBackup({}, null, [], [], 9, '0.12', [], [rec])));
  const inc = X.readIncoming(bk);
  assert.equal(inc.inventories[0].counts[0].machine, null);
  assert.equal(X.planMerge([inc.inventories[0]], inc.inventories, 10).add.length, 0);
  assert.equal(X.planMerge([], inc.inventories, 10).add.length, 1);
});

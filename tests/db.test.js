const test = require('node:test');
const assert = require('node:assert');
require('fake-indexeddb/auto');
const M = require('../src/js/model.js');
global.WSHModel = M;
const X = require('../src/js/migrate.js');
const DB = require('../src/js/db.js');

let n = 0;
const open = () => DB.open(indexedDB, 'test-' + (n++));

test('closeShift is atomic and add refuses to overwrite an existing id', async () => {
  const db = await open();
  const L = M.fresh(); M.saveList(L, 'A'); M.add(L, 25, 0);
  const rec = M.toRecord(L, 100, 'saved');
  await db.closeShift(rec, M.fresh(L), 100);
  assert.equal((await db.all('shifts')).length, 1);
  assert.equal((await db.getLive()).cnt, 0);
  const L2 = M.fresh(); M.add(L2, 3, 0);
  await assert.rejects(db.closeShift(rec, L2, 200));
  assert.equal((await db.getLive()).cnt, 0, 'failed close leaves live untouched');
  assert.equal((await db.all('shifts'))[0].pallets, 25);
});

test('archive and restore keep the record', async () => {
  const db = await open();
  const L = M.fresh(); M.add(L, 2, 0);
  const rec = M.toRecord(L, 1, 'saved');
  await db.closeShift(rec, M.fresh(), 1);
  await db.updateShift(rec.id, { archivedAt: 5 });
  assert.equal((await db.get('shifts', rec.id)).archivedAt, 5);
  await db.updateShift(rec.id, { archivedAt: null });
  const r = await db.get('shifts', rec.id);
  assert.equal(r.archivedAt, null); assert.equal(r.pallets, 2);
  await assert.rejects(db.updateShift('missing', { archivedAt: 1 }));
});

test('import applies a merge plan and adopts live only when given', async () => {
  const db = await open();
  const fx = require('./fixtures/prototype-localstorage.json');
  const inc = X.readIncoming(fx);
  const plan = X.planMerge(await db.all('shifts'), inc.shifts, 9);
  await db.applyImport({ shifts: plan.add, notes: [] }, inc.live, 9, { id: 'import-9', kind: 'import-log' });
  assert.equal((await db.all('shifts')).length, 1);
  assert.equal((await db.getLive()).lotLabel, 'C-7');
  assert.equal((await db.all('snapshots')).length, 1);
  const plan2 = X.planMerge(await db.all('shifts'), inc.shifts, 10);
  assert.equal(plan2.add.length, 0);
  const all = await db.exportAll();
  const b = X.buildBackup(all.meta, all.live, all.shifts, all.notes, 11, '0.1');
  const db2 = await open();
  const back = X.readIncoming(JSON.parse(JSON.stringify(b)));
  await db2.applyImport({ shifts: X.planMerge([], back.shifts, 12).add, notes: [] }, back.live, 12, null);
  assert.equal((await db2.all('shifts')).length, 1);
  assert.equal((await db2.getLive()).cnt, 12);
});

test('schema stores exist at IDB version 4', async () => {
  const db = await open();
  assert.deepEqual([...db.idb.objectStoreNames].sort(), ['inventories', 'live', 'logs', 'materials', 'meta', 'notes', 'shifts', 'snapshots']);
  assert.equal(db.idb.version, 4);
});

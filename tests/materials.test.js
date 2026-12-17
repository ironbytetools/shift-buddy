const test = require('node:test');
const assert = require('node:assert');
const M = require('../src/js/model.js');
global.WSHModel = M;
const MAT = require('../src/js/materials.js');
global.WSHMaterials = MAT;
const X = require('../src/js/migrate.js');
const DB = require('../src/js/db.js');
require('fake-indexeddb/auto');

test('create checks name, cleans fields and refuses duplicates', () => {
  const a = MAT.create({ name: ' Stretch wrap ', unit: 'rolls', min: '4', place: 'machine' }, [], 10).material;
  assert.deepEqual([a.name, a.unit, a.min, a.place, a.order], ['Stretch wrap', 'rolls', 4, 'machine', 1]);
  assert.ok(MAT.create({ name: '' }, [], 1).error);
  assert.ok(MAT.create({ name: 'stretch WRAP' }, [a], 1).error);
  const b = MAT.create({ name: 'Film', min: '', place: 'nowhere' }, [a], 11).material;
  assert.equal(b.min, null); assert.equal(b.place, 'warehouse'); assert.equal(b.order, 2);
});

test('edit keeps history, archive and restore never drop the record', () => {
  const a = MAT.create({ name: 'Top sheets', unit: 'sheets', min: 100 }, [], 10).material;
  const e = MAT.edit(a, { name: 'Top sheets', unit: 'sheets', min: 150, place: 'both' }, [a], 20).material;
  assert.equal(e.min, 150); assert.equal(e.edits[0].before.min, 100); assert.deepEqual(e.revs, [20]);
  assert.ok(MAT.edit(e, { name: 'Top sheets', unit: 'sheets', min: 150, place: 'both' }, [e], 21).same);
  const z = MAT.setArchived(e, true, 30);
  assert.equal(z.archivedAt, 30);
  assert.equal(MAT.sorted([z], false).length, 0); assert.equal(MAT.sorted([z], true).length, 1);
  const r = MAT.setArchived(z, false, 40);
  assert.equal(r.archivedAt, null); assert.deepEqual(r.edits.map(x => x.kind), ['edit', 'archived', 'restored']);
});

test('materials ride in backups; schema 2 backups migrate; older copies merge as nothing new', () => {
  const a = MAT.create({ name: 'Pallets', unit: 'pallets', min: 40 }, [], 10).material;
  const b2 = { format: X.FORMAT, schemaVersion: 2, live: null, shifts: [], notes: [] };
  const inc2 = X.readIncoming(b2);
  assert.equal(inc2.schemaVersion, X.SCHEMA); assert.deepEqual(inc2.materials, []);
  const edited = MAT.edit(a, { name: 'Pallets', unit: 'pallets', min: 60 }, [a], 20).material;
  const bk = JSON.parse(JSON.stringify(X.buildBackup({}, null, [], [], 30, '0.10', [a])));
  assert.equal(bk.schemaVersion, X.SCHEMA);
  const inc = X.readIncoming(bk);
  assert.equal(inc.materials[0].name, 'Pallets');
  let plan = X.planMerge([edited], inc.materials, 40, ['order']);
  assert.equal(plan.add.length, 0, 'older copy of an edited material adds nothing');
  plan = X.planMerge([], inc.materials, 40, ['order']);
  assert.equal(plan.add.length, 1);
  assert.throws(() => X.readIncoming({ format: X.FORMAT, schemaVersion: X.SCHEMA + 1 }), /newer version/);
});

test('IndexedDB upgrade from version 1 adds the materials store and keeps shifts', async () => {
  const name = 'upgrade-' + Date.now();
  await new Promise((res, rej) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { const d = r.result; ['meta', 'live', 'notes', 'snapshots'].forEach(s => d.createObjectStore(s, { keyPath: s === 'meta' || s === 'live' ? 'key' : 'id' })); d.createObjectStore('shifts', { keyPath: 'id' }); };
    r.onsuccess = () => { const tx = r.result.transaction('shifts', 'readwrite'); tx.objectStore('shifts').put({ id: 's1', trailers: [] }); tx.oncomplete = () => { r.result.close(); res(); }; };
    r.onerror = () => rej(r.error);
  });
  const db = await DB.open(indexedDB, name);
  assert.equal((await db.all('shifts')).length, 1);
  const m = MAT.create({ name: 'Film' }, [], 1).material;
  await db.put('materials', m);
  assert.equal((await db.all('materials'))[0].name, 'Film');
  const all = await db.exportAll();
  assert.equal(all.materials.length, 1);
});

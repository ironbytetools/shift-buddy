const test = require('node:test');
const assert = require('node:assert');
const D = require('../src/js/dock.js');
const M = require('../src/js/model.js');
const S = require('../src/js/snapshot.js');
const X = require('../src/js/migrate.js');

test('a layout survives a save and open round trip unchanged', () => {
  const lay = D.sample();
  const r = D.check(JSON.parse(JSON.stringify(lay)));
  assert.ok(r.ok); assert.deepEqual(r.layout, lay);
});

test('bad, newer and unknown layouts are refused with a reason', () => {
  assert.match(D.check(null).error, /Not a Shift Buddy/);
  assert.match(D.check({ format: D.FORMAT, v: 2, items: [] }).error, /newer/);
  assert.match(D.check({ format: D.FORMAT, v: 1 }).error, /no items/);
  assert.match(D.check({ format: D.FORMAT, v: 1, items: [{ type: 'constructor' }] }).error, /does not know/);
});

test('items are kept on the grid and repeated ids are fixed', () => {
  const r = D.check({ format: D.FORMAT, v: 1, cols: 10, rows: 10, items: [{ id: 'a', type: 'door', label: 1, x: 99, y: -4, w: 2, h: 2 }, { id: 'a', type: 'door', label: 2, x: 0, y: 0, w: 50, h: 1 }] });
  assert.deepEqual([r.layout.items[0].x, r.layout.items[0].y], [8, 0]);
  assert.equal(r.layout.items[1].w, 10);
  assert.notEqual(r.layout.items[0].id, r.layout.items[1].id);
});

test('a row of doors numbers in either direction and grows the grid', () => {
  const lay = D.blank(); lay.cols = 10;
  D.addDoors(lay, { first: 20, count: 6, x: 0, y: 0, w: 2, h: 3, gap: 1, reverse: true });
  assert.deepEqual(D.doors(lay).map(d => d.label), ['25', '24', '23', '22', '21', '20']);
  assert.equal(lay.cols, 17);
  assert.equal(new Set(lay.items.map(i => i.id)).size, 6);
  assert.match(D.addDoors(lay, { first: 1, count: 60, w: 10 }).error, /limit/);
  assert.equal(lay.items.length, 6);
});

test('shrinking the grid never cuts off an item', () => {
  const lay = D.sample();
  D.resizeGrid(lay, 5, 5);
  assert.equal(lay.cols, 78); assert.equal(lay.rows, 24);
});

test('door numbers match labels typed in different ways, never by guess', () => {
  const lay = D.blank();
  ['Door 7', 'D08', 'A1', 'B1', '12'].forEach(l => D.add(lay, 'door', { label: l }));
  assert.equal(D.find(lay, '7').label, 'Door 7');
  assert.equal(D.find(lay, '07').label, 'Door 7');
  assert.equal(D.find(lay, '8').label, 'D08');
  assert.equal(D.find(lay, 'door 12').label, '12');
  assert.equal(D.find(lay, '1'), null);
  assert.equal(D.find(lay, 'b1').label, 'B1');
  assert.equal(D.find(lay, ''), null);
});

test('a door shows the trailer loading now over older ones, and unknown doors are flagged', () => {
  const s = { open: { n: 14, cnt: 6 }, nextTrailer: 14, door: '3', upDoor: '4', upTrailer: 15, trailers: [{ n: 11, door: '3', total: 20 }, { n: 12, door: '2', total: 20 }, { n: 13, door: '99', total: 20 }] };
  const st = D.states(D.sample(), s, null), at = l => st.by[D.find(D.sample(), l).id];
  assert.equal(at('3').k, 'load'); assert.equal(at('4').k, 'next'); assert.equal(at('2').k, 'done');
  assert.equal(st.list.find(t => t.n === 13).at, 'missing');
});

test('an older snapshot without doors still draws', () => {
  const st = D.states(D.sample(), { open: null, nextTrailer: 2, trailers: [{ n: 1, total: 20 }] }, null);
  assert.deepEqual(st.by, {}); assert.ok(st.list.every(t => t.at === 'none'));
});

test('the cycle runs main, dock, trends with their own times, and pause holds it', () => {
  const set = D.settings({ mode: 'cycle' });
  let c = { screen: 'main', since: 0 };
  c = D.step(c, set, 29999); assert.equal(c.screen, 'main');
  c = D.step(c, set, 30000); assert.equal(c.screen, 'dock');
  assert.equal(D.step(Object.assign({}, c, { paused: true }), set, 9e9).screen, 'dock');
  c = D.step(c, set, 45000); assert.equal(c.screen, 'trends');
  c = D.step(c, set, 60000); assert.equal(c.screen, 'main');
  assert.equal(D.step({ screen: 'dock', since: 0 }, D.settings({ mode: 'cycle', dock: false }), 1).screen, 'main');
});

test('with no saved choice the wallboard stays as it was', () => {
  assert.deepEqual(D.screens(D.settings(null)), ['main']);
  assert.equal(D.settings({ mode: 'x', mainSec: 1 }).mainSec, 30);
});

test('door follows the trailer when it finishes and the next door moves up', () => {
  const L = M.fresh(); L.lsz = 100; L.trailer = 5; L.door = '7'; L.nextTrailer = 9; L.nextDoor = '8';
  M.add(L, 20, 1000);
  assert.equal(L.log[0].door, '7'); assert.equal(L.trailer, 9); assert.equal(L.door, '8'); assert.equal(L.nextDoor, '');
  M.add(L, 20, 2000);
  assert.equal(L.log[1].door, '8'); assert.equal(L.door, '');
  const s = S.build(L, { now: 3000 });
  assert.deepEqual(s.shift.trailers.map(t => t.door), ['7', '8']);
  assert.match(M.csv([M.toRecord(L, 3000, 'saved')]).split('\n')[1], /,7,,$/);
});

test('editing a door keeps the old value in the edit history', () => {
  const t = { trailer: 1, segs: [{ lot: 'A', from: 1, n: 20 }], total: 20, note: '', door: '3' };
  const r = M.editTrailer(t, { door: ' 4 ' }, 50).trailer;
  assert.equal(r.door, '4'); assert.equal(r.edits[0].before.door, '3');
  assert.ok(M.editTrailer(t, { door: '3' }, 50).same);
});

test('a schema 5 backup migrates with nothing lost, and doors survive a schema 6 round trip', () => {
  const live = M.fresh(); delete live.door; delete live.nextDoor; live.lsz = 100; M.add(live, 25, 1000);
  const old = { format: X.FORMAT, schemaVersion: 5, live, shifts: [M.toRecord(live, 9000, 'saved')], logs: [], notes: [] };
  const inc = X.readIncoming(old);
  assert.equal(inc.live.door, ''); assert.equal(inc.live.cnt, 5); assert.equal(inc.shifts[0].pallets, 25);
  assert.equal('door' in inc.shifts[0].trailers[0], false);
  assert.equal(X.contentKey(inc.shifts[0]), X.contentKey(X.normShift(old.shifts[0])));
  const L = M.fresh(); L.door = '7'; M.add(L, 20, 1000);
  const back = X.readIncoming(X.buildBackup({}, L, [M.toRecord(L, 2000, 'saved')], [], 3000, '0.31'));
  assert.equal(back.live.log[0].door, '7'); assert.equal(back.shifts[0].trailers[0].door, '7');
});

test('an unfinished shift imported before doors existed keeps its id, so importing again adds no copy', () => {
  const L = X.normLive(M.fresh()), old = JSON.parse(JSON.stringify(L));
  delete old.door; delete old.nextDoor;
  assert.equal(X.liveRecord(L, 5, 'x').id, 'live-' + X.hash(X.canon(old)));
});

test('a trailer spot shows the same trailer as its door, and works without a door box', () => {
  const lay = D.blank();
  const d = D.add(lay, 'door', { label: '1' }), b = D.add(lay, 'bay'), solo = D.add(lay, 'bay');
  assert.deepEqual([b.label, solo.label], ['1', '2']);
  const st = D.states(lay, { open: { n: 4, cnt: 3 }, nextTrailer: 4, door: '1', upTrailer: 5, upDoor: '2', trailers: [] }, null);
  assert.equal(st.by[d.id].n, 4); assert.equal(st.by[b.id].n, 4); assert.equal(st.by[solo.id].n, 5);
  assert.ok(st.list.every(t => t.at === 'map'));
  assert.deepEqual(D.dupes(lay), []);
  D.add(lay, 'bay', { label: '1' }); assert.deepEqual(D.dupes(lay), ['1']);
});

test('a trailer spot keeps the side its back faces, and turning it swaps its shape', () => {
  const r = D.check({ format: D.FORMAT, v: 1, items: [{ type: 'bay', label: '1', w: 12, h: 3, back: 'left' }, { type: 'bay', label: '2', w: 3, h: 9, back: 'sideways' }, { type: 'door', label: '1', back: 'left' }] }).layout;
  assert.deepEqual(r.items.map(i => i.back), ['left', 'down', undefined]);
  const t = D.turn(r.items[0], 'up', r);
  assert.deepEqual([t.w, t.h, t.back], [3, 12, 'up']);
});

test('keep the screen on is on by default and the choice is kept', () => {
  assert.equal(D.settings(null).awake, true);
  assert.equal(D.settings({ mode: 'cycle' }).awake, true);
  assert.equal(D.settings({ awake: false }).awake, false);
});

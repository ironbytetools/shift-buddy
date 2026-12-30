const test = require('node:test');
const assert = require('node:assert');
const LP = require('../src/js/laptop.js');
const S = require('../src/js/snapshot.js');
const TOKEN = 'A'.repeat(32), CODE = 'SBL1~testmac.local~8789~' + TOKEN;
const tickle = () => new Promise(r => setImmediate(r));

function rig(over) {
  const mem = {}, reqs = [], timers = [];
  const r = { t: 1000000, seq: 0, key: 'sh-1', mem, reqs, timers };
  r.snap = (key, status) => ({ src: 'p1', app: '0.32', at: r.t, seq: ++r.seq, shift: { key: key == null ? r.key : key, status: status || 'live' } });
  r.sync = new LP.Sync(Object.assign({
    store: { getItem: k => k in mem ? mem[k] : null, setItem: (k, v) => { mem[k] = v; }, removeItem: k => { delete mem[k]; } },
    now: () => r.t, later: (f, ms) => { const h = { f, ms }; timers.push(h); return h; }, clear: h => { const i = timers.indexOf(h); if (i >= 0) timers.splice(i, 1); },
    snap: () => r.snap(),
    request: (url, body, limit) => { const q = { url, body: JSON.parse(body), limit, aborted: false }; q.done = new Promise((res, rej) => { q.ok = b => res({ status: 200, body: Object.assign({ ok: true }, b) }); q.status = (s, b) => res({ status: s, body: b || null }); q.fail = () => rej(new Error('net')); }); reqs.push(q); return { done: q.done, abort: () => { q.aborted = true; } }; }
  }, over));
  r.fire = () => { const h = timers.shift(); r.t += h.ms; h.f(); return h.ms; };
  return r;
}

test('only complete codes for a .local laptop are accepted', () => {
  assert.deepEqual(LP.parse(CODE), { v: 1, host: 'testmac.local', port: 8789, token: TOKEN });
  for (const bad of ['', 'SBL1~testmac.local~8789', CODE.replace('testmac.local', 'evil.com'), CODE.replace('testmac.local', 'evil.com/.local'), CODE.replace('8789', '0'), CODE.replace('8789', '99999'), CODE + 'x', CODE + '~x', 'SB1~o~a~b']) assert.equal(LP.parse(bad), null, bad);
});

test('nothing is sent until a laptop is set up', () => {
  const r = rig();
  r.sync.changed(); r.sync.wake(); r.sync.ended(r.snap());
  assert.equal(r.reqs.length + r.timers.length, 0);
  assert.equal(r.sync.state, 'off');
});

test('a scan syncs at once, counts are grouped, then a light beat follows', async () => {
  const r = rig();
  assert.equal(r.sync.use(CODE), true);
  assert.equal(r.reqs[0].url, 'https://testmac.local:8789/sync');
  assert.equal(r.reqs[0].body.snaps.length, 1);
  r.reqs[0].ok(); await tickle();
  assert.equal(r.sync.state, 'ok');
  r.sync.changed(); r.sync.changed(); r.sync.changed();
  assert.equal(r.timers.length, 1);
  assert.equal(r.fire(), 250);
  assert.equal(r.reqs[1].body.snaps.length, 1);
  r.reqs[1].ok(); await tickle();
  assert.equal(r.fire(), 10000);
  assert.equal(r.reqs[2].body.snaps.length, 0);
});

test('a count made while a request is out goes in the next one', async () => {
  const r = rig();
  r.sync.use(CODE); r.sync.changed();
  assert.equal(r.reqs.length, 1);
  r.reqs[0].ok(); await tickle();
  assert.equal(r.fire(), 250);
  assert.equal(r.reqs[1].body.snaps.length, 1);
});

test('out of range backs off to a minute, and unlocking retries at once', async () => {
  const r = rig(), waits = [];
  r.sync.use(CODE);
  for (let i = 0; i < 6; i++) { r.reqs[r.reqs.length - 1].fail(); await tickle(); assert.equal(r.sync.state, 'away'); waits.push(r.fire()); }
  assert.deepEqual(waits, [5000, 10000, 20000, 30000, 60000, 60000]);
  r.reqs[r.reqs.length - 1].fail(); await tickle();
  r.sync.changed();
  assert.ok(r.timers[0].ms <= 10000);
  r.sync.sleep();
  assert.equal(r.timers.length, 0);
  const n = r.reqs.length;
  r.sync.wake();
  assert.ok(r.reqs.length > n);
  assert.equal(r.reqs[r.reqs.length - 1].body.snaps.length, 1);
});

test('unlocking drops a request frozen by the lock screen and sends a fresh one', async () => {
  const r = rig();
  r.sync.use(CODE);
  r.sync.sleep();
  r.sync.wake();
  assert.equal(r.reqs[0].aborted, true);
  assert.equal(r.reqs.length, 2);
  r.reqs[0].fail(); await tickle();
  assert.notEqual(r.sync.state, 'away');
  r.reqs[1].ok(); await tickle();
  assert.equal(r.sync.state, 'ok');
});

test('a shift ended out of range waits on the phone and goes out later', async () => {
  const r = rig();
  r.sync.use(CODE); r.reqs[0].fail(); await tickle();
  r.sync.ended(r.snap('sh-1', 'ended')); r.key = 'sh-2';
  const again = rig({ store: { getItem: k => r.mem[k] || null, setItem: (k, v) => { r.mem[k] = v; }, removeItem: k => { delete r.mem[k]; } } });
  again.key = 'sh-2'; again.sync.wake();
  assert.deepEqual(again.reqs[0].body.snaps.map(s => s.shift.key + s.shift.status), ['sh-1ended', 'sh-2live']);
  assert.equal(again.sync.out().length, 1);
  again.reqs[0].ok(); await tickle();
  assert.equal(again.sync.out().length, 0);
});

test('a shift that ends while a request is out is not dropped', async () => {
  const r = rig();
  r.sync.use(CODE);
  r.sync.ended(r.snap('sh-1', 'ended'));
  r.reqs[0].ok(); await tickle();
  assert.equal(r.sync.out().length, 1);
});

test('the waiting list is capped and a full phone storage never throws', () => {
  const r = rig();
  r.sync.use(CODE);
  for (let i = 0; i < 14; i++) r.sync.ended(r.snap('sh-' + (100 + i), 'ended'));
  assert.deepEqual(r.sync.out().map(s => s.shift.key).slice(0, 1).concat(r.sync.out().length), ['sh-104', 10]);
  const full = rig();
  full.sync.use(CODE);
  full.sync.o.store = { getItem: () => null, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
  full.sync.ended(full.snap('sh-1', 'ended'));
});

test('a changed laptop code stops retries and asks for a scan; a laptop missing the shift gets it', async () => {
  const r = rig();
  r.sync.use(CODE); r.reqs[0].status(401); await tickle();
  assert.equal(r.sync.state, 'denied');
  r.sync.changed();
  assert.equal(r.timers.length, 0);
  r.sync.use(CODE); r.reqs[1].ok(); await tickle(); r.fire();
  r.reqs[2].ok({ need: true }); await tickle();
  assert.equal(r.fire(), 250);
  assert.equal(r.reqs[3].body.snaps.length, 1);
});

test('forget clears the laptop and the waiting list', () => {
  const r = rig();
  r.sync.use(CODE); r.sync.ended(r.snap('sh-1', 'ended')); r.sync.forget();
  assert.deepEqual(Object.keys(r.mem), []);
  assert.equal(r.sync.state, 'off');
});

test('time-based numbers from v0.32 beat the small counters older versions stored', () => {
  assert.equal(S.newer({ src: 'p', seq: Date.now(), at: 5 }, { src: 'p', seq: 412, at: 9 }), true);
});

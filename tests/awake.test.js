const test = require('node:test');
const assert = require('node:assert');
const A = require('../src/js/awake.js');

function rig(o) {
  const r = { locks: [], fail: false, now: 0, vis: null, shown: [] };
  r.doc = { visibilityState: 'visible', addEventListener: (n, f) => { r.vis = f; } };
  const request = async () => {
    r.asked = (r.asked || 0) + 1;
    if (r.fail) throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
    const l = { released: false, on: [], addEventListener: (n, f) => l.on.push(f), release: async () => { if (l.released) return; l.released = true; l.on.forEach(f => f()); } };
    r.locks.push(l); return l;
  };
  r.a = A.create({ nav: o && o.none ? {} : { wakeLock: { request } }, doc: r.doc, now: () => r.now, change: s => r.shown.push(s.k) });
  r.held = () => r.locks.filter(l => !l.released).length;
  r.hide = async h => { r.doc.visibilityState = h ? 'hidden' : 'visible'; if (h) r.locks.forEach(l => l.release()); r.vis(); await settle(); };
  return r;
}
const settle = () => new Promise(f => setImmediate(f));

test('the screen lock is held, dropped with a hidden tab, and taken again on return', async () => {
  const r = rig(); await r.a.set(true);
  assert.equal(r.a.state().k, 'on'); assert.equal(r.held(), 1);
  await r.hide(true); assert.equal(r.a.state().k, 'wait'); assert.equal(r.held(), 0);
  await r.hide(false); assert.equal(r.a.state().k, 'on'); assert.equal(r.held(), 1);
});

test('turning it off releases the lock and it stays off', async () => {
  const r = rig(); await r.a.set(true); await r.a.set(false); await settle();
  assert.equal(r.held(), 0); assert.equal(r.a.state().k, 'off');
  await r.hide(true); await r.hide(false); r.now = 1e6; r.a.tick(); await settle();
  assert.equal(r.held(), 0);
});

test('turning it off while the request is pending leaves no lock behind', async () => {
  const r = rig(); const p = r.a.set(true); r.a.set(false); await p; await settle();
  assert.equal(r.held(), 0); assert.equal(r.a.state().k, 'off');
});

test('a refusal shows as failed and is retried every 30 seconds', async () => {
  const r = rig(); r.fail = true; await r.a.set(true);
  assert.equal(r.a.state().k, 'fail');
  r.fail = false; r.now = 29000; r.a.tick(); await settle(); assert.equal(r.asked, 1);
  r.now = 30000; r.a.tick(); await settle(); assert.equal(r.a.state().k, 'on');
});

test('a lock the system drops while visible is taken again', async () => {
  const r = rig(); await r.a.set(true); r.now = 6000; await r.locks[0].release(); await settle();
  assert.equal(r.a.state().k, 'on'); assert.equal(r.held(), 1);
});

test('a browser without the feature says so', async () => {
  const r = rig({ none: true }); await r.a.set(true);
  assert.equal(r.a.state().k, 'none');
});

test('a system that drops every lock at once is not asked in a tight loop', async () => {
  const r = rig(); await r.a.set(true); r.now = 100; await r.locks[0].release(); await settle();
  assert.equal(r.asked, 1); r.now = 30000; r.a.tick(); await settle(); assert.equal(r.asked, 2);
});

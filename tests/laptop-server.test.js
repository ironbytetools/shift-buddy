const test = require('node:test');
const assert = require('node:assert');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const https = require('https');
const PY = process.env.PYTHON || 'python3';
const SERVER = path.join(__dirname, '../src/laptop/server.py');
const ORIGIN = 'https://ironbytetools.github.io';
const have = spawnSync(PY, ['-c', 'import ssl']).status === 0 && spawnSync('openssl', ['version']).status === 0;
const opts = { skip: have ? false : 'needs python3 and openssl' };
let port = 21000 + process.pid % 20000;

async function boot(home, host) {
  const a = ++port, b = ++port;
  const env = Object.assign({}, process.env, { SHIFT_BUDDY_HOME: home, SHIFT_BUDDY_HOST: host || 'TestMac' });
  const p = spawn(PY, [SERVER, '--port', a, '--phone-port', b], { env });
  let log = '';
  p.stdout.on('data', x => { log += x; }); p.stderr.on('data', x => { log += x; });
  for (let i = 0; i < 100 && !log.includes('Keep this window'); i++) { if (p.exitCode != null) throw new Error(log); await new Promise(r => setTimeout(r, 100)); }
  const s = { a, b, home, env, log: () => log, stop: () => new Promise(r => { p.on('exit', r); p.kill(); }) };
  s.get = (pth, headers) => new Promise((res, rej) => http.get({ host: '127.0.0.1', port: a, path: pth, headers: Object.assign({ Host: 'localhost:' + a }, headers) }, r => { let t = ''; r.on('data', x => { t += x; }); r.on('end', () => res({ status: r.statusCode, body: t, headers: r.headers })); }).on('error', rej));
  s.post = (body, o) => new Promise((res, rej) => {
    o = o || {};
    const raw = typeof body === 'string' ? body : JSON.stringify(body);
    const q = https.request({ host: '127.0.0.1', port: b, path: o.path || '/sync', method: o.method || 'POST', servername: 'testmac.local', ca: fs.readFileSync(path.join(home, 'tls/ca.crt')), agent: false, headers: Object.assign({ Origin: ORIGIN, 'Content-Type': 'text/plain', 'Content-Length': Buffer.byteLength(raw) }, o.headers) }, r => { let t = ''; r.on('data', x => { t += x; }); r.on('end', () => res({ status: r.statusCode, body: t ? JSON.parse(t) : null, headers: r.headers })); });
    q.on('error', rej); q.end(raw);
  });
  s.token = JSON.parse((await s.get('/api/pair')).body).code.split('~')[3];
  s.msg = (snaps, more) => Object.assign({ v: 1, token: s.token, src: 'p1', app: '0.32', cur: 'sh-1', snaps }, more);
  return s;
}
const snap = (seq, pallets, more) => Object.assign({ format: 'shift-buddy-snapshot', v: 1.2, src: 'p1', seq, at: seq, shift: { key: 'sh-1', pallets, trailers: [] } }, more);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sbt-'));

test('laptop server: saves, keeps the newest, survives a restart', opts, async () => {
  const home = tmp();
  let s = await boot(home);
  try {
    const r = await s.post(s.msg([snap(5, 7)]));
    assert.equal(r.status, 200); assert.equal(r.body.need, false);
    assert.equal(r.headers['access-control-allow-origin'], ORIGIN);
    await s.post(s.msg([snap(4, 3)]));
    assert.equal(JSON.parse((await s.get('/api/shifts')).body)[0].shift.pallets, 7);
    assert.equal((await s.post(s.msg([], { cur: 'sh-2' }))).body.need, true);
  } finally { await s.stop(); }
  const code = s.token;
  s = await boot(home);
  try {
    assert.equal(s.token, code);
    assert.equal(JSON.parse((await s.get('/api/shifts')).body)[0].shift.pallets, 7);
  } finally { await s.stop(); }
});

test('laptop server: refuses wrong origin, code, shape, size and paths', opts, async () => {
  const s = await boot(tmp());
  try {
    assert.equal((await s.post(s.msg([]), { headers: { Origin: 'https://evil.example' } })).status, 403);
    assert.equal((await s.post(s.msg([], { token: 'x' }))).status, 401);
    assert.equal((await s.post('nope')).status, 400);
    assert.equal((await s.post(s.msg([], { v: 2 }))).status, 426);
    for (const bad of [snap(1, 1, { src: 'p2' }), snap(1, 1, { v: 2.0 }), snap(1, 1, { shift: { key: '../../x', pallets: 1, trailers: [] } }), snap('1', 1), snap(1, 1, { shift: { key: ['sh-1'], pallets: 1, trailers: [] } }), {}, 7]) assert.equal((await s.post(s.msg([bad]))).status, 400, JSON.stringify(bad));
    assert.equal((await s.post('x', { headers: { 'Content-Length': 99999999 } }).catch(() => ({ status: 413 }))).status, 413);
    assert.equal((await s.post('', { method: 'GET', path: '/api/shifts' })).status, 404);
    assert.deepEqual(fs.readdirSync(path.join(s.home, 'shifts')), []);
    assert.equal((await s.get('/api/pair', { Host: 'evil.example' })).status, 403);
    for (const p of ['/laptop/server.py', '/../README.md', '/..%2f..%2fREADME.md', '/js/', '/run.sh']) assert.equal((await s.get(p)).status, 404, p);
    assert.equal((await s.get('/dash.html')).status, 200);
  } finally { await s.stop(); }
});

test('laptop server: the certificate meets the iPhone rules and its signing key is gone', opts, async () => {
  const s = await boot(tmp());
  try {
    const tls = path.join(s.home, 'tls'), text = f => spawnSync('openssl', ['x509', '-in', path.join(tls, f), '-noout', '-text']).stdout.toString();
    assert.deepEqual(fs.readdirSync(tls).sort(), ['ca.crt', 'info.json', 'server.crt', 'server.key']);
    assert.equal(fs.statSync(path.join(tls, 'server.key')).mode & 0o077, 0);
    assert.match(text('ca.crt'), /Name Constraints: critical\s+Permitted:\s+DNS:testmac\.local/);
    assert.match(text('server.crt'), /TLS Web Server Authentication/);
    assert.match(text('server.crt'), /DNS:testmac\.local/);
    const x = new (require('crypto').X509Certificate)(fs.readFileSync(path.join(tls, 'server.crt')));
    assert.ok((new Date(x.validTo) - new Date(x.validFrom)) / 86400000 <= 825);
    assert.equal(JSON.parse((await s.get('/api/status')).body).renew, false);
  } finally { await s.stop(); }
});

test('laptop server: a damaged shift file is kept aside, never overwritten', opts, async () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, 'shifts'), { recursive: true });
  fs.writeFileSync(path.join(home, 'shifts/sh-1_p1.json'), '{broken');
  const s = await boot(home);
  try {
    assert.deepEqual(JSON.parse((await s.get('/api/status')).body).bad, ['sh-1_p1.json']);
    await s.post(s.msg([snap(1, 2)]));
    const kept = fs.readdirSync(path.join(home, 'shifts')).find(f => f.includes('unreadable'));
    assert.equal(fs.readFileSync(path.join(home, 'shifts', kept), 'utf8'), '{broken');
  } finally { await s.stop(); }
});

test('laptop server: a stalled connection does not block the phone', opts, async () => {
  const s = await boot(tmp());
  const idle = require('net').connect(s.b, '127.0.0.1');
  try { assert.equal((await s.post(s.msg([snap(1, 1)]))).status, 200); } finally { idle.destroy(); await s.stop(); }
});

test('laptop server: a new certificate keeps the old one and the saved shifts', opts, async () => {
  const home = tmp();
  let s = await boot(home);
  await s.post(s.msg([snap(1, 9)])); await s.stop();
  const before = fs.readFileSync(path.join(home, 'tls/ca.crt'), 'utf8');
  const p = spawn(PY, [SERVER, '--port', ++port, '--phone-port', ++port, '--new-certificate'], { env: s.env });
  await new Promise(r => setTimeout(r, 3000)); p.kill();
  assert.notEqual(fs.readFileSync(path.join(home, 'tls/ca.crt'), 'utf8'), before);
  const old = fs.readdirSync(path.join(home, 'tls')).find(f => f.startsWith('old-'));
  assert.equal(fs.readFileSync(path.join(home, 'tls', old, 'ca.crt'), 'utf8'), before);
  s = await boot(home);
  try { assert.equal(JSON.parse((await s.get('/api/shifts')).body)[0].shift.pallets, 9); } finally { await s.stop(); }
});

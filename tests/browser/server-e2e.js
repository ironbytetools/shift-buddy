const { chromium } = require('playwright-core');
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS_DIR || '/tmp/shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const PY = process.env.PYTHON || 'python3';
const SERVER = path.join(__dirname, '../../src/laptop/server.py');
const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'sbe-'));
const NSS = fs.mkdtempSync(path.join(os.tmpdir(), 'sbn-'));
const DASH = 'http://localhost:8788/';
const out = [];
const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (!cond && extra != null ? ' :: ' + extra : '')); };
const wait = ms => new Promise(r => setTimeout(r, ms));
let srv = null;
async function up() {
  srv = spawn(PY, [SERVER], { env: Object.assign({}, process.env, { SHIFT_BUDDY_HOME: HOME, SHIFT_BUDDY_HOST: 'TestMac', SHIFT_BUDDY_ORIGINS: new URL(BASE).origin }) });
  let log = ''; srv.stdout.on('data', x => { log += x; }); srv.stderr.on('data', x => { log += x; });
  for (let i = 0; i < 100 && !log.includes('Keep this window'); i++) await wait(100);
  if (!log.includes('Keep this window')) throw new Error(log);
}
const down = () => new Promise(r => { srv.on('exit', r); srv.kill(); });
(async () => {
  await up();
  const env = Object.assign({}, process.env, { HOME: NSS });
  fs.mkdirSync(NSS + '/.pki/nssdb', { recursive: true });
  spawnSync('certutil', ['-N', '--empty-password', '-d', 'sql:' + NSS + '/.pki/nssdb']);
  const args = ['--no-sandbox', '--no-proxy-server', '--host-resolver-rules=MAP testmac.local 127.0.0.1', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
  const phoneOpts = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['camera'] };
  const code = (await (await fetch(DASH + 'api/pair')).json()).code;

  const b0 = await chromium.launch({ executablePath: CHROME, args, env });
  const u = await (await b0.newContext(phoneOpts)).newPage();
  await u.goto(BASE); await u.waitForTimeout(600);
  const link = async (p, c) => { await p.click('#lk-go'); await p.waitForTimeout(300); if (!(await p.evaluate(() => document.getElementById('lk-paste-wrap').open))) await p.click('#lk-paste-wrap summary'); await p.fill('#lk-paste', c); await p.click('#lk-paste-go'); };
  await u.click('#tab-tools'); await u.click('[data-app=link]');
  ok('sync card stays hidden until set up', !(await u.isVisible('#lk-auto')));
  await link(u, code); await u.waitForTimeout(2000);
  ok('a phone that does not trust the certificate cannot sync, and says so calmly', (await u.textContent('#lk-auto-st')).includes('not reachable') && (await u.textContent('#lk-auto-t')).includes('certificate'), await u.textContent('#lk-auto'));
  await b0.close();

  const add = spawnSync('certutil', ['-A', '-n', 'sb', '-t', 'C,,', '-i', HOME + '/tls/ca.crt', '-d', 'sql:' + NSS + '/.pki/nssdb']);
  if (add.status) throw new Error('certutil: ' + add.stderr);
  const b = await chromium.launch({ executablePath: CHROME, args, env });
  const pc = await b.newContext(phoneOpts), lc = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await pc.newPage(), d = await lc.newPage(), errs = [];
  for (const [pg, n] of [[p, 'phone'], [d, 'laptop']]) pg.on('pageerror', e => errs.push(n + ': ' + e.message));
  await p.addLocatorHandler(p.locator('#dlg-edit[open][data-mode=nexttr]'), async () => { await p.click('#ov-c'); });
  await p.addLocatorHandler(p.locator('#dlg-depart[open]'), async () => { await p.click('#dp-skip'); });
  const go = async a => { const sub = { equip: 'check', setup: 'settings' }[a]; const tab = ['home', 'count', 'lots', 'log'].includes(a) ? a : 'tools'; await p.evaluate(t => document.getElementById('tab-' + t).click(), tab); await p.waitForTimeout(120); if (tab === 'tools') await p.click('[data-app=' + (sub || a) + ']'); if (sub) await p.click('[data-swap=' + a + ']:visible'); await p.waitForTimeout(150); };
  const lock = on => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  const total = () => d.evaluate(() => { const e = document.querySelector('#p-shift .d-big'); return e && e.textContent; });
  const shows = (n, ms) => d.waitForFunction(v => { const e = document.querySelector('#p-shift .d-big'); return e && e.textContent === v; }, String(n), { timeout: ms || 5000 }).then(() => true, () => false);

  await p.goto(BASE); await d.goto(DASH);
  for (const pg of [p, d]) await pg.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await p.reload(); await d.reload(); await d.waitForTimeout(800);
  ok('laptop serves the dashboard and offers Phone sync', (await d.textContent('#d-pair-t')) === 'Phone sync' && (await d.textContent('#d-link')).includes('Waiting for the phone'));
  await d.click('#d-pair'); await d.waitForTimeout(500);
  const qr = await d.evaluate(() => { const c = document.getElementById('d-sync-qr'), x = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = jsQR(x.data, c.width, c.height); return r && r.data; });
  ok('the QR on screen carries the setup code', qr === code);
  await d.screenshot({ path: SHOTS + '/server-01-phone-sync.png' });
  const dl = d.waitForEvent('download', { timeout: 6000 }); dl.catch(() => {}); await d.click('#d-sdlg a[download]', { timeout: 5000 });
  ok('Save certificate downloads the public certificate only', fs.readFileSync(await (await dl).path(), 'utf8') === fs.readFileSync(HOME + '/tls/ca.crt', 'utf8'));
  await d.screenshot({ path: SHOTS + '/server-01-phone-sync.png' });
  await d.click('#d-sclose');

  await go('lots');
  for (const l of ['0101', '0102', '0103']) { await p.fill('#lot-add', l); await p.click('#lot-add-btn'); }
  await go('count');
  for (let i = 0; i < 3; i++) { await p.click('#add1'); await p.waitForTimeout(60); }
  await go('link'); await link(p, code);
  await p.waitForFunction(() => document.getElementById('lk-auto-st').textContent.includes('Synced'), null, { timeout: 6000 }).catch(() => {});
  ok('one scan links the phone with no scan back', (await p.textContent('#lk-auto-st')).includes('Synced') && await shows(3), await p.textContent('#lk-auto'));
  ok('the sync card is on screen after the scan', await p.evaluate(() => { const r = document.getElementById('lk-auto').getBoundingClientRect(); return r.top >= 0 && r.top < 200; }));
  await p.screenshot({ path: SHOTS + '/server-02-phone.png' });
  ok('laptop says the phone is syncing', (await d.textContent('#d-link')).includes('Phone syncing') && (await d.textContent('#p-shift')).includes('Live'));
  await go('count');
  const t0 = Date.now(); await p.click('#add1');
  ok('a count reaches the laptop in under 2 seconds', await shows(4, 2000), Date.now() - t0 + ' ms');

  await lock(true); await wait(26500);
  ok('a locked phone shows as resting, not as an error', (await d.textContent('#d-link')).includes('Phone resting') && (await d.textContent('#p-shift')).includes('Synced') && !(await d.locator('#d-banners .banner').count()), await d.textContent('#d-link'));
  await d.screenshot({ path: SHOTS + '/server-03-resting.png' });
  await lock(false); await p.click('#add1');
  ok('unlocking syncs again with nothing to scan', await shows(5, 3000) && (await d.textContent('#d-link')).includes('Phone syncing'));

  await p.reload(); await p.waitForTimeout(700); await go('count'); await p.click('#add1');
  ok('closing and reopening the app keeps the link', await shows(6, 4000));

  await pc.setOffline(true);
  for (let i = 0; i < 2; i++) { await p.click('#add1'); await p.waitForTimeout(400); }
  ok('counting goes on out of range', (await p.textContent('#cnt')) === '8' && (await total()) === '6');
  await p.waitForTimeout(600);
  await go('home');
  ok('tile says Laptop away, without a warning', (await p.textContent('#tool-link-s')) === 'Laptop away' && !(await p.evaluate(() => document.getElementById('tool-link-s').parentNode.classList.contains('on'))));
  await pc.setOffline(false); 
  ok('back in range it catches up by itself', await shows(8, 12000));

  await down(); await d.waitForTimeout(1200);
  ok('laptop shows a clear message when the server stops, and keeps the shift', (await d.textContent('#d-banners')).includes('server stopped') && (await total()) === '8');
  await go('count'); await p.click('#add1'); await p.waitForTimeout(300);
  await up();
  ok('server restart: both sides reconnect alone', await shows(9, 20000), await total());
  ok('restart clears the message', !(await d.textContent('#d-banners')).includes('server stopped'));

  await pc.setOffline(true); await p.click('#add1'); await p.waitForTimeout(200);
  await go('home'); await p.click('#home-end'); await p.waitForTimeout(300);
  await p.click('#cf-ok'); await p.waitForTimeout(900);
  const waiting = await p.evaluate(() => JSON.parse(localStorage.getItem('shift-hub-laptop-out') || '[]').map(s => [s.shift.pallets, s.shift.status]));
  ok('a shift ended out of range waits on the phone', JSON.stringify(waiting) === '[[10,"ended"]]', JSON.stringify(waiting));
  await p.reload(); await p.waitForTimeout(800);
  await pc.setOffline(false); await lock(false);
  ok('the final count arrives later', await shows(10, 8000), await total());
  await d.waitForTimeout(500);
  ok('laptop marks that shift ended', (await d.textContent('#p-shift')).includes('Ended'));
  ok('the phone clears its waiting list', !(await p.evaluate(() => localStorage.getItem('shift-hub-laptop-out'))));
  ok('the backup file never holds the laptop code', await p.evaluate(c => new Promise(res => { const r = indexedDB.open('warehouse-shift-hub'); r.onsuccess = () => { const db = r.result, tx = db.transaction([...db.objectStoreNames]), all = []; [...db.objectStoreNames].forEach(n => { const q = tx.objectStore(n).getAll(); q.onsuccess = () => all.push(JSON.stringify(q.result)); }); tx.oncomplete = () => res(!all.join().includes(c)); }; }), code.split('~')[3]));

  const d2 = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await d2.goto(DASH); await d2.waitForTimeout(1500);
  ok('a fresh browser on the Mac loads the shifts from the server', (await d2.textContent('#d-main')).includes('10') && (await d2.textContent('#p-shift')).includes('Ended'));
  await d.click('#d-pair'); await d.click('#d-sync-qrlink'); await d.waitForTimeout(800);
  ok('the QR link is still there as the fallback', (await d.inputValue('#d-code')).startsWith('SB1~o~'));
  await go('link'); await p.click('#lk-auto-off'); await p.waitForTimeout(200); await p.click('#cf-ok'); await p.waitForTimeout(300);
  ok('Stop syncing turns it off on the phone', !(await p.isVisible('#lk-auto')) && !(await p.evaluate(() => localStorage.getItem('shift-hub-laptop'))));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
})().catch(e => out.push('FAIL crashed :: ' + e.stack)).finally(async () => {
  if (srv && srv.exitCode == null) await down();
  console.log(out.join('\n')); console.log(out.filter(l => l.startsWith('PASS')).length + ' passed, ' + out.filter(l => l.startsWith('FAIL')).length + ' failed');
  process.exit(out.some(l => l.startsWith('FAIL')) ? 1 : 0);
});

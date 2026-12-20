const { chromium } = require('playwright-core');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS_DIR || '/tmp/shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const out = [];
const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' :: ' + extra : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const pc = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true, permissions: ['camera'] });
  const lc = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true, permissions: ['camera', 'clipboard-read', 'clipboard-write'] });
  const p = await pc.newPage(), d = await lc.newPage();
  const errs = [];
  for (const [pg, n] of [[p, 'phone'], [d, 'laptop']]) pg.on('pageerror', e => errs.push(n + ': ' + e.message));
  await p.addLocatorHandler(p.locator('#dlg-edit[open][data-mode=nexttr]'), async () => { await p.click('#ov-c'); });
  await p.addLocatorHandler(p.locator('#dlg-depart[open]'), async () => { await p.click('#dp-skip'); });
  const go = async a => { if (await p.isVisible('#dock-home')) await p.evaluate(() => document.getElementById('dock-home').click()); if (a !== 'home') await p.click('[data-app=' + a + ']'); await p.waitForTimeout(150); };

  await p.goto(BASE);
  await d.goto(BASE + 'dash.html');
  for (const pg of [p, d]) await pg.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(600);
  ok('dashboard page is controlled by the service worker', await d.evaluate(() => !!navigator.serviceWorker.controller));

  await pc.setOffline(true);
  await lc.setOffline(true);
  await p.reload(); await p.waitForTimeout(800);
  await d.reload(); await d.waitForTimeout(800);
  ok('phone app opens with no connection', await p.isVisible('#home-main'));
  ok('dashboard opens with no connection', (await d.textContent('.d-title')).includes('Shift Buddy') && (await d.textContent('#d-main')).includes('No shift yet'));
  ok('dashboard shows the app version', (await d.textContent('#d-ver')) === 'v' + fs.readFileSync(require('path').resolve(__dirname, '../../src/js/version.js'), 'utf8').match(/APP_VERSION = "([^"]+)"/)[1]);

  await go('lots');
  await p.fill('#lot-add', '0101'); await p.click('#lot-add-btn');
  await p.fill('#lot-add', '0102'); await p.click('#lot-add-btn');
  await go('count');
  for (let i = 0; i < 3; i++) { await p.click('#add1'); await p.waitForTimeout(80); }
  ok('counting works offline before linking', (await p.textContent('#cnt')) === '3');

  await pc.setOffline(false); await lc.setOffline(false);
  await pc.route('**/*', r => r.abort('internetdisconnected'));
  await lc.route('**/*', r => r.abort('internetdisconnected'));
  ok('from here no web requests reach any server (Wi-Fi or hotspot with no internet)', await d.evaluate(() => fetch('/sw-probe-' + Date.now()).then(() => false, () => true)));
  await go('link');
  ok('Laptop link tile opens its screen', (await p.textContent('#tool-title')) === 'Laptop link' && await p.isVisible('#lk-go'));
  ok('phone shows Not linked with icon and text', (await p.textContent('#lk-status')).includes('Not linked') && (await p.locator('#lk-status svg').count()) === 1);
  await p.screenshot({ path: SHOTS + '/link-01-phone-start.png' });

  await d.click('#d-pair');
  await d.waitForFunction(() => document.getElementById('d-code').value.startsWith('SB1~o~'), null, { timeout: 8000 });
  const offer = await d.inputValue('#d-code');
  ok('laptop makes a short offer code', offer.length < 300, offer.length + ' chars');
  const qrText = await d.evaluate(() => { const c = document.getElementById('d-qr'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height); const r = jsQR(x.data, c.width, c.height); return r && r.data; });
  ok('laptop QR decodes to the offer code', qrText === offer);
  await d.waitForTimeout(400);
  await d.screenshot({ path: SHOTS + '/link-02-laptop-pair.png' });

  await p.click('#lk-go');
  await p.waitForTimeout(500);
  ok('phone opens the camera to scan', await p.isVisible('#lk-video') && await p.evaluate(() => !!document.getElementById('lk-video').srcObject));
  await p.click('#lk-paste-wrap summary');
  await p.fill('#lk-paste', offer);
  await p.click('#lk-paste-go');
  await p.waitForFunction(() => document.getElementById('lk-code').value.startsWith('SB1~a~'), null, { timeout: 8000 });
  const answer = await p.inputValue('#lk-code');
  ok('camera stops once a code is used', await p.evaluate(() => !document.getElementById('lk-video').srcObject));
  const pqr = await p.evaluate(() => { const c = document.getElementById('lk-qr'); const x = c.getContext('2d').getImageData(0, 0, c.width, c.height); const r = jsQR(x.data, c.width, c.height); return r && r.data; });
  ok('phone QR decodes to the answer code', pqr === answer);
  const qbox = await p.locator('.m-qr').boundingBox();
  ok('phone QR is large enough to scan (>= 280 css px)', qbox.width >= 280, JSON.stringify(qbox));
  await p.screenshot({ path: SHOTS + '/link-03-phone-code.png' });

  await d.click('#d-paste-wrap summary');
  await d.fill('#d-paste', answer);
  await d.click('#d-paste-go');
  await p.waitForFunction(() => document.getElementById('lk-status').textContent.includes('Linked'), null, { timeout: 10000 }).catch(() => {});
  await d.waitForFunction(() => document.getElementById('d-link').textContent.includes('Phone linked'), null, { timeout: 10000 }).catch(() => {});
  ok('phone shows Linked to laptop', (await p.textContent('#lk-status')).includes('Linked to laptop'));
  ok('laptop shows Phone linked', (await d.textContent('#d-link')).includes('Phone linked'));
  await d.waitForTimeout(1200);
  ok('pair dialog closes once live', !(await d.evaluate(() => document.getElementById('d-dlg').open)));
  const stat = () => d.evaluate(() => document.querySelector('.stats .stat .d-big') && document.querySelector('.stats .stat .d-big').textContent);
  ok('laptop catches up with counts made before linking', (await stat()) === '3');
  ok('laptop shows the open trailer map', (await d.locator('#p-trailer .d-map i:not(.empty)').count()) === 3 && (await d.textContent('#d-main')).includes('Trailer 1'));
  ok('laptop marks the shift Live', (await d.textContent('#d-main')).includes('Live'));

  await go('count');
  for (let i = 0; i < 2; i++) { await p.click('#add1'); await p.waitForTimeout(60); }
  await d.waitForFunction(() => document.querySelector('.stats .d-big').textContent === '5', null, { timeout: 4000 }).catch(() => {});
  ok('each +1 streams to the laptop', (await stat()) === '5');
  await p.click('#undo').catch(() => {});
  await d.waitForTimeout(800);
  const afterUndo = await stat();
  ok('undo streams too', afterUndo === '4' || !(await p.locator('#undo').count()), afterUndo);
  await d.screenshot({ path: SHOTS + '/link-04-laptop-live.png' });
  ok('lots panel lists the phone lot list', (await d.locator('.d-lot').count()) === 2);

  const has = id => d.locator('#p-' + id).count().then(n => n === 1);
  ok('recommended panels show by default', await has('pace') && await has('vsavg') && await has('down') && await has('next') && await has('trailers') && await has('lots'));
  ok('other panels stay off by default', !(await has('hours')) && !(await has('floor')) && !(await has('stock')) && !(await has('hist')) && !(await has('rec')));
  await go('link');
  ok('phone lists every panel with a switch', (await p.locator('#lk-panels [data-panel]').count()) === 13);
  await p.click('#lk-panels [data-panel=hours]');
  await p.click('#lk-panels [data-panel=trailers]');
  await d.waitForTimeout(900);
  ok('turning a panel on at the phone shows it on the laptop', await has('hours'));
  ok('turning a panel off at the phone hides it on the laptop', !(await has('trailers')));
  for (const id of ['trailers', 'floor', 'stock', 'hist', 'rec']) await p.click('#lk-panels [data-panel=' + id + ']');
  await d.waitForTimeout(900);
  ok('every panel renders when all are on', (await Promise.all(['trailer', 'trailers', 'lots', 'pace', 'hours', 'vsavg', 'down', 'floor', 'stock', 'next', 'hist', 'rec'].map(has))).every(Boolean));
  ok('next trailers shows 3 trailer cards with bills of lading', (await d.locator('#p-next .d-tcard').count()) === 3 && (await d.textContent('#p-next')).includes('Lbs'));
  await d.screenshot({ path: SHOTS + '/link-06-laptop-all-panels.png', fullPage: true });
  await d.reload(); await d.waitForTimeout(900);
  ok('laptop keeps the shift after reload with no connection', (await stat()) === afterUndo && (await d.textContent('#d-main')).includes('As of'));
  await p.waitForFunction(() => document.getElementById('lk-status').textContent.includes('lost'), null, { timeout: 15000 }).catch(() => {});
  ok('phone shows Link lost when the laptop goes away', (await p.textContent('#lk-status')).includes('Link lost'));
  await go('count');
  await p.click('#add1');
  ok('counting still saves on the phone after the link drops', (await p.textContent('#cnt')) === String(Number(afterUndo) + 1));
  ok('Laptop link tile flags the lost link', (await p.textContent('#tool-link-s')) === 'Link lost');

  await go('link');
  const dl = p.waitForEvent('download');
  await p.click('#lk-file');
  const f = await dl;
  const fp = '/tmp/' + f.suggestedFilename();
  await f.saveAs(fp);
  const snap = JSON.parse(fs.readFileSync(fp, 'utf8'));
  ok('snapshot file uses the versioned format', snap.format === 'shift-buddy-snapshot' && snap.v === 1.1 && /^shift-buddy-snapshot-\d{4}-\d{2}-\d{2}-\d{4}\.json$/.test(f.suggestedFilename()));
  await d.setInputFiles('#d-import', fp);
  await d.waitForTimeout(700);
  ok('laptop opens the snapshot file', (await stat()) === String(Number(afterUndo) + 1), await stat());
  ok('a file of the same shift updates it instead of duplicating', (await d.locator('#d-pick option').count()) === 1);
  await d.setInputFiles('#d-import', fp);
  await d.waitForTimeout(500);
  ok('same file twice is not duplicated', (await d.locator('#d-pick option').count()) === 1 && (await d.textContent('#toasts')).includes('Already have'));
  fs.writeFileSync('/tmp/bad-snap.json', JSON.stringify({ format: 'shift-buddy-snapshot', v: 9, shift: { key: 'x', trailers: [], pallets: 1 } }));
  await d.setInputFiles('#d-import', '/tmp/bad-snap.json');
  await d.waitForTimeout(400);
  ok('a newer snapshot version is refused with a reason', (await d.textContent('#toasts')).includes('newer'));

  await d.click('#d-pair');
  await d.waitForFunction(() => document.getElementById('d-code').value.startsWith('SB1~o~'), null, { timeout: 8000 });
  const offer2 = await d.inputValue('#d-code');
  await go('link');
  await p.click('#lk-go'); await p.evaluate(() => { document.getElementById('lk-paste').value = ''; document.getElementById('lk-code').value = ''; document.getElementById('lk-paste-wrap').open = true; }); await p.fill('#lk-paste', offer2); await p.click('#lk-paste-go');
  await p.waitForFunction(() => document.getElementById('lk-code').value.startsWith('SB1~a~'), null, { timeout: 8000 });
  await d.evaluate(() => { document.getElementById('d-paste-wrap').open = true; }); await d.fill('#d-paste', await p.inputValue('#lk-code')); await d.click('#d-paste-go');
  await d.waitForFunction(() => document.getElementById('d-link').textContent.includes('Phone linked'), null, { timeout: 10000 }).catch(() => {});
  await d.waitForTimeout(1200);
  ok('pairing again resumes the live view', (await d.textContent('#d-link')).includes('Phone linked') && (await stat()) === String(Number(afterUndo) + 1));

  await go('count');
  for (let i = 0; i < 20 && (await p.evaluate(() => document.getElementById('trn').textContent)) === '1'; i++) { await p.click('#add1'); await p.waitForTimeout(60); }
  await d.waitForTimeout(900);
  ok('a finished trailer shows in the detailed trailers table', (await d.locator('#p-trailers .d-trs tbody tr').count()) === 2 && (await d.textContent('#p-trailers')).includes('Gap before'));
  await d.click('#d-wall');
  await d.waitForTimeout(400);
  ok('wallboard shows the big shift number', await d.isVisible('.d-wall-big') && !(await d.isVisible('#d-import')));
  await d.screenshot({ path: SHOTS + '/link-07-wallboard.png' });
  await d.keyboard.press('Escape');
  await d.waitForTimeout(300);
  ok('Escape leaves the wallboard', !(await d.isVisible('.d-wall-big')) && await d.isVisible('#p-goal'));
  await go('home');
  await p.click('#home-end');
  await p.waitForTimeout(400);
  await p.click('#cf-ok');
  await p.waitForTimeout(1200);
  ok('ending the shift on the phone marks it ended on the laptop', (await d.textContent('#d-main')).includes('Ended'), (await d.textContent('#d-main')).slice(0, 120));
  await d.screenshot({ path: SHOTS + '/link-05-laptop-ended.png' });

  ok('panel choices survive an app reload on the phone', (await p.reload(), await p.waitForTimeout(900), await go('link'), await p.getAttribute('#lk-panels [data-panel=rec]', 'aria-checked')) === 'true');
  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(out.join('\n'));
  const fails = out.filter(l => l.startsWith('FAIL')).length;
  console.log(`\n${out.length - fails}/${out.length} passed`);
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log(out.join("\n")); console.error(e.message.split("\n")[0]); process.exit(1); });

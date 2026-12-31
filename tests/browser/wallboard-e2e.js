const { chromium } = require('playwright-core');
const fs = require('fs');
const path = require('path');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SERVE = process.env.SERVE_DIR;
const SHOTS = process.env.SHOTS_DIR || '/tmp/shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const out = [];
const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (!cond && extra != null ? ' :: ' + extra : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const pc = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true });
  const lc = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const p = await pc.newPage(), d = await lc.newPage(), errs = [];
  for (const [pg, n] of [[p, 'phone'], [d, 'laptop']]) pg.on('pageerror', e => errs.push(n + ': ' + e.message));
  const go = async a => { const sub = { equip: 'check', setup: 'settings' }[a]; const tab = ['home', 'count', 'lots', 'log'].includes(a) ? a : 'tools'; await p.evaluate(t => document.getElementById('tab-' + t).click(), tab); await p.waitForTimeout(120); if (tab === 'tools') await p.click('[data-app=' + (sub || a) + ']'); if (sub) await p.click('[data-swap=' + a + ']:visible'); await p.waitForTimeout(150); };
  await p.goto(BASE); await d.goto(BASE + 'dash.html');
  for (const pg of [p, d]) await pg.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  await pc.setOffline(true); await lc.setOffline(true);
  await p.reload(); await d.reload(); await p.waitForTimeout(700);

  await go('lots');
  for (const l of ['0101', '0102', '0103']) { await p.fill('#lot-add', l); await p.click('#lot-add-btn'); }
  await go('count');
  await p.click('#trbtn'); await p.waitForTimeout(200);
  ok('trailer dialog has a door for the current and next trailer', await p.isVisible('#ov-d') && await p.isVisible('#ov-e'));
  await p.fill('#ov-d', '3'); await p.click('#ov-s'); await p.waitForTimeout(150);
  ok('Count shows the door', (await p.textContent('#trsub')).includes('Door 3'));
  await p.screenshot({ path: SHOTS + '/wall-phone-count.png' });
  await p.click('#lotbtn'); await p.waitForTimeout(200);
  ok('door boxes stay out of the lot dialog', !(await p.isVisible('#ov-d')) && !(await p.isVisible('#ov-e')));
  await p.click('#ov-c');
  for (let i = 0; i < 20; i++) { await p.click('#add1'); await p.waitForTimeout(30); }
  await p.waitForSelector('#dlg-edit[open][data-mode=nexttr]');
  await p.waitForTimeout(200);
  ok('next trailer prompt asks for the door', await p.isVisible('#ov-d') && !(await p.isVisible('#ov-e')) && (await p.inputValue('#ov-d')) === '');
  await p.screenshot({ path: SHOTS + '/wall-phone-next.png' });
  await p.fill('#ov-i', '55'); await p.fill('#ov-d', '4'); await p.click('#ov-s'); await p.waitForTimeout(200);
  if (await p.isVisible('#dp-skip')) await p.click('#dp-skip');
  await p.click('#trbtn'); await p.waitForTimeout(150); await p.fill('#ov-j', '60'); await p.fill('#ov-e', '77'); await p.click('#ov-s');
  for (let i = 0; i < 3; i++) { await p.click('#add1'); await p.waitForTimeout(40); }
  await p.reload(); await p.waitForTimeout(700);
  const st = await p.evaluate(() => { const L = WSHApp.state(); return [L.trailer, L.door, L.nextTrailer, L.nextDoor, L.log[0].door]; });
  ok('doors survive an app restart with no connection', JSON.stringify(st) === JSON.stringify([55, '4', 60, '77', '3']), JSON.stringify(st));
  await go('log');
  ok('log shows the door on each trailer', (await p.textContent('#tool-log, main')).includes('Door 3'), '');
  await go('link');
  const dl = p.waitForEvent('download'); await p.click('#lk-file'); const f = await dl; const sf = '/tmp/wall-snap.json'; await f.saveAs(sf);
  const snap = JSON.parse(fs.readFileSync(sf, 'utf8'));
  ok('snapshot carries doors, usual load time and inventory fields', snap.v === 1.2 && snap.shift.door === '4' && snap.shift.upDoor === '77' && snap.shift.trailers[0].door === '3' && 'load' in snap.x && !('trend' in snap.x));

  await d.setInputFiles('#d-import', sf); await d.waitForTimeout(400);
  await d.click('#d-wall'); await d.waitForTimeout(300);
  ok('wallboard default is unchanged: one Main screen, no cycle buttons, no map', await d.isVisible('.d-w-cols') && !(await d.locator('.d-cyc').count()) && !(await d.locator('.dk').count()));
  const pos = await d.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(), t = document.querySelectorAll('.d-w-tile'), c = document.querySelectorAll('.d-w-card'); return { tot: r('.d-band-p').top, clock: r('.d-clock').top, lot: [t[0].getBoundingClientRect(), t[1].getBoundingClientRect()].map(x => [x.left, x.top]), tr: [c[0].getBoundingClientRect(), c[1].getBoundingClientRect()].map(x => [x.left, x.top]), band: r('.d-band').top, txt: [t[0], t[1], c[0], c[1]].map(e => e.textContent) }; });
  ok('Main keeps the agreed layout: pallets and clock on top, lots over trailers, pace at the bottom', pos.tot < pos.lot[0][1] && pos.clock < pos.lot[0][1] && pos.lot[0][0] === pos.tr[0][0] && pos.lot[1][0] === pos.tr[1][0] && pos.lot[0][0] < pos.lot[1][0] && pos.lot[0][1] < pos.tr[0][1] && pos.tr[0][1] < pos.band && pos.txt[0].startsWith('Current lot') && pos.txt[1].startsWith('Next lot') && pos.txt[2].includes('Trailer 55') && pos.txt[3].includes('Trailer 60'), JSON.stringify(pos));
  const cells = () => d.evaluate(() => [...document.querySelectorAll('.d-w-card>.d-map')].map(e => { const c = e.children[0].getBoundingClientRect(), k = e.parentNode; return [c.width / c.height, c.height, k.scrollHeight - k.clientHeight, e.children.length]; }));
  for (const [w, h] of [[1920, 1080], [1440, 900], [1440, 780], [1440, 720]]) { await d.setViewportSize({ width: w, height: h }); await d.waitForTimeout(1200); const m = await cells(); ok('trailer maps have the Count shape, never tall and narrow, at ' + w + 'x' + h, m.length === 2 && m.every(x => x[0] >= 1.1 && x[0] <= 2 && x[1] >= 30 && x[2] <= 1 && x[3] === 20), JSON.stringify(m)); }
  await d.setViewportSize({ width: 1440, height: 900 });
  await d.keyboard.press('Escape');

  await d.click('#d-wset'); await d.click('[name=d-mode][value=maindock]'); await d.click('#d-wshow'); await d.waitForTimeout(300);
  ok('Main with the dock map keeps lots and trailers and marks the sample', (await d.locator('.d-w-map3 .d-w-tile').count()) === 2 && (await d.locator('.d-w-map3 .d-w-card').count()) === 3 && (await d.textContent('.d-w-dock')).includes('Sample layout'));
  await d.keyboard.press('Escape');

  await d.click('#d-wset'); await d.click('[data-ws=edit]'); await d.waitForSelector('#dk-board');
  await d.fill('#dk-r-first', '1'); await d.fill('#dk-r-count', '6'); await d.fill('#dk-r-w', '4'); await d.click('[data-dk=row]');
  ok('editor adds a row of numbered doors', (await d.locator('#dk-board .dk-door').count()) === 6);
  await d.click('[data-add=area]');
  await d.fill('#dk-label', 'Wrap <b>area</b>');
  await d.click('[data-dk=copy]');
  ok('a label typed just before a button press is kept, and shown as text', (await d.locator('#dk-board .dk-area').count()) === 2 && (await d.textContent('#dk-board .dk-area')).includes('Wrap <b>area</b>'), await d.textContent('#dk-board'));
  await d.click('[data-dk=del]');
  const a0 = await d.locator('#dk-board .dk-area').boundingBox();
  await d.mouse.move(a0.x + 20, a0.y + 20); await d.mouse.down(); await d.mouse.move(a0.x + 120, a0.y + 180, { steps: 5 }); await d.mouse.up();
  const a1 = await d.locator('#dk-board .dk-area').boundingBox();
  ok('items drag on the grid', a1.x > a0.x + 60 && a1.y > a0.y + 100);
  await d.keyboard.press('ArrowRight');
  ok('arrow keys move the selected item', (await d.locator('#dk-board .dk-area').boundingBox()).x > a1.x + 5);
  await d.reload(); await d.waitForTimeout(500);
  await d.click('#d-wset'); await d.click('[data-ws=edit]'); await d.waitForSelector('#dk-board');
  ok('an unsaved layout survives a reload as a draft', (await d.locator('#dk-board .dk-i').count()) === 7 && (await d.textContent('.dk-tools')).includes('Unsaved draft'));
  await d.click('[data-dk=save]'); await d.waitForSelector('#d-wdlg[open]');
  ok('saved layout shows in setup', (await d.textContent('#d-wset-b')).includes('6 doors'));
  const dl2 = d.waitForEvent('download'); await d.click('[data-ws=file]'); const lf = await dl2; await lf.saveAs('/tmp/wall-dock.json');
  const lay = JSON.parse(fs.readFileSync('/tmp/wall-dock.json', 'utf8'));
  ok('layout file is versioned', lay.format === 'shift-buddy-dock' && lay.v === 1 && lay.items.length === 7);
  lay.name = 'Two'; lay.items = lay.items.filter(i => i.label !== '6'); fs.writeFileSync('/tmp/wall-dock2.json', JSON.stringify(lay));
  await d.setInputFiles('#d-dock-file', '/tmp/wall-dock2.json'); await d.waitForTimeout(300);
  ok('opening a layout file keeps the old layout', (await d.textContent('#d-wset-b')).includes('5 doors') && (await d.locator('#d-old option').count()) === 1);
  await d.click('[data-ws=back]'); await d.waitForTimeout(300);
  ok('an earlier layout can be brought back, nothing is overwritten', (await d.textContent('#d-wset-b .d-row .d-muted')).includes('6 doors') && (await d.locator('#d-old option').count()) === 2);
  fs.writeFileSync('/tmp/wall-bad.json', '{"format":"x"}'); await d.setInputFiles('#d-dock-file', '/tmp/wall-bad.json'); await d.waitForTimeout(200);
  ok('a wrong file is refused and changes nothing', (await d.textContent('#toasts')).includes('Not a Shift Buddy dock layout') && (await d.locator('#d-old option').count()) === 2);

  await d.click('[name=d-mode][value=cycle]');
  await d.selectOption('#d-c-main', '10'); await d.selectOption('#d-c-side', '10');
  await d.reload(); await d.waitForTimeout(500);
  await d.click('#d-wset');
  ok('wallboard choices survive a reload', await d.isChecked('[name=d-mode][value=cycle]') && (await d.inputValue('#d-c-main')) === '10');
  await d.click('#d-wshow'); await d.waitForTimeout(300);
  const scr = () => d.evaluate(() => (document.querySelector('.d-cyc [data-scr][aria-pressed=true]') || { dataset: {} }).dataset.scr);
  const seen = [await scr()];
  for (let i = 0; i < 34; i++) { await d.waitForTimeout(1000); const s = await scr(); if (s !== seen[seen.length - 1]) seen.push(s); }
  ok('the TV cycles Main, Dock map, Trends and back, offline', seen.join() === 'main,dock,trends,main', seen.join());
  await d.click('[data-scr=dock]'); await d.waitForTimeout(200);
  const by = await d.evaluate(() => Object.fromEntries([...document.querySelectorAll('.dk-door')].map(e => [e.querySelector('b').textContent, e.className])));
  ok('map marks the loading and done doors from the phone', by['4'].includes('dk-load') && by['3'].includes('dk-done') && !by['1'].includes('dk-done'), JSON.stringify(by));
  const bayLay = { format: 'shift-buddy-dock', v: 1, name: 'Bays', cols: 60, rows: 24, items: [{ type: 'floor', x: 40, y: 0, w: 20, h: 24 }, { type: 'wall', x: 39, y: 0, w: 1, h: 24 }, { type: 'door', label: '3', x: 41, y: 1, w: 6, h: 8 }, { type: 'bay', label: '3', x: 0, y: 1, w: 39, h: 9, back: 'right' }, { type: 'bay', label: '4', x: 0, y: 13, w: 39, h: 9, back: 'left' }] };
  fs.writeFileSync('/tmp/wall-bays.json', JSON.stringify(bayLay)); await d.setInputFiles('#d-dock-file', '/tmp/wall-bays.json'); await d.waitForTimeout(400);
  const bays = await d.evaluate(() => [...document.querySelectorAll('.dk-bay')].map(e => { const f = e.querySelector('.dk-bar i'), r = f && f.parentNode.getBoundingClientRect(), k = f && f.getBoundingClientRect(); return [e.className, e.textContent, f ? k.width / r.width : null, f ? r.right - k.right : null, getComputedStyle(e.firstChild).backgroundColor, e.firstChild.scrollHeight - e.firstChild.clientHeight]; }));
  ok('an empty trailer spot is red and says No trailer, also after its trailer is finished', bays[0][0].includes('dk-none') && bays[0][1] === 'No trailer' && /0\.18/.test(bays[0][4]), JSON.stringify(bays));
  ok('a docked trailer shows a loading bar and the pallets it needs, filling from the front', bays[1][0].includes('dk-load') && bays[1][1].includes('3/20') && bays[1][1].includes('Needs 17 more pallets') && Math.abs(bays[1][2] - 0.15) < 0.02 && bays[1][3] < 3 && bays[1][5] <= 0, JSON.stringify(bays));
  ok('a door that is not on the map is called out', (await d.textContent('.d-w-drow')).includes('Door 77, not on the map'));
  ok('header and pace band stay on the dock screen', await d.isVisible('.d-clock') && await d.isVisible('.d-band'));
  await d.click('[data-act=cyc-pause]'); await d.waitForTimeout(11500);
  ok('Hold keeps the screen', (await scr()) === 'dock');
  await d.keyboard.press('ArrowRight'); await d.waitForTimeout(100);
  ok('arrow keys change the screen', (await scr()) === 'trends' && (await d.textContent('.d-w-trends')).includes('Inventory'));
  await d.click('[data-act=cyc-pause]'); await d.evaluate(() => WSHDash.fx('done', 1, { n: 55, segs: [], dur: 1000 })); await d.waitForTimeout(1200);
  ok('a finished trailer brings Main back', (await scr()) === 'main');
  for (const [w, h] of [[1920, 1080], [1366, 768]]) for (const s of ['dock', 'trends', 'main']) { await d.setViewportSize({ width: w, height: h }); await d.click('[data-scr=' + s + ']'); await d.waitForTimeout(150); const o = await d.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]); ok(s + ' fits ' + w + 'x' + h, o[0] <= 1 && o[1] <= 1, o.join()); }

  await d.setInputFiles('#d-import', sf).catch(() => {});
  const old = JSON.parse(JSON.stringify(snap)); old.v = 1.1; old.at += 60000; old.seq = snap.seq + 1000; delete old.x.load; delete old.shift.door; delete old.shift.upDoor; delete old.shift.upTrailer; old.shift.trailers.forEach(t => delete t.door); if (old.x.stock) delete old.x.stock.items;
  const r = await d.evaluate(o => WSHDash.take(o, 'file'), old); await d.click('[data-scr=trends]'); await d.waitForTimeout(150);
  const oldTxt = await d.textContent('.d-w-trends'); await d.click('[data-scr=dock]'); await d.waitForTimeout(150);
  ok('a phone still on the older version works and says what is missing', r.ok && (!snap.x.stock || oldTxt.includes('Needs v')) && oldTxt.includes('Load time per trailer') && (await d.textContent('.d-w-drow')).includes('No door entered'));

  await d.keyboard.press('Escape'); await d.click('#d-wset');
  ok('the screen is kept on by default, offline, and setup says so', await d.isChecked('#d-awake') && (await d.textContent('#d-awake-s')).includes('Screen stays on') && (await d.textContent('#d-screen')).includes('Screen stays on'), await d.textContent('#d-awake-s'));
  await d.screenshot({ path: SHOTS + '/wall-awake.png' });
  await d.click('#d-awake'); await d.waitForTimeout(150);
  ok('turning it off lets the screen sleep', (await d.textContent('#d-awake-s')).includes('Screen can sleep'));
  await d.reload(); await d.waitForTimeout(500); await d.keyboard.press('Escape'); await d.click('#d-wset');
  ok('the choice survives a reload', !(await d.isChecked('#d-awake')) && (await d.textContent('#d-screen')).includes('Screen can sleep'));
  await d.evaluate(() => { window.realReq = WakeLock.prototype.request; WakeLock.prototype.request = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await d.click('#d-awake'); await d.waitForTimeout(150); await d.click('#d-wshow'); await d.waitForTimeout(300);
  ok('a refused request is called out on the wallboard', await d.isVisible('.d-w-awake'));
  await d.evaluate(() => { WakeLock.prototype.request = window.realReq; }); await d.keyboard.press('Shift'); await d.waitForTimeout(300);
  ok('the warning clears once the Mac allows it', !(await d.locator('.d-w-awake').count()));

  if (SERVE) {
    await lc.setOffline(false);
    const files = ['js/version.js', 'sw.js'].map(x => path.join(SERVE, x)), keep = files.map(x => fs.readFileSync(x, 'utf8')), cur = keep[1].match(/VERSION = "([^"]+)"/)[1];
    files.forEach((x, i) => fs.writeFileSync(x, keep[i].replace('"' + cur + '"', '"9.9"')));
    await d.evaluate(() => navigator.serviceWorker.getRegistration().then(g => g.update()));
    await d.waitForSelector('#d-main [data-act=upd]', { timeout: 15000 }).catch(() => {});
    ok('the wallboard itself shows Update when a new version is ready', await d.isVisible('#d-main [data-act=upd]'));
    await d.keyboard.press('Escape'); await d.setViewportSize({ width: 1024, height: 600 }); await d.waitForTimeout(300);
    ok('Update is on screen in the dashboard without scrolling', await d.evaluate(() => { const r = document.getElementById('d-upd').getBoundingClientRect(); return scrollY === 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }));
    await d.click('#d-wall'); await d.waitForTimeout(200);
    await Promise.all([d.waitForNavigation({ timeout: 15000 }).catch(() => {}), d.click('#d-main [data-act=upd]')]);
    await d.waitForTimeout(800);
    ok('updating keeps the shift, layout and choices', (await d.textContent('#d-ver')) === 'v9.9' && await d.isVisible('.d-cyc') && (await d.evaluate(() => Object.keys(WSHDash.recs()).length)) === 1);
    files.forEach((x, i) => fs.writeFileSync(x, keep[i]));
  }
  ok('no page errors', errs.length === 0, errs.join(' | '));
  console.log(out.join('\n'));
  const fails = out.filter(l => l.startsWith('FAIL')).length;
  console.log(`\n${out.length - fails}/${out.length} passed`);
  await b.close();
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e.message); process.exit(1); });

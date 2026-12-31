const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS_DIR || '/tmp/shots';
const out = [];
const ok = (n, c, x) => out.push((c ? 'PASS ' : 'FAIL ') + n + (x != null ? ' :: ' + x : ''));
const T = s => new Date(s + '-06:00');
const SCHED = { pattern: 'DDDOOOOOOONNNO', anchor: '2026-12-07', anchorDay: 0, dayStart: '07:00', nightStart: '19:00', hours: 12 };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errs = [];
  async function phone() {
    const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'America/Chicago', locale: 'en-US' });
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: T('2026-12-06T12:00:00') });
    await p.goto(BASE);
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
    await p.waitForTimeout(400);
    await p.evaluate(s => new Promise(r => { const q = indexedDB.open('warehouse-shift-hub'); q.onsuccess = () => { const t = q.result.transaction('meta', 'readwrite'); t.objectStore('meta').put({ key: 'schedule', value: s }); t.objectStore('meta').put({ key: 'backupReminders', value: false }); t.oncomplete = () => { q.result.close(); r(); }; }; }), SCHED);
    await ctx.setOffline(true);
    const h = {
      p, ctx,
      open: async when => { await p.clock.setSystemTime(T(when)); await p.goto(BASE); await p.waitForTimeout(700); },
      wake: async when => { await p.clock.setSystemTime(T(when)); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300); },
      start: async n => { await p.click('#pre-skip'); await p.fill('#sl-add', '101'); await p.click('#flow-next'); await p.waitForTimeout(200); await h.count(n); },
      count: async n => { for (let i = 0; i < n; i++) { await p.click('#add1'); if (await p.isVisible('#home-tdone')) await p.click('#dock-back'); } await p.waitForTimeout(150); },
      vis: s => p.isVisible(s), text: s => p.textContent(s),
      state: () => p.evaluate(() => WSHApp.state()), shifts: () => p.evaluate(() => WSHApp.shifts()),
      time: ms => p.evaluate(x => new Date(x).toLocaleString('en-US', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }), ms),
      shot: async n => { await p.evaluate(() => { document.getElementById('toasts').innerHTML = ''; }); await p.screenshot({ path: SHOTS + '/' + n + '.png' }); }
    };
    return h;
  }

  let h = await phone(), p = h.p;
  await h.open('2026-12-07T06:45:00'); await h.start(5);
  await p.click('#tab-home'); await h.wake('2026-12-07T18:20:00');
  ok('no end banner 40 minutes out', !(await h.vis('#end-soon')));
  await h.wake('2026-12-07T18:42:00');
  ok('Home banner inside the last 30 minutes', await h.vis('#end-soon') && (await h.text('#banners')).includes('Shift ends at 7:00 PM') && (await h.text('#banners')).includes('18 min left'), await h.text('#banners'));
  await h.shot('se1-banner');
  await h.open('2026-12-07T21:05:00');
  ok('reopened after the end, offline: three choices', await h.vis('#dlg-end[open]') && (await h.text('#se-b')).includes('2 h 5 min ago'), await h.text('#se-b'));
  await h.shot('se2-choices');
  await h.open('2026-12-07T21:06:00');
  ok('closing the app without choosing asks again', await h.vis('#dlg-end[open]'));
  await p.click('#se-end'); await p.waitForTimeout(200);
  ok('review runs to the scheduled end', (await h.text('#rev-body')).includes('6:45 AM to 7:00 PM') && await h.vis('#rev-save'), await h.text('#rev-body'));
  await h.shot('se3-review');
  await h.open('2026-12-07T21:20:00');
  ok('review survives a reload with the same end', await h.vis('#home-review') && (await h.text('#rev-body')).includes('to 7:00 PM') && !(await h.vis('#dlg-end[open]')));
  await p.click('#rev-save'); await p.waitForTimeout(400);
  let s = (await h.shifts())[0];
  ok('saved at 7:00 PM, marked on schedule', s && s.pallets === 5 && (await h.time(s.endedAt)) === '12/7, 7:00 PM' && s.ended === 'schedule', s && s.ended);

  await h.open('2026-12-08T06:50:00'); if (!(await h.vis('#pre-skip'))) await p.click('#auto-go');
  await h.start(8);
  await h.open('2026-12-08T19:10:00'); await p.click('#se-fix'); await p.waitForTimeout(150);
  ok('correct times opens with start and scheduled end', (await p.inputValue('#tm-s')) === '2026-12-08T06:50' && (await p.inputValue('#tm-e')) === '2026-12-08T19:00');
  await p.fill('#tm-e', '2026-12-08T06:00');
  ok('end before start is refused', await p.isDisabled('#tm-ok') && (await h.text('#tm-i')).includes('after the start'));
  await p.click('#tm-x'); await p.waitForTimeout(150);
  ok('Back returns to the choices, nothing changed', await h.vis('#dlg-end[open]') && !(await h.state()).timeEdits);
  await p.click('#se-fix'); await p.fill('#tm-s', '2026-12-08T06:30'); await p.fill('#tm-e', '2026-12-08T21:00'); await p.waitForTimeout(100);
  await h.shot('se4-times');
  await p.click('#tm-ok'); await p.waitForTimeout(250);
  ok('a later end keeps the shift running', !(await h.vis('dialog[open]')) && await h.vis('#add1') && (await h.time((await h.state()).shiftEnd)) === '12/8, 9:00 PM');
  await h.count(1);
  await p.click('#undo'); await p.waitForTimeout(100);
  ok('Undo takes back the pallet, not the corrected times', (await h.state()).cnt === 8 && !!(await h.state()).shiftEnd);
  await h.open('2026-12-08T20:00:00');
  ok('no prompt before the corrected end', !(await h.vis('#dlg-end[open]')));
  await p.clock.setSystemTime(T('2026-12-08T21:01:00')); await p.clock.runFor(31000); await p.waitForTimeout(200);
  ok('app left open: prompt comes at the corrected end', await h.vis('#dlg-end[open]') && (await h.text('#se-t')).includes('9:00 PM'));
  await p.click('#se-end'); await p.click('#rev-save'); await p.waitForTimeout(400);
  s = (await h.shifts())[1];
  ok('saved as corrected with the old times kept', s.ended === 'corrected' && s.timeEdits.length === 1 && (await h.time(s.startedAt)) === '12/8, 6:30 AM');

  await h.open('2026-12-09T06:50:00'); if (!(await h.vis('#pre-skip'))) await p.click('#auto-go');
  await h.start(15);
  await h.open('2026-12-09T19:20:00'); await p.click('#se-keep'); await h.count(12);
  await p.click('#trbtn'); await h.wake('2026-12-09T19:55:00');
  ok('prompt comes over an open popup after unlocking', await h.vis('#dlg-end[open]') && (await h.text('#se-b')).includes('12 pallets counted after'), await h.text('#se-b'));
  await p.click('#se-end'); await p.waitForTimeout(200);
  ok('review flags overtime and closes the popup', (await h.text('#rev-ot')).includes('12 pallets after 7:00 PM') && !(await h.vis('dialog[open]')));
  await h.shot('se5-overtime');
  await p.click('#rev-move'); ok('review shows what stays when moving', (await h.text('#rev-body')).includes('15 of 80')); await h.shot('se6-moving'); await p.click('#rev-save'); await p.waitForTimeout(400);
  s = (await h.shifts())[2]; let L = await h.state();
  ok('one tap moves overtime to the next shift, none lost', s.pallets === 15 && s.open.cnt === 15 && !s.ot && L.log.length === 1 && L.log[0].carried === 15 && L.cnt === 7 && await h.vis('#add1'), s.pallets + ' + ' + (L.log[0].total - L.log[0].carried + L.cnt));
  await h.open('2026-12-09T20:00:00'); L = await h.state();
  ok('the moved shift survives a reload', L.cnt === 7 && L.log.length === 1);
  await p.click('#tab-home'); await p.click('#home-end'); await p.click('#rev-times'); await p.waitForTimeout(100);
  ok('times can be corrected from any review', await h.vis('#dlg-times[open]')); await p.click('#tm-x');
  await p.click('#flow-next'); await p.click('#flow-next'); await p.click('#nt-none'); await p.waitForTimeout(400);

  await h.open('2026-12-17T19:00:00'); if (!(await h.vis('#pre-skip'))) await p.click('#auto-go');
  await h.start(6);
  await h.open('2026-12-18T07:10:00'); await p.click('#se-keep'); await h.count(3);
  await h.open('2026-12-18T07:45:00'); await p.click('#se-end'); await p.click('#rev-save'); await p.waitForTimeout(400);
  s = (await h.shifts()).slice(-1)[0];
  ok('night shift: overtime kept and flagged', s.pallets === 9 && s.ot === 3 && (await h.time(s.endedAt)) === '12/18, 7:00 AM', s.ot);
  await p.click('#tab-log'); await p.click('[data-lm=past]'); await p.waitForTimeout(200);
  const log = await h.text('#pastlist');
  ok('log marks how shifts ended', log.includes('Ended on schedule') && log.includes('Times corrected') && log.includes('3 overtime'));
  await h.shot('se7-log');
  ok('no sideways scroll', await p.evaluate(() => [...document.querySelectorAll('.m-scroll')].every(v => v.scrollWidth <= v.clientWidth)));
  await h.ctx.close();

  h = await phone(); p = h.p;
  await h.open('2026-12-07T06:45:00'); await h.start(5);
  await h.open('2026-12-08T19:30:00'); await p.waitForTimeout(300);
  ok('more than 24 hours past the end: closed at the scheduled time', !(await h.vis('#dlg-end[open]')) && (await h.shifts()).length === 1 && (await h.time((await h.shifts())[0].endedAt)) === '12/7, 7:00 PM' && await h.vis('#ac-undo'), await h.text('#banners'));
  await h.shot('se8-auto-closed');
  await h.open('2026-12-09T08:00:00');
  ok('undo is still offered after a reload, and shift setup waits for it', await h.vis('#ac-undo') && !(await h.vis('#home-pre')));
  await p.click('#ac-undo'); await p.waitForTimeout(400);
  L = await h.state();
  ok('undo brings the shift back with its counts and asks what to do', L.cnt === 5 && await h.vis('#dlg-end[open]') && (await h.shifts())[0].status === 'reopened');
  await h.open('2026-12-09T08:05:00');
  ok('an undone auto-close does not repeat', await h.vis('#dlg-end[open]') && (await h.state()).cnt === 5);
  await p.click('#se-end'); await p.click('#rev-save'); await p.waitForTimeout(400);
  const live = (await h.shifts()).filter(x => !x.archivedAt);
  ok('ending it counts the shift once', live.length === 1 && live[0].pallets === 5);
  await h.ctx.close();

  h = await phone(); p = h.p;
  await h.open('2026-12-07T06:45:00'); await h.start(0);
  await h.open('2026-12-07T19:30:00');
  ok('empty shift: says nothing to save', (await h.text('#se-b')).includes('Nothing was counted'));
  await p.click('#se-end'); await p.waitForTimeout(400);
  ok('empty shift ends without a record', (await h.shifts()).length === 0 && !(await h.state()).shiftStart && await h.vis('#home-main'));
  ok('whole run was offline', !(await p.evaluate(() => navigator.onLine)));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close();
  console.log(out.join('\n'));
  console.log(out.filter(x => x.startsWith('PASS')).length + '/' + out.length + ' passed');
})().catch(e => { console.log(out.join('\n')); console.log('CRASH', e.message); process.exit(1); });

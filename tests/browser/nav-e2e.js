const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8765/';
const SHOTS = process.env.SHOTS_DIR || '/tmp/shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const out = [];
const ok = (name, cond, extra) => { out.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' :: ' + extra : '')); };
(async () => {
  const b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.addLocatorHandler(p.locator('#dlg-edit[open][data-mode=nexttr]'), async () => { await p.click('#ov-c'); });
  await p.addLocatorHandler(p.locator('#dlg-depart[open]'), async () => { await p.click('#dp-skip'); });
  await p.goto(BASE);
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
  await ctx.setOffline(true); await p.reload(); await p.waitForTimeout(600);
  const T = () => p.textContent('#tool-title');
  const tab = () => p.$eval('#tabs [aria-current=page]', e => e.dataset.tab);
  const depth = () => p.evaluate(() => (history.state && history.state.depth) || 0);
  const w = ms => p.waitForTimeout(ms || 200);
  const swipe = async () => { await p.evaluate(() => history.back()); await w(300); };
  const shot = n => p.screenshot({ path: SHOTS + '/nav-' + n + '.png' });

  await p.click('#home-start'); await w();
  ok('shift setup hides the tab bar and offers Back to Home', await T() === 'Take inventory' && await p.isHidden('#tabs') && (await p.textContent('#dock-back')).trim() === 'Back to Home');
  await p.click('#inv-skip'); await w(); await swipe();
  ok('edge swipe in setup goes back one step', await T() === 'Take inventory' && (await p.textContent('#inv-skip')) === 'Skip inventory');
  await p.click('#dock-back'); await w();
  ok('Back from step 1 leaves setup without starting a shift', await T() === 'Shift Buddy' && await p.isVisible('#tabs') && (await p.textContent('#home-start-t')) === 'Start shift' && await depth() === 0);
  await p.click('#home-start'); await p.click('#inv-skip'); await p.click('#ld-none'); await w(300);
  ok('finishing setup lands on Count with no history left over', await T() === 'Count' && await tab() === 'count' && await p.isHidden('#dock') && await depth() === 0);

  await p.click('#tab-lots');
  for (const l of ['0101', '0102']) { await p.fill('#lot-add', l); await p.click('#lot-add-btn'); }
  await p.click('#tab-count'); for (let i = 0; i < 5; i++) await p.tap('#add5');
  await w(4500); await shot('count');
  const pace = [await p.isVisible('#pace-chip'), (await p.locator('#pace-chip svg').count()) === 1, /On pace|Behind|Pace soon/.test(await p.textContent('#pace-chip'))];
  const stats = await p.evaluate(() => { const c = document.getElementById('pace-chip').getBoundingClientRect(), m = document.querySelector('.m-appbar-meta').getBoundingClientRect(); return c.right <= m.left && m.right <= innerWidth; });
  pace.push(stats);
  const chip = async h => { await p.evaluate(x => { WSHApp.state().shiftStart = Date.now() - x * 3600000; }, h); await p.click('#tab-home'); const row = await p.textContent('#home-status [data-go=pace]'); await p.click('#tab-count'); await w(); return [(await p.textContent('#pace-chip')).trim(), row]; };
  const slow = await chip(8); ok('8 hours in with 25 pallets reads Behind on Count and Home', slow[0] === 'Behind' && slow[1].includes('Behind') && slow[1].includes('need '), slow.join(' | ')); await shot('count-behind');
  const fast = await chip(2); ok('2 hours in with 25 pallets reads On pace on Count and Home', fast[0] === 'On pace' && fast[1].includes('On pace'), fast.join(' | ')); await shot('count');
  await p.click('.m-quick [data-go=down]'); await p.click('[data-dn="Break"]'); await w(); await p.click('#dock-back'); await w();
  ok('downtime shows Down on Count until the line runs again', (await p.textContent('#pace-chip')).trim() === 'Down');
  await p.click('.m-quick [data-go=down]'); await p.click('#dn-stop'); await w(); await p.click('#dock-back'); await w();
  await p.click('#pace-chip'); await w(); pace.push(await T() === 'Pace' && (await p.textContent('#dock-back')).trim() === 'Back to Count'); await p.click('#dock-back'); await w();
  await p.click('.m-quick [data-go=down]'); await w();
  ok('Downtime opens from Count in one tap', await T() === 'Downtime' && await tab() === 'count' && (await p.textContent('#dock-back')).trim() === 'Back to Count');
  await swipe(); ok('edge swipe returns to Count', await T() === 'Count');
  await p.click('[data-tq=plan]'); await p.click('#tq-all'); await w();
  ok('Plan, All trailers opens Projections with Back to Count', await T() === 'Projections' && (await p.textContent('#dock-back')).trim() === 'Back to Count');
  await p.click('#dock-back'); await w(); ok('Back returns to Count', await T() === 'Count');

  for (const t of ['home', 'count', 'lots', 'log', 'tools']) { await p.click('#tab-' + t); await w(60); if (await tab() !== t || await p.isVisible('#dock')) ok('tab ' + t, false); }
  await shot('tools');
  const fit = await p.$eval('#tool-tools', e => [e.scrollHeight, e.clientHeight]);
  ok('Tools shows all 12 without scrolling', fit[0] <= fit[1] && await p.locator('#tool-tools [data-app]').count() === 12, fit.join('/'));
  await p.setViewportSize({ width: 375, height: 667 }); await w();
  const se = await p.$eval('#tool-tools', e => [e.scrollHeight, e.clientHeight]);
  ok('Tools fits the smallest phone too', se[0] <= se[1], se.join('/'));
  await p.setViewportSize({ width: 393, height: 852 });

  const bad = [];
  for (const el of await p.$$eval('#tool-tools [data-app]', e => e.map(x => [x.dataset.app, x.querySelector('.m-app-n').textContent]))) {
    await p.click('[data-app=' + el[0] + ']'); await w(60);
    if (await T() !== el[1] || (await p.textContent('#dock-back')).trim() !== 'Back to Tools') bad.push(el[0] + '=' + await T());
    await p.click('#dock-back'); await w(120); if (await T() !== 'Tools') bad.push(el[0] + ' back');
  }
  ok('every tool: same name on icon and screen, Back to Tools works', !bad.length, bad.join(' '));

  await p.click('[data-app=check]'); await p.click('[data-swap=equip]:visible'); await w();
  ok('Checks holds the equipment check, Back still goes to Tools', await T() === 'Checks' && await p.isVisible('#eq-all') && (await p.textContent('#dock-back')).trim() === 'Back to Tools');
  await shot('checks');
  await p.click('#dock-back'); await p.click('[data-app=settings]'); await p.click('[data-swap=setup]:visible'); await w();
  ok('Settings holds trailer and goal setup', await T() === 'Settings' && await p.isVisible('#s-goal')); await shot('settings');
  await p.click('#tab-tools'); await p.click('[data-app=stock]'); await p.click('#stock-count'); await w();
  ok('Take inventory offers Back to Inventory', (await p.textContent('#dock-back')).trim() === 'Back to Inventory' && await p.isVisible('#tabs'));
  await swipe(); ok('swipe one level', await T() === 'Inventory'); await swipe(); ok('swipe second level', await T() === 'Tools');

  await p.click('[data-app=notes]'); await p.click('#nt-new'); await p.fill('#nt-issues', 'Dock 4 light out'); await shot('note'); await p.click('#dock-back'); await w();
  ok('Back from a note keeps the draft', await T() === 'Handoff Notes' && await p.isVisible('#nt-new') && (await p.textContent('#nt-new')).includes('Continue draft'));
  await p.click('#nt-new'); await p.click('#tab-count'); await w(); await p.click('#tab-tools'); await p.click('[data-app=notes]'); await p.click('#nt-new');
  ok('leaving by tab keeps the draft too', (await p.inputValue('#nt-issues')) === 'Dock 4 light out');

  await p.click('#tab-tools'); await p.click('[data-app=settings]'); await w(); await p.evaluate(() => { document.getElementById('tool-settings').scrollTop = 300; });
  await p.click('#tab-home'); await w(); await shot('home');
  ok('jumping from a tool to a tab clears the history', await depth() === 0);
  pace.push(await p.locator('#home-status [data-go=pace] .badge svg').count() === 1);
  await p.click('#home-gauge'); await w(); ok('gauge opens Pace', await T() === 'Pace' && (await p.textContent('#dock-back')).trim() === 'Back to Home');
  await p.click('#dock-back'); await w(); await p.click('#home-status [data-go=log]'); await w(); ok('Trailers done opens Log', await T() === 'Log' && await tab() === 'log');
  await p.click('#tab-home'); await p.click('#home-status [data-go=count]'); await w(); ok('Loading opens Count', await T() === 'Count');
  await p.click('#tab-lots'); await p.click('#strip [data-go=settings]'); await w(); ok('backup status opens Settings with Back to Lots', await T() === 'Settings' && await p.isVisible('#backup-status') && (await p.textContent('#dock-back')).trim() === 'Back to Lots');
  await p.reload(); await w(900);
  ok('reload inside a tool mid-shift opens Count with clean history', await T() === 'Count' && await p.isHidden('#dock') && await depth() === 0, String(await depth()));
  await p.click('[data-tq=bol]'); await p.click('#tq-x'); await w();

  await p.click('#tab-tools'); await p.click('[data-app=stock]'); await p.click('#dock-back'); await p.click('[data-app=trends]'); await p.click('#tab-home'); await p.click('#home-gauge'); await w(500);
  ok('fast taps keep screen and history in step', await T() === 'Pace' && await depth() === 1, String(await depth()));
  await p.click('#tab-home'); await p.click('#home-end'); await p.click('#cf-ok'); await w(500);
  ok('End shift opens the note with Back to Handoff Notes', await p.isVisible('#nt-compose') && (await p.textContent('#dock-back')).trim() === 'Back to Handoff Notes');
  await p.click('#tab-home'); await p.click('#home-status [data-go=last]'); await w();
  ok('Last shift opens it in Log, Past shifts', await T() === 'Log' && await p.isVisible('#lm-past') && await p.isVisible('#pastlist'));
  const small = await p.$$eval('#tabs button', e => e.map(x => x.getBoundingClientRect()).filter(r => r.height < 44 || r.width < 44).length);
  ok('tab targets are at least 44 px', small === 0);
  ok('pace shows icon and text on Count and Home', pace.every(Boolean), JSON.stringify(pace));
  ok('no page errors', !errs.length, errs.join('; '));
  await b.close();
  console.log(out.join('\n'));
  const f = out.filter(x => x.startsWith('FAIL')).length;
  console.log(`${out.length - f}/${out.length} passed`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log(out.join('\n')); console.error(e); process.exit(1); });

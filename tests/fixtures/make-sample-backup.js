const M = require('../../src/js/model.js');
global.WSHModel = M;
const X = require('../../src/js/migrate.js');
let seed = 7;
const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
const shifts = [];
const base = Date.UTC(2026, 10, 20, 11, 0, 0);
let lot = 100;
for (let d = 0; d < 24; d++) {
  const day = Math.floor(d / 2) * 2 + (d % 2 ? 1 : 0);
  const start = base + day * 86400000 + (d % 2 ? 12 * 3600000 : 0);
  const L = M.fresh();
  M.saveList(L, [lot, lot + 1, lot + 2, lot + 3].map(n => 'L-' + n).join('\n'));
  lot += 4;
  let t = start;
  const trailers = 6 + Math.floor(rnd() * 5);
  const pace = 0.8 + rnd() * 0.5 + (new Date(start).getUTCDay() === 1 ? 0.2 : 0);
  for (let k = 0; k < trailers; k++) {
    for (let p = 0; p < 20; p++) {
      t += Math.round((90 + rnd() * 60) * pace * 1000);
      const r = M.add(L, 1, t);
      if (r.needLot) { M.switchLot(L, 'L-' + (lot++), 0); }
    }
    t += Math.round((5 + rnd() * 10) * 60000);
  }
  if (rnd() < 0.3) { M.add(L, 7, t + 600000); M.closeTrailer(L, t + 900000); }
  M.PRE.forEach(p => { if (rnd() < 0.85) L.checks.pre[p[0]] = true; });
  M.POST.forEach(p => { if (rnd() < (p[0] === 'post-sweep' ? 0.4 : 0.75)) L.checks.post[p[0]] = true; });
  const rec = M.toRecord(L, t + 1800000, 'saved');
  rec.id = 'sample-' + d;
  shifts.push(rec);
}
const b = X.buildBackup({}, null, shifts, [], base + 30 * 86400000, 'sample');
require('fs').writeFileSync(process.argv[2], JSON.stringify(b));
console.log(shifts.length, 'shifts');

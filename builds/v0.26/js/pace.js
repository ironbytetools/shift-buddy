(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);
  var HOUR = 3600000;

  function start(L) { return L.shiftStart || (L.log.length ? L.log[0].start : null) || L.tStart || null; }

  function rate(L, now) {
    var s = start(L), p = M.shiftPallets(L), el = s ? now - s : 0;
    return { start: s, pallets: p, elapsed: el, perHour: el >= 5 * 60000 && p > 0 ? p / (el / HOUR) : null };
  }

  function projectEnd(L, now, hours) {
    var r = rate(L, now);
    if (!r.start) return null;
    var end = r.start + hours * HOUR, left = Math.max(0, end - now);
    return { end: end, left: left, projected: r.perHour == null ? null : Math.round(r.pallets + r.perHour * left / HOUR), perHour: r.perHour, pallets: r.pallets };
  }

  function timeToGoal(L, now, goal, hours) {
    var r = rate(L, now);
    if (!r.start) return null;
    var end = r.start + hours * HOUR;
    if (r.pallets >= goal) return { met: true };
    if (r.perHour == null) return { unknown: true };
    var at = now + (goal - r.pallets) / r.perHour * HOUR;
    return { at: at, byEnd: at <= end, end: end, need: goal - r.pallets, needRate: end > now ? (goal - r.pallets) / ((end - now) / HOUR) : null };
  }

  function trailerVsAvg(L, now) {
    var full = L.log.filter(function (t) { return t.dur > 0 && t.note !== "closed early" && !t.carried && t.total >= L.tsz; });
    if (!full.length || !L.tStart || L.cnt <= (L.carried || 0)) return null;
    var avg = full.reduce(function (a, t) { return a + t.dur; }, 0) / full.length;
    var own = L.cnt - Math.min(L.carried || 0, L.cnt), elapsed = now - L.tStart, expected = avg * own / L.tsz;
    return { avg: avg, elapsed: elapsed, expected: expected, diff: elapsed - expected, projected: own > 0 ? elapsed / own * (L.tsz - (L.carried || 0)) : null };
  }

  function spread(out, from, to, n) {
    if (!(n > 0) || !(to > from)) return;
    var per = n / (to - from), t = from;
    while (t < to) {
      var h = Math.floor(t / HOUR) * HOUR, next = Math.min(to, h + HOUR);
      out[h] = (out[h] || 0) + per * (next - t);
      t = next;
    }
  }

  function byHour(L, now, tzOffsetMs) {
    var off = tzOffsetMs || 0, acc = {};
    L.log.forEach(function (t) { if (t.start && t.end) spread(acc, t.start - off, t.end - off, M.own(t)); });
    var own = L.cnt - Math.min(L.carried || 0, L.cnt);
    if (L.tStart && own > 0) spread(acc, L.tStart - off, Math.max(now, L.tStart + 1) - off, own);
    return Object.keys(acc).map(Number).sort(function (a, b) { return a - b; }).map(function (h) { return { start: h + off, pallets: acc[h] }; });
  }

  var P = { HOUR: HOUR, start: start, rate: rate, projectEnd: projectEnd, timeToGoal: timeToGoal, trailerVsAvg: trailerVsAvg, byHour: byHour };
  root.WSHPace = P;
  if (typeof module !== "undefined" && module.exports) module.exports = P;
})(typeof self !== "undefined" ? self : this);

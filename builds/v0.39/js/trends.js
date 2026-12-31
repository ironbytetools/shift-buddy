(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);
  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var RANGES = { "7": 7, "30": 30, "all": null };

  function inRange(shifts, range, now) {
    var days = RANGES[range];
    return shifts.filter(function (s) {
      if (s.archivedAt || s.status === "discarded") return false;
      return days == null || s.endedAt >= now - days * 86400000;
    }).sort(function (a, b) { return a.startedAt - b.startedAt; });
  }

  function timed(sh) {
    return sh.trailers.filter(function (t) { return t.dur && t.dur > 0 && !t.idle; });
  }

  function full(sh) {
    return timed(sh).filter(function (t) { return t.total >= sh.tsz && t.note !== "closed early" && !t.carried; });
  }

  function shiftStats(sh) {
    var tt = timed(sh), sd = 0, sp = 0;
    tt.forEach(function (t) { sd += t.dur; sp += M.own(t); });
    var ft = full(sh), fd = 0;
    ft.forEach(function (t) { fd += t.dur; });
    var pre = M.checkCount(sh.checks && sh.checks.pre, M.PRE), post = M.checkCount(sh.checks && sh.checks.post, M.POST);
    var lots = (sh.lots || []).filter(function (l) { return (sh.lotUsed || {})[l] > 0; });
    return {
      id: sh.id,
      startedAt: sh.startedAt,
      endedAt: sh.endedAt,
      pallets: sh.pallets,
      trailers: sh.trailers.length,
      pph: sd >= 60000 ? sp / (sd / 3600000) : null,
      avgFullMs: ft.length ? fd / ft.length : null,
      fullCount: ft.length,
      pre: pre,
      post: post,
      lots: lots
    };
  }

  function dayIndex(ms) { return (new Date(ms).getDay() + 6) % 7; }

  function byWeekday(rows) {
    var acc = DAYS.map(function () { return { n: 0, sum: 0, shifts: 0 }; });
    rows.forEach(function (r) {
      var a = acc[dayIndex(r.startedAt)];
      a.shifts++;
      if (r.pph != null) { a.n++; a.sum += r.pph; }
    });
    return DAYS.map(function (d, i) { return { day: d, pph: acc[i].n ? acc[i].sum / acc[i].n : null, shifts: acc[i].shifts }; });
  }

  function niceStep(span) {
    var steps = [1, 2, 5, 10, 15, 20, 30, 60];
    for (var i = 0; i < steps.length; i++) if (span / steps[i] <= 8) return steps[i];
    return 120;
  }

  function spread(shifts) {
    var mins = [];
    shifts.forEach(function (sh) { full(sh).forEach(function (t) { mins.push(t.dur / 60000); }); });
    if (!mins.length) return { bins: [], n: 0 };
    var lo = Math.min.apply(null, mins), hi = Math.max.apply(null, mins);
    var step = niceStep(hi - lo || 1);
    var start = Math.floor(lo / step) * step, end = Math.floor(hi / step) * step;
    var bins = [];
    for (var b = start; b <= end; b += step) bins.push({ from: b, to: b + step, n: 0 });
    mins.forEach(function (m) { bins[Math.min(bins.length - 1, Math.floor((m - start) / step))].n++; });
    var sorted = mins.slice().sort(function (a, b) { return a - b; });
    var q = function (p) { var i = (sorted.length - 1) * p, f = Math.floor(i); return sorted[f] + (sorted[Math.min(f + 1, sorted.length - 1)] - sorted[f]) * (i - f); };
    return { bins: bins, n: mins.length, median: q(0.5), p10: q(0.1), p90: q(0.9), min: lo, max: hi };
  }

  function checklist(shifts) {
    var miss = {};
    M.PRE.concat(M.POST).forEach(function (d) { miss[d[0]] = { id: d[0], label: d[1], list: M.PRE.indexOf(d) >= 0 ? "Pre" : "Post", missed: 0 }; });
    var preDone = 0, postDone = 0;
    shifts.forEach(function (sh) {
      var c = sh.checks || { pre: {}, post: {} };
      M.PRE.forEach(function (d) { if (c.pre && c.pre[d[0]]) preDone++; else miss[d[0]].missed++; });
      M.POST.forEach(function (d) { if (c.post && c.post[d[0]]) postDone++; else miss[d[0]].missed++; });
    });
    var n = shifts.length;
    return {
      prePct: n ? preDone / (n * M.PRE.length) : null,
      postPct: n ? postDone / (n * M.POST.length) : null,
      mostMissed: Object.keys(miss).map(function (k) { return miss[k]; }).filter(function (m) { return m.missed > 0; }).sort(function (a, b) { return b.missed - a.missed; }).slice(0, 3),
      shifts: n
    };
  }

  function rank(rows) {
    var r = rows.filter(function (x) { return x.pph != null; }).slice().sort(function (a, b) { return b.pph - a.pph; });
    if (r.length < 2) return { best: r.slice(0, 1), worst: [] };
    var k = Math.min(3, Math.floor(r.length / 2));
    return { best: r.slice(0, k), worst: r.slice(-k).reverse() };
  }

  function lotsRun(shifts) {
    var seen = {}, total = 0;
    shifts.forEach(function (sh) {
      (sh.lots || []).forEach(function (l) {
        var u = (sh.lotUsed || {})[l] || 0;
        if (u > 0) { total++; seen[l] = 1; }
      });
    });
    return { lotRuns: total, distinct: Object.keys(seen).length };
  }

  function summary(shifts, range, now) {
    var list = inRange(shifts, range, now);
    var rows = list.map(shiftStats);
    var sd = 0, sp = 0, fd = 0, fn = 0, pallets = 0;
    list.forEach(function (sh) {
      pallets += sh.pallets;
      timed(sh).forEach(function (t) { sd += t.dur; sp += t.total; });
      full(sh).forEach(function (t) { fd += t.dur; fn++; });
    });
    return {
      count: list.length,
      pallets: pallets,
      pph: sd >= 60000 ? sp / (sd / 3600000) : null,
      avgFullMs: fn ? fd / fn : null,
      rows: rows,
      weekday: byWeekday(rows),
      spread: spread(list),
      checklist: checklist(list),
      rank: rank(rows),
      lots: lotsRun(list)
    };
  }

  var T = { DAYS: DAYS, RANGES: RANGES, inRange: inRange, shiftStats: shiftStats, byWeekday: byWeekday, spread: spread, checklist: checklist, rank: rank, lotsRun: lotsRun, summary: summary };
  root.WSHTrends = T;
  if (typeof module !== "undefined" && module.exports) module.exports = T;
})(typeof self !== "undefined" ? self : this);

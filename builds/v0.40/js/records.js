(function (root) {
  var TR = root.WSHTrends || (typeof require !== "undefined" ? require("./trends.js") : null);

  function full(sh) { return (sh.trailers || []).filter(function (t) { return t.dur > 0 && !t.idle && t.total >= sh.tsz && t.note !== "closed early" && !t.carried; }); }

  function compute(shifts, goal) {
    var list = (shifts || []).filter(function (s) { return !s.archivedAt && s.pallets > 0; }).sort(function (a, b) { return a.endedAt - b.endedAt; });
    var r = { shifts: list.length, pallets: 0, trailers: 0, best: null, bestPph: null, fastest: null, most: null, streak: 0, bestStreak: 0, bestStreakEnd: null, goal: goal };
    var run = 0;
    list.forEach(function (s) {
      r.pallets += s.pallets; r.trailers += (s.trailers || []).length;
      if (!r.best || s.pallets > r.best.value) r.best = { value: s.pallets, at: s.startedAt || s.endedAt, id: s.id };
      var n = (s.trailers || []).length;
      if (!r.most || n > r.most.value) r.most = { value: n, at: s.startedAt || s.endedAt, id: s.id };
      var st = TR ? TR.shiftStats(s) : null;
      if (st && st.pph != null && (!r.bestPph || st.pph > r.bestPph.value)) r.bestPph = { value: st.pph, at: s.startedAt || s.endedAt, id: s.id };
      full(s).forEach(function (t) { if (!r.fastest || t.dur < r.fastest.value) r.fastest = { value: t.dur, at: t.end || s.endedAt, trailer: t.trailer, id: s.id }; });
      if (goal > 0 && s.pallets >= goal) { run++; if (run > r.bestStreak) { r.bestStreak = run; r.bestStreakEnd = s.endedAt; } } else run = 0;
    });
    r.streak = run;
    return r;
  }

  function beats(rec, live) {
    var out = [];
    if (!live) return out;
    if (rec.best && live.pallets > rec.best.value) out.push("best");
    if (live.fastest != null && rec.fastest && live.fastest < rec.fastest.value) out.push("fastest");
    return out;
  }

  var R = { compute: compute, beats: beats, full: full };
  root.WSHRecords = R;
  if (typeof module !== "undefined" && module.exports) module.exports = R;
})(typeof self !== "undefined" ? self : this);

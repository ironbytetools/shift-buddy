(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);

  function normChart(c) {
    if (!c || typeof c !== "object") return null;
    var bags = Number(c.bags), lbs = Number(c.lbs);
    if (!isFinite(bags) || !isFinite(lbs) || bags <= 0 || lbs <= 0) return null;
    return { bags: bags, lbs: lbs };
  }

  function weight(n, chart) { return Math.round(n * chart.lbs); }

  function byLot(segs) {
    var out = [], idx = {};
    segs.forEach(function (s) {
      if (!s.n) return;
      if (idx[s.lot] == null) { idx[s.lot] = out.length; out.push({ lot: s.lot, pallets: 0, ranges: [] }); }
      var o = out[idx[s.lot]];
      o.pallets += s.n;
      var r = M.rng(s);
      if (r) o.ranges.push(r);
    });
    return out;
  }

  function project(L, now) {
    var C = JSON.parse(JSON.stringify(L));
    var start = C.log.length, need = C.tsz - C.cnt;
    if (need <= 0) return { segs: C.segs.slice(), unknown: 0, added: 0 };
    if (C.needLot) return { segs: C.segs.slice(), unknown: need, added: 0 };
    M.add(C, need, now);
    var segs = C.log.length > start ? C.log[start].segs : C.segs;
    var got = M.sumSegs(segs);
    return { segs: segs, unknown: Math.max(0, C.tsz - got), added: got - L.cnt };
  }

  function bols(segs, trailerNo, date, chart) {
    return byLot(segs).map(function (x) {
      return { date: date, lot: x.lot, trailer: trailerNo, pallets: x.pallets, bags: chart ? x.pallets * chart.bags : null, lbs: chart ? weight(x.pallets, chart) : null, ranges: x.ranges };
    });
  }

  function fmtLbs(n) { return n == null ? "–" : n.toLocaleString("en-US") + " lbs"; }

  function bolText(b) {
    return ["Bill of lading", "Date: " + b.date, "Lot #: " + b.lot, "Trailer #: " + b.trailer, "Pallets: " + b.pallets, "Bags: " + (b.bags == null ? "–" : b.bags), "Total weight: " + fmtLbs(b.lbs)].join("\n");
  }

  function table(chart, max) {
    var rows = [];
    for (var n = 1; n <= max; n++) rows.push({ pallets: n, bags: n * chart.bags, lbs: weight(n, chart) });
    return rows;
  }

  var P = { normChart: normChart, weight: weight, byLot: byLot, project: project, bols: bols, bolText: bolText, fmtLbs: fmtLbs, table: table };
  root.WSHProjections = P;
  if (typeof module !== "undefined" && module.exports) module.exports = P;
})(typeof self !== "undefined" ? self : this);

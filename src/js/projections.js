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

  var UNK = "\u2063?";

  function isUnknown(lot) { return String(lot).indexOf(UNK) === 0; }

  function unknownIndex(lot) { return isUnknown(lot) ? parseInt(String(lot).slice(UNK.length), 10) : 0; }

  function forecast(L, count, now) {
    var C = JSON.parse(JSON.stringify(L)), out = [], unk = 0, guard = 0;
    if (!(C.tsz > 0) || !(C.lsz > 0)) return out;
    for (var k = 0; k < count; k++) {
      var no = C.trailer, loaded = C.cnt, done = null;
      while (!done && guard++ < 1000) {
        if (C.needLot) { unk++; M.switchLot(C, UNK + unk, 0); }
        var r = M.add(C, C.tsz - C.cnt, now);
        if (r.done) done = r.done;
      }
      if (!done) break;
      out.push({ trailer: no, loaded: loaded, current: k === 0, segs: done.segs });
    }
    return out;
  }

  function bols(segs, trailerNo, date, chart) {
    return byLot(segs).map(function (x) {
      return { date: date, lot: x.lot, unknown: isUnknown(x.lot), unknownIndex: unknownIndex(x.lot), trailer: trailerNo, pallets: x.pallets, bags: chart ? x.pallets * chart.bags : null, lbs: chart ? weight(x.pallets, chart) : null, ranges: x.ranges };
    });
  }

  function plan(L, chart, now) {
    var f = forecast(L, 1, now)[0];
    if (!f) return null;
    var have = {}, size = M.sumSegs(f.segs);
    byLot(L.segs).forEach(function (x) { have[x.lot] = x.pallets; });
    var bills = bols(f.segs, f.trailer, M.ymd(now), chart).map(function (b) {
      b.loaded = have[b.lot] || 0;
      b.left = b.pallets - b.loaded;
      return b;
    });
    return { trailer: f.trailer, segs: f.segs, bills: bills, size: size, bags: size * chart.bags, loaded: f.loaded, left: size - f.loaded, lbs: weight(size, chart), lbsLoaded: weight(f.loaded, chart), lbsLeft: weight(size, chart) - weight(f.loaded, chart), unknown: bills.some(function (b) { return b.unknown; }) };
  }

  function lotName(b) { return b.unknown ? (b.unknownIndex > 1 ? "Next lot +" + (b.unknownIndex - 1) : "Next lot") : b.lot; }

  function fmtLbs(n) { return n == null ? "–" : n.toLocaleString("en-US") + " lbs"; }

  function bolText(b) {
    return ["Bill of lading", "Date: " + b.date, "Lot #: " + (b.unknown ? "(not entered yet)" : b.lot), "Trailer #: " + b.trailer, "Pallets: " + b.pallets, "Bags: " + (b.bags == null ? "–" : b.bags), "Total weight: " + fmtLbs(b.lbs)].join("\n");
  }

  function table(chart, max) {
    var rows = [];
    for (var n = 1; n <= max; n++) rows.push({ pallets: n, bags: n * chart.bags, lbs: weight(n, chart) });
    return rows;
  }

  var P = { AHEAD: 6, DEFAULT_CHART: { bags: 30, lbs: 1653.75 }, normChart: normChart, weight: weight, byLot: byLot, project: project, forecast: forecast, plan: plan, isUnknown: isUnknown, lotName: lotName, bols: bols, bolText: bolText, fmtLbs: fmtLbs, table: table };
  root.WSHProjections = P;
  if (typeof module !== "undefined" && module.exports) module.exports = P;
})(typeof self !== "undefined" ? self : this);

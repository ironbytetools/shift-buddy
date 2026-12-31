(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);
  var LM = root.WSHLoadMap || (typeof require !== "undefined" ? require("./loadmap.js") : null);
  var KEEP_MS = 43200000;
  var STEPS = { start: ["s-pre", "s-inv", "s-tr", "s-lots"], end: ["e-rev", "e-post", "e-note"], done: ["t-done"] };

  function begin(kind, now, extra) {
    return Object.assign({ kind: kind, at: now, step: STEPS[kind][0], seen: [STEPS[kind][0]], v: {} }, extra || {});
  }

  function has(f, r) { return !!f && STEPS[f.kind].indexOf(r) >= 0; }

  function visit(f, r) {
    f.step = r;
    if (f.seen.indexOf(r) < 0) f.seen.push(r);
    return f;
  }

  function valid(f, running, now) {
    if (!f || !STEPS[f.kind] || STEPS[f.kind].indexOf(f.step) < 0 || !Array.isArray(f.seen) || !f.v || !(f.at <= now)) return false;
    if (f.kind === "start") return !running && now - f.at < KEEP_MS;
    return !!running;
  }

  function trail(f) {
    var s = STEPS[f.kind], at = s.indexOf(f.step);
    return s.filter(function (r, i) { return i <= at && (f.seen.indexOf(r) >= 0 || i === at); });
  }

  function started(f, ticked) {
    if (f.seen.length > 1 || ticked) return true;
    return Object.keys(f.v).some(function (k) { return f.v[k] !== ""; });
  }

  function lastShift(shifts) {
    return shifts.filter(function (s) { return !s.archivedAt && s.status !== "discarded"; }).sort(function (a, b) { return b.endedAt - a.endedAt; })[0] || null;
  }

  function carryLots(sh, ahead) {
    if (!sh) return { left: [], next: [] };
    var left = [], last = null;
    (sh.trailers || []).concat(sh.open ? [sh.open] : []).forEach(function (t) { (t.segs || []).forEach(function (s) { if (s.lot) last = s.lot; }); });
    if (last) left.push(last);
    (sh.lots || []).forEach(function (l) { if (left.indexOf(l) < 0 && ((sh.lotUsed || {})[l] || 0) < sh.lsz) left.push(l); });
    var next = [], cur = left[left.length - 1];
    for (var i = 0; cur && i < ahead; i++) {
      var n = M.nextLabel(cur);
      if (n === cur) break;
      if (left.indexOf(n) < 0) next.push(n);
      cur = n;
    }
    return { left: left, next: next };
  }

  function lotGroups(list, carry) {
    var seen = {};
    return [["Your lot list", list], ["From the last shift", carry.left], ["Next numbers", carry.next]].map(function (g) {
      return { label: g[0], lots: g[1].filter(function (l) { if (seen[l]) return false; seen[l] = 1; return true; }) };
    }).filter(function (g) { return g.lots.length; });
  }

  function trailerLot(cells) {
    var r = LM.runs(cells || []);
    return r.length ? r[r.length - 1].lot : null;
  }

  function placeTrailerLot(lots, was, is) {
    var out = lots.filter(function (l) { return l !== is && (l !== was || was === is); });
    if (is) out.unshift(is);
    return out;
  }

  function commitStart(L, o, now) {
    var lots = o.lots || [], first = lots[0];
    if (!first) return { error: "Add the first lot you will run." };
    var next = o.next === "" || o.next == null ? 1 : Math.floor(Number(o.next));
    if (!isFinite(next) || next < 1 || next > L.lsz) return { error: "The next pallet # must be 1 to " + L.lsz + "." };
    var tr = Math.floor(Number(o.trailer)), pallets = 0;
    if (LM.count(o.cells || [])) {
      var r = M.startLoaded(L, { trailer: o.trailer, segs: LM.toSegs(o.cells, next), next: next }, now);
      if (r.error) return r;
      pallets = r.pallets;
    } else {
      if (isFinite(tr) && tr >= 1) L.trailer = tr;
      L.lotLabel = first;
      L.used = next - 1;
      L.lotUsed[first] = L.used;
      L.needLot = false;
    }
    L.lots = lots.slice();
    L.door = M.normDoor(o.door);
    L.shiftStart = Math.min(o.at || now, now);
    return { ok: true, pallets: pallets };
  }

  var F = { STEPS: STEPS, KEEP_MS: KEEP_MS, begin: begin, has: has, visit: visit, valid: valid, trail: trail, started: started, lastShift: lastShift, carryLots: carryLots, lotGroups: lotGroups, trailerLot: trailerLot, placeTrailerLot: placeTrailerLot, commitStart: commitStart };
  root.WSHFlow = F;
  if (typeof module !== "undefined" && module.exports) module.exports = F;
})(typeof self !== "undefined" ? self : this);

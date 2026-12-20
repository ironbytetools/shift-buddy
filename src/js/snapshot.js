(function (root) {
  var FORMAT = "shift-buddy-snapshot";
  var V = 1;

  function own(t) { return Math.max(0, (t.total || 0) - (t.carried || 0)); }

  function segs(list) { return (list || []).map(function (s) { return { lot: String(s.lot), n: s.n | 0, from: s.from != null ? s.from : null }; }); }

  function build(L, o) {
    o = o || {};
    var at = o.now || Date.now(), log = L.log || [];
    var tot = 0, sd = 0, sp = 0, k = 0;
    var trailers = log.map(function (t) {
      tot += own(t);
      if (t.dur) { sd += t.dur; sp += own(t); k++; }
      return { n: t.trailer, total: t.total || 0, carried: t.carried || 0, start: t.start || null, end: t.end || null, dur: t.dur || null, segs: segs(t.segs) };
    });
    var carried = Math.min(L.carried || 0, L.cnt || 0);
    var pallets = tot + Math.max(0, (L.cnt || 0) - carried);
    var started = L.shiftStart || (log.length && log[0].start) || null;
    var used = L.lotUsed || {};
    return {
      format: FORMAT, v: V, app: o.app || "", at: at, seq: o.seq || 0, src: o.src || "",
      shift: {
        key: started ? "sh-" + started : "",
        startedAt: started, status: o.status || (started ? "live" : "idle"), endedAt: o.endedAt || null,
        pallets: pallets, goal: o.goal || 0, hours: o.hours || 0, tsz: L.tsz || 20, lsz: L.lsz || 32,
        open: (L.cnt || 0) > 0 || L.tStart ? { n: L.trailer, cnt: L.cnt || 0, carried: carried, start: L.tStart || null, segs: segs(L.segs) } : null,
        nextTrailer: L.trailer, needLot: !!L.needLot, lot: L.lotLabel != null ? String(L.lotLabel) : "",
        lots: (L.lots || []).map(function (l) { return { lot: String(l), used: used[l] || 0 }; }),
        trailers: trailers,
        pph: sd >= 60000 ? Math.round(sp / (sd / 3600000) * 10) / 10 : null,
        avgMs: k ? Math.round(sd / k) : null,
        down: o.down || null
      }
    };
  }

  function check(obj) {
    if (!obj || typeof obj !== "object") return { error: "Not a Shift Buddy snapshot." };
    if (obj.format !== FORMAT) return { error: "Not a Shift Buddy snapshot." };
    if (typeof obj.v !== "number" || obj.v < 1) return { error: "Snapshot version is missing." };
    if (Math.floor(obj.v) > V) return { error: "Made by a newer Shift Buddy (snapshot v" + obj.v + "). Update this dashboard." };
    var s = obj.shift;
    if (!s || typeof s !== "object" || !Array.isArray(s.trailers) || typeof s.pallets !== "number") return { error: "Snapshot is missing shift data." };
    if (!s.key) return { error: "No shift running in this snapshot." };
    return { ok: true, snap: obj };
  }

  function newer(a, b) {
    if (!b) return true;
    if (a.src && a.src === b.src && a.seq !== b.seq) return a.seq > b.seq;
    return a.at > b.at;
  }

  function file(snap) {
    var d = new Date(snap.at), p = function (n) { return String(n).padStart(2, "0"); };
    return "shift-buddy-snapshot-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes()) + ".json";
  }

  var api = { FORMAT: FORMAT, V: V, build: build, check: check, newer: newer, file: file };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WSHSnapshot = api;
})(typeof self !== "undefined" ? self : this);

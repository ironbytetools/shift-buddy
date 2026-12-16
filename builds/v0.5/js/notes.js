(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);
  var EQUIP = [["ok", "Equipment OK"], ["issue", "Issue, still running"], ["down", "Down"]];

  function unchecked(checks, defs) {
    return defs.filter(function (d) { return !(checks && checks[d[0]]); }).map(function (d) { return d[1]; });
  }

  function fromLive(L) {
    var queue = [], cur = L.lots.indexOf(L.lotLabel);
    L.lots.forEach(function (l, i) {
      var u = l === L.lotLabel && !L.needLot ? L.used : (L.lotUsed[l] || 0);
      if (u < L.lsz && (cur < 0 || i >= cur)) queue.push({ lot: l, used: u });
    });
    if (L.lots.indexOf(L.lotLabel) < 0 && !L.needLot) queue.unshift({ lot: L.lotLabel, used: L.used });
    return {
      source: "live",
      shiftId: null,
      trailer: L.cnt > 0 ? { trailer: L.trailer, cnt: L.cnt, tsz: L.tsz } : null,
      nextTrailer: L.trailer,
      lot: L.needLot ? null : { lot: L.lotLabel, next: L.used + 1, lsz: L.lsz },
      needLot: !!L.needLot,
      queue: queue,
      unchecked: { pre: unchecked(L.checks.pre, M.PRE), post: unchecked(L.checks.post, M.POST) },
      pallets: M.stats(L.log).tot + L.cnt,
      trailers: L.log.length
    };
  }

  function fromShift(sh) {
    var queue = [];
    (sh.lots || []).forEach(function (l) { var u = (sh.lotUsed || {})[l] || 0; if (u < sh.lsz) queue.push({ lot: l, used: u }); });
    return {
      source: "shift",
      shiftId: sh.id,
      trailer: sh.open ? { trailer: sh.open.trailer, cnt: sh.open.cnt, tsz: sh.tsz } : null,
      nextTrailer: sh.open ? sh.open.trailer : (sh.trailers.length ? sh.trailers[sh.trailers.length - 1].trailer + 1 : 1),
      lot: queue.length ? { lot: queue[0].lot, next: queue[0].used + 1, lsz: sh.lsz } : null,
      needLot: !queue.length,
      queue: queue,
      unchecked: { pre: unchecked(sh.checks && sh.checks.pre, M.PRE), post: unchecked(sh.checks && sh.checks.post, M.POST) },
      pallets: sh.pallets,
      trailers: sh.trailers.length
    };
  }

  function snapshot(L, shifts) {
    if (!M.isEmpty(L)) return fromLive(L);
    var saved = shifts.filter(function (s) { return !s.archivedAt && s.status !== "discarded"; }).sort(function (a, b) { return b.endedAt - a.endedAt; });
    if (saved.length) return fromShift(saved[0]);
    return fromLive(L);
  }

  function blankDraft() { return { equip: "ok", equipText: "", issues: "", left: "" }; }

  function isBlank(d) { return !d || (!String(d.equipText || "").trim() && !String(d.issues || "").trim() && !String(d.left || "").trim() && (d.equip || "ok") === "ok"); }

  function build(draft, snap, now) {
    return {
      id: M.newId("n", now),
      createdAt: now,
      updatedAt: now,
      equip: EQUIP.some(function (e) { return e[0] === draft.equip; }) ? draft.equip : "ok",
      equipText: String(draft.equipText || "").trim(),
      issues: String(draft.issues || "").trim(),
      left: String(draft.left || "").trim(),
      snapshot: snap,
      readAt: null,
      archivedAt: null
    };
  }

  function latestUnread(notes) {
    var live = notes.filter(function (n) { return !n.archivedAt; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    return live.length && !live[0].readAt ? live[0] : null;
  }

  function equipLabel(k) {
    for (var i = 0; i < EQUIP.length; i++) if (EQUIP[i][0] === k) return EQUIP[i][1];
    return EQUIP[0][1];
  }

  function normNote(n) {
    if (!n || typeof n !== "object" || !n.id) return null;
    var o = JSON.parse(JSON.stringify(n));
    o.id = String(o.id);
    o.createdAt = Number(o.createdAt) || 0;
    o.updatedAt = Number(o.updatedAt) || o.createdAt;
    o.equip = EQUIP.some(function (e) { return e[0] === o.equip; }) ? o.equip : "ok";
    ["equipText", "issues", "left"].forEach(function (k) { o[k] = o[k] ? String(o[k]) : ""; });
    o.readAt = o.readAt == null ? null : Number(o.readAt);
    o.archivedAt = o.archivedAt == null ? null : Number(o.archivedAt);
    return o;
  }

  var N = { EQUIP: EQUIP, fromLive: fromLive, fromShift: fromShift, snapshot: snapshot, blankDraft: blankDraft, isBlank: isBlank, build: build, latestUnread: latestUnread, equipLabel: equipLabel, normNote: normNote };
  root.WSHNotes = N;
  if (typeof module !== "undefined" && module.exports) module.exports = N;
})(typeof self !== "undefined" ? self : this);

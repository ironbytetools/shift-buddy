(function (root) {
  var PRE = [
    ["pre-magazine", "Pallets (magazine)"],
    ["pre-stretch-wrap", "Stretch wrap"],
    ["pre-film", "Film (bags)"],
    ["pre-top-sheets", "Top sheets"],
    ["pre-bottom-sheets", "Bottom sheets"],
    ["pre-staged", "Pallets staged"],
    ["pre-stamped", "Pallets stamped"],
    ["pre-paperwork", "Pallets / paperwork on trailer"]
  ];
  var POST = [
    ["post-stage", "Stage pallets"],
    ["post-stamp", "Stamp pallets"],
    ["post-sheets", "Fill top / bottom sheets"],
    ["post-stretch-wrap", "Replace stretch wrap"],
    ["post-sweep", "Sweep / clean"],
    ["post-brief", "Brief on-coming shift"]
  ];

  function fresh(prev) {
    return {
      tsz: prev && prev.tsz ? prev.tsz : 20,
      lsz: prev && prev.lsz ? prev.lsz : 32,
      trailer: 1,
      lotLabel: "1",
      used: 0,
      cnt: 0,
      segs: [],
      tStart: null,
      shiftStart: null,
      needLot: false,
      lots: [],
      lotUsed: {},
      log: [],
      checks: { pre: {}, post: {} }
    };
  }

  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

  function nextLabel(l) {
    var m = String(l).match(/^(.*?)(\d+)$/);
    if (!m) return String(l);
    return m[1] + String(parseInt(m[2], 10) + 1).padStart(m[2].length, "0");
  }

  function lotDone(L, l) { return (L.lotUsed[l] || 0) >= L.lsz; }

  function insertLot(L, label, after) {
    if (L.lots.indexOf(label) >= 0) return;
    var pos = L.lots.indexOf(after);
    if (pos < 0) L.lots.push(label); else L.lots.splice(pos + 1, 0, label);
  }

  function peekNext(L, cur) {
    for (var i = L.lots.indexOf(cur) + 1; i < L.lots.length; i++) {
      if (L.lots[i] !== cur && !lotDone(L, L.lots[i])) return L.lots[i];
    }
    return null;
  }

  function switchLot(L, label, startUsed) {
    L.lotUsed[L.lotLabel] = L.needLot ? L.lsz : L.used;
    insertLot(L, label, L.lotLabel);
    L.lotLabel = label;
    L.needLot = false;
    L.used = clamp(startUsed != null ? startUsed : (L.lotUsed[label] || 0), 0, L.lsz - 1);
    L.lotUsed[label] = L.used;
  }

  function renameLot(L, from, to) {
    if (from === to) return;
    L.segs.forEach(function (s) { if (s.lot === from) s.lot = to; });
    L.log.forEach(function (t) { t.segs.forEach(function (s) { if (s.lot === from) s.lot = to; }); });
    var i = L.lots.indexOf(from);
    if (i >= 0) {
      if (L.lots.indexOf(to) >= 0 && L.lots.indexOf(to) !== i) L.lots.splice(i, 1); else L.lots[i] = to;
    }
    if (L.lotUsed[from] != null) { L.lotUsed[to] = L.lotUsed[from]; delete L.lotUsed[from]; }
    L.lotLabel = to;
  }

  function finish(L, now, note) {
    L.log.push({ trailer: L.trailer, segs: L.segs, total: L.cnt, start: L.tStart, end: now, dur: L.tStart ? now - L.tStart : null, note: note || "" });
    L.trailer++;
    L.cnt = 0;
    L.segs = [];
    L.tStart = null;
    return L.log[L.log.length - 1];
  }

  function add(L, n, now) {
    var r = { rolled: false, done: null, needLot: false, blocked: false };
    if (L.needLot) { r.blocked = true; r.needLot = true; return r; }
    for (var i = 0; i < n; i++) {
      if (!L.tStart) L.tStart = now;
      if (!L.shiftStart) L.shiftStart = now;
      var num = L.used + 1;
      L.used++;
      L.cnt++;
      L.lotUsed[L.lotLabel] = L.used;
      var last = L.segs[L.segs.length - 1];
      if (last && last.lot === L.lotLabel && last.from != null && last.from + last.n === num) last.n++;
      else L.segs.push({ lot: L.lotLabel, from: num, n: 1 });
      if (L.used >= L.lsz) {
        L.lotUsed[L.lotLabel] = L.lsz;
        var nx = peekNext(L, L.lotLabel);
        if (nx) {
          L.lotLabel = nx;
          L.used = clamp(L.lotUsed[nx] || 0, 0, L.lsz - 1);
          L.lotUsed[nx] = L.used;
          r.rolled = true;
        } else { L.needLot = true; L.used = 0; }
      }
      if (L.cnt >= L.tsz) r.done = finish(L, now, "");
      if (L.needLot) break;
    }
    r.needLot = L.needLot;
    return r;
  }

  function closeTrailer(L, now) {
    if (L.cnt <= 0) return null;
    return finish(L, now, "closed early");
  }

  function parseList(text) {
    var seen = {}, list = [];
    String(text).split(/[\n,;]+/).forEach(function (x) { x = x.trim(); if (x && !seen[x]) { seen[x] = 1; list.push(x); } });
    return list;
  }

  function saveList(L, text) {
    var list = parseList(text);
    L.lots = list;
    var msg = "Lot list saved";
    if (L.needLot) {
      var nx = peekNext(L, L.lotLabel);
      if (nx) { switchLot(L, nx); msg = "Saved. Now Lot " + nx; }
    } else if (list.length && list.indexOf(L.lotLabel) < 0) {
      if (L.used === 0 && L.cnt === 0 && !L.log.length) {
        var first = list.filter(function (l) { return !lotDone(L, l); })[0] || list[0];
        L.lotLabel = first;
        L.used = clamp(L.lotUsed[first] || 0, 0, L.lsz - 1);
        L.lotUsed[first] = L.used;
        msg = "Saved. Starting with Lot " + first;
      } else {
        L.lots.unshift(L.lotLabel);
        msg = "Saved. Kept Lot " + L.lotLabel + " at the top";
      }
    }
    return msg;
  }

  function applySetup(L, v, now) {
    L.tsz = Math.max(1, v.tsz);
    L.lsz = Math.max(1, v.lsz);
    L.trailer = Math.max(1, v.trailer);
    renameLot(L, L.lotLabel, v.lot || L.lotLabel);
    L.used = clamp(v.used, 0, L.lsz - 1);
    L.lotUsed[L.lotLabel] = L.used;
    L.needLot = false;
    var cnt = clamp(v.cnt, 0, L.tsz - 1);
    var sum = L.segs.reduce(function (a, s) { return a + s.n; }, 0);
    if (cnt !== sum) {
      L.segs = cnt > 0 ? [{ lot: L.lotLabel, from: L.used - cnt + 1 >= 1 ? L.used - cnt + 1 : null, n: cnt }] : [];
      L.tStart = cnt > 0 ? (L.tStart || now) : null;
    }
    L.cnt = cnt;
  }

  function stats(log) {
    var tot = 0, sd = 0, sp = 0, k = 0;
    log.forEach(function (t) { tot += t.total; if (t.dur) { sd += t.dur; sp += t.total; k++; } });
    var lastT = log.length ? log[log.length - 1] : null;
    return { tot: tot, sd: sd, avg: k ? sd / k : null, pph: sd ? sp / (sd / 3600000) : null, last: lastT && lastT.dur ? lastT.dur : null };
  }

  function snapshot(L) { return JSON.stringify(L); }

  function isEmpty(L) { return L.cnt === 0 && L.log.length === 0; }

  function newId(prefix, now) {
    return prefix + now.toString(36) + Math.floor(Math.random() * 1679616).toString(36).padStart(4, "0");
  }

  function toRecord(L, now, status) {
    var st = stats(L.log);
    return {
      id: newId("s", now),
      startedAt: L.shiftStart || (L.log.length && L.log[0].start) || now,
      endedAt: now,
      tsz: L.tsz,
      lsz: L.lsz,
      trailers: JSON.parse(JSON.stringify(L.log)),
      open: L.cnt > 0 ? { trailer: L.trailer, cnt: L.cnt, segs: JSON.parse(JSON.stringify(L.segs)), start: L.tStart } : null,
      lots: L.lots.slice(),
      lotUsed: Object.assign({}, L.lotUsed),
      checks: { pre: Object.assign({}, L.checks.pre), post: Object.assign({}, L.checks.post) },
      pallets: st.tot + L.cnt,
      avgMs: st.avg,
      status: status,
      archivedAt: status === "discarded" ? now : null,
      source: "hub",
      updatedAt: now
    };
  }

  function rng(s) {
    if (s.from == null) return "";
    return s.n === 1 ? "#" + s.from : "#" + s.from + "–" + (s.from + s.n - 1);
  }

  function fmt(ms) {
    if (ms == null || isNaN(ms)) return "–";
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
    var pad = function (n) { return n < 10 ? "0" + n : "" + n; };
    return h ? h + ":" + pad(m) + ":" + pad(r) : m + ":" + pad(r);
  }

  function checkCount(checks, defs) {
    var d = 0;
    defs.forEach(function (x) { if (checks && checks[x[0]]) d++; });
    return d;
  }

  function q(v) {
    v = String(v == null ? "" : v);
    if (/^[=+\-@]/.test(v)) v = "'" + v;
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function ymd(ms) {
    var d = new Date(ms);
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function csv(list) {
    var rows = [["shift_id", "shift_date", "shift_status", "trailer", "lot", "first_pallet", "last_pallet", "pallets", "trailer_start", "trailer_end", "trailer_minutes", "note"]];
    list.slice().sort(function (a, b) { return a.endedAt - b.endedAt; }).forEach(function (sh) {
      var ds = ymd(sh.endedAt);
      var all = sh.trailers.map(function (t) { return { t: t.trailer, segs: t.segs, start: t.start, end: t.end, dur: t.dur, note: t.note }; });
      if (sh.open) all.push({ t: sh.open.trailer, segs: sh.open.segs, start: sh.open.start, end: null, dur: null, note: "unfinished at shift end" });
      all.forEach(function (t) {
        t.segs.forEach(function (s) {
          rows.push([sh.id, ds, sh.status, t.t, s.lot, s.from == null ? "" : s.from, s.from == null ? "" : s.from + s.n - 1, s.n,
            t.start ? new Date(t.start).toISOString() : "", t.end ? new Date(t.end).toISOString() : "", t.dur ? (t.dur / 60000).toFixed(1) : "", t.note || ""]);
        });
      });
    });
    return rows.map(function (r) { return r.map(q).join(","); }).join("\n");
  }

  var M = {
    PRE: PRE, POST: POST, fresh: fresh, clamp: clamp, nextLabel: nextLabel, lotDone: lotDone, peekNext: peekNext,
    switchLot: switchLot, renameLot: renameLot, finish: finish, add: add, closeTrailer: closeTrailer,
    parseList: parseList, saveList: saveList, applySetup: applySetup, stats: stats, snapshot: snapshot,
    isEmpty: isEmpty, newId: newId, toRecord: toRecord, rng: rng, fmt: fmt, checkCount: checkCount, csv: csv, ymd: ymd
  };
  root.WSHModel = M;
  if (typeof module !== "undefined" && module.exports) module.exports = M;
})(typeof self !== "undefined" ? self : this);

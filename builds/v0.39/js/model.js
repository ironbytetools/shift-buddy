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
      nextTrailer: null,
      door: "",
      nextDoor: "",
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
      removed: [],
      carried: 0,
      checks: { pre: {}, post: {} }
    };
  }

  function normDoor(v) { return v == null ? "" : String(v).trim().slice(0, 12); }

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
    var t = { trailer: L.trailer, segs: L.segs, total: L.cnt, start: L.tStart, end: now, dur: L.tStart ? now - L.tStart : null, note: note || "" };
    var c = Math.min(L.carried || 0, L.cnt);
    if (c > 0) t.carried = c;
    if (L.door) t.door = L.door;
    if (L.times) { t.times = L.times; delete L.times; }
    L.log.push(t);
    L.carried = 0;
    L.trailer = L.nextTrailer && L.nextTrailer !== L.trailer ? L.nextTrailer : L.trailer + 1;
    L.nextTrailer = null;
    L.door = L.nextDoor || "";
    L.nextDoor = "";
    L.cnt = 0;
    L.segs = [];
    L.tStart = null;
    return L.log[L.log.length - 1];
  }

  function setTimes(L, start, end, now) {
    if (!isFinite(start) || !isFinite(end) || !start || !end) return { error: "Enter a start and an end." };
    if (start > now) return { error: "The start can't be in the future." };
    if (end <= start) return { error: "The end must be after the start." };
    if (end - start > 86400000) return { error: "That is more than 24 hours. Check the dates." };
    L.timeEdits = (L.timeEdits || []).concat([{ at: now, start: L.shiftStart || (L.log.length && L.log[0].start) || L.tStart || null, end: L.shiftEnd || null }]);
    L.shiftStart = start;
    L.shiftEnd = end;
    return { ok: true, over: end <= now };
  }

  function keepTimes(to, from) {
    if (!from.timeEdits) return to;
    to.shiftStart = from.shiftStart;
    to.shiftEnd = from.shiftEnd;
    to.timeEdits = from.timeEdits;
    return to;
  }

  function lastWork(L) {
    return (L.times || []).concat([L.cnt > (L.carried || 0) ? L.tStart : null], L.log.map(function (t) { return t.times ? t.times[t.times.length - 1] : t.end; })).reduce(function (a, x) { return x > a ? x : a; }, 0) || null;
  }

  function add(L, n, now) {
    var r = { rolled: false, done: null, needLot: false, blocked: false };
    if (L.needLot) { r.blocked = true; r.needLot = true; return r; }
    for (var i = 0; i < n; i++) {
      if (!L.tStart) L.tStart = now;
      if (!L.shiftStart) L.shiftStart = now;
      L.times = (L.times || []).concat([now]);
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

  function own(t) { return Math.max(0, t.total - (t.carried || 0)); }

  function shiftPallets(L) { return stats(L.log).tot + Math.max(0, L.cnt - Math.min(L.carried || 0, L.cnt)); }

  function startLoaded(L, v, now) {
    var segs = cleanSegs(v.segs || []);
    if (!segs.length) return { error: "Enter at least one lot with pallets on the trailer." };
    if (segs.some(function (s) { return !s.lot; })) return { error: "Every row needs a lot number." };
    var n = sumSegs(segs);
    if (n >= L.tsz) return { error: "That is " + n + " pallets. A trailer holds " + L.tsz + ", so it is already full." };
    var last = segs[segs.length - 1];
    var next = Math.floor(Number(v.next));
    if (!isFinite(next) || next < 1) next = last.from != null ? last.from + last.n : 1;
    if (next > L.lsz) return { error: "The next sticker can't be above " + L.lsz + ", the pallets per lot." };
    var tr = Math.floor(Number(v.trailer));
    if (isFinite(tr) && tr >= 1) L.trailer = tr;
    L.segs = segs;
    L.cnt = n;
    L.carried = n;
    L.tStart = now;
    if (!L.shiftStart) L.shiftStart = now;
    if (L.lots.indexOf(last.lot) < 0) L.lots.unshift(last.lot);
    L.lotLabel = last.lot;
    L.used = clamp(next - 1, 0, L.lsz - 1);
    L.lotUsed[last.lot] = L.used;
    L.needLot = false;
    return { ok: true, pallets: n };
  }

  function stats(log) {
    var tot = 0, sd = 0, sp = 0, k = 0;
    log.forEach(function (t) { tot += own(t); if (t.dur && !t.idle) { sd += t.dur; sp += own(t); k++; } });
    var lastT = log.length ? log[log.length - 1] : null;
    return { tot: tot, sd: sd, avg: k ? sd / k : null, pph: sd ? sp / (sd / 3600000) : null, last: lastT && lastT.dur ? lastT.dur : null };
  }

  function snapshot(L) { return JSON.stringify(L); }

  function isEmpty(L) { return L.cnt === 0 && L.log.length === 0; }

  function newId(prefix, now) {
    return prefix + now.toString(36) + Math.floor(Math.random() * 1679616).toString(36).padStart(4, "0");
  }

  function lateIn(times, own, end) {
    return Math.min(own, (times || []).filter(function (x) { return x > end; }).length);
  }

  function overtime(L, end) {
    return L.log.reduce(function (a, t) { return a + lateIn(t.times, own(t), end); }, 0) + lateIn(L.times, Math.max(0, L.cnt - (L.carried || 0)), end);
  }

  function cutSegs(segs, n) {
    var out = [];
    segs.forEach(function (s) {
      var k = Math.min(s.n, n);
      if (k > 0) out.push({ lot: s.lot, from: s.from, n: k });
      n -= k;
    });
    return out;
  }

  function splitAt(L, end) {
    var a = clone(L), b = clone(L), i = 0, late = 0, first;
    while (i < L.log.length && !(late = lateIn(L.log[i].times, own(L.log[i]), end))) i++;
    if (i === L.log.length) late = lateIn(L.times, Math.max(0, L.cnt - (L.carried || 0)), end);
    if (!late) return null;
    var t = i < L.log.length ? L.log[i] : { trailer: L.trailer, segs: L.segs, total: L.cnt, start: L.tStart, carried: L.carried, door: L.door, times: L.times };
    var keep = t.total - late, had = t.carried || 0, times = t.times.filter(function (x) { return x > end; });
    first = times[0];
    a.log = a.log.slice(0, i);
    delete a.times;
    a.trailer = t.trailer;
    a.door = t.door || "";
    a.cnt = keep > had ? keep : 0;
    a.carried = a.cnt ? had : 0;
    a.segs = a.cnt ? cutSegs(t.segs, keep) : [];
    a.tStart = a.cnt ? t.start : null;
    L.log.slice(i).concat([{ segs: L.segs, total: L.cnt }]).forEach(function (x, k) {
      pallets(x.segs).slice(k ? 0 : keep).forEach(function (p) { a.lotUsed[p.lot] = Math.max(0, (a.lotUsed[p.lot] || 0) - 1); });
    });
    b.log = b.log.slice(i);
    if (b.log.length) {
      b.log[0].start = first;
      b.log[0].dur = b.log[0].end - first;
      b.log[0].times = times;
      if (keep) b.log[0].carried = keep;
    } else { b.tStart = first; b.times = times; b.carried = keep; }
    b.shiftStart = first;
    b.removed = [];
    b.checks = { pre: {}, post: {} };
    ["shiftEnd", "timeEdits", "noAuto"].forEach(function (k) { delete b[k]; });
    return { done: a, next: b, late: overtime(L, end) };
  }

  var GRACE = 900000;

  function endKind(L, at, stop) {
    if (L.timeEdits && L.timeEdits.length) return "corrected";
    if (!stop) return "";
    return Math.abs(at - stop) <= GRACE ? "schedule" : at > stop ? "late" : "";
  }

  function closeOut(L, at, o) {
    var base = o.stop ? Math.min(at, o.stop) : at, sp = o.move ? splitAt(L, base) : null, src = sp ? sp.done : L;
    if (sp) at = base;
    var r = isEmpty(src) ? null : toRecord(src, at, o.status, o.stop);
    if (r) {
      var kind = endKind(L, at, o.stop);
      if (kind) r.ended = kind;
      if (o.stop) r.schedEnd = o.stop;
      if (o.auto) r.autoClosed = true;
      if (lastWork(src)) r.lastAt = lastWork(src);
    }
    return { rec: r, next: sp ? sp.next : null };
  }

  function workEnd(sh) {
    if (sh.ended !== "late" || !sh.schedEnd) return sh.endedAt;
    return Math.min(sh.endedAt, Math.max(sh.schedEnd, sh.lastAt || 0));
  }

  function sealTrailer(t, base) {
    var late = lateIn(t.times, own(t), base);
    if (late) t.ot = late;
    if (t.start && t.start < base && t.end - base > 3600000) t.idle = true;
    delete t.times;
    return t;
  }

  function toRecord(L, now, status, stop) {
    var base = stop ? Math.min(now, stop) : now;
    var log = clone(L.log).map(function (t) { return sealTrailer(t, base); });
    var st = stats(log), ot = overtime(L, base);
    var r = {
      id: newId("s", now),
      startedAt: L.shiftStart || (L.log.length && L.log[0].start) || now,
      endedAt: now,
      tsz: L.tsz,
      lsz: L.lsz,
      trailers: log,
      open: L.cnt > 0 ? { trailer: L.trailer, cnt: L.cnt, segs: JSON.parse(JSON.stringify(L.segs)), start: L.tStart, carried: Math.min(L.carried || 0, L.cnt), door: L.door || undefined } : null,
      lots: L.lots.slice(),
      lotUsed: Object.assign({}, L.lotUsed),
      removed: clone(L.removed || []).map(function (t) { delete t.times; return t; }),
      checks: { pre: Object.assign({}, L.checks.pre), post: Object.assign({}, L.checks.post) },
      pallets: shiftPallets(L),
      avgMs: st.avg,
      status: status,
      archivedAt: status === "discarded" ? now : null,
      source: "hub",
      updatedAt: now
    };
    var openOt = r.open ? lateIn(L.times, r.open.cnt - r.open.carried, base) : 0;
    if (openOt) r.open.ot = openOt;
    if (ot) r.ot = ot;
    if (L.timeEdits && L.timeEdits.length) r.timeEdits = clone(L.timeEdits);
    return r;
  }

  function sumSegs(segs) { return segs.reduce(function (a, s) { return a + s.n; }, 0); }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  function pallets(segs) {
    var out = [];
    segs.forEach(function (s, i) {
      for (var k = 0; k < s.n; k++) out.push({ lot: s.lot, num: s.from == null ? null : s.from + k, seg: i });
    });
    return out;
  }

  function trailerMap(segs, tsz) {
    var list = pallets(segs), slots = Math.max(tsz || 0, list.length), rows = [];
    if (slots % 2) slots++;
    for (var r = 0; r < slots / 2; r++) rows.push([list[r * 2] || null, list[r * 2 + 1] || null]);
    return rows;
  }

  function cleanSegs(segs) {
    return segs.map(function (s) {
      var n = Math.max(0, Math.floor(Number(s.n) || 0)), f = s.from === "" || s.from == null ? null : Math.max(1, Math.floor(Number(s.from)));
      return { lot: String(s.lot == null ? "" : s.lot).trim(), from: isFinite(f) ? f : null, n: n };
    }).filter(function (s) { return s.n > 0; });
  }

  function editTrailer(t, patch, now) {
    var segs = cleanSegs(patch.segs || t.segs);
    var trailer = Math.max(1, Math.floor(Number(patch.trailer != null ? patch.trailer : t.trailer)) || t.trailer);
    var note = patch.note != null ? String(patch.note).trim() : t.note || "";
    if (!sumSegs(segs)) return { error: "A trailer needs at least one pallet. Use Remove instead." };
    if (segs.some(function (s) { return !s.lot; })) return { error: "Every row needs a lot number." };
    var door = patch.door != null ? normDoor(patch.door) : t.door || "";
    var before = { trailer: t.trailer, segs: clone(t.segs), total: t.total, note: t.note || "" }, after = { trailer: trailer, segs: segs, total: sumSegs(segs), note: note };
    if (t.door || door) { before.door = t.door || ""; after.door = door; }
    if (JSON.stringify(before) === JSON.stringify(after)) return { same: true, trailer: t };
    var out = clone(t);
    out.trailer = trailer;
    out.segs = segs;
    out.total = sumSegs(segs);
    out.note = note;
    if (door) out.door = door; else delete out.door;
    out.edits = (t.edits || []).concat([{ at: now, kind: "edit", before: before }]);
    return { trailer: out };
  }

  function removeTrailer(list, removed, i, now) {
    var t = list.splice(i, 1)[0];
    if (!t) return null;
    t.removedAt = now;
    t.edits = (t.edits || []).concat([{ at: now, kind: "removed" }]);
    removed.push(t);
    return t;
  }

  function restoreTrailer(list, removed, i, now) {
    var t = removed.splice(i, 1)[0];
    if (!t) return null;
    delete t.removedAt;
    t.edits = (t.edits || []).concat([{ at: now, kind: "restored" }]);
    var key = function (x) { return x.end || x.start || 0; };
    var at = list.length;
    for (var k = 0; k < list.length; k++) if (key(list[k]) > key(t)) { at = k; break; }
    list.splice(at, 0, t);
    return t;
  }

  function refreshShift(sh, now) {
    var st = stats(sh.trailers);
    sh.pallets = st.tot + (sh.open ? Math.max(0, sh.open.cnt - (sh.open.carried || 0)) : 0);
    sh.avgMs = st.avg;
    sh.revs = (sh.revs || []).concat([now]);
    sh.updatedAt = now;
    return sh;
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
    var rows = [["shift_id", "shift_date", "shift_status", "trailer", "lot", "first_pallet", "last_pallet", "pallets", "trailer_start", "trailer_end", "trailer_minutes", "note", "door", "trailer_overtime_pallets", "shift_ended"]];
    list.slice().sort(function (a, b) { return a.endedAt - b.endedAt; }).forEach(function (sh) {
      var ds = ymd(sh.endedAt);
      var all = sh.trailers.map(function (t) { return { t: t.trailer, segs: t.segs, start: t.start, end: t.end, dur: t.idle ? null : t.dur, note: t.note, door: t.door, ot: t.ot }; });
      if (sh.open) all.push({ t: sh.open.trailer, segs: sh.open.segs, start: sh.open.start, end: null, dur: null, note: "unfinished at shift end", door: sh.open.door, ot: sh.open.ot });
      all.forEach(function (t) {
        t.segs.forEach(function (s) {
          rows.push([sh.id, ds, sh.status, t.t, s.lot, s.from == null ? "" : s.from, s.from == null ? "" : s.from + s.n - 1, s.n,
            t.start ? new Date(t.start).toISOString() : "", t.end ? new Date(t.end).toISOString() : "", t.dur ? (t.dur / 60000).toFixed(1) : "", t.note || "", t.door || "", t.ot || "", sh.autoClosed ? "auto-closed" : sh.ended || ""]);
        });
      });
    });
    return rows.map(function (r) { return r.map(q).join(","); }).join("\n");
  }

  var M = {
    PRE: PRE, POST: POST, normDoor: normDoor, fresh: fresh, clamp: clamp, nextLabel: nextLabel, lotDone: lotDone, peekNext: peekNext,
    overtime: overtime, splitAt: splitAt, closeOut: closeOut, workEnd: workEnd, setTimes: setTimes, keepTimes: keepTimes, lastWork: lastWork, switchLot: switchLot, renameLot: renameLot, finish: finish, add: add, closeTrailer: closeTrailer,
    parseList: parseList, saveList: saveList, applySetup: applySetup, stats: stats, snapshot: snapshot,
    isEmpty: isEmpty, own: own, shiftPallets: shiftPallets, startLoaded: startLoaded, sumSegs: sumSegs, pallets: pallets, trailerMap: trailerMap, cleanSegs: cleanSegs, editTrailer: editTrailer,
    removeTrailer: removeTrailer, restoreTrailer: restoreTrailer, refreshShift: refreshShift, newId: newId, toRecord: toRecord, rng: rng, fmt: fmt, checkCount: checkCount, csv: csv, ymd: ymd
  };
  root.WSHModel = M;
  if (typeof module !== "undefined" && module.exports) module.exports = M;
})(typeof self !== "undefined" ? self : this);

(function () {
  var D = window.WSHDock, V = window.WSHDockView, S = window.WSHSnapshot, K = window.WSHLink, Q = window.WSHQR, LS = window.WSHDashServer;
  var ICONS = "vendor/gridiron-1.0.1/icons.svg#";
  var STALE = 30000;
  var audio = null, wall = false, alerted = {}, idb = null, recs = {}, shown = "", follow = true, link = null, scanner = null, lastSeen = 0, peerSrc = "", step = 0, swReg = null, waiting = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function icon(n, sz) { return '<svg class="icon icon-' + (sz || "md") + '" aria-hidden="true"><use href="' + (n.indexOf("p-") === 0 ? "icons/phosphor-proposal.svg#" : ICONS) + n + '"/></svg>'; }
  function badge(kind, ic, t) { return '<span class="badge ' + kind + '">' + icon(ic, "sm") + esc(t) + "</span>"; }
  function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function day(ms) { return new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }); }
  function fmt(ms) {
    if (ms == null || isNaN(ms)) return "–";
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60, p = function (n) { return n < 10 ? "0" + n : "" + n; };
    return h ? h + ":" + p(m) + ":" + p(r) : m + ":" + p(r);
  }
  function rng(s) { return s.from == null ? "" : s.n === 1 ? "#" + s.from : "#" + s.from + "–" + (s.from + s.n - 1); }

  function toast(msg, kind) {
    kind = kind || "info";
    var ic = { success: "i-check-circle", warning: "i-warning", danger: "i-x-circle", info: "i-info" }[kind];
    var el = document.createElement("div");
    el.className = "toast t-" + kind;
    el.setAttribute("role", "status");
    el.innerHTML = icon(ic) + '<div class="t-body"><div class="t-title">' + esc(msg) + "</div></div>";
    var r = $("toasts");
    while (r.firstChild) r.removeChild(r.firstChild);
    r.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3200);
  }

  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }

  function openDb() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open("shift-buddy-dash", 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains("snaps")) d.createObjectStore("snaps", { keyPath: "id" }); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }

  function put(rec) { var tx = idb.transaction("snaps", "readwrite"); tx.objectStore("snaps").put(rec); return new Promise(function (res, rej) { tx.oncomplete = res; tx.onerror = function () { rej(tx.error); }; }); }

  function loadAll() { return req(idb.transaction("snaps").objectStore("snaps").getAll()).then(function (list) { list.forEach(function (r) { recs[r.id] = r; }); }); }

  function idOf(snap) { return snap.shift.key + "|" + (snap.src || "file"); }

  function take(snap, via) {
    var c = S.check(snap);
    if (c.error) return Promise.resolve({ error: c.error });
    var id = idOf(snap), old = recs[id];
    if (old && !S.newer(snap, old.snap)) return Promise.resolve({ stale: true, id: id });
    var rec = { id: id, snap: snap, via: via, recvAt: Date.now(), endedAt: via === "live" ? null : old && old.endedAt || snap.shift.endedAt || null, revs: (old ? old.revs || 0 : 0) + 1 };
    recs[id] = rec;
    return put(rec).then(function () { return { ok: true, id: id }; });
  }

  function markEnded(id, at) {
    var r = recs[id];
    if (!r || r.endedAt) return Promise.resolve();
    r.endedAt = at || Date.now();
    return put(r);
  }

  function sorted() { return Object.keys(recs).map(function (k) { return recs[k]; }).sort(function (a, b) { return (b.snap.shift.startedAt || 0) - (a.snap.shift.startedAt || 0); }); }

  function lotColors(trs, lots) {
    var order = [];
    function a(l) { if (order.indexOf(l) < 0) order.push(l); }
    trs.forEach(function (t) { (t.segs || []).forEach(function (x) { a(x.lot); }); });
    lots.forEach(function (l) { a(l.lot); });
    return function (segs) {
      var map = {}, used = [];
      segs.forEach(function (x) {
        if (map[x.lot] != null) return;
        var c = Math.max(0, order.indexOf(x.lot)) % 8, n = 0;
        while (used.indexOf(c) >= 0 && n < 8) { c = (c + 1) % 8; n++; }
        map[x.lot] = c; used.push(c);
      });
      return map;
    };
  }

  function mapCells(segs, tsz, cm, o) {
    var list = [], out = [], nextSet = false;
    segs.forEach(function (s) { for (var k = 0; k < s.n; k++) list.push({ lot: s.lot, num: s.from == null ? null : s.from + k }); });
    var slots = Math.max(tsz, list.length); if (slots % 2) slots++;
    for (var i = 0; i < slots; i++) {
      var c = list[i];
      if (c) { out.push('<i class="m-lc-' + cm[c.lot] + (o.loaded != null && i >= o.loaded ? " todo" : "") + (i === o.hot ? fxc("plus", "d-fx-cell") + '"' + fxs("plus") : '"') + ">" + (c.num != null ? c.num : "") + "</i>"); continue; }
      var nx = o.live && !nextSet; if (nx) nextSet = true;
      out.push('<i class="empty' + (nx ? " next" : "") + '"></i>');
    }
    return out;
  }

  function mapBox(cells, label, cls) { return '<div class="d-map' + (cls ? " " + cls : "") + '" style="--mc:' + cells.length / 2 + '" role="img" aria-label="' + esc(label) + ', loaded front to back">' + cells.join("") + "</div>"; }
  function ends() { return '<div class="d-ends"><span>' + icon("i-caret-left", "sm") + " Front</span><span>Back " + icon("i-caret-right", "sm") + "</span></div>"; }
  function segText(segs) { return segs.map(function (x) { return "Lot " + (x.lot || "next") + " " + x.n + " pallets"; }).join("; ") || "Empty trailer"; }

  function trailerMap(segs, tsz, colorsFor, live, hot) {
    var cm = colorsFor(segs), h = mapBox(mapCells(segs, tsz, cm, { live: live, hot: hot }), segText(segs)) + ends();
    h += '<div class="d-legend">' + segs.map(function (x) { return '<span class="m-lc-' + cm[x.lot] + '">Lot ' + esc(x.lot) + " · " + (rng(x) || x.n) + "</span>"; }).join("") + "</div>";
    return h;
  }

  function stat(label, val, sub) { return '<div class="stat"><span class="stat-label">' + esc(label) + '</span><span class="stat-val">' + val + "</span>" + (sub ? '<span class="stat-delta flat">' + sub + "</span>" : "") + "</div>"; }

  function kv(rows) { return '<dl class="kv">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>"; }
  function sec(id, title, body, wide, side) { return '<section class="panel' + (wide ? " d-wide" : "") + '" id="p-' + id + '"><h2>' + title + (side || "") + "</h2>" + body + "</section>"; }
  function none(t) { return '<p class="d-muted">' + icon("i-info", "sm") + " " + esc(t) + "</p>"; }
  function mins(ms) { var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? h + " h " + (m % 60) + " min" : m + " min"; }
  function lbs(n, ch) { return ch ? Math.round(n * ch.lbs).toLocaleString("en-US") : "–"; }
  function bags(n, ch) { return ch ? n * ch.bags : "–"; }

  function pTrailers(s, x, colorsFor) {
    if (!s.trailers.length) return none("No trailers finished yet.");
    var ch = x.chart || null, timed = s.trailers.filter(function (q) { return q.dur > 0; });
    var avg = timed.length ? timed.reduce(function (a, q) { return a + q.dur; }, 0) / timed.length : null, max = Math.max.apply(null, timed.map(function (q) { return q.dur; }).concat([1]));
    var list = s.trailers.slice(), tp = 0;
    var rows = list.map(function (q, i) {
      var cm = colorsFor(q.segs), prev = list[i - 1], gap = prev && prev.end && q.start ? q.start - prev.end : null;
      tp += q.total;
      var bar = '<div class="m-segbar d-seg" aria-hidden="true">' + q.segs.map(function (g) { return '<span class="m-lc-' + cm[g.lot] + '" style="flex:' + g.n + '"></span>'; }).join("") + "</div>";
      var lots = q.segs.map(function (g) { return '<span class="d-legend"><span class="m-lc-' + cm[g.lot] + '">' + esc(g.lot) + (rng(g) ? ' <span class="d-muted">' + rng(g) + "</span>" : "") + " · " + g.n + "</span></span>"; }).join("");
      var tags = (q.carried ? badge("", "i-info", q.carried + " carried in") : "");
      var d = avg && q.dur ? q.dur - avg : null;
      var dt = d == null ? "" : Math.abs(d) < 60000 ? badge("", "i-check", "avg") : d < 0 ? badge("success", "i-arrow-down", fmt(-d) + " faster") : badge("warning", "i-arrow-up", fmt(d) + " slower");
      var tb = q.dur ? '<div class="d-tbar"><i class="' + (d != null && d < 60000 ? "met" : "") + '" style="width:' + Math.round(q.dur / max * 100) + '%"></i>' + (avg ? '<b style="left:' + Math.round(avg / max * 100) + '%"></b>' : "") + "</div>" : "";
      return '<tr><td class="d-tn">' + esc(q.n) + "</td><td>" + bar + '<div class="d-lotline">' + lots + tags + '</div></td><td class="r d-num">' + q.total + '</td><td class="r">' + bags(q.total, ch) + '</td><td class="r">' + lbs(q.total, ch) + '</td><td class="r">' + (q.start ? clock(q.start) : "–") + "<br><span class=\"d-muted\">" + (q.end ? clock(q.end) : "–") + '</span></td><td class="d-tt"><div class="d-tt-top"><span class="d-mono">' + fmt(q.dur) + "</span>" + dt + "</div>" + tb + '</td><td class="r d-muted">' + (gap != null && gap >= 0 ? fmt(gap) : "–") + "</td></tr>";
    }).reverse().join("");
    var gaps = list.slice(1).map(function (q, i) { return list[i].end && q.start ? q.start - list[i].end : null; }).filter(function (g) { return g != null && g >= 0; });
    var foot = '<tr class="d-tot"><td>Total</td><td>' + list.length + ' trailers</td><td class="r">' + tp + '</td><td class="r">' + bags(tp, ch) + '</td><td class="r">' + lbs(tp, ch) + '</td><td></td><td><span class="d-mono">' + fmt(avg) + '</span> <span class="d-muted">avg</span></td><td class="r d-muted">' + (gaps.length ? fmt(gaps.reduce(function (a, g) { return a + g; }, 0) / gaps.length) + " avg" : "–") + "</td></tr>";
    return '<table class="d-table d-trs"><thead><tr><th>Trailer</th><th>Lots loaded</th><th class="r">Pallets</th><th class="r">Bags</th><th class="r">Lbs</th><th class="r">Start / done</th><th>Load time vs average</th><th class="r">Gap before</th></tr></thead><tbody>' + rows + foot + '</tbody></table><p class="d-muted d-small">Green bar: faster than the average this shift. The tick marks the average. Gap before is the time between trailers.</p>';
  }

  function pPace(s, x) {
    var p = x.pace;
    if (!p) return none("Starts when the shift does.");
    var proj = p.projected == null ? '<span class="d-muted">Not enough data yet</span>' : badge(p.projected >= s.goal ? "success" : "warning", p.projected >= s.goal ? "i-check-circle" : "i-warning", p.projected + " pallets");
    var goal = p.met ? badge("success", "i-check-circle", "Goal met") : p.at == null ? '<span class="d-muted">Not enough data yet</span>' : p.byEnd ? badge("success", "i-clock", "About " + clock(p.at)) : badge("warning", "i-warning", "Not by shift end: need " + p.needRate + "/hr");
    var vs = x.vs || {}, st = vs.cur == null ? '<span class="d-muted">After the first timed trailer</span>' : vs.avg == null ? badge("", "i-info", "No past shifts to compare") : vs.cur >= vs.avg * 0.95 ? badge("success", "i-check-circle", "On pace") : badge("warning", "i-warning", "Behind: " + Math.round(vs.avg - vs.cur) + "/hr below average");
    return kv([["At " + clock(p.end), proj + ' <span class="d-muted">goal ' + s.goal + "</span>"], ["Goal reached", goal], ["Pace", st], ["Overall rate", p.perHour == null ? "–" : p.perHour + " pallets/hr"]]);
  }

  function pHours(x) {
    var h = x.hours || [];
    if (!h.length) return none("Fills in as pallets are loaded.");
    var max = Math.max.apply(null, h.map(function (v) { return v.pallets; }).concat([x.goalRate || 0, 1]));
    return '<div class="d-bars" role="img" aria-label="' + esc(h.map(function (v) { return clock(v.start) + " " + Math.round(v.pallets); }).join(", ")) + '">' + h.map(function (v) {
      var met = x.goalRate && v.pallets >= x.goalRate;
      return '<div class="d-hbar"><b>' + Math.round(v.pallets) + '</b><i class="' + (met ? "met" : "") + '" style="height:' + Math.round(v.pallets / max * 100) + '%"></i><span>' + new Date(v.start).toLocaleTimeString([], { hour: "numeric" }) + "</span></div>";
    }).join("") + "</div>" + (x.goalRate ? '<p class="d-muted">Goal pace ' + x.goalRate + " pallets/hr. Bars at or above it show in green.</p>" : "");
  }

  function pVs(s, x, live, r) {
    var tv = x.trailer;
    if (!tv) return none("After your first full trailer.");
    var el = tv.elapsed + (live ? Date.now() - r.snap.at : 0), diff = tv.diff + (live ? Date.now() - r.snap.at : 0);
    var st = Math.abs(diff) < 30000 ? badge("success", "i-check-circle", "On average") : diff <= 0 ? badge("success", "i-check-circle", "Ahead by " + fmt(-diff)) : badge("warning", "i-warning", "Behind by " + fmt(diff));
    return kv([["Running", '<span class="d-mono">' + fmt(el) + "</span>"], ["Average", '<span class="d-mono">' + fmt(tv.avg) + "</span>"], ["Status", st], ["Finish at this rate", tv.projected == null ? "–" : fmt(tv.projected)]]);
  }

  function pDown(x, live, r) {
    var d = x.down;
    if (!d) return none("No downtime data.");
    var now = d.open ? badge("warning", "i-warning", "Down: " + d.open.reason + " · " + fmt((live ? Date.now() : r.snap.at) - d.open.start)) : badge("success", "i-check-circle", "Running");
    return kv([["Now", now], ["This shift", d.total ? mins(d.total) + " (" + d.stops + " stop" + (d.stops === 1 ? "" : "s") + ")" : "None logged"], ["Top reason", d.top ? esc(d.top) : "–"]]);
  }

  function pFloor(x) {
    var f = x.floor;
    if (!f) return none("No data.");
    return kv([["Open rejects", f.rejects ? badge("warning", "i-warning", f.rejects + " open") : badge("success", "i-check-circle", "None open")], ["Equipment check", f.equip ? badge(f.equip.ok ? "success" : "danger", f.equip.ok ? "i-check-circle" : "i-x-circle", (f.equip.ok ? "OK " : "Problem ") + day(f.equip.at) + " " + clock(f.equip.at)) : badge("warning", "i-warning", "Not done")]]);
  }

  function pStock(x) {
    var st = x.stock;
    if (!st) return none("No inventory count yet.");
    var rows = st.order.map(function (o) { return [esc(o.name), badge("warning", "i-warning", "Order " + o.short + (o.unit ? " " + o.unit : ""))]; });
    if (!rows.length) rows.push(["Everything", badge("success", "i-check-circle", "At or above minimum")]);
    rows.push(["Counted", day(st.at) + " " + clock(st.at)]);
    return kv(rows);
  }

  function pNext(s, x, colorsFor, live, r) {
    var nx = x.next || [], ch = x.chart || null, avg = x.trailer ? x.trailer.avg : s.avgMs;
    if (!nx.length) return none("Add lots on the phone to project trailers.");
    var t0 = s.open && s.open.start ? s.open.start : (live ? Date.now() : r.snap.at), cursor = t0;
    return '<div class="d-next">' + nx.map(function (f, k) {
      var start = cursor, end = avg ? (k === 0 && s.open && s.open.start ? s.open.start + avg : start + avg) : null;
      if (end) cursor = end;
      var eta = !avg ? "Time shows after your first full trailer" : k === 0 && s.open && s.open.start ? "Done about " + clock(end) : "About " + clock(start) + " – " + clock(end);
      var state = f.current && f.loaded ? badge("accent", "i-clock", "Current: " + f.loaded + " of " + s.tsz) : badge("", "i-caret-right", ["Next", "Then", "After that"][k - (nx[0].current && nx[0].loaded ? 1 : 0)] || "Later");
      var cm = colorsFor(f.segs);
      var by = {};
      f.segs.forEach(function (g) { var k2 = g.lot || "?"; if (!by[k2]) by[k2] = { lot: g.lot, n: 0, from: g.from, to: null }; by[k2].n += g.n; if (g.from != null) by[k2].to = g.from + g.n - 1; });
      var tot = 0, rows = Object.keys(by).map(function (k2) { var b = by[k2]; tot += b.n; return '<tr><td><span class="d-legend"><span class="m-lc-' + cm[b.lot] + '"><b>' + (b.lot ? esc(b.lot) : "Next lot") + "</b></span></span></td><td class=\"d-muted\">" + (b.from != null ? "#" + b.from + "–" + b.to : "") + '</td><td class="r">' + b.n + '</td><td class="r">' + bags(b.n, ch) + '</td><td class="r">' + lbs(b.n, ch) + "</td></tr>"; }).join("");
      return '<div class="d-tcard"><div class="d-tcard-h"><b>Trailer ' + esc(f.n) + "</b>" + state + '</div><div class="d-muted">' + icon("i-clock", "sm") + " " + eta + '</div>' + nextMap(f, s.tsz, cm, "d-map-sm") + ends() + '<table class="d-table"><thead><tr><th>Lot</th><th>Pallets</th><th class="r">Qty</th><th class="r">Bags</th><th class="r">Lbs</th></tr></thead><tbody>' + rows + '<tr class="d-tot"><td>Total</td><td></td><td class="r">' + tot + '</td><td class="r">' + bags(tot, ch) + '</td><td class="r">' + lbs(tot, ch) + '</td></tr></tbody></table><div class="d-muted d-small">' + Object.keys(by).length + " bill" + (Object.keys(by).length === 1 ? "" : "s") + " of lading · solid = loaded, outlined = still to load</div></div>";
    }).join("") + "</div>";
  }

  function pHist(s, x) {
    var vs = x.vs || {};
    if (vs.avg == null) return none("Needs saved shifts on the phone to compare.");
    var d = vs.cur == null ? null : Math.round((vs.cur - vs.avg) / vs.avg * 100);
    return kv([["Pallets per hour", (vs.cur == null ? "–" : vs.cur) + " vs " + vs.avg + " avg " + (d == null ? "" : badge(d >= 0 ? "success" : "warning", d >= 0 ? "i-arrow-up" : "i-arrow-down", (d >= 0 ? "+" : "") + d + "%"))]]);
  }

  function pRec(x, r) {
    var rc = x.rec || {}, sc = x.sched, t = Date.now(), rows = [];
    rows.push(["Best shift", rc.best != null ? rc.best + " pallets" : "–"]);
    rows.push(["Fastest trailer", rc.fastest != null ? fmt(rc.fastest) : "–"]);
    if (rc.streak) rows.push(["Goal streak", rc.streak + " shift" + (rc.streak === 1 ? "" : "s")]);
    if (sc && sc.now) rows.push(["Shift ends", clock(sc.end) + (sc.end > t ? " (" + mins(sc.end - t) + " left)" : "")]);
    else if (sc) rows.push(["Next shift", day(sc.start) + " " + clock(sc.start)]);
    else rows.push(["Schedule", '<span class="d-muted">Not set up on the phone</span>']);
    return kv(rows);
  }

  function beep() {
    try {
      if (!audio) return;
      [0, 0.25].forEach(function (d) {
        var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + d;
        o.frequency.value = 880; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.22);
      });
    } catch (e) {}
  }

  function unlockAudio() {
    try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume(); } catch (e) {}
  }

  function alertsOn(r) { var P = r && r.snap.panels || S.panels(null); return !!P.alerts; }

  function checkAlerts(prev, r) {
    var s = r.snap.shift, x = r.snap.x || {}, ps = prev ? prev.shift : null, px = prev ? prev.x || {} : {};
    var od0 = x.down && x.down.open, pd0 = px.down && px.down.open;
    if (s.needLot && !(ps && ps.needLot) || od0 && !(pd0 && pd0.start === od0.start)) toMain();
    if (!alertsOn(r)) return;
    if (s.needLot && !(ps && ps.needLot)) { toast("Phone needs the next lot number", "warning"); beep(); }
    if (od0 && !(pd0 && pd0.start === od0.start)) { toast("Line down: " + od0.reason, "warning"); beep(); }
  }

  var fx = {}, FU = 900, RM = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null, tab = "live";
  var TABS = [["live", "Live", null], ["trailers", "Trailers", ["trailers", "lots"]], ["next", "Next trailers", ["next"]], ["floor", "Floor", ["down", "floor", "stock"]], ["hist", "History", ["pace", "hours", "vsavg", "hist", "rec"]]];

  function still() { return !!(RM && RM.matches); }
  function toMain() { if (!cyc.paused) cyc = { screen: "main", since: Date.now(), paused: false }; }
  function fire(k, units, data) { if (k !== "plus" && k !== "status") toMain(); if (still()) return; var n = Date.now(); fx[k] = { at: n, until: n + FU * units, data: data || null }; }
  function fxOn(k) { var f = fx[k]; return f && Date.now() < f.until ? f : null; }
  function fxc(k, cls) { return fxOn(k) ? " d-fx " + cls : ""; }
  function fxs(k) { var f = fxOn(k); return f ? ' style="--fx-p:' + ((Date.now() - f.at) / FU).toFixed(2) + '"' : ""; }

  function shiftEnd(s, x) { return x.sched && x.sched.now ? x.sched.end : x.pace && x.pace.end ? x.pace.end : s.startedAt && s.hours ? s.startedAt + s.hours * 3600000 : null; }
  function dayNight(s) { var h = s.startedAt ? new Date(s.startedAt).getHours() : 12; return h >= 4 && h < 16 ? "Day shift" : "Night shift"; }
  function goalTxt(s, p) { return !p ? "" : p.met ? " · goal " + s.goal + " met" : p.at && p.byEnd ? " · goal " + s.goal + " about " + clock(p.at) : ""; }

  function status(s, x, now) {
    var od = x.down && x.down.open, vs = x.vs || {}, p = x.pace, hrs = s.startedAt ? (now - s.startedAt) / 3600000 : 0;
    if (od) return { k: "down", ic: "i-x-circle", t: "LINE DOWN", d: esc(od.reason) + " · " + fmt(now - od.start) };
    if (vs.cur != null && vs.avg != null) {
      if (vs.cur >= vs.avg * 0.95) return { k: "ok", ic: "i-check-circle", t: "ON PACE", d: vs.cur + " pallets/hr · avg " + vs.avg + goalTxt(s, p) };
      var under = Math.round(vs.avg * hrs - s.pallets);
      return { k: "behind", ic: "i-warning", t: "BEHIND", d: (under > 0 ? under + " pallets under average · " : "") + (p && p.needRate && !p.met && !p.byEnd ? "need " + p.needRate + "/hr for goal " + s.goal : vs.cur + " vs " + vs.avg + " pallets/hr") };
    }
    if (p && (p.met || p.byEnd != null)) {
      if (p.met || p.byEnd) return { k: "ok", ic: "i-check-circle", t: "ON PACE", d: (p.perHour != null ? p.perHour + " pallets/hr" : "") + goalTxt(s, p) };
      return { k: "behind", ic: "i-warning", t: "BEHIND", d: "need " + p.needRate + "/hr for goal " + s.goal };
    }
    return { k: "wait", ic: "i-clock", t: "PACE", d: "Not enough data yet" };
  }

  function lotInfo(s, x) {
    if (!s.lot || !s.lots || !s.lots.length) return null;
    var i = -1, k;
    s.lots.forEach(function (l, j) { if (l.lot === s.lot) i = j; });
    if (i < 0) return null;
    var l = s.lots[i], left = Math.max(0, s.lsz - l.used), nx = null, rate = x.pace && x.pace.perHour;
    for (k = i + 1; k < s.lots.length; k++) if (s.lots[k].used < s.lsz) { nx = s.lots[k].lot; break; }
    return { lot: l.lot, used: l.used, left: left, next: nx, eta: rate ? left / rate * 3600000 : null, low: left <= 5 };
  }

  function nextUp(s, x) {
    var nx = (x.next || []).filter(function (f) { return !(s.open && String(f.n) === String(s.open.n)); });
    return nx[0] || null;
  }
  function nextEta(s, x) {
    var avg = x.trailer ? x.trailer.avg : s.avgMs;
    return s.open && s.open.start && avg ? "starts about " + clock(s.open.start + avg) : "";
  }
  function nextMap(f, tsz, cm, cls) { return mapBox(mapCells(f.segs, tsz, cm, { loaded: f.loaded || null }), segText(f.segs), cls); }
  function lotSummary(f, cm) {
    var by = {}, order = [];
    f.segs.forEach(function (g) { var k = g.lot || "?"; if (!by[k]) { by[k] = 0; order.push(g); } by[k] += g.n; });
    return '<span class="d-legend">' + order.map(function (g) { return '<span class="m-lc-' + cm[g.lot] + '">' + (g.lot ? esc(g.lot) : "Next lot") + " x" + by[g.lot || "?"] + "</span>"; }).join("") + "</span>";
  }

  function deltaBadge(d) { return d == null ? "" : Math.abs(d) < 60000 ? badge("", "i-check", "avg") : d < 0 ? badge("success", "i-arrow-down", fmt(-d) + " faster") : badge("warning", "i-arrow-up", fmt(d) + " slower"); }
  function vsInfo(x, live, r) {
    var tv = x.trailer;
    if (!tv) return null;
    var diff = tv.diff + (live ? Date.now() - r.snap.at : 0);
    return Math.abs(diff) < 30000 ? { k: "success", ic: "i-check-circle", t: "On average" } : diff <= 0 ? { k: "success", ic: "i-arrow-down", t: fmt(-diff) + " ahead of avg" } : { k: "warning", ic: "i-arrow-up", t: fmt(diff) + " behind avg" };
  }

  function attention(r, s, x, now, li, end) {
    var a = [];
    if (r.endedAt) return a;
    if (s.needLot) a.push({ k: "warning", ic: "i-warning", title: "Phone needs the next lot number" });
    else if (li && li.low) a.push({ k: "warning", ic: "i-warning", title: "Lot " + esc(li.lot) + ": " + li.left + " left. Stage " + (li.next ? "lot " + esc(li.next) : "the next lot") + " now" });
    if (end && end > now && end - now <= 3600000) a.push({ k: "warning", ic: "i-clock", title: "Set up for the next shift", msg: "Shift ends " + clock(end) + ", " + mins(end - now) + " left", setup: true });
    var f = x.floor;
    if (f && f.rejects) a.push({ k: "warning", ic: "i-warning", title: f.rejects + " reject pallet" + (f.rejects === 1 ? "" : "s") + " open" });
    (x.stock && x.stock.order || []).forEach(function (o) { a.push({ k: "", ic: "i-info", title: "Order " + esc(o.name) + " (" + o.short + (o.unit ? " " + esc(o.unit) : "") + ")" }); });
    return a;
  }

  function detectFx(p, c) {
    if (!p || !c || !p.shift || !c.shift || p.shift.key !== c.shift.key) return;
    var ps = p.shift, cs = c.shift, px = p.x || {}, cx = c.x || {};
    if (cs.pallets > ps.pallets) fire("plus", 2);
    if (cs.trailers.length > ps.trailers.length) {
      var d = cs.trailers[cs.trailers.length - 1];
      fire("done", 5, d);
      var fr = px.rec && px.rec.fastest;
      if (fr && d.dur && d.dur < fr) fire("best", 6, "Fastest trailer on record: " + fmt(d.dur));
    }
    if (cs.lot && ps.lot && cs.lot !== ps.lot && !cs.needLot) fire("lot", 3);
    if (cs.goal && ps.pallets < cs.goal && cs.pallets >= cs.goal) fire("goal", 8);
    var b = cx.rec && cx.rec.best;
    if (b && ps.pallets <= b && cs.pallets > b) fire("best", 6, "New best shift: " + cs.pallets + " pallets");
    var a = status(ps, px, p.at).k, z = status(cs, cx, c.at).k;
    if (a !== z && a !== "wait" && z !== "down") fire("status", 3);
  }

  function gauge(v, goal) {
    var pct = goal ? Math.min(100, Math.round(v / goal * 100)) : 0, arc = "M 10 50 A 40 40 0 0 1 90 50";
    return '<div class="d-gauge"><svg viewBox="0 0 100 56" aria-hidden="true"><path class="t" d="' + arc + '" pathLength="100"/><path class="f' + (goal && v >= goal ? " met" : "") + '" d="' + arc + '" pathLength="100" stroke-dasharray="' + pct + ' 100"/></svg><div class="d-gv"><span class="d-big' + fxc("plus", "d-fx-num") + '"' + fxs("plus") + ">" + v + '</span><span class="d-muted">of ' + goal + " pallets · " + pct + "%</span></div></div>";
  }

  function lastTrailers(s, colorsFor) {
    var timed = s.trailers.filter(function (q) { return q.dur > 0; }), avg = timed.length ? timed.reduce(function (a, q) { return a + q.dur; }, 0) / timed.length : null;
    return '<div class="d-last">' + s.trailers.slice(-3).reverse().map(function (q) {
      var cm = colorsFor(q.segs);
      return '<div class="d-last-row"><b>T' + esc(q.n) + '</b><div class="m-segbar d-grow" aria-hidden="true">' + q.segs.map(function (g) { return '<span class="m-lc-' + cm[g.lot] + '" style="flex:' + g.n + '"></span>'; }).join("") + '</div><span class="d-mono">' + fmt(q.dur) + "</span>" + deltaBadge(avg && q.dur ? q.dur - avg : null) + '<span class="d-muted">' + (q.end ? clock(q.end) : "") + "</span></div>";
    }).join("") + "</div>";
  }

  function liveHtml(r, s, x, P, live, t, colorsFor) {
    var now = r.endedAt || (live ? t : r.snap.at), goal = s.goal || 0, st = status(s, x, now), end = shiftEnd(s, x), p = x.pace, li = lotInfo(s, x), vs = x.vs || {};
    var hdr = r.endedAt ? badge("", "i-check", "Ended " + clock(r.endedAt)) : live && resting(r) ? badge("info", "i-clock", "Synced " + clock(LS.seen())) : live ? badge("success", "i-check-circle", "Live") : badge("warning", "i-warning", "As of " + clock(r.snap.at));
    var stb = st.k === "wait" ? badge("", "i-clock", "Not enough data yet") : badge(st.k === "ok" ? "success" : st.k === "down" ? "danger" : "warning", st.ic, st.t.charAt(0) + st.t.slice(1).toLowerCase());
    var rate = vs.cur != null ? vs.cur + (vs.avg != null ? " vs " + vs.avg + "/hr avg" : "/hr") : s.pph != null ? s.pph + "/hr" : "";
    var rows = [];
    rows.push(["Goal " + goal, p && p.met ? badge("success", "i-check-circle", "Met") : p && p.at ? (p.byEnd ? "about " + clock(p.at) : badge("warning", "i-warning", "Need " + p.needRate + "/hr")) : "–"]);
    if (p && p.projected != null) rows.push(["By " + clock(p.end), p.projected + " pallets"]);
    rows.push(["Shift time", fmt(s.startedAt ? now - s.startedAt : null) + (end && end > now && !r.endedAt ? " · " + mins(end - now) + " left" : "")]);
    rows.push(["Trailers done", s.trailers.length + (s.avgMs ? " · avg " + fmt(s.avgMs) : "")]);
    var h = '<div class="d-live"><section class="panel d-c1" id="p-shift"><h2>Shift' + hdr + "</h2>" + gauge(s.pallets, goal) + '<div class="d-row">' + stb + '<span class="d-grow"></span><span class="d-muted">' + rate + "</span></div>" + kv(rows) + "</section>";
    if (P.trailer) {
      var o = s.open, title, side = "";
      if (o) {
        var vi = vsInfo(x, live, r);
        title = "Trailer " + esc(o.n) + ' <span class="d-muted">' + o.cnt + " of " + s.tsz + " loaded</span>";
        side = '<span class="d-badges">' + badge("accent", "i-clock", fmt(o.start ? now - o.start : null)) + (vi ? badge(vi.k, vi.ic, vi.t) : "") + "</span>";
      } else title = "Trailer " + esc(s.nextTrailer) + ' <span class="d-muted">next</span>';
      var body = trailerMap(o ? o.segs : [], s.tsz, colorsFor, true, o && fxOn("plus") ? o.cnt - 1 : -1);
      body += '<div class="d-row"><span class="d-muted">Current lot</span><b class="' + fxc("lot", "d-fx-num").trim() + '"' + fxs("lot") + ">" + (s.needLot ? "?" : esc(s.lot || "–")) + "</b>" + (li ? '<span class="d-muted">' + li.left + " left" + (li.next ? " · next " + esc(li.next) : "") + "</span>" : "") + "</div>";
      if (o && o.carried) body += '<p class="d-muted">' + o.carried + " pallets carried in from before the shift</p>";
      if (P.trailers && s.trailers.length) body += '<h3 class="d-h3">Last trailers</h3>' + lastTrailers(s, colorsFor);
      h += '<section class="panel d-c2' + fxc("done", "d-fx-done") + '"' + fxs("done") + ' id="p-trailer"><h2>' + title + side + "</h2>" + body + "</section>";
    }
    var att = attention(r, s, x, now, li, end);
    var c3 = '<section class="panel d-c1" id="p-side"><h2>Needs attention</h2>' + (att.length ? '<div class="d-att">' + att.map(function (a) { return '<div class="d-att-i ' + a.k + '">' + icon(a.ic, "sm") + "<span>" + a.title + (a.msg ? ' <span class="d-muted">' + a.msg + "</span>" : "") + "</span></div>"; }).join("") + "</div>" : "<p>" + badge("success", "i-check-circle", "Nothing right now") + "</p>");
    if (P.down && x.down) c3 += '<h3 class="d-h3">Downtime</h3><div class="d-row">' + (x.down.open ? badge("danger", "i-x-circle", "Down: " + x.down.open.reason) : badge("success", "i-check-circle", "Running")) + '<span class="d-grow"></span><span class="d-muted">' + (x.down.total ? mins(x.down.total) + " · " + x.down.stops + " stop" + (x.down.stops === 1 ? "" : "s") : "None logged") + "</span></div>";
    var nx = P.next ? nextUp(s, x) : null;
    if (nx) { var ncm = colorsFor(nx.segs); c3 += '<h3 class="d-h3">Next trailer</h3><div class="d-row"><b>Trailer ' + esc(nx.n) + '</b><span class="d-grow"></span><span class="d-muted">' + nextEta(s, x) + '</span></div>' + nextMap(nx, s.tsz, ncm, "d-map-sm") + lotSummary(nx, ncm); }
    return h + c3 + "</section></div>";
  }

  function wallHtml(r) {
    var s = r.snap.shift, x = r.snap.x || {}, live = isLive(r), t = Date.now(), now = r.endedAt || (live ? t : r.snap.at), goal = s.goal || 0, pct = goal ? Math.min(100, Math.round(s.pallets / goal * 100)) : 0;
    var st = status(s, x, now), colorsFor = lotColors(s.trailers, s.lots), end = shiftEnd(s, x), li = lotInfo(s, x);
    var who = r.endedAt ? "Shift ended " + clock(r.endedAt) : dayNight(s) + (end ? " · " + (end > now ? mins(end - now) + " left" : "past shift end") : "") + (live ? resting(r) ? " · synced " + clock(LS.seen()) : "" : " · as of " + clock(r.snap.at));
    var od = st.k === "down" && x.down.open, bc = "d-band d-band-" + st.k, bs = "";
    if (od && !still()) { bc += " d-fx d-fx-down"; bs = ' style="--fx-p:' + ((t - od.start) / FU).toFixed(2) + '"'; }
    else if (fxOn("status")) { bc += " d-fx d-fx-band"; bs = fxs("status"); }
    var band = '<div class="' + bc + '"' + bs + ' role="status"><span class="d-band-t">' + icon(st.ic, "lg") + st.t + '</span><span class="d-band-d">' + st.d + "</span></div>";
    var h = '<div class="d-whead"><!--tot--><div class="d-band-c"><b class="d-clock">' + clock(t) + '</b><span class="d-muted">' + who + '</span></div>' + (awakeBad() ? '<span class="d-w-warn d-w-awake">' + icon("i-warning") + "Screen may sleep</span>" : "") + cycNav() + (waiting ? '<button class="btn btn-primary" data-act="upd">' + icon("i-arrows-clockwise", "sm") + "Update</button>" : "") + '<button class="btn btn-ghost" data-act="wall-exit" aria-label="Exit wallboard">' + icon("i-x") + "</button></div>";
    var best = fxOn("best");
    if (best) h += '<div class="banner success d-wall-alert d-fx d-fx-pop"' + fxs("best") + ' role="status">' + icon("i-trophy", "lg") + '<div class="b-body"><div class="b-title">' + esc(best.data) + "</div></div></div>";
    if (alertsOn(r) && !r.endedAt && s.needLot) h += '<div class="banner warning d-wall-alert" role="alert">' + icon("i-warning", "lg") + '<div class="b-body"><div class="b-title">Phone needs the next lot number</div></div></div>';
    attention(r, s, x, now, li, end).filter(function (a) { return a.setup; }).forEach(function (a) { h += '<div class="d-setup" role="alert">' + icon("i-warning", "lg") + "<span>" + a.title + '</span><span class="d-grow"></span><span class="d-setup-m">' + a.msg + "</span></div>"; });
    var scr = wset.mode === "cycle" ? cyc.screen : "main", withMap = wset.mode === "maindock";
    var gl = fxOn("goal"), lcm = li ? colorsFor(s.open && s.open.segs.some(function (g) { return g.lot === li.lot; }) ? s.open.segs : [{ lot: li.lot }]) : {};
    var tot = '<div class="d-band-p' + (gl ? " d-fx d-fx-goal" : fxc("plus", "d-fx-pop")) + '"' + fxs(gl ? "goal" : "plus") + '><span class="d-wall-big">' + s.pallets + '</span><div class="d-band-pl"><span class="d-w-of">of ' + goal + '</span><span class="d-wall-k">' + (gl ? icon("i-trophy") + " Goal reached" : "pallets loaded this shift") + '</span></div><div class="d-meter' + (goal && s.pallets >= goal ? " met" : "") + '"><i style="width:' + pct + '%"></i></div></div>';
    h = h.replace("<!--tot-->", tot);
    if (scr === "dock") return h + dockScreen(s, x) + band;
    if (scr === "trends") return h + trendScreen(s, x, now) + band;
    var cl = '<div class="d-w-tile' + (li && li.low && !s.needLot ? " d-w-low" : "") + (li ? " m-lc-" + lcm[li.lot] : "") + fxc("lot", "d-fx-lot") + '"' + fxs("lot") + '><span class="d-wall-k">Current lot</span>';
    if (s.needLot) cl += '<div class="d-w-num"><span class="d-wall-mid">?</span><span class="d-w-of">phone needs the next lot</span></div>';
    else if (!li) cl += '<div class="d-w-num"><span class="d-wall-mid">' + esc(s.lot || "–") + '</span></div><span class="d-w-sub d-muted">No lot list on the phone</span>';
    else cl += '<div class="d-w-num"><span class="d-wall-mid"><i class="d-w-sw"></i>' + esc(li.lot) + '</span><span class="d-grow"></span><span class="d-w-of">' + li.left + ' left</span></div><div class="d-meter"><i style="width:' + Math.min(100, Math.round(li.used / s.lsz * 100)) + '%"></i></div><div class="d-w-sub"><span class="d-muted">' + li.used + " of " + s.lsz + " used</span>" + (li.low ? '<span class="d-grow"></span><b class="d-w-warn">' + icon("i-warning") + " Almost out</b>" : "") + "</div>";
    cl += "</div>";
    var nl = '<div class="d-w-tile' + (li && li.low && li.next ? " d-w-low" : "") + '"><span class="d-wall-k">Next lot</span>';
    if (li && li.next) {
      var nlr = s.lots.filter(function (l) { return l.lot === li.next; })[0] || { used: 0 }, nxt = nextUp(s, x), ncl = colorsFor(nxt && nxt.segs.some(function (g) { return g.lot === li.next; }) ? nxt.segs : [{ lot: li.next }]);
      nl = nl.replace('"><span class="d-wall-k">', ' m-lc-' + ncl[li.next] + '"><span class="d-wall-k">');
      nl += '<div class="d-w-num"><span class="d-wall-mid"><i class="d-w-sw"></i>' + esc(li.next) + '</span><span class="d-grow"></span><span class="d-w-of">' + Math.max(0, s.lsz - nlr.used) + ' pallets</span></div><div class="d-w-sub">' + (li.low ? '<b class="d-w-warn">' + icon("i-warning") + " Stage it now</b>" : "<span>Starts" + (li.eta ? " in about " + mins(li.eta) : " after lot " + esc(li.lot)) + "</span>") + "</div>";
    } else nl += '<div class="d-w-num"><span class="d-wall-mid">–</span></div><span class="d-w-sub d-muted">Not in the lot list yet. Add it on the phone.</span>';
    nl += "</div>";
    var dn = fxOn("done"), o = s.open, cur;
    if (dn) cur = '<div class="d-w-card d-fx d-fx-done"' + fxs("done") + '><div class="d-w-h"><span class="d-w-title">Trailer ' + esc(dn.data.n) + '</span><span class="d-w-tag d-w-ok">' + icon("i-check-circle", "lg") + " Done" + (dn.data.dur ? " in " + fmt(dn.data.dur) : "") + "</span></div>" + trailerMap(dn.data.segs, s.tsz, colorsFor, false) + "</div>";
    else if (o) {
      var vi = vsInfo(x, live, r);
      cur = '<div class="d-w-card"><div class="d-w-h"><span class="d-w-title">Trailer ' + esc(o.n) + '</span><span class="d-w-tag">current' + (s.door ? " · door " + esc(s.door) : "") + '</span><span class="d-grow"></span><span class="d-wall-mid">' + o.cnt + '<span class="d-muted">/' + s.tsz + "</span></span></div>" + trailerMap(o.segs, s.tsz, colorsFor, true, fxOn("plus") ? o.cnt - 1 : -1) + '<div class="d-w-sub"><span class="d-grow"></span><span class="d-mono">' + fmt(o.start ? now - o.start : null) + "</span>" + (vi ? '<span class="d-w-' + (vi.k === "success" ? "ok" : "warn") + '">' + icon(vi.ic) + " " + vi.t + "</span>" : "") + "</div></div>";
    } else cur = '<div class="d-w-card"><div class="d-w-h"><span class="d-w-title">Trailer ' + esc(s.nextTrailer) + '</span><span class="d-w-tag">up next' + (s.door ? " · door " + esc(s.door) : "") + '</span></div>' + trailerMap([], s.tsz, colorsFor, true) + '<div class="d-w-sub d-muted">Waiting for the first pallet</div></div>';
    var nx = nextUp(s, x), nc;
    if (nx) { var ncm = colorsFor(nx.segs); nc = '<div class="d-w-card"><div class="d-w-h"><span class="d-w-title">Trailer ' + esc(nx.n) + '</span><span class="d-w-tag">next' + (s.upDoor ? " · door " + esc(s.upDoor) : "") + '</span></div>' + nextMap(nx, s.tsz, ncm, "d-w-nmap") + ends() + '<div class="d-w-sub">' + lotSummary(nx, ncm) + '<span class="d-grow"></span><span class="d-muted">' + nextEta(s, x) + "</span></div></div>"; }
    else nc = '<div class="d-w-card"><div class="d-w-h"><span class="d-w-title">Next trailer</span></div><p class="d-w-sub d-muted">Add lots on the phone to plan the next trailer.</p></div>';
    return h + '<div class="d-w-cols' + (withMap ? " d-w-map3" : "") + '">' + cl + nl + cur + nc + (withMap ? dockCard(s, x) : "") + "</div>" + band;
  }

  var wset = D.settings(null), cyc = { screen: "main", since: 0, paused: false }, dock = null, docks = [], editing = false;
  var SCREEN = { main: "Main", dock: "Dock map", trends: "Trends and inventory" };

  function cycNav() {
    var list = D.screens(wset);
    if (list.length < 2) return "";
    return '<div class="d-cyc" role="group" aria-label="Wallboard screens">' + list.map(function (k) { return '<button class="btn btn-ghost" data-act="cyc" data-scr="' + k + '" aria-pressed="' + (cyc.screen === k) + '" aria-label="' + SCREEN[k] + '" title="' + SCREEN[k] + '"><i></i></button>'; }).join("") + '<button class="btn btn-ghost" data-act="cyc-pause" aria-pressed="' + cyc.paused + '">' + (cyc.paused ? icon("i-play", "sm") + "Resume" : icon("i-clock", "sm") + "Hold") + "</button></div>";
  }

  function showScreen(k) { cyc = { screen: k, since: Date.now(), paused: cyc.paused }; render(); }
  function pauseCycle() { cyc = { screen: cyc.screen, since: Date.now(), paused: !cyc.paused }; render(); }

  function dockTag() { return dock ? "" : '<span class="badge warning">' + icon("i-warning", "sm") + "Sample layout, not your dock</span>"; }

  function dockCard(s, x) {
    var lay = dock ? dock.layout : D.sample(), st = D.states(lay, s, nextUp(s, x));
    return '<div class="d-w-card d-w-dock' + (dock ? " d-w-own" : "") + '"><div class="d-w-h"><span class="d-w-title">' + (dock ? esc(lay.name) : "Dock map") + "</span>" + dockTag() + "</div>" + V.board(lay, st.by, s.tsz) + "</div>";
  }

  function dockScreen(s, x) {
    var lay = dock ? dock.layout : D.sample(), st = D.states(lay, s, nextUp(s, x)), cur = st.list[0], nx = st.list.filter(function (t) { return t.k === "next"; })[0], done = st.list.filter(function (t) { return t.k === "done"; });
    function where(t) { return t.at === "none" ? '<span class="d-muted">No door entered</span>' : t.at === "missing" ? '<span class="d-w-warn">' + icon("i-warning") + "Door " + esc(t.door) + ", not on the map</span>" : "<b>Door " + esc(t.door) + "</b>"; }
    var h = '<div class="d-w-dockwrap">' + dockCard(s, x) + '<div class="d-w-drow">';
    h += '<div class="d-w-tile"><span class="d-w-sub d-w-k-load">' + icon(V.KIND[cur.k].ic) + (cur.k === "load" ? "Current" : "Up next") + '</span><div class="d-w-num"><span class="d-w-title">Trailer ' + esc(cur.n) + '</span><span class="d-grow"></span><span class="d-w-title">' + (cur.k === "load" ? cur.cnt + '<span class="d-muted">/' + s.tsz + "</span>" : "") + '</span></div><div class="d-w-sub">' + where(cur) + "</div></div>";
    h += '<div class="d-w-tile"><span class="d-w-sub d-w-k-next">' + icon("i-caret-right") + 'Next</span><div class="d-w-num"><span class="d-w-title">' + (nx ? "Trailer " + esc(nx.n) : "–") + '</span></div><div class="d-w-sub">' + (nx ? where(nx) : '<span class="d-muted">Add lots on the phone to plan it</span>') + "</div></div>";
    h += '<div class="d-w-tile"><span class="d-w-sub d-w-ok">' + icon("i-check-circle") + "Done this shift: " + done.length + "</span>" + (done.length ? '<div class="d-w-dlist">' + done.slice(0, 3).map(function (t) { return "<span><b>Trailer " + esc(t.n) + '</b> <span class="d-muted">' + (t.door ? "door " + esc(t.door) + " · " : "") + (t.end ? clock(t.end) : "") + "</span></span>"; }).join("") + "</div>" : '<span class="d-w-sub d-muted">None yet</span>') + "</div>";
    return h + "</div></div>";
  }

  function tbars(rows, ref, refText) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.v; }).concat([ref || 0, 1]));
    return '<div class="d-tb" role="img" aria-label="' + esc(rows.map(function (r) { return r.l + " " + r.v; }).join(", ")) + '">' + rows.map(function (r) {
      return '<div class="d-tb-c' + (r.now ? " now" : "") + '"><b>' + r.v + '</b><div class="d-tb-a">' + (ref ? '<u style="bottom:' + (ref / max * 100).toFixed(1) + '%"></u>' : "") + '<i style="height:' + (r.v / max * 100).toFixed(1) + '%"></i></div><span>' + esc(r.l) + "</span></div>";
    }).join("") + "</div>" + (ref ? '<div class="d-tb-ref"><u></u>' + esc(refText) + "</div>" : "");
  }

  function trendScreen(s, x, now) {
    var h = '<div class="d-w-trends">', min = function (ms) { return Math.max(1, Math.round(ms / 60000)); };
    var usual = x.load ? x.load.avg : s.avgMs, bars = s.trailers.filter(function (t) { return t.dur > 0; }).slice(-9).map(function (t) { return { v: min(t.dur), l: "T" + t.n }; });
    if (s.open && s.open.start) bars.push({ v: min(now - s.open.start), l: "T" + s.open.n + " now", now: true });
    h += '<div class="d-w-card"><div class="d-w-h"><span class="d-w-title">Load time per trailer</span><span class="d-grow"></span><span class="d-w-tag">minutes</span></div>';
    h += bars.length ? tbars(bars, usual ? min(usual) : 0, x.load ? "Average " + min(usual) + " min, from full trailers over " + x.load.shifts + (x.load.shifts === 1 ? " past shift" : " past shifts") : usual ? "Average this shift " + min(usual) + " min" : "") : '<p class="d-w-sub d-muted">Fills in once the first trailer starts.</p>';
    var hrs = x.hours || [];
    h += '</div><div class="d-w-card"><div class="d-w-h"><span class="d-w-title">This shift by hour</span></div>' + (hrs.length ? tbars(hrs.map(function (v) { return { v: Math.round(v.pallets), l: new Date(v.start).toLocaleTimeString([], { hour: "numeric" }) }; }), x.goalRate, "Goal pace " + x.goalRate + " pallets/hr") : '<p class="d-w-sub d-muted">Fills in as pallets are loaded.</p>') + "</div>";
    var st = x.stock, items = st && st.items;
    h += '<div class="d-w-card d-w-inv"><div class="d-w-h"><span class="d-w-title">Inventory</span></div>';
    if (!st) h += '<p class="d-w-sub d-muted">No inventory count yet. Start one on the phone.</p>';
    else if (!items) h += '<p class="d-w-sub d-muted">Needs v0.31 or newer on the phone.</p>';
    else {
      var low = function (i) { return i.min != null && i.have < i.min; }, ratio = function (i) { return i.min ? i.have / i.min : Infinity; };
      var list = items.slice().sort(function (a, b) { return low(b) - low(a) || ratio(a) - ratio(b); }), nLow = list.filter(low).length;
      h += '<div class="d-w-sub">' + (nLow ? '<b class="d-w-warn">' + icon("i-warning") + nLow + " below minimum</b>" : '<b class="d-w-ok">' + icon("i-check-circle") + "All at or above minimum</b>") + '<span class="d-grow"></span><span class="d-muted">counted ' + day(st.at) + " " + clock(st.at) + '</span></div><div class="d-inv" data-total="' + list.length + '">' + list.slice(0, 8).map(function (i) {
        var top = Math.max(i.have, i.min || 0, 1);
        return '<div class="d-inv-i' + (low(i) ? " low" : "") + '"><div class="d-inv-t"><b>' + esc(i.name) + "</b>" + (low(i) ? '<span class="d-w-warn">' + icon("i-warning") + "Low</span>" : "") + '<span class="d-grow"></span><span><b>' + i.have + "</b>" + (i.unit ? " " + esc(i.unit) : "") + (i.min != null ? ' <span class="d-muted">min ' + i.min + "</span>" : "") + '</span></div><div class="d-inv-b"><i style="width:' + (i.have / top * 100).toFixed(1) + '%"></i>' + (i.min != null ? '<u style="left:' + (i.min / top * 100).toFixed(1) + '%"></u>' : "") + "</div></div>";
      }).join("") + "</div>" + '<span class="d-w-sub d-muted" id="d-inv-more" hidden></span>';
    }
    return h + "</div></div>";
  }

  function trimInv() {
    var el = document.querySelector(".d-inv"), more = $("d-inv-more"), total = el ? Number(el.dataset.total) : 0;
    if (!el) return;
    if (total > el.children.length) more.hidden = false;
    while (el.children.length > 1 && el.scrollHeight > el.clientHeight + 1) { more.hidden = false; el.removeChild(el.lastChild); }
    more.textContent = total - el.children.length + " more on the phone";
  }

  var AWAKE = { on: ["success", "i-check-circle"], off: ["", "i-info"], wait: ["", "i-clock"], none: ["warning", "i-warning"], fail: ["warning", "i-warning"] };
  var awake = window.WSHAwake.create({ nav: navigator, doc: document, now: Date.now, change: function () { paintAwake(); } });

  function awakeBadge() { var a = awake.state(); return badge(AWAKE[a.k][0], AWAKE[a.k][1], a.t); }
  function awakeBad() { var k = awake.state().k; return k === "none" || k === "fail"; }
  function paintAwake() {
    if ($("d-awake-s")) $("d-awake-s").innerHTML = awakeBadge();
    $("d-screen").innerHTML = awakeBadge();
    if (wall) render();
  }

  function secOpts(v) { return D.SECS.map(function (n) { return '<option value="' + n + '"' + (n === v ? " selected" : "") + ">" + n + " seconds</option>"; }).join(""); }

  function paintSetup() {
    var modes = [["main", "Main screen only", "The wallboard as it is today."], ["maindock", "Main screen with the dock map", "One screen. The map sits under the trailers."], ["cycle", "Cycle through screens", "Main, then the screens you pick below. A finished trailer, lot change, line down or goal brings Main back."]];
    var h = '<h3 class="d-h3">What the TV shows</h3>' + modes.map(function (m) { return '<label class="check d-choice"><input type="radio" name="d-mode" value="' + m[0] + '"' + (wset.mode === m[0] ? " checked" : "") + '><span><b>' + m[1] + '</b><span class="field-help">' + m[2] + "</span></span></label>"; }).join("");
    if (wset.mode === "cycle") h += '<div class="d-row"><label class="check"><input type="checkbox" id="d-c-dock"' + (wset.dock ? " checked" : "") + '>Dock map</label><label class="check"><input type="checkbox" id="d-c-trends"' + (wset.trends ? " checked" : "") + '>Trends and inventory</label></div><div class="dk-pair"><div class="field-group"><label class="field-label" for="d-c-main">Main stays for</label><select class="select" id="d-c-main">' + secOpts(wset.mainSec) + '</select></div><div class="field-group"><label class="field-label" for="d-c-side">Other screens stay for</label><select class="select" id="d-c-side">' + secOpts(wset.sideSec) + "</select></div></div>";
    h += '<h3 class="d-h3">Mac screen</h3><label class="check"><input type="checkbox" id="d-awake"' + (wset.awake ? " checked" : "") + '>Keep the screen on while Shift Buddy is showing</label><div class="d-row" id="d-awake-s" role="status">' + awakeBadge() + '</div><p class="field-help">Works while this tab is in front. The screen can still go off if you switch tabs, cover or minimize the window, close the lid or choose Sleep. Keep the Mac plugged in.</p>';
    h += '<h3 class="d-h3">Dock layout</h3>';
    h += dock ? '<div class="d-row">' + badge("success", "i-check-circle", dock.layout.name) + '<span class="d-muted">' + D.doors(dock.layout).length + " doors · saved " + day(dock.savedAt) + " " + clock(dock.savedAt) + "</span></div>" : '<div class="d-row">' + badge("warning", "i-warning", "No layout yet") + '<span class="d-muted">The map shows a sample until you add yours.</span></div>';
    h += '<div class="d-row"><button class="btn" data-ws="edit">' + (dock ? "Edit layout" : "Draw layout") + '</button><button class="btn" data-ws="open">' + icon("i-upload-simple", "sm") + "Open layout file</button>" + (dock ? '<button class="btn" data-ws="file">' + icon("i-download-simple", "sm") + "Save layout file</button>" : "") + "</div>";
    if (docks.length > 1) h += '<div class="d-row"><label class="field-label" for="d-old">Earlier layouts</label><select class="select d-old" id="d-old">' + docks.slice(1).map(function (r) { return '<option value="' + esc(r.id) + '">' + esc(r.layout.name + " · " + D.doors(r.layout).length + " doors · " + day(r.savedAt) + " " + clock(r.savedAt)) + '</option>'; }).join("") + '</select><button class="btn" data-ws="back">Bring back</button></div>';
    h += '<p class="field-help">The layout stays on this computer. Save a layout file as its backup.</p>';
    $("d-wset-b").innerHTML = h;
  }

  function loadDocks() { return V.layouts().then(function (l) { docks = l; dock = l[0] || null; }); }
  function addLayout(lay, msg) { return V.saveLayout(lay).then(loadDocks).then(function () { paintSetup(); render(); toast(msg, "success"); }).catch(function (e) { console.error(e); toast("Could not save the layout. Try again.", "danger"); }); }

  function setWset(p) {
    wset = D.settings(Object.assign({}, wset, p));
    cyc = { screen: "main", since: Date.now(), paused: false };
    V.set("wall", wset).catch(function (e) { console.error(e); toast("Could not save the setting. Try again.", "danger"); });
    paintSetup(); render();
  }

  function editDock() {
    $("d-wdlg").close();
    if (wall) setWall(false);
    editing = true;
    render();
    V.get("draft").catch(function () { return null; }).then(function () {
      return window.WSHDockEdit.open($("d-main"), dock ? dock.layout : null, { toast: toast, done: function (saved) {
        editing = false;
        (saved ? loadDocks() : Promise.resolve()).then(function () { render(); if (saved) toast("Dock layout saved", "success"); openSetup(); });
      } });
    }).catch(function (e) { editing = false; render(); console.error(e); toast("Could not open the layout editor. Reload the page and try again.", "danger"); });
  }

  function openSetup() { paintSetup(); window.DSPanel.open($("d-wdlg"), { opener: $("d-wset") }); }

  function openDockFile(f) {
    if (!f) return;
    f.text().then(function (txt) {
      var o;
      try { o = JSON.parse(txt); } catch (e) { toast("That is not a dock layout file.", "danger"); return; }
      var c = D.check(o);
      if (c.error) { toast(c.error, "danger"); return; }
      return addLayout(c.layout, "Dock layout opened: " + D.doors(c.layout).length + " doors");
    }).catch(function (e) { console.error(e); toast("Could not read that file. Save it again and retry.", "danger"); });
  }

  function saveDockFile() {
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([JSON.stringify(dock.layout, null, 1)], { type: "application/json" }));
    a.href = u; a.download = D.file(dock.layout, Date.now()); a.click();
    setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
  }

  function setupClick(e) {
    var b = e.target.closest("[data-ws]");
    if (!b) return;
    var a = b.dataset.ws;
    if (a === "edit") editDock();
    if (a === "open") $("d-dock-file").click();
    if (a === "file") saveDockFile();
    if (a === "back") { var o = docks.filter(function (r) { return r.id === $("d-old").value; })[0]; if (o) addLayout(o.layout, "Earlier layout is back"); }
  }

  function setupChange(e) {
    var t = e.target;
    if (t.name === "d-mode") setWset({ mode: t.value });
    if (t.id === "d-awake") { wset = D.settings(Object.assign({}, wset, { awake: t.checked })); V.set("wall", wset).catch(function (er) { toast("Setting not saved: " + er.message, "danger"); }); awake.set(t.checked); }
    if (t.id === "d-c-dock") setWset({ dock: t.checked });
    if (t.id === "d-c-trends") setWset({ trends: t.checked });
    if (t.id === "d-c-main") setWset({ mainSec: Number(t.value) });
    if (t.id === "d-c-side") setWset({ sideSec: Number(t.value) });
    var el = t.name === "d-mode" ? document.querySelector("[name=d-mode][value=" + t.value + "]") : t.id && $(t.id);
    if (el) el.focus();
  }

  function tickWall() {
    if (!wall) return false;
    cyc = D.step(cyc, wset, Date.now());
    render();
    return true;
  }

  function setWall(on) {
    wall = on;
    if (on) cyc = { screen: "main", since: Date.now(), paused: false };
    document.documentElement.classList.toggle("d-wall", on);
    $("d-wall-t").textContent = on ? "Exit wallboard" : "Wallboard";
    try { localStorage.setItem("shift-buddy-dash-wall", on ? "1" : ""); } catch (e) {}
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    render();
  }

  function linked() { return link && link.state === "open"; }
  function isLive(r) { return r && !r.endedAt && (linked() && r.snap.src === peerSrc || LS.on() && LS.live(r.snap)); }
  function resting(r) { return !linked() && LS.on() && !LS.awake(); }

  function paintTabs(vis) {
    var el = $("d-tabs"), h = vis ? vis.map(function (b) { return '<button class="tab" role="tab" data-tab="' + b[0] + '" aria-selected="' + (b[0] === tab) + '" aria-controls="d-tab-' + b[0] + '">' + b[1] + "</button>"; }).join("") : "";
    el.hidden = !vis || wall;
    if (el.innerHTML !== h) el.innerHTML = h;
  }

  function render() {
    var list = sorted();
    if (follow || !recs[shown]) shown = list.length ? list[0].id : "";
    var pick = $("d-pick");
    pick.innerHTML = list.map(function (r) { var s = r.snap.shift; return '<option value="' + esc(r.id) + '"' + (r.id === shown ? " selected" : "") + ">" + esc(day(s.startedAt) + " " + clock(s.startedAt) + " · " + s.pallets + " pallets" + (r.endedAt ? "" : isLive(r) ? " · live" : "")) + "</option>"; }).join("");
    pick.hidden = list.length < 2;
    var r = recs[shown];
    if (editing) { paintTabs(null); paintStatus(); return; }
    if (!r) {
      paintTabs(null);
      $("d-main").innerHTML = '<div class="d-empty">' + icon("p-monitor", "lg") + "<h2>No shift yet</h2><p>Choose " + (LS.on() ? "Automatic sync" : "Pair phone") + " to see the shift live, or open a snapshot file saved from the phone.</p></div>";
      paintStatus();
      return;
    }
    if (wall) { paintTabs(null); var af = document.activeElement, fk = af && af.closest && af.closest("#d-main") ? af.getAttribute("data-scr") || af.getAttribute("data-act") : null; document.documentElement.classList.toggle("d-short", window.innerHeight < 900); $("d-main").innerHTML = wallHtml(r); paintStatus(); V.fit($("d-main")); trimInv(); if (fk) { var fe = document.querySelector('#d-main [data-scr="' + fk + '"], #d-main [data-act="' + fk + '"]'); if (fe) fe.focus(); } return; }
    var s = r.snap.shift, t = Date.now(), live = isLive(r), colorsFor = lotColors(s.trailers, s.lots);
    var x = r.snap.x || {}, P = r.snap.panels || S.panels(null);
    var vis = TABS.filter(function (b) { return !b[2] || b[2].some(function (k) { return P[k]; }); });
    if (!vis.some(function (b) { return b[0] === tab; })) tab = "live";
    paintTabs(vis);
    var g = { trailers: "", next: "", floor: "", hist: "" };
    if (P.trailers) g.trailers += sec("trailers", "Trailers" + (s.trailers.length ? ' <span class="d-muted">' + s.trailers.length + " done</span>" : ""), pTrailers(s, x, colorsFor), true);
    if (P.lots) g.trailers += sec("lots", "Lots", s.lots.length ? '<div class="d-lots">' + s.lots.map(function (l) {
      var lp = Math.min(100, Math.round(l.used / s.lsz * 100)), cur = l.lot === s.lot && !s.needLot;
      return '<div class="d-lot"><b>' + esc(l.lot) + '</b><div class="d-meter' + (l.used >= s.lsz ? " met" : "") + '"><i style="width:' + lp + '%"></i></div><span>' + l.used + " / " + s.lsz + (cur ? " " + badge("accent", "i-caret-right", "Current") : l.used >= s.lsz ? " " + badge("success", "i-check", "Done") : "") + "</span></div>";
    }).join("") + "</div>" : none("No lot list on the phone."), true);
    if (P.next) g.next += sec("next", "Next trailers", pNext(s, x, colorsFor, live, r), true);
    if (P.down) g.floor += sec("down", "Downtime", pDown(x, live, r));
    if (P.floor) g.floor += sec("floor", "Rejects and equipment", pFloor(x));
    if (P.stock) g.floor += sec("stock", "Low stock and orders", pStock(x));
    if (P.pace) g.hist += sec("pace", "Pace outlook", pPace(s, x));
    if (P.vsavg) g.hist += sec("vsavg", "Current trailer vs average", pVs(s, x, live, r));
    if (P.hours) g.hist += sec("hours", "Pallets per hour, by hour", pHours(x), true);
    if (P.hist) g.hist += sec("hist", "This shift vs your last 20", pHist(s, x));
    if (P.rec) g.hist += sec("rec", "Records and schedule", pRec(x, r));
    var h = '<div class="d-tabp" id="d-tab-live" role="tabpanel"' + (tab === "live" ? "" : " hidden") + ">" + liveHtml(r, s, x, P, live, t, colorsFor) + "</div>";
    vis.slice(1).forEach(function (b) { h += '<div class="d-tabp d-grid" id="d-tab-' + b[0] + '" role="tabpanel"' + (tab === b[0] ? "" : " hidden") + ">" + g[b[0]] + "</div>"; });
    $("d-main").innerHTML = h;
    paintStatus();
  }

  function paintStatus() {
    var st = link ? link.state : "idle", fresh = lastSeen && Date.now() - lastSeen < STALE;
    var h = st === "open" ? (fresh ? badge("success", "i-check-circle", "Phone paired") : badge("warning", "i-warning", "Phone quiet")) : st === "lost" ? badge("danger", "i-x-circle", "Pairing lost") : st === "waiting" || st === "offering" ? badge("info", "i-clock", "Pairing") : badge("", "i-info", "Not paired");
    var srv = LS.on() && st !== "open" && !(link && (st === "waiting" || st === "offering"));
    if (srv) { st = "server"; h = !LS.up() ? badge("danger", "i-x-circle", "Server stopped") : LS.awake() ? badge("success", "i-check-circle", "Phone syncing") : LS.seen() ? badge("info", "i-clock", "Phone resting") : badge("", "i-info", "Waiting for the phone"); }
    $("d-link").innerHTML = h;
    $("d-pair").classList.toggle("btn-primary", st !== "open");
    $("d-pair-t").textContent = st === "open" ? "End pairing" : LS.on() ? "Automatic sync" : st === "lost" ? "Pair again" : "Pair phone";
    var seen = Math.max(lastSeen, LS.on() ? LS.seen() : 0);
    $("d-seen").textContent = seen ? "Last heard from phone " + clock(seen) : "Phone not heard from yet";
    var b = "";
    if (st === "lost") b = '<div class="banner warning" role="status">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Pairing with the phone lost</div><div class="b-msg">The phone still saves every count. Pair again and this page catches up.</div></div></div>';
    if (srv) b = serverBanner();
    if ($("d-sdlg").open) paintSync();
    var cr = recs[shown];
    if (st === "lost" && wall) b = b.replace("</div></div></div>", '</div></div><button class="btn btn-primary" data-act="pair">Pair again</button></div>');
    if (cr && !cr.endedAt && alertsOn(cr) && !wall) {
      var cx = cr.snap.x || {}, cod = cx.down && cx.down.open;
      if (cr.snap.shift.needLot) b += '<div class="banner warning" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Phone needs the next lot number</div><div class="b-msg">Lot ' + esc(cr.snap.shift.lot) + " is full.</div></div></div>";
      if (cod) b += '<div class="banner warning" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Line down: ' + esc(cod.reason) + '</div><div class="b-msg">Since ' + clock(cod.start) + "</div></div></div>";
    }
    $("d-banners").innerHTML = b;
  }

  function note(kind, title, msg) { return '<div class="banner ' + kind + '" role="status">' + icon(kind === "danger" ? "i-x-circle" : "i-warning") + '<div class="b-body"><div class="b-title">' + title + '</div><div class="b-msg">' + msg + "</div></div></div>"; }

  function serverBanner() {
    var i = LS.info(), b = "";
    if (!LS.up()) return note("danger", "The laptop server stopped", "Start Shift Buddy again with Launch.command. The phone keeps every count and sends them when the server is back.");
    if (i.phoneError) b += note("danger", "The phone cannot sync", esc(i.phoneError) + ". Close other Shift Buddy windows and start again.");
    if (i.hostNow && i.hostNow !== i.host) b += note("warning", "This Mac's network name changed", "The phone looks for " + esc(i.host) + " but the Mac is now " + esc(i.hostNow) + ". Set the name back in System Settings, General, Sharing, Local hostname.");
    if (i.renew) b += note("warning", i.certDays < 0 ? "The certificate has expired" : "The certificate runs out in " + i.certDays + " days", "Make a new one and install it on the phone. The steps are in docs/laptop-server-setup.md.");
    if (i.bad && i.bad.length) b += note("warning", "A saved shift file could not be read", esc(i.bad.join(", ")) + ". The file is still there, and the phone still has the shift.");
    return b;
  }

  function syncShift(snap, live) {
    var prevRec = recs[idOf(snap)], prevSnap = prevRec ? prevRec.snap : null, done = snap.shift.status === "ended";
    if (prevRec && prevRec.endedAt && !done && !live) return Promise.resolve();
    return take(snap, "live").then(function (res) {
      if (res.error) { toast(res.error, "warning"); return; }
      if (done && recs[res.id]) return markEnded(res.id, snap.shift.endedAt || snap.at);
      if (res.ok && live) { checkAlerts(prevSnap, recs[res.id]); if (isLive(recs[res.id])) detectFx(prevSnap, recs[res.id].snap); }
    });
  }

  function endOthers(src, cur) {
    return Promise.all(sorted().filter(function (r) { return r.snap.src === src && r.snap.shift.key !== cur && !r.endedAt; }).map(function (r) { return markEnded(r.id, r.snap.at); }));
  }

  var chain = Promise.resolve();
  function onSync(m) {
    chain = chain.then(function () {
      if (m.cur && !recs[m.cur + "|" + m.src]) follow = true;
      return m.snaps.reduce(function (p, s) { return p.then(function () { return syncShift(s, s.shift.key === m.cur); }); }, Promise.resolve());
    }).then(function () { return endOthers(m.src, m.cur); }).then(render).catch(function (e) { console.error(e); toast("Could not save on this computer. Reload the page. The phone still has the shift.", "danger"); });
  }

  function onServerLoad(list, last) {
    chain = chain.then(function () { return list.reduce(function (p, s) { return p.then(function () { return syncShift(s, false); }); }, Promise.resolve()); }).then(function () { return last ? endOthers(last.src, last.cur) : null; }).then(render);
    return chain;
  }

  function paintSync() {
    var h = !LS.up() ? badge("danger", "i-x-circle", "Server stopped") : LS.awake() ? badge("success", "i-check-circle", "Phone syncing") : LS.seen() ? badge("info", "i-clock", "Last sync " + clock(LS.seen())) : badge("", "i-info", "No phone yet");
    if ($("d-sync-st").innerHTML !== h) $("d-sync-st").innerHTML = h;
  }

  function openSync() {
    unlockAudio();
    $("d-sync-host").textContent = LS.info().host;
    paintSync();
    window.DSPanel.open($("d-sdlg"), { opener: $("d-pair") });
    LS.pairCode().then(function (c) { Q.draw($("d-sync-qr"), c); $("d-sync-code").value = c; }).catch(function (e) { console.error(e); toast("Could not load the code. Close this window and open it again.", "danger"); });
  }

  function onMsg(m) {
    if (!m || typeof m !== "object") return;
    lastSeen = Date.now();
    if (m.t === "hello") {
      peerSrc = m.src || "";
      if (m.v > S.V) toast("The phone runs a newer Shift Buddy. Update this dashboard.", "warning");
      var ends = sorted().filter(function (r) { return r.snap.src === peerSrc && !r.endedAt; });
      Promise.all(ends.map(function (r) { return markEnded(r.id, r.snap.at); })).then(render);
      return;
    }
    if (m.t === "snap" && m.snap) {
      if (m.snap.shift && !m.snap.shift.key) { render(); return; }
      var prevRec = recs[idOf(m.snap)], prevSnap = prevRec ? prevRec.snap : null;
      take(m.snap, "live").then(function (res) {
        if (res.ok) { checkAlerts(prevSnap, recs[res.id]); if (isLive(recs[res.id])) detectFx(prevSnap, recs[res.id].snap); }
        if (res.error) toast(res.error, "warning");
        render();
      });
      return;
    }
    if (m.t === "end" && m.key) { markEnded(m.key + "|" + (m.src || peerSrc), m.at).then(render); return; }
    if (m.t === "beat") paintStatus();
  }

  function onState(s) {
    if (s === "open") {
      setStep(3);
      setTimeout(function () { if ($("d-dlg").open) $("d-dlg").close(); }, 900);
      follow = true;
      toast("Phone paired", "success");
    }
    if (s === "lost") { toast("Pairing with the phone lost", "warning"); if (alertsOn(recs[shown])) beep(); }
    render();
  }

  function setStep(n) {
    step = n;
    ["d-s1", "d-s2", "d-s3"].forEach(function (id, i) { $(id).classList.toggle("done", i < n - 1 || n === 3); });
  }

  function err(msg) { $("d-err").innerHTML = msg ? '<div class="banner danger" role="alert">' + icon("i-x-circle") + '<div class="b-body"><div class="b-title">Could not pair</div><div class="b-msg">' + esc(msg) + "</div></div></div>" : ""; }

  function useAnswer(code) {
    err("");
    return link.accept(code).then(function () { setStep(2); }).catch(function (e) { err(e.message); });
  }

  function startCam() {
    if (!Q.Scanner.supported()) { $("d-paste-wrap").open = true; err("No camera on this computer. Paste the phone's code instead."); return; }
    scanner = new Q.Scanner($("d-video"), function (t) { return t.indexOf(K.TAG + "~a~") === 0; }, useAnswer);
    scanner.start("user").then(function () { $("d-cam").hidden = true; }).catch(function () { $("d-paste-wrap").open = true; err("Camera blocked. Allow the camera for this page, or paste the phone's code instead."); });
  }

  function pair() {
    unlockAudio();
    if (link && link.state === "open") { link.close(); render(); return; }
    if (!K.Link.supported()) { toast("This browser cannot make a direct link. Use Chrome, Edge or Safari.", "danger"); return; }
    if (!link) link = new K.Link({ onstate: onState, onmessage: onMsg });
    err(""); setStep(1); $("d-cam").hidden = false; $("d-paste").value = "";
    window.DSPanel.open($("d-dlg"), { opener: $("d-pair") });
    link.offer().then(function (code) {
      Q.draw($("d-qr"), code);
      $("d-code").value = code;
      startCam();
    }).catch(function (e) { err(e.message); });
  }

  function importFile(f) {
    if (!f) return;
    f.text().then(function (txt) {
      var o;
      try { o = JSON.parse(txt); } catch (e) { toast("That is not a dock layout file.", "danger"); return; }
      return take(o, "file").then(function (res) {
        if (res.error) { toast(res.error, "danger"); return; }
        if (res.stale) { toast("Already have this or a newer copy of that shift.", "info"); shown = res.id; follow = false; render(); return; }
        if (!recs[res.id].endedAt && o.shift.status === "ended") markEnded(res.id, o.shift.endedAt);
        shown = res.id; follow = false; render(); toast("Snapshot opened", "success");
      });
    });
  }

  function storage() {
    var el = $("d-store");
    if (!navigator.storage || !navigator.storage.persist) { el.textContent = ""; return; }
    navigator.storage.persist().then(function (ok) { el.textContent = ok ? "Stored on this computer" : "Stored on this computer (browser may clear if space runs low)"; });
  }

  function sw() {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("sw.js").then(function (reg) {
      swReg = reg;
      function watch(w) { if (!w) return; w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) { waiting = w; $("d-upd").hidden = false; if (wall) render(); } }); }
      if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; $("d-upd").hidden = false; if (wall) render(); }
      reg.addEventListener("updatefound", function () { watch(reg.installing); });
      setInterval(function () { reg.update().catch(function () {}); }, 1800000);
    }).catch(function () {});
    var reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (reloading || !waiting) return; reloading = true; location.reload(); });
  }

  function boot() {
    window.DSPanel.init();
    var mf = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--motion-flash"));
    if (mf > 0) FU = mf;
    $("d-ver").textContent = "v" + window.APP_VERSION;
    $("d-pair").addEventListener("click", function () { if (LS.on() && !linked()) openSync(); else pair(); });
    $("d-sclose").addEventListener("click", function () { $("d-sdlg").close(); });
    $("d-sync-qrlink").addEventListener("click", function () { $("d-sdlg").close(); pair(); });
    $("d-close").addEventListener("click", function () { $("d-dlg").close(); });
    $("d-dlg").addEventListener("close", function () { if (scanner) scanner.stop(); if (link && link.state !== "open" && link.state !== "lost") link.close(); render(); });
    $("d-cam").addEventListener("click", startCam);
    $("d-copy").addEventListener("click", function () { if (navigator.clipboard) navigator.clipboard.writeText($("d-code").value).then(function () { toast("Code copied", "success"); }); });
    $("d-paste-go").addEventListener("click", function () { var v = $("d-paste").value.trim(); if (v) { if (scanner) scanner.stop(); useAnswer(v); } });
    $("d-pick").addEventListener("change", function () { shown = this.value; follow = shown === (sorted()[0] || {}).id; render(); });
    $("d-import").addEventListener("change", function () { importFile(this.files[0]); this.value = ""; });
    $("d-wall").addEventListener("click", function () { unlockAudio(); setWall(!wall); });
    $("d-tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (!b) return; tab = b.getAttribute("data-tab"); try { localStorage.setItem("shift-buddy-dash-tab", tab); } catch (er) {} render(); window.scrollTo(0, 0); });
    document.addEventListener("click", function (e) { var b = e.target.closest("[data-act]"); if (!b) return; var a = b.getAttribute("data-act"); if (a === "wall-exit") setWall(false); if (a === "pair") pair(); if (a === "upd" && waiting) waiting.postMessage({ type: "skip-waiting" }); if (a === "cyc") showScreen(b.getAttribute("data-scr")); if (a === "cyc-pause") pauseCycle(); });
    $("d-wset").addEventListener("click", openSetup);
    $("d-wclose").addEventListener("click", function () { $("d-wdlg").close(); });
    $("d-wshow").addEventListener("click", function () { $("d-wdlg").close(); unlockAudio(); setWall(true); });
    $("d-wset-b").addEventListener("click", setupClick);
    $("d-wset-b").addEventListener("change", setupChange);
    $("d-dock-file").addEventListener("change", function () { openDockFile(this.files[0]); this.value = ""; });
    window.addEventListener("resize", function () { V.fit($("d-main")); });
    try { tab = localStorage.getItem("shift-buddy-dash-tab") || "live"; } catch (er) {}
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wall && !$("d-dlg").open && !$("d-sdlg").open) setWall(false); if (wall && wset.mode === "cycle" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { var sl = D.screens(wset); showScreen(sl[(sl.indexOf(cyc.screen) + (e.key === "ArrowRight" ? 1 : sl.length - 1)) % sl.length]); } });
    try { if (localStorage.getItem("shift-buddy-dash-wall")) { wall = true; document.documentElement.classList.add("d-wall"); $("d-wall-t").textContent = "Exit wallboard"; } } catch (e) {}
    $("d-upd").addEventListener("click", function () { if (waiting) waiting.postMessage({ type: "skip-waiting" }); });
    openDb().then(function (d) { idb = d; return loadAll(); }).then(function () { return Promise.all([loadDocks(), V.get("wall")]).then(function (a) { wset = D.settings(a[1]); cyc.since = Date.now(); awake.set(wset.awake); }).catch(function (e) { console.error(e); toast("Could not open the dock layout. Reload the page.", "danger"); }); }).then(render).then(function () { return LS.start({ onload: onServerLoad, onsync: onSync, onstate: render }); }).catch(function (e) { console.error(e); toast("Could not open storage in this browser. Close other Shift Buddy windows and reload.", "danger"); render(); });
    ["click", "keydown"].forEach(function (n) { document.addEventListener(n, function () { awake.ask(); }); });
    setInterval(function () { awake.tick(); if (tickWall()) return; if (recs[shown] && isLive(recs[shown])) render(); else paintStatus(); }, 1000);
    storage();
    sw();
  }

  window.WSHDash = { take: take, recs: function () { return recs; }, link: function () { return link; }, fx: fire, wall: setWall };
  boot();
})();

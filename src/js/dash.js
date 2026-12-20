(function () {
  var S = window.WSHSnapshot, K = window.WSHLink, Q = window.WSHQR;
  var ICONS = "vendor/gridiron-1.0.1/icons.svg#";
  var STALE = 30000;
  var audio = null, wall = false, alerted = {}, idb = null, recs = {}, shown = "", follow = true, link = null, scanner = null, lastSeen = 0, peerSrc = "", step = 0, swReg = null, waiting = null;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function icon(n, sz) { return '<svg class="icon icon-' + (sz || "md") + '" aria-hidden="true"><use href="' + ICONS + n + '"/></svg>'; }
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

  function trailerMap(segs, tsz, colorsFor, live) {
    var list = [];
    segs.forEach(function (s) { for (var k = 0; k < s.n; k++) list.push({ lot: s.lot, num: s.from == null ? null : s.from + k }); });
    var slots = Math.max(tsz, list.length); if (slots % 2) slots++;
    var cm = colorsFor(segs), h = '<div class="d-map" role="img" aria-label="' + esc(segs.map(function (x) { return "Lot " + x.lot + " " + x.n + " pallets"; }).join("; ") || "Empty trailer") + ', loaded front to back">', nextSet = false;
    for (var i = 0; i < slots; i++) {
      var c = list[i];
      if (c) { h += '<i class="m-lc-' + cm[c.lot] + '">' + (c.num != null ? c.num : "") + "</i>"; continue; }
      var nx = live && !nextSet; if (nx) nextSet = true;
      h += '<i class="empty' + (nx ? " next" : "") + '"></i>';
    }
    h += '</div><div class="d-ends"><span>' + icon("i-caret-left", "sm") + " Front</span><span>Back " + icon("i-caret-right", "sm") + "</span></div>";
    h += '<div class="d-legend">' + segs.map(function (x) { return '<span class="m-lc-' + cm[x.lot] + '">Lot ' + esc(x.lot) + " · " + (rng(x) || x.n) + "</span>"; }).join("") + "</div>";
    return h;
  }

  function stat(label, val, sub) { return '<div class="stat"><span class="stat-label">' + esc(label) + '</span><span class="stat-val">' + val + "</span>" + (sub ? '<span class="stat-delta flat">' + sub + "</span>" : "") + "</div>"; }

  function kv(rows) { return '<dl class="kv">' + rows.map(function (r) { return "<dt>" + r[0] + "</dt><dd>" + r[1] + "</dd>"; }).join("") + "</dl>"; }
  function sec(id, title, body, wide, side) { return '<section class="panel' + (wide ? " d-wide" : "") + '" id="p-' + id + '"><h2>' + title + (side || "") + "</h2>" + body + "</section>"; }
  function none(t) { return '<p class="d-muted">' + icon("i-info", "sm") + " " + esc(t) + "</p>"; }
  function mins(ms) { var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? h + " h " + (m % 60) + " min" : m + " min"; }
  function lbs(n, ch) { return Math.round(n * ch.lbs).toLocaleString("en-US"); }

  function pTrailers(s, x, colorsFor) {
    if (!s.trailers.length) return none("No trailers finished yet.");
    var ch = x.chart || { bags: 30, lbs: 1653.75 }, timed = s.trailers.filter(function (q) { return q.dur > 0; });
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
      return '<tr><td class="d-tn">' + esc(q.n) + "</td><td>" + bar + '<div class="d-lotline">' + lots + tags + '</div></td><td class="r d-num">' + q.total + '</td><td class="r">' + q.total * ch.bags + '</td><td class="r">' + lbs(q.total, ch) + '</td><td class="r">' + (q.start ? clock(q.start) : "–") + "<br><span class=\"d-muted\">" + (q.end ? clock(q.end) : "–") + '</span></td><td class="d-tt"><div class="d-tt-top"><span class="d-mono">' + fmt(q.dur) + "</span>" + dt + "</div>" + tb + '</td><td class="r d-muted">' + (gap != null && gap >= 0 ? fmt(gap) : "–") + "</td></tr>";
    }).reverse().join("");
    var gaps = list.slice(1).map(function (q, i) { return list[i].end && q.start ? q.start - list[i].end : null; }).filter(function (g) { return g != null && g >= 0; });
    var foot = '<tr class="d-tot"><td>Total</td><td>' + list.length + ' trailers</td><td class="r">' + tp + '</td><td class="r">' + tp * ch.bags + '</td><td class="r">' + lbs(tp, ch) + '</td><td></td><td><span class="d-mono">' + fmt(avg) + '</span> <span class="d-muted">avg</span></td><td class="r d-muted">' + (gaps.length ? fmt(gaps.reduce(function (a, g) { return a + g; }, 0) / gaps.length) + " avg" : "–") + "</td></tr>";
    return '<table class="d-table d-trs"><thead><tr><th>Trailer</th><th>Lots loaded</th><th class="r">Pallets</th><th class="r">Bags</th><th class="r">Lbs</th><th class="r">Start / done</th><th>Load time vs average</th><th class="r">Gap before</th></tr></thead><tbody>' + rows + foot + '</tbody></table><p class="d-muted d-small">Green bar: faster than your average this shift. The tick marks the average. Gap before is the time between trailers.</p>';
  }

  function pPace(s, x) {
    var p = x.pace;
    if (!p) return none("Starts when the shift does.");
    var proj = p.projected == null ? '<span class="d-muted">Need a few more minutes</span>' : badge(p.projected >= s.goal ? "success" : "warning", p.projected >= s.goal ? "i-check-circle" : "i-warning", p.projected + " pallets");
    var goal = p.met ? badge("success", "i-check-circle", "Goal met") : p.at == null ? '<span class="d-muted">Need a few more minutes</span>' : p.byEnd ? badge("success", "i-clock", "About " + clock(p.at)) : badge("warning", "i-warning", "Not by shift end: need " + p.needRate + "/hr");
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
    var st = Math.abs(diff) < 30000 ? badge("success", "i-check-circle", "On your average") : diff <= 0 ? badge("success", "i-check-circle", "Ahead by " + fmt(-diff)) : badge("warning", "i-warning", "Behind by " + fmt(diff));
    return kv([["Running", '<span class="d-mono">' + fmt(el) + "</span>"], ["Your average", '<span class="d-mono">' + fmt(tv.avg) + "</span>"], ["Status", st], ["Finish at this rate", tv.projected == null ? "–" : fmt(tv.projected)]]);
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
    return kv([["Open rejects", f.rejects ? badge("warning", "i-warning", f.rejects + " open") : badge("success", "i-check-circle", "None open")], ["Equipment check", f.equip ? badge(f.equip.ok ? "success" : "danger", f.equip.ok ? "i-check-circle" : "i-x-circle", (f.equip.ok ? "Passed " : "Problems ") + day(f.equip.at) + " " + clock(f.equip.at)) : badge("warning", "i-warning", "Not done")]]);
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
    var nx = x.next || [], ch = x.chart || { bags: 30, lbs: 1653.75 }, avg = x.trailer ? x.trailer.avg : s.avgMs;
    if (!nx.length) return none("Add lots on the phone to project trailers.");
    var t0 = s.open && s.open.start ? s.open.start : (live ? Date.now() : r.snap.at), cursor = t0;
    return '<div class="d-next">' + nx.map(function (f, k) {
      var start = cursor, end = avg ? (k === 0 && s.open && s.open.start ? s.open.start + avg : start + avg) : null;
      if (end) cursor = end;
      var eta = !avg ? "Time shows after your first full trailer" : k === 0 && s.open && s.open.start ? "Done about " + clock(end) : "About " + clock(start) + " to " + clock(end);
      var state = f.current && f.loaded ? badge("accent", "i-clock", "Loading " + f.loaded + " of " + s.tsz) : badge("", "i-caret-right", ["Next", "Then", "After that"][k - (nx[0].current && nx[0].loaded ? 1 : 0)] || "Later");
      var cm = colorsFor(f.segs), cells = "", i = 0;
      f.segs.forEach(function (g) { for (var j = 0; j < g.n; j++, i++) cells += '<i class="m-lc-' + cm[g.lot] + (i >= f.loaded ? " todo" : "") + '">' + (g.from != null ? g.from + j : "") + "</i>"; });
      var by = {};
      f.segs.forEach(function (g) { var k2 = g.lot || "?"; if (!by[k2]) by[k2] = { lot: g.lot, n: 0, from: g.from, to: null }; by[k2].n += g.n; if (g.from != null) by[k2].to = g.from + g.n - 1; });
      var tot = 0, rows = Object.keys(by).map(function (k2) { var b = by[k2]; tot += b.n; return '<tr><td><span class="d-legend"><span class="m-lc-' + cm[b.lot] + '"><b>' + (b.lot ? esc(b.lot) : "Next lot") + "</b></span></span></td><td class=\"d-muted\">" + (b.from != null ? "#" + b.from + "–" + b.to : "") + '</td><td class="r">' + b.n + '</td><td class="r">' + b.n * ch.bags + '</td><td class="r">' + lbs(b.n, ch) + "</td></tr>"; }).join("");
      return '<div class="d-tcard"><div class="d-tcard-h"><b>Trailer ' + esc(f.n) + "</b>" + state + '</div><div class="d-muted">' + icon("i-clock", "sm") + " " + eta + '</div><div class="d-map d-map-sm">' + cells + '</div><div class="d-ends"><span>Front</span><span>Back</span></div><table class="d-table"><thead><tr><th>Lot</th><th>Pallets</th><th class="r">Qty</th><th class="r">Bags</th><th class="r">Lbs</th></tr></thead><tbody>' + rows + '<tr class="d-tot"><td>Total</td><td></td><td class="r">' + tot + '</td><td class="r">' + tot * ch.bags + '</td><td class="r">' + lbs(tot, ch) + '</td></tr></tbody></table><div class="d-muted d-small">' + Object.keys(by).length + " bill" + (Object.keys(by).length === 1 ? "" : "s") + " of lading · solid = loaded, outlined = still to load</div></div>";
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
    if (!alertsOn(r)) return;
    var s = r.snap.shift, x = r.snap.x || {}, ps = prev ? prev.shift : null, px = prev ? prev.x || {} : {};
    if (s.needLot && !(ps && ps.needLot)) { toast("Phone needs the next lot number", "warning"); beep(); }
    var od = x.down && x.down.open, pod = px.down && px.down.open;
    if (od && !(pod && pod.start === od.start)) { toast("Line down: " + od.reason, "warning"); beep(); }
  }

  function wallHtml(r) {
    var s = r.snap.shift, x = r.snap.x || {}, live = isLive(r), t = Date.now(), goal = s.goal || 0, pct = goal ? Math.min(100, Math.round(s.pallets / goal * 100)) : 0;
    var vs = x.vs || {}, pace = vs.cur == null || vs.avg == null ? "" : vs.cur >= vs.avg * 0.95 ? badge("success", "i-check-circle", "On pace") : badge("warning", "i-warning", "Behind pace");
    var od = x.down && x.down.open, colorsFor = lotColors(s.trailers, s.lots);
    var h = '<div class="d-wall-grid">';
    h += '<div class="d-wall-main"><span class="d-wall-k">Pallets this shift</span><span class="d-wall-big">' + s.pallets + '</span><div class="d-meter' + (goal && s.pallets >= goal ? " met" : "") + '"><i style="width:' + pct + '%"></i></div><span class="d-wall-sub">' + pct + "% of " + goal + " goal " + pace + "</span></div>";
    h += '<div class="d-wall-side">';
    h += '<div class="d-wall-tile"><span class="d-wall-k">Trailer ' + esc(s.open ? s.open.n : s.nextTrailer) + '</span><span class="d-wall-mid">' + (s.open ? s.open.cnt : 0) + " / " + s.tsz + "</span></div>";
    h += '<div class="d-wall-tile"><span class="d-wall-k">Pallets per hour</span><span class="d-wall-mid">' + (x.pace && x.pace.perHour != null ? x.pace.perHour : s.pph != null ? s.pph : "–") + "</span></div>";
    h += '<div class="d-wall-tile"><span class="d-wall-k">Lot</span><span class="d-wall-mid">' + (s.needLot ? "?" : esc(s.lot || "–")) + "</span></div>";
    h += "</div>";
    h += '<div class="d-wall-map">' + trailerMap(s.open ? s.open.segs : [], s.tsz, colorsFor, true) + "</div>";
    h += "</div>";
    if (s.needLot && alertsOn(r)) h = '<div class="banner warning d-wall-alert" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Phone needs the next lot number</div></div></div>' + h;
    if (od && alertsOn(r)) h = '<div class="banner warning d-wall-alert" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Line down: ' + esc(od.reason) + " · " + fmt((live ? t : r.snap.at) - od.start) + "</div></div></div>" + h;
    return h;
  }

  function setWall(on) {
    wall = on;
    document.documentElement.classList.toggle("d-wall", on);
    $("d-wall-t").textContent = on ? "Exit wallboard" : "Wallboard";
    try { localStorage.setItem("shift-buddy-dash-wall", on ? "1" : ""); } catch (e) {}
    if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) document.documentElement.requestFullscreen().catch(function () {});
    if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    render();
  }

  function isLive(r) { return r && !r.endedAt && link && link.state === "open" && r.snap.src === peerSrc; }

  function render() {
    var list = sorted();
    if (follow || !recs[shown]) shown = list.length ? list[0].id : "";
    var pick = $("d-pick");
    pick.innerHTML = list.map(function (r) { var s = r.snap.shift; return '<option value="' + esc(r.id) + '"' + (r.id === shown ? " selected" : "") + ">" + esc(day(s.startedAt) + " " + clock(s.startedAt) + " · " + s.pallets + " pallets" + (r.endedAt ? "" : isLive(r) ? " · live" : "")) + "</option>"; }).join("");
    pick.hidden = list.length < 2;
    var r = recs[shown];
    if (!r) {
      $("d-main").innerHTML = '<div class="d-empty">' + icon("i-terminal", "lg") + "<h2>No shift yet</h2><p>Choose Pair phone to see the shift live, or open a snapshot file saved from the phone.</p></div>";
      paintStatus();
      return;
    }
    if (wall) { $("d-main").innerHTML = wallHtml(r); paintStatus(); return; }
    var s = r.snap.shift, t = Date.now(), live = isLive(r), colorsFor = lotColors(s.trailers, s.lots);
    var endAt = r.endedAt || (live ? t : r.snap.at), elapsed = s.startedAt ? endAt - s.startedAt : null;
    var goal = s.goal || 0, pct = goal ? Math.min(100, Math.round(s.pallets / goal * 100)) : 0;
    var hdr = r.endedAt ? badge("", "i-check", "Ended " + clock(r.endedAt)) : live ? badge("success", "i-check-circle", "Live") : badge("warning", "i-warning", "As of " + clock(r.snap.at));
    var h = '<div class="stats">' +
      stat("Pallets this shift", '<span class="d-big">' + s.pallets + "</span>", goal ? pct + "% of " + goal + " goal" : "") +
      stat("Trailers done", s.trailers.length, s.open ? "Trailer " + s.open.n + " loading" : "") +
      stat("Pallets per hour", s.pph != null ? s.pph : "–", "finished trailers") +
      stat("Avg trailer time", fmt(s.avgMs), s.trailers.length ? "last " + fmt(s.trailers[s.trailers.length - 1].dur) : "") +
      stat("Shift time", fmt(elapsed), s.startedAt ? "since " + clock(s.startedAt) : "") +
      stat("Current lot", s.needLot ? "?" : esc(s.lot || "–"), s.needLot ? icon("i-warning", "sm") + "next lot needed" : "") +
      "</div>";
    var x = r.snap.x || {}, P = r.snap.panels || S.panels(null);
    h += '<section class="panel d-wide" id="p-goal"><h2>Shift goal' + hdr + '</h2><div class="d-meter' + (goal && s.pallets >= goal ? " met" : "") + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + s.pallets + '"><i style="width:' + pct + '%"></i></div><p class="d-muted">' + s.pallets + " of " + goal + " pallets" + (goal && s.pallets < goal ? " · " + (goal - s.pallets) + " to go" : goal ? " · goal met" : "") + "</p></section>";
    if (P.trailer) {
      if (s.open) {
        var o = s.open, run = o.start ? (live ? t : r.snap.at) - o.start : null;
        h += sec("trailer", "Trailer " + esc(o.n) + ' <span class="d-muted">' + o.cnt + " of " + s.tsz + " loaded</span>", trailerMap(o.segs, s.tsz, colorsFor, true) + (o.carried ? '<p class="d-muted">' + o.carried + " pallets carried in from before the shift</p>" : ""), true, badge("accent", "i-clock", fmt(run)));
      } else h += sec("trailer", "Trailer " + esc(s.nextTrailer) + ' <span class="d-muted">next</span>', trailerMap([], s.tsz, colorsFor, true), true);
    }
    if (P.trailers) h += sec("trailers", "Trailers" + (s.trailers.length ? ' <span class="d-muted">' + s.trailers.length + " done</span>" : ""), pTrailers(s, x, colorsFor), true);
    if (P.lots) h += sec("lots", "Lots", s.lots.length ? '<div class="d-lots">' + s.lots.map(function (l) {
      var lp = Math.min(100, Math.round(l.used / s.lsz * 100)), cur = l.lot === s.lot && !s.needLot;
      return '<div class="d-lot"><b>' + esc(l.lot) + '</b><div class="d-meter' + (l.used >= s.lsz ? " met" : "") + '"><i style="width:' + lp + '%"></i></div><span>' + l.used + " / " + s.lsz + (cur ? " " + badge("accent", "i-caret-right", "Current") : l.used >= s.lsz ? " " + badge("success", "i-check", "Done") : "") + "</span></div>";
    }).join("") + "</div>" : none("No lot list on the phone."));
    if (P.pace) h += sec("pace", "Pace outlook", pPace(s, x));
    if (P.hours) h += sec("hours", "Pallets per hour, by hour", pHours(x));
    if (P.vsavg) h += sec("vsavg", "This trailer vs your average", pVs(s, x, live, r));
    if (P.down) h += sec("down", "Downtime", pDown(x, live, r));
    if (P.floor) h += sec("floor", "Rejects and equipment", pFloor(x));
    if (P.stock) h += sec("stock", "Low stock and orders", pStock(x));
    if (P.next) h += sec("next", "Next trailers", pNext(s, x, colorsFor, live, r), true);
    if (P.hist) h += sec("hist", "This shift vs your last 20", pHist(s, x));
    if (P.rec) h += sec("rec", "Records and schedule", pRec(x, r));
    $("d-main").innerHTML = h;
    paintStatus();
  }

  function paintStatus() {
    var st = link ? link.state : "idle", fresh = lastSeen && Date.now() - lastSeen < STALE;
    var h = st === "open" ? (fresh ? badge("success", "i-check-circle", "Phone linked") : badge("warning", "i-warning", "Phone quiet")) : st === "lost" ? badge("danger", "i-x-circle", "Link lost") : st === "waiting" || st === "offering" ? badge("info", "i-clock", "Pairing") : badge("", "i-info", "Not linked");
    $("d-link").innerHTML = h;
    $("d-pair-t").textContent = st === "open" ? "Unlink" : st === "lost" ? "Pair again" : "Pair phone";
    $("d-seen").textContent = lastSeen ? "Last heard from phone " + clock(lastSeen) : "Phone not heard from yet";
    var b = "";
    if (st === "lost") b = '<div class="banner warning" role="status">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Link to the phone dropped</div><div class="b-msg">The phone still saves every count. Pair again and this page catches up.</div></div></div>';
    var cr = recs[shown];
    if (cr && !cr.endedAt && alertsOn(cr) && !wall) {
      var cx = cr.snap.x || {}, cod = cx.down && cx.down.open;
      if (cr.snap.shift.needLot) b += '<div class="banner warning" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Phone needs the next lot number</div><div class="b-msg">Lot ' + esc(cr.snap.shift.lot) + " is full.</div></div></div>";
      if (cod) b += '<div class="banner warning" role="alert">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Line down: ' + esc(cod.reason) + '</div><div class="b-msg">Since ' + clock(cod.start) + "</div></div></div>";
    }
    $("d-banners").innerHTML = b;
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
        if (res.ok) checkAlerts(prevSnap, recs[res.id]);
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
      toast("Phone linked", "success");
    }
    if (s === "lost") { toast("Link to the phone lost", "warning"); if (alertsOn(recs[shown])) beep(); }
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
      try { o = JSON.parse(txt); } catch (e) { toast("That file is not JSON.", "danger"); return; }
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
      function watch(w) { if (!w) return; w.addEventListener("statechange", function () { if (w.state === "installed" && navigator.serviceWorker.controller) { waiting = w; $("d-upd").hidden = false; } }); }
      if (reg.waiting && navigator.serviceWorker.controller) { waiting = reg.waiting; $("d-upd").hidden = false; }
      reg.addEventListener("updatefound", function () { watch(reg.installing); });
      setInterval(function () { reg.update().catch(function () {}); }, 1800000);
    }).catch(function () {});
    var reloading = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () { if (reloading || !waiting) return; reloading = true; location.reload(); });
  }

  function boot() {
    window.DSPanel.init();
    $("d-ver").textContent = "v" + window.APP_VERSION;
    $("d-pair").addEventListener("click", pair);
    $("d-close").addEventListener("click", function () { $("d-dlg").close(); });
    $("d-dlg").addEventListener("close", function () { if (scanner) scanner.stop(); if (link && link.state !== "open" && link.state !== "lost") link.close(); render(); });
    $("d-cam").addEventListener("click", startCam);
    $("d-copy").addEventListener("click", function () { if (navigator.clipboard) navigator.clipboard.writeText($("d-code").value).then(function () { toast("Code copied", "success"); }); });
    $("d-paste-go").addEventListener("click", function () { var v = $("d-paste").value.trim(); if (v) { if (scanner) scanner.stop(); useAnswer(v); } });
    $("d-pick").addEventListener("change", function () { shown = this.value; follow = shown === (sorted()[0] || {}).id; render(); });
    $("d-import").addEventListener("change", function () { importFile(this.files[0]); this.value = ""; });
    $("d-wall").addEventListener("click", function () { unlockAudio(); setWall(!wall); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wall && !$("d-dlg").open) setWall(false); });
    try { if (localStorage.getItem("shift-buddy-dash-wall")) { wall = true; document.documentElement.classList.add("d-wall"); $("d-wall-t").textContent = "Exit wallboard"; } } catch (e) {}
    $("d-upd").addEventListener("click", function () { if (waiting) waiting.postMessage({ type: "skip-waiting" }); });
    openDb().then(function (d) { idb = d; return loadAll(); }).then(render).catch(function (e) { toast("Storage unavailable: " + e.message, "danger"); render(); });
    setInterval(function () { if (recs[shown] && isLive(recs[shown])) render(); else paintStatus(); }, 1000);
    storage();
    sw();
  }

  window.WSHDash = { take: take, recs: function () { return recs; }, link: function () { return link; } };
  boot();
})();

(function () {
  var S = window.WSHSnapshot, K = window.WSHLink, Q = window.WSHQR;
  var ICONS = "vendor/gridiron-1.0.1/icons.svg#";
  var STALE = 30000;
  var idb = null, recs = {}, shown = "", follow = true, link = null, scanner = null, lastSeen = 0, peerSrc = "", step = 0, swReg = null, waiting = null;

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
    h += '<section class="panel d-wide"><h2>Shift goal' + hdr + '</h2><div class="d-meter' + (goal && s.pallets >= goal ? " met" : "") + '" role="progressbar" aria-valuemin="0" aria-valuemax="' + goal + '" aria-valuenow="' + s.pallets + '"><i style="width:' + pct + '%"></i></div><p class="d-muted">' + s.pallets + " of " + goal + " pallets" + (goal && s.pallets < goal ? " · " + (goal - s.pallets) + " to go" : goal ? " · goal met" : "") + "</p></section>";
    if (s.open) {
      var o = s.open, run = o.start ? (live ? t : r.snap.at) - o.start : null;
      h += '<section class="panel d-wide"><h2>Trailer ' + esc(o.n) + ' <span class="d-muted">' + o.cnt + " of " + s.tsz + " loaded</span>" + badge("accent", "i-clock", fmt(run)) + "</h2>" + trailerMap(o.segs, s.tsz, colorsFor, true) + (o.carried ? '<p class="d-muted">' + o.carried + " pallets carried in from before the shift</p>" : "") + "</section>";
    } else {
      h += '<section class="panel d-wide"><h2>Trailer ' + esc(s.nextTrailer) + ' <span class="d-muted">next</span></h2>' + trailerMap([], s.tsz, colorsFor, true) + "</section>";
    }
    h += '<section class="panel"><h2>Trailers</h2>' + (s.trailers.length ? '<table class="d-table"><thead><tr><th>Trailer</th><th>Lots</th><th class="r">Pallets</th><th class="r">Time</th><th class="r">Done</th></tr></thead><tbody>' + s.trailers.slice().reverse().map(function (x) {
      return "<tr><td>" + esc(x.n) + "</td><td>" + x.segs.map(function (g) { return esc(g.lot) + (rng(g) ? ' <span class="d-muted">' + rng(g) + "</span>" : ""); }).join(", ") + '</td><td class="r">' + x.total + '</td><td class="r">' + fmt(x.dur) + '</td><td class="r">' + (x.end ? clock(x.end) : "–") + "</td></tr>";
    }).join("") + "</tbody></table>" : '<p class="d-muted">No trailers finished yet.</p>') + "</section>";
    h += '<section class="panel"><h2>Lots</h2>' + (s.lots.length ? '<div class="d-lots">' + s.lots.map(function (l) {
      var p = Math.min(100, Math.round(l.used / s.lsz * 100)), cur = l.lot === s.lot && !s.needLot;
      return '<div class="d-lot"><b>' + esc(l.lot) + '</b><div class="d-meter' + (l.used >= s.lsz ? " met" : "") + '"><i style="width:' + p + '%"></i></div><span>' + l.used + " / " + s.lsz + (cur ? " " + badge("accent", "i-caret-right", "Current") : l.used >= s.lsz ? " " + badge("success", "i-check", "Done") : "") + "</span></div>";
    }).join("") + "</div>" : '<p class="d-muted">No lot list on the phone.</p>') + "</section>";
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
      take(m.snap, "live").then(function (res) {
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
    if (s === "lost") toast("Link to the phone lost", "warning");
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
    $("d-upd").addEventListener("click", function () { if (waiting) waiting.postMessage({ type: "skip-waiting" }); });
    openDb().then(function (d) { idb = d; return loadAll(); }).then(render).catch(function (e) { toast("Storage unavailable: " + e.message, "danger"); render(); });
    setInterval(function () { if (recs[shown] && isLive(recs[shown])) render(); else paintStatus(); }, 1000);
    storage();
    sw();
  }

  window.WSHDash = { take: take, recs: function () { return recs; }, link: function () { return link; } };
  boot();
})();

(function () {
  var S = window.WSHSnapshot, K = window.WSHLink, Q = window.WSHQR, LP = window.WSHLaptop;
  var app = null, link = null, scanner = null, seq = 0, src = "", lastKey = "", lastSent = 0, timer = null, beat = null, step = "start", answerCode = "", err = "", lan = null;
  var DASH_URL = "https://ironbytetools.github.io/shift-buddy/dash.html";

  function $(id) { return document.getElementById(id); }

  function makeSrc() {
    var k = "shift-hub-link-src";
    try { src = localStorage.getItem(k) || ""; } catch (e) {}
    if (!src) { src = "p" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); try { localStorage.setItem(k, src); } catch (e) {} }
  }

  function snap(end, at) {
    var L = app.live();
    var t = end || Date.now(), x = null;
    seq = Math.max(seq + 1, Date.now());
    try { x = app.extra(at || t); } catch (e) { console.error(e); }
    return S.build(L, { now: t, app: window.APP_VERSION, seq: seq, src: src, goal: app.goal(), hours: app.hours(), extra: x, panels: app.panels(), status: end ? "ended" : "", endedAt: at || end || null });
  }

  function sendNow() {
    timer = null;
    if (!link || link.state !== "open") return;
    var s = snap();
    if (lastKey && s.shift.key !== lastKey) link.send({ t: "end", key: lastKey, src: src, at: Date.now() });
    lastKey = s.shift.key;
    if (link.send({ t: "snap", snap: s })) { lastSent = s.at; paintStatus(); }
  }

  function closed(t, at) { if (lan && lan.cfg) lan.ended(snap(t, at)); }

  function lanText() {
    if (lan.state === "ok") return "Synced " + new Date(lan.lastOk).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) + ". Every count goes to the laptop while this app is open, and it catches up when you unlock the phone.";
    if (lan.state === "trying") return "Looking for the laptop.";
    if (lan.state === "denied" || lan.state === "refused") return lan.error + " Counting still saves on this phone.";
    return "Counting still saves on this phone. It syncs by itself when the phone is on the laptop's Wi-Fi and Shift Buddy is running there." + (lan.lastOk ? "" : " First time? Check that the certificate is installed and trusted.");
  }

  function paintLan() {
    var st = lan.state, on = st !== "off";
    $("lk-auto").hidden = !on;
    $("lk-live-t").textContent = on ? "QR pairing (fallback)" : "QR pairing";
    if (!on) return;
    $("lk-auto-st").innerHTML = st === "ok" ? badge("success", "i-check-circle", "Synced") : st === "trying" ? badge("info", "i-clock", "Connecting") : st === "away" ? badge("", "i-clock", "Laptop not reachable") : badge("warning", "i-warning", st === "denied" ? "Scan the code again" : "Laptop refused the update");
    $("lk-auto-t").textContent = lanText();
    $("lk-auto-host").textContent = lan.cfg.host;
  }

  function changed() {
    if (lan) lan.changed();
    if (!link || link.state !== "open") return;
    if (!timer) timer = setTimeout(sendNow, 250);
  }

  function badge(kind, ic, text) { return '<span class="badge ' + kind + '">' + app.icon(ic, "sm") + app.esc(text) + "</span>"; }

  function paintStatus() {
    var st = link ? link.state : "idle", h;
    if (st === "open") h = badge("success", "i-check-circle", "Paired with laptop");
    else if (st === "lost") h = badge("warning", "i-warning", "Pairing lost");
    else if (st === "waiting") h = badge("info", "i-clock", "Waiting for laptop");
    else h = badge("", "i-info", "Not paired");
    $("lk-status").innerHTML = h;
    $("lk-sent").textContent = st === "open" ? (lastSent ? "Sending live. Last update " + new Date(lastSent).toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" }) : "Sending live.") : st === "lost" ? "The laptop stopped answering. Counting still saves on this phone. Pair again to resume." : "Counts, trailers and lots show live on your laptop.";
    var chip = $("tool-link-s");
    if (chip && lan && lan.state !== "off" && st !== "open") { chip.textContent = lan.state === "ok" ? "Synced" : lan.state === "denied" || lan.state === "refused" ? "Needs attention" : "Laptop away"; chip.parentNode.classList.toggle("on", lan.state === "denied" || lan.state === "refused"); }
    else if (chip) { chip.textContent = st === "open" ? "Paired" : st === "lost" ? "Pairing lost" : "Not paired"; chip.parentNode.classList.toggle("on", st === "lost"); }
  }

  function paint() {
    paintStatus();
    paintLan();
    var st = link ? link.state : "idle", live = st === "open";
    $("lk-start").hidden = live || step !== "start";
    $("lk-scan").hidden = live || step !== "scan";
    $("lk-show").hidden = live || step !== "show";
    $("lk-live").hidden = !live;
    $("lk-err").hidden = !err;
    if (err) $("lk-err").innerHTML = '<div class="banner danger" role="alert">' + app.icon("i-x-circle") + '<div class="b-body"><div class="b-title">Could not pair</div><div class="b-msg">' + app.esc(err) + "</div></div></div>";
  }

  function paintPanels() {
    var on = S.panels(app.panels());
    $("lk-panels").innerHTML = S.PANELS.map(function (p) {
      var v = on[p.id];
      return '<div class="switch-row m-switch"><button class="switch" role="switch" aria-checked="' + v + '" data-panel="' + p.id + '" aria-labelledby="lk-p-' + p.id + '"></button><span id="lk-p-' + p.id + '">' + app.esc(p.label) + '</span><span class="switch-state">' + (v ? "On" : "Off") + "</span></div>";
    }).join("");
  }

  function togglePanel(id) {
    var cur = S.panels(app.panels());
    cur[id] = !cur[id];
    app.setPanels(cur).then(function () { paintPanels(); changed(); });
  }

  function fail(e) { err = e && e.message ? e.message : String(e); stopScan(); step = "start"; paint(); }

  function stopScan() { if (scanner) scanner.stop(); }

  function useOffer(code) {
    err = "";
    if (code.indexOf(LP.TAG + "~") === 0) {
      if (!lan.use(code)) { fail("That laptop code is not complete. Scan it again."); return Promise.resolve(); }
      step = "start"; paint();
      $("tool-link").scrollTop = 0; $("lk-auto").scrollIntoView();
      app.toast("Laptop saved. Syncing starts now.", "success");
      return Promise.resolve();
    }
    if (!link) link = new K.Link({ onstate: onState, onmessage: onMsg });
    return link.answer(code).then(function (ans) {
      answerCode = ans; step = "show"; paint();
      Q.draw($("lk-qr"), ans);
      $("lk-code").value = ans;
    }).catch(fail);
  }

  function startScan() {
    err = ""; step = "scan"; paint();
    if (!Q.Scanner.supported()) { $("lk-paste-wrap").open = true; return; }
    scanner = new Q.Scanner($("lk-video"), function (t) { return t.indexOf(K.TAG + "~o~") === 0 || t.indexOf(LP.TAG + "~") === 0; }, useOffer);
    scanner.start("environment").catch(function () {
      $("lk-paste-wrap").open = true;
      err = "Camera not available. Allow camera access for Shift Buddy, or paste the code instead.";
      paint();
    });
  }

  function onState(s) {
    if (s === "open") {
      err = ""; step = "start";
      link.send({ t: "hello", src: src, app: window.APP_VERSION, v: S.V });
      lastKey = "";
      sendNow();
      clearInterval(beat);
      beat = setInterval(function () { if (!link || link.state !== "open") return; if (Date.now() - lastSent >= 30000) sendNow(); else link.send({ t: "beat", src: src, at: Date.now() }); }, 10000);
      app.toast("Paired with laptop", "success");
    }
    if (s === "lost") { clearInterval(beat); app.toast("Pairing with the laptop lost. Counts still save on this phone.", "warning"); }
    paint();
  }

  function onMsg(m) {
    if (m && m.t === "want") sendNow();
  }

  function saveFile() {
    var s = snap();
    if (!s.shift.key) { app.toast("No shift running to send", "warning"); return; }
    app.download(S.file(s), JSON.stringify(s), "application/json").then(function (ok) { if (ok) app.toast("Snapshot saved", "success"); });
  }

  function init(a) {
    app = a;
    makeSrc();
    lan = new LP.Sync({ store: localStorage, now: Date.now, later: function (f, ms) { return setTimeout(f, ms); }, clear: function (t) { clearTimeout(t); }, request: LP.request, snap: function () { return snap(); }, onstate: function () { paintStatus(); paintLan(); } });
    document.addEventListener("visibilitychange", function () { if (document.hidden) lan.sleep(); else lan.wake(); });
    window.addEventListener("pageshow", function (e) { if (e.persisted) lan.wake(); });
    window.addEventListener("online", function () { lan.wake(); });
    $("lk-url").textContent = DASH_URL.replace("https://", "");
    $("tool-link").addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.panel) { togglePanel(b.dataset.panel); return; }
      if (b.id === "lk-go") startScan();
      if (b.id === "lk-cancel" || b.id === "lk-cancel2") { stopScan(); if (link && link.state !== "open") link.close(); step = "start"; err = ""; paint(); }
      if (b.id === "lk-paste-go") { var v = $("lk-paste").value.trim(); if (v) { stopScan(); useOffer(v); } }
      if (b.id === "lk-copy") { if (navigator.clipboard) navigator.clipboard.writeText(answerCode).then(function () { app.toast("Code copied", "success"); }, function () { $("lk-code").select(); }); }
      if (b.id === "lk-stop") { link.close(); clearInterval(beat); step = "start"; paint(); app.toast("Pairing ended", "info"); }
      if (b.id === "lk-file") saveFile();
      if (b.id === "lk-auto-now") lan.wake();
      if (b.id === "lk-auto-off") app.confirm("Stop syncing with this laptop?", "<p>Nothing is deleted on the phone or the laptop. To sync again, scan the laptop's code.</p>", "Stop syncing").then(function (ok) { if (ok) { lan.forget(); paint(); app.toast("Automatic sync is off", "info"); } });
    });
    paint();
    paintPanels();
    if (lan.cfg) lan.wake();
  }

  function leave() { stopScan(); }

  window.WSHPhoneLink = { init: init, changed: changed, closed: closed, paint: function () { if (app) paint(); }, leave: leave };
})();

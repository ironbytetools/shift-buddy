(function () {
  var AWAKE = 25000, HOLD = 1800000;
  var on = false, up = false, st = null, src = "", key = "", at = 0, o = null, ready = false, held = [];

  function local() { return location.protocol === "http:" && (location.hostname === "localhost" || location.hostname === "127.0.0.1"); }
  function json(u) { return fetch(u, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }); }
  function status() { return json("/api/status").then(function (s) { if (s.app !== "shift-buddy-laptop") throw new Error("other server"); st = s; return s; }); }

  function heard(m) { src = m.src; key = m.cur; at = m.at; }

  function feed(m) { heard(m); o.onsync(m); }

  function catchUp() {
    ready = false;
    return Promise.all([json("/api/shifts"), status()]).then(function (a) {
      var last = a[1].last;
      if (last) heard(last);
      return o.onload(a[0], last);
    }).then(function () {
      ready = true;
      var q = held; held = [];
      q.forEach(feed);
      o.onstate();
    }).catch(function () { ready = true; held = []; o.onstate(); });
  }

  function listen() {
    var es = new EventSource("/api/events");
    es.onopen = function () { up = true; catchUp(); };
    es.onerror = function () { if (up) { up = false; o.onstate(); } if (es.readyState === 2) setTimeout(listen, 3000); };
    es.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (x) { return; } if (ready) feed(m); else held.push(m); };
  }

  function start(opts) {
    o = opts;
    if (!local() || !window.EventSource) return Promise.resolve(false);
    return status().then(function () { on = true; listen(); o.onstate(); setInterval(function () { status().then(o.onstate, function () {}); }, 60000); return true; }, function () { return false; });
  }

  function awake() { return up && at > 0 && Date.now() - at < AWAKE; }

  window.WSHDashServer = {
    start: start,
    on: function () { return on; },
    up: function () { return up; },
    awake: awake,
    seen: function () { return at; },
    info: function () { return st; },
    live: function (snap) { return up && at > 0 && Date.now() - at < HOLD && snap.src === src && snap.shift.key === key; },
    pairCode: function () { return json("/api/pair").then(function (p) { return p.code; }); }
  };
})();

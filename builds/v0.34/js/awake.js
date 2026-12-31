(function (root) {
  function create(env) {
    var want = false, lock = null, busy = false, err = "", tried = 0;

    function supported() { return !!(env.nav && env.nav.wakeLock && env.nav.wakeLock.request); }

    function state() {
      if (!want) return { k: "off", t: "Screen can sleep" };
      if (!supported()) return { k: "none", t: "This browser cannot keep the screen on" };
      if (lock) return { k: "on", t: "Screen stays on" };
      if (env.doc.visibilityState !== "visible") return { k: "wait", t: "Paused while this tab is hidden" };
      if (err) return { k: "fail", t: "Screen can sleep. The Mac refused, often low battery" };
      return { k: "wait", t: "Turning on" };
    }

    function tell() { env.change(state()); }

    function ask() {
      if (!want || lock || busy || !supported() || env.doc.visibilityState !== "visible") { return Promise.resolve(); }
      busy = true; tried = env.now();
      var p;
      try { p = Promise.resolve(env.nav.wakeLock.request("screen")); } catch (e) { p = Promise.reject(e); }
      return p.then(function (l) {
        busy = false; err = "";
        if (!want) { l.release(); return; }
        lock = l;
        l.addEventListener("release", function () { if (lock !== l) return; lock = null; tell(); if (env.now() - tried >= 5000) ask(); });
        if (l.released) lock = null;
        tell();
      }, function (e) { busy = false; err = e && e.name || "Error"; tell(); });
    }

    function set(on) {
      want = !!on; err = "";
      if (!want && lock) { var l = lock; lock = null; l.release(); }
      tell();
      return ask();
    }

    function tick() { if (env.now() - tried >= 30000) ask(); }

    env.doc.addEventListener("visibilitychange", function () { tell(); ask(); });
    return { set: set, ask: ask, tick: tick, state: state };
  }

  var api = { create: create };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WSHAwake = api;
})(typeof self !== "undefined" ? self : this);

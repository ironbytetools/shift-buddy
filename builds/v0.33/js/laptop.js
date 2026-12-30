(function (root) {
  var TAG = "SBL1", KEY = "shift-hub-laptop", OUT = "shift-hub-laptop-out", KEEP = 10;
  var BEAT = 10000, FULL = 60000, WAIT = 250, LIMIT = 8000, AWAY = 10000, BACK = [5000, 10000, 20000, 30000, 60000];

  function parse(code) {
    var p = String(code || "").trim().split("~");
    if (p[0] !== TAG || p.length !== 4) return null;
    var host = p[1].toLowerCase(), port = Number(p[2]);
    if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.local$/.test(host) || !(port > 0 && port < 65536 && port % 1 === 0) || !/^[A-Za-z0-9_-]{32}$/.test(p[3])) return null;
    return { v: 1, host: host, port: port, token: p[3] };
  }

  function Sync(o) {
    this.o = o;
    this.state = "off"; this.lastOk = 0; this.error = "";
    this.fails = 0; this.dirty = true; this.lastFull = 0; this.lastTry = 0; this.busy = null; this.timer = null; this.awake = true;
    this.cfg = this.read(KEY);
    if (this.cfg && !parse([TAG, this.cfg.host, this.cfg.port, this.cfg.token].join("~"))) this.cfg = null;
    if (this.cfg) this.state = "trying";
  }

  Sync.prototype.read = function (k) { try { return JSON.parse(this.o.store.getItem(k)); } catch (e) { return null; } };
  Sync.prototype.write = function (k, v) { try { if (v == null) this.o.store.removeItem(k); else this.o.store.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  Sync.prototype.out = function () { var l = this.read(OUT); return Array.isArray(l) ? l : []; };
  Sync.prototype.set = function (s, err) { this.state = s; this.error = err || ""; if (this.o.onstate) this.o.onstate(s); };

  Sync.prototype.use = function (code) {
    var c = parse(code);
    if (!c || !this.write(KEY, c)) return false;
    this.cfg = c; this.lastOk = 0; this.set("trying");
    this.wake();
    return true;
  };

  Sync.prototype.forget = function () {
    this.stop();
    this.write(KEY, null); this.write(OUT, null);
    this.cfg = null; this.lastOk = 0; this.set("off");
  };

  Sync.prototype.plan = function (ms) {
    var self = this;
    this.o.clear(this.timer);
    this.timer = this.o.later(function () { self.timer = null; self.send(); }, ms);
  };

  Sync.prototype.stop = function () {
    this.o.clear(this.timer); this.timer = null;
    if (this.busy) { var b = this.busy; this.busy = null; b.abort(); }
  };

  Sync.prototype.sleep = function () { this.awake = false; this.o.clear(this.timer); this.timer = null; if (this.cfg && this.dirty && !this.busy) this.send(true); };
  Sync.prototype.wake = function () { this.awake = true; this.fails = 0; this.dirty = true; this.stop(); if (this.cfg) this.send(); };

  Sync.prototype.changed = function () {
    this.dirty = true;
    if (!this.cfg || this.busy || !this.awake || this.state === "denied") return;
    this.plan(this.fails ? Math.max(WAIT, this.lastTry + AWAY - this.o.now()) : WAIT);
  };

  Sync.prototype.ended = function (snap) {
    if (!this.cfg || !snap.shift.key) return;
    var list = this.out().filter(function (s) { return s.shift.key !== snap.shift.key; }).concat([snap]).slice(-KEEP);
    while (list.length && !this.write(OUT, list)) list.shift();
  };

  Sync.prototype.send = function (last) {
    var self = this, o = this.o;
    if (!this.cfg || this.busy || !this.awake && !last) return Promise.resolve();
    var t = o.now(), full = this.dirty || t - this.lastFull >= FULL, out = this.out(), cur = o.snap(), snaps = out.slice();
    if (full && cur.shift.key) snaps.push(cur);
    var job = o.request("https://" + this.cfg.host + ":" + this.cfg.port + "/sync", JSON.stringify({ v: 1, token: this.cfg.token, src: cur.src, app: cur.app, cur: cur.shift.key, snaps: snaps }), LIMIT);
    this.busy = job; this.dirty = false; this.lastTry = t;
    function mine() { return self.busy === job; }
    function next(ms) { if (self.awake) self.plan(ms); }
    return job.done.then(function (r) {
      if (!mine()) return;
      self.busy = null;
      if (r.status === 200 && r.body && r.body.ok) {
        self.fails = 0; self.lastOk = o.now();
        if (full) self.lastFull = t;
        if (out.length) {
          var sent = {}; out.forEach(function (s) { sent[s.shift.key] = s.seq; });
          var left = self.out().filter(function (s) { return sent[s.shift.key] !== s.seq; });
          self.write(OUT, left.length ? left : null);
        }
        if (r.body.need && !full) self.dirty = true;
        self.set("ok");
        next(self.dirty ? WAIT : BEAT);
        return;
      }
      self.dirty = true;
      if (r.status === 401) { self.set("denied", "The laptop has a new code. Scan it again."); return; }
      self.fails++;
      self.set("refused", r.body && r.body.error || "The laptop answered with error " + r.status + ".");
      next(BACK[BACK.length - 1]);
    }, function () {
      if (!mine()) return;
      self.busy = null; self.dirty = true;
      self.fails++;
      self.set("away");
      next(BACK[Math.min(self.fails, BACK.length) - 1]);
    });
  };

  function request(url, body, limit) {
    var c = new AbortController(), t = setTimeout(function () { c.abort(); }, limit);
    var done = fetch(url, { method: "POST", mode: "cors", credentials: "omit", cache: "no-store", redirect: "error", referrerPolicy: "no-referrer", headers: { "Content-Type": "text/plain" }, body: body, signal: c.signal }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (b) { return { status: r.status, body: b }; });
    });
    done.then(function () { clearTimeout(t); }, function () { clearTimeout(t); });
    return { done: done, abort: function () { c.abort(); } };
  }

  var api = { TAG: TAG, parse: parse, Sync: Sync, request: request };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WSHLaptop = api;
})(typeof self !== "undefined" ? self : this);

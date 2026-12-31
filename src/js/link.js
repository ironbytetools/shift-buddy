(function (root) {
  var TAG = "SB1";
  var WAIT_ICE = 2500;

  function hexToB64(hex) {
    var bin = hex.split(":").map(function (h) { return String.fromCharCode(parseInt(h, 16)); }).join("");
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64ToHex(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), out = [];
    for (var i = 0; i < bin.length; i++) out.push(("0" + bin.charCodeAt(i).toString(16).toUpperCase()).slice(-2));
    return out.join(":");
  }

  function pick(sdp, re) { var m = sdp.match(re); return m ? m[1].trim() : ""; }

  function encode(sdp, role) {
    var ufrag = pick(sdp, /a=ice-ufrag:(.+)/), pwd = pick(sdp, /a=ice-pwd:(.+)/), fp = pick(sdp, /a=fingerprint:sha-256 (.+)/i);
    if (!ufrag || !pwd || !fp) throw new Error("Connection details incomplete");
    var cands = [];
    sdp.split(/\r?\n/).forEach(function (l) {
      var m = l.match(/^a=candidate:\S+ (\d) (udp|tcp) \d+ (\S+) (\d+) typ (host|srflx)/i);
      if (!m || m[1] !== "1" || m[2].toLowerCase() !== "udp") return;
      var c = m[3] + "_" + m[4];
      if (cands.indexOf(c) < 0) cands.push(c);
    });
    return [TAG, role, ufrag, pwd, hexToB64(fp), cands.join(",")].join("~");
  }

  function decode(code) {
    var p = String(code || "").trim().split("~");
    if (p[0] !== TAG || p.length < 6) return { error: "That is not a Shift Buddy code." };
    if (p[1] !== "o" && p[1] !== "a") return { error: "That code is damaged. Scan it again." };
    var cands = p[5] ? p[5].split(",") : [];
    if (!cands.length) return { error: "That code has no network address. Join the same Wi-Fi or hotspot and try again." };
    var fp;
    try { fp = b64ToHex(p[4]); } catch (e) { return { error: "That code is damaged. Scan it again." }; }
    var lines = [
      "v=0", "o=- " + Math.floor(Math.random() * 1e15) + " 2 IN IP4 127.0.0.1", "s=-", "t=0 0",
      "a=group:BUNDLE 0", "a=msid-semantic: WMS",
      "m=application 9 UDP/DTLS/SCTP webrtc-datachannel", "c=IN IP4 0.0.0.0",
      "a=ice-ufrag:" + p[2], "a=ice-pwd:" + p[3], "a=ice-options:trickle",
      "a=fingerprint:sha-256 " + fp, "a=setup:" + (p[1] === "o" ? "actpass" : "active"),
      "a=mid:0", "a=sctp-port:5000", "a=max-message-size:262144"
    ];
    cands.forEach(function (c, i) {
      var k = c.lastIndexOf("_"), addr = c.slice(0, k), port = c.slice(k + 1);
      lines.push("a=candidate:" + (i + 1) + " 1 udp " + (2122260223 - i) + " " + addr + " " + port + " typ host generation 0");
    });
    lines.push("a=end-of-candidates");
    return { role: p[1], sdp: lines.join("\r\n") + "\r\n", candidates: cands.length };
  }

  function gathered(pc, ms) {
    return new Promise(function (res) {
      if (pc.iceGatheringState === "complete") return res();
      var t = setTimeout(res, ms || WAIT_ICE);
      pc.addEventListener("icegatheringstatechange", function () { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
    });
  }

  function Link(opts) {
    opts = opts || {};
    this.onmessage = opts.onmessage || function () {};
    this.onstate = opts.onstate || function () {};
    this.pc = null; this.dc = null; this.state = "idle";
  }

  Link.supported = function () { return typeof RTCPeerConnection === "function"; };

  Link.prototype.set = function (s) { if (this.state === s) return; this.state = s; this.onstate(s); };

  Link.prototype.make = function () {
    var self = this;
    this.close(true);
    var pc = new RTCPeerConnection({ iceServers: [] });
    this.pc = pc;
    pc.addEventListener("connectionstatechange", function () {
      if (pc !== self.pc) return;
      var s = pc.connectionState;
      if (s === "failed" || s === "closed") self.set("lost");
      if (s === "disconnected") self.set("lost");
    });
    return pc;
  };

  Link.prototype.bind = function (dc) {
    var self = this;
    this.dc = dc;
    dc.addEventListener("open", function () { if (dc === self.dc) self.set("open"); });
    dc.addEventListener("close", function () { if (dc === self.dc) self.set("lost"); });
    dc.addEventListener("message", function (e) {
      var m;
      try { m = JSON.parse(e.data); } catch (x) { return; }
      self.onmessage(m);
    });
  };

  Link.prototype.offer = function () {
    var self = this, pc = this.make();
    this.bind(pc.createDataChannel("shift-buddy", { ordered: true }));
    this.set("offering");
    return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return gathered(pc); }).then(function () {
      return encode(pc.localDescription.sdp, "o");
    }).catch(function (e) { self.set("idle"); throw e; });
  };

  Link.prototype.answer = function (code) {
    var self = this, d = decode(code);
    if (d.error) return Promise.reject(new Error(d.error));
    if (d.role !== "o") return Promise.reject(new Error("Scan the code on the laptop dashboard."));
    var pc = this.make();
    pc.addEventListener("datachannel", function (e) { self.bind(e.channel); });
    this.set("answering");
    return pc.setRemoteDescription({ type: "offer", sdp: d.sdp }).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return gathered(pc); }).then(function () {
      self.set("waiting");
      return encode(pc.localDescription.sdp, "a");
    }).catch(function (e) { self.set("idle"); throw e; });
  };

  Link.prototype.accept = function (code) {
    var d = decode(code);
    if (d.error) return Promise.reject(new Error(d.error));
    if (d.role !== "a") return Promise.reject(new Error("Scan the code on the phone."));
    if (!this.pc) return Promise.reject(new Error("Start pairing on this screen first."));
    this.set("waiting");
    return this.pc.setRemoteDescription({ type: "answer", sdp: d.sdp });
  };

  Link.prototype.send = function (obj) {
    if (!this.dc || this.dc.readyState !== "open") return false;
    try { this.dc.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
  };

  Link.prototype.close = function (quiet) {
    var pc = this.pc;
    this.pc = null; this.dc = null;
    if (pc) try { pc.close(); } catch (e) {}
    if (!quiet) this.set("idle");
  };

  var api = { Link: Link, encode: encode, decode: decode, TAG: TAG };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WSHLink = api;
})(typeof self !== "undefined" ? self : this);

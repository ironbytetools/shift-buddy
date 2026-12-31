(function (root) {
  function inks(host) {
    var cs = getComputedStyle(host);
    return { fg: cs.getPropertyValue("--color-text").trim(), bg: cs.getPropertyValue("--color-bg-base").trim() };
  }

  function draw(canvas, text) {
    var q = root.qrcode(0, "M");
    q.addData(text, "Byte");
    q.make();
    var n = q.getModuleCount(), quiet = 4, cells = n + quiet * 2;
    var css = canvas.parentNode.clientWidth || 280, px = Math.max(2, Math.floor(css * (root.devicePixelRatio || 1) / cells));
    canvas.width = canvas.height = cells * px;
    var c = canvas.getContext("2d"), ink = inks(canvas.parentNode);
    c.fillStyle = ink.bg;
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = ink.fg;
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect((k + quiet) * px, (r + quiet) * px, px, px);
    canvas.setAttribute("aria-label", "Pairing code, " + text.length + " characters");
    return n;
  }

  function Scanner(video, accept, done) {
    this.video = video; this.accept = accept; this.done = done; this.stream = null; this.on = false;
    this.cv = document.createElement("canvas");
  }

  Scanner.supported = function () { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); };

  Scanner.prototype.start = function (facing) {
    var self = this;
    this.stop();
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: facing || "environment" }, audio: false }).then(function (s) {
      self.stream = s; self.on = true;
      self.video.setAttribute("playsinline", "");
      self.video.muted = true;
      self.video.srcObject = s;
      return self.video.play().catch(function () {});
    }).then(function () { self.tick(); });
  };

  Scanner.prototype.tick = function () {
    var self = this;
    if (!this.on) return;
    var v = this.video;
    if (v.readyState >= 2 && v.videoWidth) {
      var w = Math.min(640, v.videoWidth), h = Math.round(v.videoHeight * w / v.videoWidth);
      this.cv.width = w; this.cv.height = h;
      var c = this.cv.getContext("2d", { willReadFrequently: true });
      c.drawImage(v, 0, 0, w, h);
      var img = c.getImageData(0, 0, w, h), hit = root.jsQR(img.data, w, h, { inversionAttempts: "attemptBoth" });
      if (hit && hit.data && this.accept(hit.data)) { this.stop(); this.done(hit.data); return; }
    }
    setTimeout(function () { self.tick(); }, 120);
  };

  Scanner.prototype.stop = function () {
    this.on = false;
    if (this.stream) this.stream.getTracks().forEach(function (t) { t.stop(); });
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  };

  root.WSHQR = { draw: draw, Scanner: Scanner };
})(self);

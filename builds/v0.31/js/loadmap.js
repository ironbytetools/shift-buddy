(function (root) {
  function blank(tsz) { var out = []; for (var i = 0; i < tsz; i++) out.push(null); return out; }

  function fill(cells, k, lot) {
    return cells.map(function (c, i) { return i <= k ? (c || lot) : null; });
  }

  function toggle(cells, k, lot) {
    var out = cells.slice();
    out[k] = out[k] === lot ? null : lot;
    return out;
  }

  function count(cells) { return cells.filter(Boolean).length; }

  function runs(cells) {
    var segs = [];
    cells.forEach(function (c) {
      if (!c) return;
      var last = segs[segs.length - 1];
      if (last && last.lot === c) last.n++;
      else segs.push({ lot: c, n: 1, from: null });
    });
    return segs;
  }

  function gaps(cells) {
    var end = -1;
    cells.forEach(function (c, i) { if (c) end = i; });
    return cells.slice(0, end + 1).filter(function (c) { return !c; }).length;
  }

  function defaultNext(cells) {
    var s = runs(cells);
    return s.length ? s[s.length - 1].n + 1 : 1;
  }

  function toSegs(cells, next) {
    var segs = runs(cells), last = segs[segs.length - 1], nx = Math.floor(Number(next));
    if (last && isFinite(nx) && nx - last.n >= 1) last.from = nx - last.n;
    return segs;
  }

  function lotList(cells, lots, cur) {
    var o = [];
    function a(l) { if (l && o.indexOf(l) < 0) o.push(l); }
    (lots || []).forEach(a);
    cells.forEach(a);
    a(cur);
    return o;
  }

  var LM = { blank: blank, fill: fill, toggle: toggle, count: count, runs: runs, gaps: gaps, defaultNext: defaultNext, toSegs: toSegs, lotList: lotList };
  root.WSHLoadMap = LM;
  if (typeof module !== "undefined" && module.exports) module.exports = LM;
})(typeof self !== "undefined" ? self : this);

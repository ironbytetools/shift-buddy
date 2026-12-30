(function () {
  var D = window.WSHDock, ICONS = "vendor/gridiron-1.0.1/icons.svg#";
  var KIND = {
    load: { ic: "i-clock", t: "Loading" },
    up: { ic: "i-caret-right", t: "Up next" },
    next: { ic: "i-caret-right", t: "Next" },
    done: { ic: "i-check-circle", t: "Done" }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function icon(n, sz) { return '<svg class="icon icon-' + (sz || "md") + '" aria-hidden="true"><use href="' + ICONS + n + '"/></svg>'; }
  function pct(a, b) { return (a / b * 100).toFixed(3) + "%"; }
  function box(i, lay) { return "left:" + pct(i.x, lay.cols) + ";top:" + pct(i.y, lay.rows) + ";width:" + pct(i.w, lay.cols) + ";height:" + pct(i.h, lay.rows); }

  function inner(i, st, tsz) {
    if (i.type === "wall") return "";
    if (i.type !== "door") return "<b>" + esc(i.label) + "</b>";
    var h = "<b>" + esc(i.label) + "</b>";
    if (st) h += '<span class="dk-st">' + icon(KIND[st.k].ic) + "<em>" + KIND[st.k].t + '</em></span><span class="dk-tr">T' + esc(st.n) + "</span>" + (st.k === "load" ? '<span class="dk-ct">' + st.cnt + "/" + tsz + "</span>" : "");
    return h;
  }

  function board(lay, by, tsz) {
    var ds = D.doors(lay), say = ds.filter(function (d) { return by[d.id]; }).map(function (d) { return "door " + d.label + " " + KIND[by[d.id].k].t.toLowerCase() + " trailer " + by[d.id].n; });
    return '<div class="dk-fit"><div class="dk" role="img" aria-label="' + esc("Dock map, " + ds.length + " doors" + (say.length ? ": " + say.join(", ") : "")) + '" style="--dc:' + lay.cols + ";--dr:" + lay.rows + '">' + lay.items.map(function (i) {
      var st = by[i.id];
      return '<div class="dk-i dk-' + i.type + (st ? " dk-" + st.k : "") + '" style="' + box(i, lay) + '"><div class="dk-in">' + inner(i, st, tsz) + "</div></div>";
    }).join("") + "</div></div>";
  }

  function fit(root) {
    var els = root.querySelectorAll(".dk-i"), sizes = [];
    els.forEach(function (e) { sizes.push([e.clientWidth, e.clientHeight]); });
    els.forEach(function (e, n) {
      var w = sizes[n][0], h = sizes[n][1], door = e.classList.contains("dk-door");
      e.setAttribute("data-sz", door ? (w >= 130 && h >= 190 ? "l" : w >= 84 && h >= 130 ? "m" : w >= 48 && h >= 74 ? "s" : "xs") : (w >= 180 && h >= 60 ? "l" : w >= 84 && h >= 36 ? "m" : "s"));
      if (!door && e.firstChild) e.classList.toggle("dk-v", h > w * 1.6 && w < 84);
    });
  }

  var db = null;
  function req(r) { return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; }); }
  function open() {
    if (db) return Promise.resolve(db);
    return new Promise(function (res, rej) {
      var r = indexedDB.open("shift-buddy-dash-cfg", 1);
      r.onupgradeneeded = function () { var d = r.result; if (!d.objectStoreNames.contains("layouts")) d.createObjectStore("layouts", { keyPath: "id" }); if (!d.objectStoreNames.contains("kv")) d.createObjectStore("kv", { keyPath: "k" }); };
      r.onsuccess = function () { db = r.result; res(db); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function write(store, rec) {
    return open().then(function (d) { return new Promise(function (res, rej) { var tx = d.transaction(store, "readwrite"); tx.objectStore(store).put(rec); tx.oncomplete = function () { res(rec); }; tx.onerror = tx.onabort = function () { rej(tx.error); }; }); });
  }
  function layouts() {
    return open().then(function (d) { return req(d.transaction("layouts").objectStore("layouts").getAll()); }).then(function (l) {
      return l.filter(function (r) { return D.check(r.layout).ok; }).sort(function (a, b) { return b.savedAt - a.savedAt || (a.id < b.id ? 1 : -1); });
    });
  }
  function saveLayout(lay) {
    var t = Date.now();
    return write("layouts", { id: "dock-" + t.toString(36) + "-" + Math.floor(Math.random() * 1679616).toString(36), savedAt: t, layout: D.clone(lay) });
  }
  function get(k) { return open().then(function (d) { return req(d.transaction("kv").objectStore("kv").get(k)); }).then(function (r) { return r ? r.v : null; }); }
  function set(k, v) { return write("kv", { k: k, v: v }); }

  window.WSHDockView = { KIND: KIND, esc: esc, icon: icon, box: box, inner: inner, board: board, fit: fit, layouts: layouts, saveLayout: saveLayout, get: get, set: set };
})();

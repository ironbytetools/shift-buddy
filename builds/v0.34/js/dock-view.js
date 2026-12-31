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

  function same(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }
  function hasBay(lay, d) { return D.bays(lay).some(function (b) { return same(b.label, d.label); }); }

  function docked(st) { return st && st.k !== "done" ? st : null; }

  function bay(i, st, tsz) {
    st = docked(st);
    if (!st) return '<div class="dk-bh"><span class="dk-st">' + icon("i-x-circle") + "<em>No trailer</em></span></div>";
    var need = Math.max(0, tsz - st.cnt);
    return '<div class="dk-bh"><span class="dk-st">' + icon(KIND[st.k].ic) + "<em>" + KIND[st.k].t + '</em></span><b class="dk-tr">T' + esc(st.n) + '</b><span class="dk-ct">' + st.cnt + "/" + tsz + '</span></div><div class="dk-bar dk-bar-' + i.back + '"><i style="' + (D.upright(i.back) ? "height:" : "width:") + Math.min(100, st.cnt / tsz * 100).toFixed(1) + '%"></i></div><div class="dk-need">' + (need ? "Needs <b>" + need + "</b>" + (st.cnt ? " more" : "") + (need === 1 ? " pallet" : " pallets") : "Full") + "</div>";
  }

  function inner(i, st, tsz, plate) {
    if (i.type === "wall") return "";
    if (i.type === "bay") return "<b>Trailer spot, door " + esc(i.label) + "</b>";
    if (plate) return "<b>" + esc(i.label) + "</b>";
    if (i.type !== "door") return "<b>" + esc(i.label) + "</b>";
    var h = "<b>" + esc(i.label) + "</b>";
    if (st) h += '<span class="dk-st">' + icon(KIND[st.k].ic) + "<em>" + KIND[st.k].t + '</em></span><span class="dk-tr">T' + esc(st.n) + "</span>" + (st.k === "load" ? '<span class="dk-ct">' + st.cnt + "/" + tsz + "</span>" : "");
    return h;
  }

  function board(lay, by, tsz) {
    var ds = D.doors(lay), all = ds.concat(D.bays(lay).filter(function (b) { return !D.doors(lay).some(function (d) { return same(d.label, b.label); }); })), say = all.filter(function (d) { return by[d.id]; }).map(function (d) { return "door " + d.label + " " + KIND[by[d.id].k].t.toLowerCase() + " trailer " + by[d.id].n + (by[d.id].k === "done" ? "" : ", needs " + Math.max(0, tsz - by[d.id].cnt) + " pallets"); });
    return '<div class="dk-fit"><div class="dk" role="img" aria-label="' + esc("Dock map, " + all.length + " doors" + (say.length ? ": " + say.join(", ") : "")) + '" style="--dc:' + lay.cols + ";--dr:" + lay.rows + '">' + lay.items.map(function (i) {
      var plate = i.type === "door" && hasBay(lay, i), st = plate || i.type === "bay" ? docked(by[i.id]) : by[i.id];
      return '<div class="dk-i dk-' + i.type + (plate ? " dk-plate" : "") + ((plate || i.type === "bay") && !st ? " dk-none" : "") + (st ? " dk-" + st.k : "") + '" style="' + box(i, lay) + '"><div class="dk-in">' + (i.type === "bay" ? bay(i, st, tsz) : inner(i, st, tsz, plate)) + "</div></div>";
    }).join("") + "</div></div>";
  }

  function fit(root) {
    var els = root.querySelectorAll(".dk-i"), sizes = [];
    els.forEach(function (e) { sizes.push([e.clientWidth, e.clientHeight]); });
    els.forEach(function (e, n) {
      var w = sizes[n][0], h = sizes[n][1], door = e.classList.contains("dk-door"), bay = e.classList.contains("dk-bay"), long = Math.max(w, h), short = Math.min(w, h);
      e.setAttribute("data-sz", bay ? (long >= 520 && short >= 120 ? "l" : long >= 330 && short >= 80 ? "m" : long >= 200 && short >= 52 ? "s" : "xs") : e.classList.contains("dk-plate") ? (w >= 60 && h >= 60 ? "l" : w >= 36 && h >= 36 ? "m" : "s") : door ? (w >= 130 && h >= 190 ? "l" : w >= 84 && h >= 130 ? "m" : w >= 48 && h >= 74 ? "s" : "xs") : (w >= 180 && h >= 60 ? "l" : w >= 84 && h >= 36 ? "m" : "s"));
      if (!door && !bay && e.firstChild) e.classList.toggle("dk-v", h > w * 1.6 && w < 84);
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

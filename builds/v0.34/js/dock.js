(function (root) {
  var FORMAT = "shift-buddy-dock";
  var V = 1;
  var MAX = 200;
  var TYPES = {
    door: { label: "Door", w: 2, h: 3 },
    bay: { label: "Trailer spot", w: 12, h: 3 },
    lane: { label: "Staging lane", w: 2, h: 5 },
    area: { label: "Area", w: 6, h: 3 },
    wall: { label: "Wall", w: 6, h: 1 },
    floor: { label: "Building", w: 8, h: 4 },
    label: { label: "Text", w: 4, h: 1 }
  };

  var BACKS = ["right", "left", "down", "up"];

  function int(v, d) { var n = Math.round(Number(v)); return v == null || v === "" || !isFinite(n) ? d : n; }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function blank(name) { return { format: FORMAT, v: V, name: name || "My dock", cols: 40, rows: 18, items: [] }; }

  function fit(it, lay) {
    it.w = clamp(int(it.w, 1), 1, lay.cols);
    it.h = clamp(int(it.h, 1), 1, lay.rows);
    it.x = clamp(int(it.x, 0), 0, lay.cols - it.w);
    it.y = clamp(int(it.y, 0), 0, lay.rows - it.h);
    return it;
  }

  function check(obj) {
    if (!obj || typeof obj !== "object" || obj.format !== FORMAT) return { error: "Not a Shift Buddy dock layout." };
    if (typeof obj.v !== "number" || obj.v < 1) return { error: "Layout version is missing." };
    if (Math.floor(obj.v) > V) return { error: "Made by a newer Shift Buddy (layout v" + obj.v + "). Update this dashboard." };
    if (!Array.isArray(obj.items)) return { error: "Layout has no items list." };
    var lay = { format: FORMAT, v: V, name: String(obj.name || "My dock").slice(0, 60), cols: clamp(int(obj.cols, 40), 4, MAX), rows: clamp(int(obj.rows, 18), 4, MAX), items: [] };
    var bad = 0, ids = {};
    obj.items.forEach(function (raw) {
      if (!raw || typeof raw !== "object" || !Object.prototype.hasOwnProperty.call(TYPES, raw.type)) { bad++; return; }
      var it = fit({ id: String(raw.id || ""), type: raw.type, label: String(raw.label == null ? "" : raw.label).slice(0, 40), x: raw.x, y: raw.y, w: raw.w, h: raw.h }, lay);
      if (!it.id || ids[it.id]) it.id = newId(lay, ids);
      ids[it.id] = 1;
      if (it.type === "bay") it.back = BACKS.indexOf(raw.back) >= 0 ? raw.back : it.w >= it.h ? "right" : "down";
      lay.items.push(it);
    });
    if (bad) return { error: bad + " item" + (bad === 1 ? "" : "s") + " in this layout " + (bad === 1 ? "has a type" : "have types") + " this version does not know." };
    return { ok: true, layout: lay };
  }

  function newId(lay, taken) {
    var n = lay.items.length + 1, has = {};
    lay.items.forEach(function (i) { has[i.id] = 1; });
    while (has["i" + n] || taken && taken["i" + n]) n++;
    return "i" + n;
  }

  function free(lay, w, h) {
    for (var y = 0; y + h <= lay.rows; y++) for (var x = 0; x + w <= lay.cols; x++) {
      var hit = lay.items.some(function (i) { return x < i.x + i.w && x + w > i.x && y < i.y + i.h && y + h > i.y; });
      if (!hit) return { x: x, y: y };
    }
    return { x: 0, y: 0 };
  }

  function nextDoor(lay) {
    var top = 0;
    lay.items.forEach(function (i) { if (i.type === "door") { var m = i.label.match(/(\d+)\s*$/); if (m) top = Math.max(top, parseInt(m[1], 10)); } });
    return top + 1;
  }

  function nextBay(lay) {
    var d = doors(lay).filter(function (i) { return !bays(lay).some(function (b) { return exact(b.label) === exact(i.label); }); })[0];
    return d ? d.label : String(nextDoor(lay));
  }

  function turn(it, back, lay) {
    if (upright(it.back) !== upright(back)) { var w = it.w; it.w = it.h; it.h = w; }
    it.back = back;
    return fit(it, lay);
  }

  function upright(back) { return back === "up" || back === "down"; }

  function add(lay, type, over) {
    var t = TYPES[type], w = Math.min(t.w, lay.cols), h = Math.min(t.h, lay.rows), at = free(lay, w, h);
    var it = fit(Object.assign({ id: newId(lay), type: type, label: type === "door" ? String(nextDoor(lay)) : type === "bay" ? nextBay(lay) : type === "wall" || type === "floor" ? "" : t.label, x: at.x, y: at.y, w: w, h: h }, type === "bay" ? { back: "right" } : {}, over || {}), lay);
    if (type === "floor") lay.items.unshift(it); else lay.items.push(it);
    return it;
  }

  function addDoors(lay, o) {
    var n = clamp(int(o.count, 1), 1, 60), first = int(o.first, 1), step = o.reverse ? -1 : 1, down = o.dir === "down";
    var w = clamp(int(o.w, TYPES.door.w), 1, MAX), h = clamp(int(o.h, TYPES.door.h), 1, MAX), gap = clamp(int(o.gap, 0), 0, 20);
    var x = Math.max(0, int(o.x, 0)), y = Math.max(0, int(o.y, 0));
    var needC = down ? x + w : x + n * w + (n - 1) * gap, needR = down ? y + n * h + (n - 1) * gap : y + h;
    if (needC > MAX || needR > MAX) return { error: "That row is longer than the " + MAX + " square limit. Use narrower doors or fewer of them." };
    lay.cols = Math.max(lay.cols, needC);
    lay.rows = Math.max(lay.rows, needR);
    var out = [];
    for (var i = 0; i < n; i++) out.push(add(lay, "door", { label: String(first + (o.reverse ? n - 1 : 0) + step * i), x: down ? x : x + i * (w + gap), y: down ? y + i * (h + gap) : y, w: w, h: h }));
    return { items: out };
  }

  function resizeGrid(lay, cols, rows) {
    var mc = 4, mr = 4;
    lay.items.forEach(function (i) { mc = Math.max(mc, i.x + i.w); mr = Math.max(mr, i.y + i.h); });
    lay.cols = clamp(int(cols, lay.cols), mc, MAX);
    lay.rows = clamp(int(rows, lay.rows), mr, MAX);
    return lay;
  }

  function doors(lay) { return lay.items.filter(function (i) { return i.type === "door"; }); }
  function bays(lay) { return lay.items.filter(function (i) { return i.type === "bay"; }); }
  function spots(lay) {
    var ds = doors(lay), has = {};
    ds.forEach(function (d) { has[exact(d.label)] = 1; });
    return ds.concat(bays(lay).filter(function (b) { return !has[exact(b.label)]; }));
  }

  function exact(s) { return String(s == null ? "" : s).trim().toLowerCase().replace(/^(dock\s*)?door\s*/, "").replace(/\s+/g, "").replace(/^0+(?=\d)/, ""); }
  function digits(s) { var d = String(s == null ? "" : s).replace(/\D/g, ""); return d ? String(parseInt(d, 10)) : ""; }

  function find(lay, name) {
    var k = exact(name), ds = spots(lay);
    if (!k) return null;
    var hit = ds.filter(function (d) { return exact(d.label) === k; });
    if (hit.length) return hit[0];
    if (!/^\d+$/.test(k)) return null;
    hit = ds.filter(function (d) { return digits(d.label) === k; });
    return hit.length === 1 ? hit[0] : null;
  }

  function dupes(lay) {
    var out = [];
    [doors(lay), bays(lay)].forEach(function (l) {
      var seen = {};
      l.forEach(function (d) { var k = exact(d.label); if (k && seen[k] && out.indexOf(d.label) < 0) out.push(d.label); seen[k] = 1; });
    });
    return out;
  }

  function trailers(s, next) {
    var list = [];
    list.push({ k: s.open ? "load" : "up", n: s.open ? s.open.n : s.nextTrailer, door: s.door || "", cnt: s.open ? s.open.cnt : 0 });
    if (next || s.upTrailer) list.push({ k: "next", n: next ? next.n : s.upTrailer, door: s.upDoor || "", cnt: 0 });
    (s.trailers || []).slice().reverse().forEach(function (t) { list.push({ k: "done", n: t.n, door: t.door || "", cnt: t.total, end: t.end }); });
    return list;
  }

  function states(lay, s, next) {
    var by = {}, list = trailers(s, next);
    list.forEach(function (t) {
      var d = t.door ? find(lay, t.door) : null;
      t.at = !t.door ? "none" : d ? "map" : "missing";
      if (d && !by[d.id]) by[d.id] = t;
    });
    bays(lay).forEach(function (b) { var d = find(lay, b.label); if (d && by[d.id]) by[b.id] = by[d.id]; });
    return { by: by, list: list };
  }

  function sample() {
    var lay = blank("Sample layout");
    lay.cols = 78; lay.rows = 24;
    add(lay, "floor", { x: 35, y: 0, w: 8, h: 24 });
    add(lay, "wall", { x: 34, y: 0, w: 1, h: 24 });
    add(lay, "wall", { x: 43, y: 0, w: 1, h: 24 });
    [0, 1, 2, 3].forEach(function (i) {
      add(lay, "door", { label: String(i + 1), x: i % 2 ? 39 : 35, y: i < 2 ? 2 : 14, w: 4, h: 8 });
      add(lay, "bay", { label: String(i + 1), x: i % 2 ? 44 : 0, y: i < 2 ? 2 : 14, w: 34, h: 8, back: i % 2 ? "left" : "right" });
    });
    return lay;
  }

  function file(lay, now) {
    var d = new Date(now), p = function (n) { return String(n).padStart(2, "0"); };
    return "shift-buddy-dock-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".json";
  }

  var CYCLE = { mode: "main", awake: true, dock: true, trends: true, mainSec: 30, sideSec: 15 };
  var SECS = [10, 15, 20, 30, 45, 60, 120];

  function settings(o) {
    o = o && typeof o === "object" ? o : {};
    return {
      mode: ["main", "maindock", "cycle"].indexOf(o.mode) >= 0 ? o.mode : CYCLE.mode,
      awake: typeof o.awake === "boolean" ? o.awake : CYCLE.awake,
      dock: typeof o.dock === "boolean" ? o.dock : CYCLE.dock,
      trends: typeof o.trends === "boolean" ? o.trends : CYCLE.trends,
      mainSec: SECS.indexOf(o.mainSec) >= 0 ? o.mainSec : CYCLE.mainSec,
      sideSec: SECS.indexOf(o.sideSec) >= 0 ? o.sideSec : CYCLE.sideSec
    };
  }

  function screens(set) {
    if (set.mode !== "cycle") return ["main"];
    return ["main"].concat(set.dock ? ["dock"] : [], set.trends ? ["trends"] : []);
  }

  function step(state, set, now) {
    var list = screens(set), i = list.indexOf(state.screen);
    if (i < 0) return { screen: "main", since: now, paused: false };
    if (state.paused || list.length < 2) return state;
    if (now - state.since < (state.screen === "main" ? set.mainSec : set.sideSec) * 1000) return state;
    return { screen: list[(i + 1) % list.length], since: now, paused: false };
  }

  var api = { FORMAT: FORMAT, V: V, TYPES: TYPES, BACKS: BACKS, SECS: SECS, blank: blank, check: check, clone: clone, fit: fit, add: add, addDoors: addDoors, resizeGrid: resizeGrid, doors: doors, bays: bays, turn: turn, upright: upright, nextDoor: nextDoor, find: find, dupes: dupes, states: states, sample: sample, file: file, settings: settings, screens: screens, step: step };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.WSHDock = api;
})(typeof self !== "undefined" ? self : this);

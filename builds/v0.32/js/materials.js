(function (root) {
  var PLACES = [["warehouse", "In warehouse"], ["machine", "In machine"], ["both", "Warehouse and machine"]];
  var STARTER = [
    ["Pallets", "pallets"],
    ["Stretch wrap", "rolls"],
    ["Film (bags)", "rolls"],
    ["Top sheets", "sheets"],
    ["Bottom sheets", "sheets"]
  ];

  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function num(x, d) { var n = Number(x); return isFinite(n) ? n : d; }

  function placeLabel(k) {
    for (var i = 0; i < PLACES.length; i++) if (PLACES[i][0] === k) return PLACES[i][1];
    return PLACES[0][1];
  }

  function newId(now) {
    return "m" + now.toString(36) + Math.floor(Math.random() * 1679616).toString(36).padStart(4, "0");
  }

  function clean(v) {
    var min = v.min === "" || v.min == null ? null : Math.floor(Number(v.min));
    var place = PLACES.some(function (p) { return p[0] === v.place; }) ? v.place : "warehouse";
    return { name: String(v.name == null ? "" : v.name).trim(), unit: String(v.unit == null ? "" : v.unit).trim(), min: isFinite(min) && min >= 0 ? min : null, place: place };
  }

  function check(v, list, selfId) {
    if (!v.name) return "Give the material a name.";
    var dup = list.some(function (m) { return !m.archivedAt && m.id !== selfId && m.name.toLowerCase() === v.name.toLowerCase(); });
    return dup ? "There is already a material called " + v.name + "." : null;
  }

  function create(v, list, now) {
    var c = clean(v), err = check(c, list);
    if (err) return { error: err };
    var order = list.reduce(function (a, m) { return Math.max(a, m.order || 0); }, 0) + 1;
    return { material: { id: newId(now), name: c.name, unit: c.unit, min: c.min, place: c.place, order: order, createdAt: now, updatedAt: now, archivedAt: null, edits: [], revs: [] } };
  }

  function edit(m, v, list, now) {
    var c = clean(v), err = check(c, list, m.id);
    if (err) return { error: err };
    var before = { name: m.name, unit: m.unit, min: m.min, place: m.place };
    if (JSON.stringify(before) === JSON.stringify(c)) return { same: true, material: m };
    var out = JSON.parse(JSON.stringify(m));
    Object.assign(out, c);
    out.edits = (m.edits || []).concat([{ at: now, kind: "edit", before: before }]);
    out.revs = (m.revs || []).concat([now]);
    out.updatedAt = now;
    return { material: out };
  }

  function setArchived(m, on, now) {
    var out = JSON.parse(JSON.stringify(m));
    out.archivedAt = on ? now : null;
    out.edits = (m.edits || []).concat([{ at: now, kind: on ? "archived" : "restored" }]);
    out.revs = (m.revs || []).concat([now]);
    out.updatedAt = now;
    return out;
  }

  function norm(m) {
    if (!isObj(m) || !m.id) return null;
    var c = clean(m);
    if (!c.name) return null;
    return {
      id: String(m.id), name: c.name, unit: c.unit, min: c.min, place: c.place,
      order: num(m.order, 0), createdAt: num(m.createdAt, 0), updatedAt: num(m.updatedAt, num(m.createdAt, 0)),
      archivedAt: m.archivedAt == null ? null : num(m.archivedAt, null),
      edits: Array.isArray(m.edits) ? JSON.parse(JSON.stringify(m.edits)) : [],
      revs: Array.isArray(m.revs) ? m.revs.map(function (x) { return num(x, 0); }) : []
    };
  }

  function normFull(m) {
    var o = norm(m);
    if (o && m.conflictOf) o.conflictOf = String(m.conflictOf);
    if (o && m.importedAt) o.importedAt = num(m.importedAt, 0);
    return o;
  }

  function total(c) {
    if (c.warehouse == null && c.machine == null) return null;
    return (c.warehouse || 0) + (c.machine || 0);
  }

  function suggest(counts) {
    var order = [], ok = [], skipped = [];
    counts.forEach(function (c) {
      var have = total(c);
      if (have == null) { skipped.push(c); return; }
      if (c.min != null && have < c.min) order.push({ name: c.name, unit: c.unit, have: have, min: c.min, short: c.min - have });
      else ok.push({ name: c.name, unit: c.unit, have: have, min: c.min });
    });
    return { order: order, ok: ok, skipped: skipped };
  }

  function orderText(s, when) {
    var lines = ["Materials to order (" + when + ")"];
    s.order.forEach(function (o) { lines.push("- " + o.name + ": need " + o.short + (o.unit ? " " + o.unit : "") + " (have " + o.have + ", minimum " + o.min + ")"); });
    if (!s.order.length) lines.push("Nothing below minimum.");
    return lines.join("\n");
  }

  function sorted(list, archived) {
    return list.filter(function (m) { return archived ? !!m.archivedAt : !m.archivedAt; }).sort(function (a, b) { return (a.order - b.order) || a.name.localeCompare(b.name); });
  }

  var MAT = { PLACES: PLACES, STARTER: STARTER, placeLabel: placeLabel, total: total, suggest: suggest, orderText: orderText, clean: clean, create: create, edit: edit, setArchived: setArchived, norm: normFull, sorted: sorted };
  root.WSHMaterials = MAT;
  if (typeof module !== "undefined" && module.exports) module.exports = MAT;
})(typeof self !== "undefined" ? self : this);

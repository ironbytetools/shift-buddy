(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);
  var MAT = root.WSHMaterials || (typeof require !== "undefined" ? require("./materials.js") : null);
  var SCHEMA = 7;
  var FORMAT = "warehouse-shift-hub-backup";
  var PROTO_FORMAT = "flaker-tracker-export";
  var PROTO_LIVE = "flaker-tracker-v1";
  var PROTO_SHIFTS = "flaker-tracker-shifts-v1";

  function isObj(x) { return x && typeof x === "object" && !Array.isArray(x); }
  function num(x, d) { var n = Number(x); return isFinite(n) ? n : d; }
  function numOrNull(x) { return x == null || x === "" || !isFinite(Number(x)) ? null : Number(x); }

  function normSeg(s) {
    s = isObj(s) ? s : {};
    return { lot: String(s.lot == null ? "" : s.lot), from: s.from == null ? null : num(s.from, null), n: Math.max(0, num(s.n, 0)) };
  }

  function normTimes(a) { return Array.isArray(a) ? a.map(numOrNull).filter(Boolean) : []; }

  function normTrailer(t) {
    t = isObj(t) ? t : {};
    var segs = Array.isArray(t.segs) ? t.segs.map(normSeg) : [];
    var total = t.total != null ? num(t.total, 0) : segs.reduce(function (a, s) { return a + s.n; }, 0);
    var o = { trailer: num(t.trailer, 0), segs: segs, total: total, start: numOrNull(t.start), end: numOrNull(t.end), dur: numOrNull(t.dur), note: t.note ? String(t.note) : "" };
    if (Array.isArray(t.edits) && t.edits.length) o.edits = JSON.parse(JSON.stringify(t.edits));
    if (t.removedAt != null) o.removedAt = num(t.removedAt, null);
    if (num(t.carried, 0) > 0) o.carried = num(t.carried, 0);
    if (M.normDoor(t.door)) o.door = M.normDoor(t.door);
    if (normTimes(t.times).length) o.times = normTimes(t.times);
    if (num(t.ot, 0) > 0) o.ot = num(t.ot, 0);
    if (t.idle === true) o.idle = true;
    return o;
  }

  function checksFromIndex(o, defs) {
    var out = {};
    if (!isObj(o)) return out;
    defs.forEach(function (d, i) {
      if (o[i] === true || o[String(i)] === true) out[d[0]] = true;
      if (o[d[0]] === true) out[d[0]] = true;
    });
    return out;
  }

  function normChecks(c) {
    c = isObj(c) ? c : {};
    return { pre: checksFromIndex(c.pre, M.PRE), post: checksFromIndex(c.post, M.POST) };
  }

  function normLots(lots) {
    return Array.isArray(lots) ? lots.map(function (l) { return String(l); }) : [];
  }

  function normLotUsed(o) {
    var out = {};
    if (isObj(o)) Object.keys(o).forEach(function (k) { out[k] = Math.max(0, num(o[k], 0)); });
    return out;
  }

  function fromPrototypeLive(p) {
    if (!isObj(p)) return null;
    var L = M.fresh();
    L.tsz = Math.max(1, num(p.tsz, 20));
    L.lsz = Math.max(1, num(p.lsz, 32));
    L.trailer = Math.max(1, num(p.trailer, 1));
    L.lotLabel = p.lotLabel !== undefined ? String(p.lotLabel) : String(p.lot || 1);
    L.used = Math.max(0, num(p.used, 0));
    L.cnt = Math.max(0, num(p.cnt, 0));
    L.segs = Array.isArray(p.segs) ? p.segs.map(normSeg) : [];
    L.tStart = numOrNull(p.tStart);
    L.shiftStart = numOrNull(p.shiftStart);
    L.needLot = !!p.needLot;
    L.lots = normLots(p.lots);
    L.lotUsed = normLotUsed(p.lotUsed);
    L.lotUsed[L.lotLabel] = L.used;
    L.log = (Array.isArray(p.log) ? p.log : []).map(normTrailer).reverse();
    L.checks = { pre: checksFromIndex(p.pre, M.PRE), post: checksFromIndex(p.post, M.POST) };
    return L;
  }

  function fromPrototypeShift(sh) {
    if (!isObj(sh) || !Array.isArray(sh.trailers)) return null;
    var endedAt = num(sh.endedAt, Date.now());
    var open = isObj(sh.open) ? { trailer: num(sh.open.trailer, 0), cnt: num(sh.open.cnt, 0), segs: Array.isArray(sh.open.segs) ? sh.open.segs.map(normSeg) : [], start: numOrNull(sh.open.start) } : null;
    var trailers = sh.trailers.map(normTrailer).reverse();
    var tot = trailers.reduce(function (a, t) { return a + t.total; }, 0) + (open ? open.cnt : 0);
    return {
      id: String(sh.id || ("p" + endedAt.toString(36))),
      startedAt: num(sh.startedAt, endedAt),
      endedAt: endedAt,
      tsz: Math.max(1, num(sh.tsz, 20)),
      lsz: Math.max(1, num(sh.lsz, 32)),
      trailers: trailers,
      open: open,
      lots: normLots(sh.lots),
      lotUsed: normLotUsed(sh.lotUsed),
      checks: { pre: checksFromIndex(sh.pre, M.PRE), post: checksFromIndex(sh.post, M.POST) },
      pallets: sh.pallets != null ? num(sh.pallets, tot) : tot,
      avgMs: numOrNull(sh.avgMs),
      status: "saved",
      archivedAt: null,
      source: "prototype",
      updatedAt: endedAt
    };
  }

  function normLive(L) {
    if (!isObj(L)) return null;
    var o = M.fresh();
    Object.keys(o).forEach(function (k) { if (L[k] !== undefined) o[k] = L[k]; });
    o.segs = (o.segs || []).map(normSeg);
    o.log = (o.log || []).map(normTrailer);
    o.removed = (Array.isArray(o.removed) ? o.removed : []).map(normTrailer);
    o.lots = normLots(o.lots);
    o.lotUsed = normLotUsed(o.lotUsed);
    o.checks = normChecks(o.checks);
    o.lotLabel = String(o.lotLabel);
    o.nextTrailer = o.nextTrailer ? (Math.max(1, Math.floor(Number(o.nextTrailer))) || null) : null;
    o.door = M.normDoor(o.door);
    o.nextDoor = M.normDoor(o.nextDoor);
    if (normTimes(L.times).length) o.times = normTimes(L.times);
    if (L.noAuto === true) o.noAuto = true;
    if (numOrNull(L.shiftEnd)) o.shiftEnd = numOrNull(L.shiftEnd);
    if (Array.isArray(L.timeEdits) && L.timeEdits.length) o.timeEdits = L.timeEdits.filter(isObj).map(function (e) { return { at: num(e.at, 0), start: numOrNull(e.start), end: numOrNull(e.end) }; });
    return o;
  }

  function normShift(sh) {
    if (!isObj(sh) || !sh.id || !Array.isArray(sh.trailers)) return null;
    var o = JSON.parse(JSON.stringify(sh));
    o.id = String(o.id);
    o.trailers = o.trailers.map(normTrailer);
    o.removed = (Array.isArray(o.removed) ? o.removed : []).map(normTrailer);
    o.revs = Array.isArray(o.revs) ? o.revs.map(function (x) { return num(x, 0); }) : [];
    if (o.open) o.open.segs = (o.open.segs || []).map(normSeg);
    o.lots = normLots(o.lots);
    o.lotUsed = normLotUsed(o.lotUsed);
    o.checks = normChecks(o.checks);
    o.status = o.status || "saved";
    o.archivedAt = o.archivedAt == null ? null : num(o.archivedAt, null);
    o.updatedAt = num(o.updatedAt, o.endedAt);
    return o;
  }

  function parseMaybe(x) {
    if (typeof x === "string") { try { return JSON.parse(x); } catch (e) { return null; } }
    return x;
  }

  var MIGRATIONS = {
    1: function (b) {
      if (isObj(b.live)) b.live.removed = Array.isArray(b.live.removed) ? b.live.removed : [];
      (Array.isArray(b.shifts) ? b.shifts : []).forEach(function (sh) {
        if (!isObj(sh)) return;
        sh.removed = Array.isArray(sh.removed) ? sh.removed : [];
        sh.revs = Array.isArray(sh.revs) ? sh.revs : [];
      });
      b.schemaVersion = 2;
      return b;
    },
    2: function (b) {
      b.materials = Array.isArray(b.materials) ? b.materials : [];
      b.schemaVersion = 3;
      return b;
    },
    3: function (b) {
      b.inventories = Array.isArray(b.inventories) ? b.inventories : [];
      b.schemaVersion = 4;
      return b;
    },
    4: function (b) {
      b.logs = Array.isArray(b.logs) ? b.logs : [];
      b.schemaVersion = 5;
      return b;
    },
    5: function (b) {
      if (isObj(b.live)) { b.live.door = M.normDoor(b.live.door); b.live.nextDoor = M.normDoor(b.live.nextDoor); }
      b.schemaVersion = 6;
      return b;
    },
    6: function (b) {
      b.schemaVersion = 7;
      return b;
    }
  };

  function normInventory(r) {
    if (!isObj(r) || !r.id || !Array.isArray(r.counts)) return null;
    var nn = function (x) { return x == null || x === "" || !isFinite(Number(x)) ? null : Number(x); };
    var o = {
      id: String(r.id), at: num(r.at, 0), kind: r.kind === "start" ? "start" : "check",
      counts: r.counts.filter(isObj).map(function (c) { return { materialId: String(c.materialId || ""), name: String(c.name || ""), unit: String(c.unit || ""), min: nn(c.min), place: String(c.place || "warehouse"), warehouse: nn(c.warehouse), machine: nn(c.machine) }; }),
      updatedAt: num(r.updatedAt, num(r.at, 0))
    };
    if (r.conflictOf) o.conflictOf = String(r.conflictOf);
    if (r.importedAt) o.importedAt = num(r.importedAt, 0);
    return o;
  }

  var LOG_KINDS = ["down", "equip", "reject", "sched"];
  function normLog(r) {
    if (!isObj(r) || !r.id || LOG_KINDS.indexOf(r.kind) < 0) return null;
    var str = function (x) { return x == null ? "" : String(x); };
    var o = { id: String(r.id), kind: r.kind, at: num(r.at, 0), note: str(r.note), updatedAt: num(r.updatedAt, num(r.at, 0)), revs: Array.isArray(r.revs) ? r.revs.map(String) : [] };
    if (r.kind === "down") { o.reason = str(r.reason) || "Other"; o.start = num(r.start, o.at); o.end = r.end == null ? null : num(r.end, null); }
    if (r.kind === "equip") { o.unit = str(r.unit); o.items = (Array.isArray(r.items) ? r.items : []).filter(isObj).map(function (i) { return { id: str(i.id), label: str(i.label), ok: i.ok === true ? true : i.ok === false ? false : null }; }); }
    if (r.kind === "reject") { o.lot = str(r.lot); o.sticker = str(r.sticker); o.reason = str(r.reason) || "Other"; o.held = str(r.held); o.status = r.status === "resolved" ? "resolved" : "open"; o.resolvedAt = r.resolvedAt == null ? null : num(r.resolvedAt, null); }
    if (r.kind === "sched") { if (!/^\d{4}-\d{2}-\d{2}$/.test(str(r.date))) return null; o.date = str(r.date); o.type = ["day", "night", "otday", "otnight", "off", "rot"].indexOf(r.type) >= 0 ? r.type : "off"; o.start = str(r.start); o.end = str(r.end); }
    if (r.conflictOf) o.conflictOf = String(r.conflictOf);
    if (r.importedAt) o.importedAt = num(r.importedAt, 0);
    return o;
  }

  function olderCopy(r, e) {
    var a = r.revs || [], b = e.revs || [];
    if (a.length >= b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  function readIncoming(obj) {
    if (Array.isArray(obj)) {
      var sh = obj.map(fromPrototypeShift).filter(Boolean);
      if (!sh.length && obj.length) throw new Error("This file has a list, but none of it looks like saved shifts.");
      return { kind: "prototype", live: null, shifts: sh, notes: [], materials: [], inventories: [], schemaVersion: 0 };
    }
    if (!isObj(obj)) throw new Error("This file is not a backup Shift Buddy can read.");
    if (obj.format === FORMAT) {
      var v = num(obj.schemaVersion, 0);
      if (v > SCHEMA) throw new Error("This backup is from a newer version of the app (schema " + v + "). Update the app first, then import again.");
      var b = JSON.parse(JSON.stringify(obj));
      while (v < SCHEMA) { if (!MIGRATIONS[v]) throw new Error("No upgrade path from schema " + v + "."); b = MIGRATIONS[v](b); v++; }
      return {
        kind: "hub",
        live: normLive(b.live),
        shifts: (Array.isArray(b.shifts) ? b.shifts : []).map(normShift).filter(Boolean),
        notes: Array.isArray(b.notes) ? b.notes.filter(function (n) { return isObj(n) && n.id; }) : [],
        materials: (Array.isArray(b.materials) ? b.materials : []).map(MAT.norm).filter(Boolean),
        inventories: (Array.isArray(b.inventories) ? b.inventories : []).map(normInventory).filter(Boolean),
        logs: (Array.isArray(b.logs) ? b.logs : []).map(normLog).filter(Boolean),
        meta: isObj(b.meta) ? b.meta : {},
        schemaVersion: SCHEMA
      };
    }
    var live = null, shifts = null;
    if (obj.format === PROTO_FORMAT) { live = parseMaybe(obj.live); shifts = parseMaybe(obj.shifts); }
    else if (obj[PROTO_LIVE] !== undefined || obj[PROTO_SHIFTS] !== undefined) { live = parseMaybe(obj[PROTO_LIVE]); shifts = parseMaybe(obj[PROTO_SHIFTS]); }
    else if (obj.lotLabel !== undefined || (obj.segs && obj.log)) { live = obj; }
    else throw new Error("This file is not a backup Shift Buddy can read.");
    return {
      kind: "prototype",
      live: fromPrototypeLive(live),
      shifts: (Array.isArray(shifts) ? shifts : []).map(fromPrototypeShift).filter(Boolean),
      notes: [],
      materials: [],
      inventories: [],
      logs: [],
      schemaVersion: 0
    };
  }

  function canon(x) {
    if (Array.isArray(x)) return "[" + x.map(canon).join(",") + "]";
    if (isObj(x)) return "{" + Object.keys(x).sort().map(function (k) { return JSON.stringify(k) + ":" + canon(x[k]); }).join(",") + "}";
    return JSON.stringify(x === undefined ? null : x);
  }

  function hash(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  function contentKey(r, ignore) {
    var c = JSON.parse(JSON.stringify(r));
    delete c.updatedAt; delete c.source; delete c.conflictOf; delete c.importedAt; delete c.archivedAt;
    delete c.revs;
    if (Array.isArray(c.removed) && !c.removed.length) delete c.removed;
    (ignore || []).forEach(function (k) { delete c[k]; });
    c.id = String(r.conflictOf || r.id);
    return hash(canon(c));
  }

  function planMerge(existing, incoming, now, ignore) {
    var ck = function (r) { return contentKey(r, ignore); };
    var byId = {};
    existing.forEach(function (r) { byId[r.id] = r; });
    var keys = {};
    existing.forEach(function (r) { keys[(r.conflictOf || r.id) + "|" + ck(r)] = 1; });
    var add = [], same = 0, conflicts = 0, older = 0;
    incoming.forEach(function (r) {
      var k = (r.conflictOf || r.id) + "|" + ck(r);
      if (keys[k]) { same++; return; }
      if (!byId[r.id]) { var a = Object.assign({}, r, { importedAt: now }); add.push(a); byId[a.id] = a; keys[k] = 1; return; }
      if (!r.conflictOf && olderCopy(r, byId[r.id])) { older++; same++; return; }
      var base = r.conflictOf || r.id;
      var c = Object.assign({}, r, { id: base + "-c" + ck(r), conflictOf: base, importedAt: now });
      if (byId[c.id]) { same++; return; }
      add.push(c); byId[c.id] = c; keys[k] = 1; conflicts++;
    });
    return { add: add, same: same, conflicts: conflicts, older: older };
  }

  function tombstones(local, incomingMeta) {
    var out = (local || []).slice();
    var inc = incomingMeta && Array.isArray(incomingMeta.deletedShifts) ? incomingMeta.deletedShifts : [];
    inc.forEach(function (id) { if (typeof id === "string" && out.indexOf(id) < 0) out.push(id); });
    return out;
  }

  function dropDeleted(list, ids) {
    var kept = [], dropped = 0;
    list.forEach(function (r) { if (ids.indexOf(r.id) >= 0 || (r.conflictOf && ids.indexOf(r.conflictOf) >= 0)) dropped++; else kept.push(r); });
    return { kept: kept, dropped: dropped };
  }

  function liveRecord(L, now, source) {
    var last = [L.tStart, L.shiftStart].concat(L.log.map(function (t) { return t.end; })).filter(function (x) { return x; });
    var at = last.length ? Math.max.apply(null, last) : now;
    var r = M.toRecord(L, at, "imported-live");
    var idc = JSON.parse(JSON.stringify(L));
    ["door", "nextDoor"].forEach(function (k) { if (!idc[k]) delete idc[k]; });
    r.id = "live-" + hash(canon(idc));
    r.updatedAt = now;
    r.source = source;
    return r;
  }

  function buildBackup(meta, live, shifts, notes, now, appVersion, materials, inventories, logs) {
    return {
      format: FORMAT,
      schemaVersion: SCHEMA,
      appVersion: appVersion,
      exportedAt: new Date(now).toISOString(),
      meta: meta,
      live: live,
      shifts: shifts,
      notes: notes,
      materials: materials || [],
      inventories: inventories || [],
      logs: logs || []
    };
  }

  var X = {
    SCHEMA: SCHEMA, FORMAT: FORMAT, PROTO_FORMAT: PROTO_FORMAT, PROTO_LIVE: PROTO_LIVE, PROTO_SHIFTS: PROTO_SHIFTS,
    MIGRATIONS: MIGRATIONS, fromPrototypeLive: fromPrototypeLive, fromPrototypeShift: fromPrototypeShift,
    normLive: normLive, normShift: normShift, normInventory: normInventory, normLog: normLog, readIncoming: readIncoming, planMerge: planMerge, tombstones: tombstones, dropDeleted: dropDeleted,
    liveRecord: liveRecord, buildBackup: buildBackup, canon: canon, hash: hash, contentKey: contentKey
  };
  root.WSHMigrate = X;
  if (typeof module !== "undefined" && module.exports) module.exports = X;
})(typeof self !== "undefined" ? self : this);

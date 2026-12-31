(function (root) {
  var NAME = "warehouse-shift-hub";
  var IDB_VERSION = 4;
  var STORES = ["meta", "live", "shifts", "notes", "snapshots", "materials", "inventories", "logs"];

  function req(r) {
    return new Promise(function (res, rej) { r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; });
  }

  function done(tx) {
    return new Promise(function (res, rej) {
      tx.oncomplete = function () { res(); };
      tx.onerror = function () { rej(tx.error); };
      tx.onabort = function () { rej(tx.error || new Error("Transaction aborted")); };
    });
  }

  function upgrade(db, oldVersion) {
    if (oldVersion < 1) {
      db.createObjectStore("meta", { keyPath: "key" });
      db.createObjectStore("live", { keyPath: "key" });
      var s = db.createObjectStore("shifts", { keyPath: "id" });
      s.createIndex("endedAt", "endedAt");
      db.createObjectStore("notes", { keyPath: "id" });
      db.createObjectStore("snapshots", { keyPath: "id" });
    }
    if (oldVersion < 2) db.createObjectStore("materials", { keyPath: "id" });
    if (oldVersion < 3) db.createObjectStore("inventories", { keyPath: "id" });
    if (oldVersion < 4) db.createObjectStore("logs", { keyPath: "id" });
  }

  function DB(idb) { this.idb = idb; }

  DB.open = function (factory, name) {
    factory = factory || root.indexedDB;
    return new Promise(function (res, rej) {
      var r = factory.open(name || NAME, IDB_VERSION);
      r.onupgradeneeded = function (e) { upgrade(r.result, e.oldVersion); };
      r.onsuccess = function () {
        var idb = r.result;
        idb.onversionchange = function () { idb.close(); };
        res(new DB(idb));
      };
      r.onerror = function () { rej(r.error); };
      r.onblocked = function () { rej(new Error("Database upgrade is blocked by another open copy of the app. Close other copies and reopen.")); };
    });
  };

  DB.prototype.get = function (store, key) {
    return req(this.idb.transaction(store).objectStore(store).get(key));
  };

  DB.prototype.all = function (store) {
    return req(this.idb.transaction(store).objectStore(store).getAll());
  };

  DB.prototype.put = function (store, value) {
    var tx = this.idb.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    return done(tx);
  };

  DB.prototype.getMeta = function (key, dflt) {
    return this.get("meta", key).then(function (r) { return r ? r.value : dflt; });
  };

  DB.prototype.setMeta = function (key, value) {
    return this.put("meta", { key: key, value: value });
  };

  DB.prototype.getLive = function () {
    return this.get("live", "live").then(function (r) { return r ? r.state : null; });
  };

  DB.prototype.getLiveRow = function () {
    return this.get("live", "live");
  };

  DB.prototype.saveLive = function (state, now) {
    return this.put("live", { key: "live", state: state, updatedAt: now });
  };

  DB.prototype.closeShift = function (record, nextLive, now, metaRow) {
    var tx = this.idb.transaction(["shifts", "live", "meta"], "readwrite");
    if (record) tx.objectStore("shifts").add(record);
    if (metaRow) tx.objectStore("meta").put(metaRow);
    tx.objectStore("live").put({ key: "live", state: nextLive, updatedAt: now });
    return done(tx);
  };

  DB.prototype.reopenShift = function (id, live, now) {
    var tx = this.idb.transaction(["shifts", "live", "meta"], "readwrite"), st = tx.objectStore("shifts");
    if (id) {
      var g = st.get(id);
      g.onsuccess = function () { if (g.result) st.put(Object.assign({}, g.result, { status: "reopened", archivedAt: now, updatedAt: now, revs: (g.result.revs || []).concat([now]) })); };
    }
    tx.objectStore("live").put({ key: "live", state: live, updatedAt: now });
    tx.objectStore("meta").put({ key: "autoClosed", value: null });
    return done(tx);
  };

  DB.prototype.deleteShift = function (id, tombstones) {
    var tx = this.idb.transaction(["shifts", "meta"], "readwrite");
    tx.objectStore("shifts").delete(id);
    tx.objectStore("meta").put({ key: "deletedShifts", value: tombstones });
    return done(tx);
  };

  DB.prototype.updateShift = function (id, patch) { return this.updateRecord("shifts", id, patch); };

  DB.prototype.addNote = function (note) {
    var tx = this.idb.transaction("notes", "readwrite");
    tx.objectStore("notes").add(note);
    return done(tx);
  };

  DB.prototype.updateRecord = function (store, id, patch) {
    var tx = this.idb.transaction(store, "readwrite");
    var st = tx.objectStore(store);
    var g = st.get(id);
    g.onsuccess = function () {
      if (!g.result) { tx.abort(); return; }
      st.put(Object.assign({}, g.result, patch));
    };
    return done(tx);
  };

  DB.prototype.applyImport = function (plan, adoptLive, now, snapshot) {
    var stores = ["shifts", "notes", "snapshots", "materials", "inventories", "logs"];
    if (adoptLive) stores.push("live");
    var tx = this.idb.transaction(stores, "readwrite");
    if (snapshot) tx.objectStore("snapshots").put(snapshot);
    plan.shifts.forEach(function (r) { tx.objectStore("shifts").add(r); });
    plan.notes.forEach(function (n) { tx.objectStore("notes").add(n); });
    (plan.materials || []).forEach(function (m) { tx.objectStore("materials").add(m); });
    (plan.inventories || []).forEach(function (r) { tx.objectStore("inventories").add(r); });
    (plan.logs || []).forEach(function (r) { tx.objectStore("logs").add(r); });
    if (adoptLive) tx.objectStore("live").put({ key: "live", state: adoptLive, updatedAt: now });
    return done(tx);
  };

  DB.prototype.exportAll = function () {
    var self = this;
    return Promise.all([self.all("meta"), self.getLive(), self.all("shifts"), self.all("notes"), self.all("materials"), self.all("inventories"), self.all("logs")]).then(function (r) {
      var meta = {};
      r[0].forEach(function (m) { meta[m.key] = m.value; });
      return { meta: meta, live: r[1], shifts: r[2], notes: r[3], materials: r[4], inventories: r[5], logs: r[6] };
    });
  };

  DB.NAME = NAME;
  DB.IDB_VERSION = IDB_VERSION;
  DB.STORES = STORES;
  root.WSHDB = DB;
  if (typeof module !== "undefined" && module.exports) module.exports = DB;
})(typeof self !== "undefined" ? self : this);

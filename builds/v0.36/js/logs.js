(function (root) {
  var M = root.WSHModel || (typeof require !== "undefined" ? require("./model.js") : null);

  var DOWN_REASONS = ["Break", "No forklift", "Waiting on product", "Machine down", "Waiting on trailer", "Other"];
  var REJECT_REASONS = ["Out of spec", "Damaged", "Wrong label", "Contaminated", "Other"];
  var EQUIP_ITEMS = [
    ["horn", "Horn"], ["lights", "Lights and alarm"], ["brakes", "Brakes and parking brake"], ["steer", "Steering"],
    ["forks", "Forks, chains and mast"], ["tires", "Tires"], ["leaks", "No hydraulic or fluid leaks"], ["belt", "Seatbelt"],
    ["power", "Battery or fuel level"], ["guard", "Overhead guard and backrest"]
  ];

  function touch(r, now) { r.revs = (r.revs || []).concat([now]); r.updatedAt = now; return r; }

  function startDown(reason, now) {
    return { id: M.newId("d", now), kind: "down", at: now, reason: DOWN_REASONS.indexOf(reason) >= 0 ? reason : "Other", start: now, end: null, note: "", updatedAt: now, revs: [] };
  }

  function endDown(r, now) { var o = JSON.parse(JSON.stringify(r)); o.end = Math.max(o.start, now); return touch(o, now); }

  function openDown(logs) { return logs.filter(function (r) { return r.kind === "down" && r.end == null; }).sort(function (a, b) { return b.start - a.start; })[0] || null; }

  function downIn(logs, from, to) {
    var by = {}, total = 0, list = [];
    logs.forEach(function (r) {
      if (r.kind !== "down") return;
      var s = Math.max(r.start, from), e = Math.min(r.end == null ? to : r.end, to);
      if (e <= s) return;
      by[r.reason] = (by[r.reason] || 0) + (e - s); total += e - s; list.push(r);
    });
    return { total: total, byReason: Object.keys(by).map(function (k) { return { reason: k, ms: by[k] }; }).sort(function (a, b) { return b.ms - a.ms; }), list: list.sort(function (a, b) { return b.start - a.start; }) };
  }

  function equipCheck(unit, answers, note, now) {
    var items = EQUIP_ITEMS.map(function (d) { var v = answers[d[0]]; return { id: d[0], label: d[1], ok: v === true ? true : v === false ? false : null }; });
    return { id: M.newId("e", now), kind: "equip", at: now, unit: String(unit || "").trim(), items: items, note: String(note || "").trim(), updatedAt: now, revs: [] };
  }

  function equipResult(r) {
    var bad = r.items.filter(function (i) { return i.ok === false; }), skipped = r.items.filter(function (i) { return i.ok == null; });
    return { pass: !bad.length && !skipped.length, problems: bad, skipped: skipped };
  }

  function reject(v, now) {
    return { id: M.newId("r", now), kind: "reject", at: now, lot: String(v.lot || "").trim(), sticker: String(v.sticker || "").trim(), reason: REJECT_REASONS.indexOf(v.reason) >= 0 ? v.reason : "Other", held: String(v.held || "").trim(), note: String(v.note || "").trim(), status: "open", resolvedAt: null, updatedAt: now, revs: [] };
  }

  function setResolved(r, on, now) { var o = JSON.parse(JSON.stringify(r)); o.status = on ? "resolved" : "open"; o.resolvedAt = on ? now : null; return touch(o, now); }

  var LG = { DOWN_REASONS: DOWN_REASONS, REJECT_REASONS: REJECT_REASONS, EQUIP_ITEMS: EQUIP_ITEMS, startDown: startDown, endDown: endDown, openDown: openDown, downIn: downIn, equipCheck: equipCheck, equipResult: equipResult, reject: reject, setResolved: setResolved };
  root.WSHLogs = LG;
  if (typeof module !== "undefined" && module.exports) module.exports = LG;
})(typeof self !== "undefined" ? self : this);

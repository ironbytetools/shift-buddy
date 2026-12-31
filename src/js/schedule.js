(function (root) {
  var MAX_WEEKS = 8;
  var DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  var TYPES = { day: "Day", night: "Night", otday: "OT day", otnight: "OT night", off: "Off" };
  var DEF = { dayStart: "06:00", nightStart: "18:00", hours: 12 };

  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function key(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function keyOf(ms) { return key(new Date(ms)); }
  function parse(k) { var p = String(k).split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); }
  function valid(k) { return /^\d{4}-\d{2}-\d{2}$/.test(String(k)) && !isNaN(parse(k).getTime()); }
  function add(k, n) { var d = parse(k); d.setDate(d.getDate() + n); return key(d); }
  function diff(a, b) { var x = parse(a), y = parse(b); return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000); }
  function mod(n, m) { return ((n % m) + m) % m; }
  function mins(t) { var m = String(t || "").match(/^(\d{1,2}):(\d{2})$/); return m ? Math.min(23, +m[1]) * 60 + Math.min(59, +m[2]) : null; }
  function hhmm(m) { m = mod(m, 1440); return pad(Math.floor(m / 60)) + ":" + pad(m % 60); }

  function validPattern(p) { return typeof p === "string" && /^[DNO]+$/.test(p) && /[DN]/.test(p) && p.length % 7 === 0 && p.length <= MAX_WEEKS * 7; }

  function partial(cfg) {
    if (!cfg || !valid(cfg.anchor)) return null;
    var a = Math.floor(Number(cfg.anchorDay));
    return { anchor: cfg.anchor, anchorDay: a >= 0 && a < MAX_WEEKS * 7 ? a : 0, dayStart: mins(cfg.dayStart) != null ? cfg.dayStart : DEF.dayStart, nightStart: mins(cfg.nightStart) != null ? cfg.nightStart : DEF.nightStart, hours: Number(cfg.hours) > 0 && Number(cfg.hours) <= 24 ? Number(cfg.hours) : DEF.hours };
  }

  function norm(cfg) {
    var c = partial(cfg);
    if (!c || !validPattern(cfg.pattern)) return null;
    c.pattern = cfg.pattern;
    if (c.anchorDay >= c.pattern.length) c.anchorDay = 0;
    return c;
  }

  function adopt(mine, theirs) {
    if (!theirs || norm(mine)) return null;
    var full = norm(theirs), p = partial(mine);
    if (full) return full;
    if (p) return validPattern(theirs.pattern) ? norm(Object.assign(p, { pattern: theirs.pattern })) : null;
    return partial(theirs);
  }

  function draft(cfg, k, times) {
    var c = norm(cfg), t = c || times || DEF, from = weekStart(k), days = [], n = c ? c.pattern.length : 28;
    for (var i = 0; i < MAX_WEEKS * 7; i++) days.push(c && i < n ? c.pattern[rotIndex(c, add(from, i))] : "O");
    return { from: from, len: n, days: days, dayStart: t.dayStart, nightStart: t.nightStart, hours: t.hours || DEF.hours };
  }

  function draftPattern(d) { return d.days.slice(0, d.len).join(""); }

  function commit(cfg, d) {
    var c = norm(cfg), p = draftPattern(d), v = { pattern: p, anchor: d.from, anchorDay: 0, dayStart: d.dayStart, nightStart: d.nightStart, hours: d.hours };
    if (!validPattern(p)) return null;
    if (c && c.pattern.length === d.len) {
      var back = mod(-rotIndex(c, d.from), d.len);
      v.pattern = p.slice(back) + p.slice(0, back);
      v.anchor = c.anchor;
      v.anchorDay = c.anchorDay;
    }
    return norm(v);
  }

  function after(d, count) {
    var out = [], p = draftPattern(d);
    if (!validPattern(p)) return out;
    for (var i = 0; out.length < count; i++) if (p[i % d.len] !== "O") out.push({ date: add(d.from, d.len + i), type: letterType(p[i % d.len]) });
    return out;
  }

  function rotIndex(cfg, k) { return mod(cfg.anchorDay + diff(cfg.anchor, k), cfg.pattern.length); }
  function dayName(i) { return "Week " + (Math.floor(i / 7) + 1) + " " + DOW[i % 7]; }
  function letterType(c) { return c === "D" ? "day" : c === "N" ? "night" : "off"; }
  function rotLabel(i, pattern) { var t = letterType(pattern[i]); return dayName(i) + " · " + TYPES[t]; }

  function base(cfg, k) {
    var t = letterType(cfg.pattern[rotIndex(cfg, k)]), st = t === "night" ? cfg.nightStart : cfg.dayStart;
    return { date: k, type: t, start: t === "off" ? "" : st, end: t === "off" ? "" : hhmm(mins(st) + cfg.hours * 60), note: "", src: "rot", rot: rotIndex(cfg, k) };
  }

  function overrides(logs) {
    var by = {};
    (logs || []).forEach(function (r) {
      if (r.kind !== "sched" || !valid(r.date)) return;
      var c = by[r.date];
      if (!c || (r.updatedAt || r.at || 0) >= (c.updatedAt || c.at || 0)) by[r.date] = r;
    });
    return by;
  }

  function plan(cfg, ovr, k) {
    var o = ovr && ovr[k];
    if (o && o.type !== "rot" && TYPES[o.type]) {
      var b = cfg ? base(cfg, k) : null;
      return { date: k, type: o.type, start: o.type === "off" ? "" : o.start, end: o.type === "off" ? "" : o.end, note: o.note || "", src: "edit", rot: b ? b.rot : null };
    }
    return cfg ? base(cfg, k) : { date: k, type: "off", start: "", end: "", note: "", src: "none", rot: null };
  }

  function isOT(t) { return t === "otday" || t === "otnight"; }
  function span(p) {
    if (p.type === "off" || mins(p.start) == null || mins(p.end) == null) return null;
    var s = parse(p.date).getTime() + mins(p.start) * 60000, len = mod(mins(p.end) - mins(p.start), 1440) || 1440;
    return { start: s, end: s + len * 60000, hours: len / 60 };
  }

  function editRec(date, v, now, M) {
    var t = TYPES[v.type] || v.type === "rot" ? v.type : "off";
    return { id: "sc-" + date, kind: "sched", at: now, date: date, type: t, start: t === "off" || t === "rot" ? "" : String(v.start || ""), end: t === "off" || t === "rot" ? "" : String(v.end || ""), note: String(v.note || "").trim(), updatedAt: now, revs: (v.revs || []).concat([now]) };
  }

  function workedOn(shifts, k) {
    var ms = 0;
    (shifts || []).forEach(function (s) { var st = s.startedAt, en = s.endedAt; if (!st || !en || en <= st) return; if (keyOf(st) === k) ms += en - st; });
    return ms / 3600000;
  }

  function summary(cfg, ovr, shifts, from, days) {
    var rows = [], tot = { sched: 0, schedOT: 0, worked: 0, workedOT: 0 };
    for (var i = 0; i < days; i++) {
      var k = add(from, i), p = plan(cfg, ovr, k), sp = span(p), sh = sp ? sp.hours : 0, w = workedOn(shifts, k);
      var ot = isOT(p.type) || p.type === "off";
      var r = { date: k, plan: p, sched: sh, worked: w, ot: ot && w > 0 || isOT(p.type) };
      rows.push(r);
      if (isOT(p.type)) tot.schedOT += sh; else tot.sched += sh;
      if (ot) tot.workedOT += w; else tot.worked += w;
    }
    return { rows: rows, total: tot };
  }

  function weekStart(k) { return add(k, -mod(parse(k).getDay() - 1, 7)); }
  function periodStart(cfg, k) { return add(k, -rotIndex(cfg, k)); }

  function next(cfg, ovr, now) {
    var today = keyOf(now);
    for (var i = -1; i < 70; i++) {
      var p = plan(cfg, ovr, add(today, i)), sp = span(p);
      if (sp && sp.end > now) return { plan: p, start: sp.start, end: sp.end, hours: sp.hours, now: sp.start <= now };
    }
    return null;
  }

  function windowAt(cfg, ovr, t, lead) {
    lead = lead || 0;
    var k = keyOf(t), best = null;
    for (var i = -1; i <= 1; i++) {
      var p = plan(cfg, ovr, add(k, i)), sp = span(p);
      if (sp && t >= sp.start - lead && t < sp.end && (!best || sp.start > best.start)) best = { date: p.date, type: p.type, start: sp.start, end: sp.end, hours: sp.hours, key: p.date + "@" + p.start };
    }
    return best;
  }

  var AUTO = { lead: 3600000, stop: 3600000, snooze: 1800000, warn: 1800000, stale: 86400000 };

  function stale(end, last, now) { return now - Math.max(end, last || 0) > AUTO.stale; }

  function auto(o) {
    var cfg = o.cfg;
    if (o.running && o.shiftEnd) return o.now >= o.shiftEnd && o.now >= (o.snooze || 0) ? { act: "end", win: { start: o.shiftStart, end: o.shiftEnd, type: null } } : null;
    if (!cfg || o.off) return null;
    var lead = o.lead != null ? o.lead : AUTO.lead, stop = o.stop != null ? o.stop : AUTO.stop, w;
    if (o.running) {
      w = o.shiftStart ? windowAt(cfg, o.ovr, o.shiftStart, lead) : null;
      return w && o.now >= w.end && o.now >= (o.snooze || 0) ? { act: "end", win: w } : null;
    }
    w = windowAt(cfg, o.ovr, o.now, lead);
    if (!w || o.now >= w.end - stop) return null;
    if ((o.shifts || []).some(function (s) { return !s.archivedAt && s.startedAt >= w.start - lead && s.startedAt < w.end; })) return null;
    return { act: "start", win: w, seen: o.seen === w.key };
  }

  function alertTime(hm, before) { var m = mins(hm); return m == null ? null : hhmm(m - (before || 0)); }

  var S = { draft: draft, draftPattern: draftPattern, commit: commit, after: after, AUTO: AUTO, windowAt: windowAt, stale: stale, auto: auto, alertTime: alertTime, MAX_WEEKS: MAX_WEEKS, validPattern: validPattern, partial: partial, adopt: adopt, letterType: letterType, TYPES: TYPES, DEF: DEF, key: key, keyOf: keyOf, parse: parse, valid: valid, add: add, diff: diff, mins: mins, hhmm: hhmm, norm: norm, rotIndex: rotIndex, dayName: dayName, rotLabel: rotLabel, base: base, overrides: overrides, plan: plan, isOT: isOT, span: span, editRec: editRec, workedOn: workedOn, summary: summary, weekStart: weekStart, periodStart: periodStart, next: next };
  root.WSHSchedule = S;
  if (typeof module !== "undefined" && module.exports) module.exports = S;
})(typeof self !== "undefined" ? self : this);

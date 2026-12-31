(function () {
  var M = window.WSHModel, MAT = window.WSHMaterials, PJ = window.WSHProjections, PC = window.WSHPace, LG = window.WSHLogs, X = window.WSHMigrate, DB = window.WSHDB, TR = window.WSHTrends, N = window.WSHNotes, LM = window.WSHLoadMap, FL = window.WSHFlow;
  var ICONS = "vendor/gridiron-1.0.1/icons.svg#";
  var BACKUP_DAYS = 7;
  var db = null, L = M.fresh(), undo = [], shifts = [], meta = {};
  var tool = "counter", cpane = "count", logMode = "this", openShift = null, showArch = false, showRm = false, td = null, openTr = null;
  var trRange = "30", charts = {};
  var materials = [], matEdit = null, showMatArch = false, homePage = "main", pjOpen = null, inventories = [], logs = [], flow = null, lastInv = null;
  var notes = [], noteMode = "list", draft = null, draftTimer = null, ntShowArch = false, ntOpen = null;
  var writeQ = Promise.resolve(), saveFailed = false, swState = "none", waitingSW = null, swReg = null, waitingVer = "";

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function icon(name, size) { return '<svg class="icon icon-' + (size || "md") + '" aria-hidden="true"><use href="' + (name.indexOf("p-") === 0 ? "icons/phosphor-proposal.svg#" : ICONS) + name + '"/></svg>'; }
  function now() { return Date.now(); }
  function buzz(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} }
  function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function dayLabel(ms) { return new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }); }

  function toast(msg, kind) {
    kind = kind || "info";
    var ic = { success: "i-check-circle", warning: "i-warning", danger: "i-x-circle", info: "i-info" }[kind];
    var el = document.createElement("div");
    el.className = "toast t-" + kind;
    el.setAttribute("role", "status");
    el.innerHTML = icon(ic) + '<div class="t-body"><div class="t-title">' + esc(msg) + "</div></div>";
    var r = $("toasts");
    while (r.firstChild) r.removeChild(r.firstChild);
    r.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2800);
  }

  function enqueue(fn) {
    writeQ = writeQ.then(fn).then(function () {
      if (saveFailed) { saveFailed = false; renderBanners(); renderStrip(); }
    }, function (e) {
      saveFailed = true; renderBanners(); renderStrip(); console.error(e);
    });
    return writeQ;
  }

  var MIRROR = "shift-hub-live-mirror";

  function mirror(state, t) {
    try { localStorage.setItem(MIRROR, JSON.stringify({ t: t, state: state })); } catch (e) {}
  }

  function readMirror() {
    try { var m = JSON.parse(localStorage.getItem(MIRROR)); return m && m.state ? m : null; } catch (e) { return null; }
  }

  function save() {
    var copy = JSON.parse(JSON.stringify(L)), t = now();
    mirror(copy, t);
    if (window.WSHPhoneLink) window.WSHPhoneLink.changed();
    return enqueue(function () { return db.saveLive(copy, t); });
  }

  function push() { undo.push(M.snapshot(L)); if (undo.length > 150) undo.shift(); }

  function sortedShifts(arch) {
    return shifts.filter(function (s) { return arch ? !!s.archivedAt : !s.archivedAt; }).sort(function (a, b) { return b.endedAt - a.endedAt; });
  }

  function segText(segs) {
    return segs.map(function (s) { var r = M.rng(s); return "Lot " + esc(s.lot) + ": " + (r ? r + " (" + s.n + ")" : s.n); }).join("  ·  ");
  }

  var LOT_COLORS = 8;
  function lotOrder(trs, lots) {
    var o = [];
    function a(l) { if (o.indexOf(l) < 0) o.push(l); }
    (trs || []).forEach(function (t) { (t && t.segs || []).forEach(function (x) { a(x.lot); }); });
    (lots || []).forEach(a);
    return o;
  }

  function liveOrder(extra) { return lotOrder(L.log.concat([{ segs: L.segs }], extra || []), L.lots); }

  function lotColors(segs, order) {
    var map = {}, used = [];
    segs.forEach(function (x) {
      if (map[x.lot] != null) return;
      var i = (order || []).indexOf(x.lot);
      if (i < 0) { i = 0; for (var k = 0; k < String(x.lot).length; k++) i = (i * 31 + String(x.lot).charCodeAt(k)) >>> 0; }
      var c = i % LOT_COLORS, n = 0;
      while (used.indexOf(c) >= 0 && n < LOT_COLORS) { c = (c + 1) % LOT_COLORS; n++; }
      map[x.lot] = c; used.push(c);
    });
    return map;
  }

  function miniMap(segs, tsz, lots, live, upright) {
    var cmap = lotColors(segs, lots);
    function lotClass(l) { return "m-lc-" + cmap[l]; }
    var rows = M.trailerMap(segs, tsz), front = '<span>' + icon(upright ? "i-caret-up" : "i-caret-left", "sm") + "Front</span>", back = "<span>Back" + icon(upright ? "i-caret-down" : "i-caret-right", "sm") + "</span>", h = (upright ? '<div class="m-mini-ends m-mini-end">' + front + "</div>" : "") + '<div class="m-mini' + (upright ? " m-mini-v" : "") + '" role="img" aria-label="' + esc(segs.map(function (x) { var r = M.rng(x); return lotText(x.lot) + (r ? " " + r : "") + ", " + x.n + " pallets"; }).join("; ")) + ', loaded front to back">';
    var nextSet = false;
    rows.forEach(function (r) { r.forEach(function (c) { if (c) { h += '<i class="' + lotClass(c.lot) + '">' + (c.num != null ? c.num : "") + "</i>"; return; } var nx = live && !nextSet; if (nx) nextSet = true; h += '<i class="empty' + (nx ? " next" : "") + '"></i>'; }); });
    h += upright ? '</div><div class="m-mini-ends m-mini-end">' + back + "</div>" : '</div><div class="m-mini-ends">' + front + back + "</div>";
    h += '<div class="m-legend">' + segs.map(function (x, i) { var r = M.rng(x); return '<span class="' + lotClass(x.lot) + '">' + esc(lotText(x.lot)) + " · " + (r || x.n) + "</span>"; }).join("") + "</div>";
    return h;
  }

  var TR_HEAD = '<div class="m-table-head m-trow-cols" aria-hidden="true"><span>Trailer</span><span>Lots</span><span class="r">Pallets</span><span class="r">Time</span><span></span></div>';

  function lotCells(segs) {
    return segs.map(function (x) { var r = M.rng(x); return "<span>" + esc(x.lot) + (r ? ' <span class="m-mono">' + r + "</span>" : "") + "</span>"; }).join("");
  }

  function tapRow(t, ref, kind, tsz, editable, withClock, lots) {
    var ed = (t.edits || []).some(function (e) { return e.kind === "edit"; }), open = openTr === ref, bd = "";
    if (kind === "loading") bd += '<span class="badge accent">' + icon("i-clock", "sm") + "Current</span>";
    if (kind === "unfinished") bd += '<span class="badge warning">' + icon("i-warning", "sm") + "Unfinished</span>";
    if (ed) bd += '<span class="badge info">' + icon("i-info", "sm") + "Edited</span>";
    if (t.carried) bd += '<span class="badge">' + t.carried + " carried in</span>";
    if (t.door) bd += '<span class="badge">Door ' + esc(t.door) + "</span>";
    if (t.note) bd += '<span class="badge">' + esc(t.note) + "</span>";
    var total = t.total != null ? t.total : M.sumSegs(t.segs);
    var time = kind === "done" ? M.fmt(t.dur) + (withClock && t.end ? "<small>" + clock(t.end) + "</small>" : "") : "–";
    var h = '<div class="m-tr' + (open ? " open" : "") + '"><button class="m-trow m-trow-cols m-li-tap" data-tv="' + esc(ref) + '" aria-expanded="' + open + '" aria-label="Trailer ' + t.trailer + ", " + total + ' pallets"><span class="m-c-tr">' + t.trailer + '</span><span class="m-c-lots">' + lotCells(t.segs) + (bd ? '<span class="m-badges">' + bd + "</span>" : "") + '</span><span class="m-c-num">' + total + '</span><span class="m-c-time">' + time + '</span><span class="m-li-go">' + icon(open ? "i-caret-up" : "i-caret-down") + "</span></button>";
    if (open) {
      h += '<div class="m-tr-dt">' + miniMap(t.segs, tsz, lots);
      if (editable) h += '<div class="m-btnrow"><button class="btn m-action" data-tx-edit="' + esc(ref) + '">Edit</button><button class="btn m-action" data-tx-rm="' + esc(ref) + '">' + icon("i-folder") + "Remove</button></div>";
      h += "</div>";
    }
    return h + "</div>";
  }

  function removedRows(list, src) {
    return list.map(function (t, i) {
      return '<div class="m-li m-li-rm m-pad"><div class="m-li-main"><b>Trailer ' + t.trailer + '</b> <span class="badge">' + icon("i-folder", "sm") + 'Removed</span><div class="m-muted">' + t.total + " pallets · " + (t.removedAt ? dayLabel(t.removedAt) + " " + clock(t.removedAt) : "") + '</div></div><button class="btn" data-trs="' + esc(src + "|" + i) + '">' + icon("i-arrow-u-up-left") + "Restore</button></div>";
    }).join("");
  }

  function trailerRow(t, extra) {
    return '<div class="m-li"><div class="m-li-main"><b>Trailer ' + t.trailer + '</b><div class="m-muted">' + segText(t.segs) + '</div></div><div class="m-li-side"><b>' + M.fmt(t.dur) + '</b><div class="m-muted">' + t.total + " pallets" + (t.note ? " · " + esc(t.note) : "") + "</div>" + (extra || "") + "</div></div>";
  }

  function statusBadge(sh) {
    if (sh.status === "reopened") return '<span class="badge">' + icon("i-arrow-u-up-left", "sm") + "Reopened after auto-close</span>";
    if (sh.status === "discarded") return '<span class="badge warning">' + icon("i-folder", "sm") + "Discarded</span>";
    if (sh.status === "imported-live") return '<span class="badge info">' + icon("i-upload-simple", "sm") + "Imported unfinished shift</span>";
    if (sh.conflictOf) return '<span class="badge info">' + icon("i-copy", "sm") + "Imported copy</span>";
    if (sh.source === "prototype") return '<span class="badge">' + icon("i-upload-simple", "sm") + "From prototype</span>";
    return "";
  }

  function endBadge(sh) {
    var k = { schedule: ["success", "i-check-circle", "Ended on schedule"], late: ["warning", "i-clock", "Ended late"], corrected: ["info", "i-clock", "Times corrected"] }[sh.ended], h = "";
    if (sh.autoClosed) h += '<span class="badge info">' + icon("i-clock", "sm") + "Auto-closed</span>";
    else if (k) h += '<span class="badge ' + k[0] + '">' + icon(k[1], "sm") + k[2] + "</span>";
    if (sh.ot) h += '<span class="badge warning">' + icon("i-warning", "sm") + sh.ot + " overtime</span>";
    return h;
  }

  function shiftCard(sh) {
    var open = openShift === sh.id;
    var h = '<div class="card m-shift"><button class="m-shift-hd" data-sh="' + esc(sh.id) + '" aria-expanded="' + open + '"><div><div class="m-shift-d">' + dayLabel(sh.endedAt) + '</div><div class="m-muted">' + clock(sh.startedAt || sh.endedAt) + " – " + clock(sh.endedAt) + "  ·  " + sh.trailers.length + " trailers  ·  avg " + M.fmt(sh.avgMs) + '</div></div><div class="m-shift-big"><b>' + sh.pallets + "</b><span>pallets</span></div></button>";
    var b = statusBadge(sh) + endBadge(sh);
    if (b) h += '<div class="m-shift-badges m-badges">' + b + "</div>";
    if (open) {
      h += '<div class="m-shift-dt">';
      var lp0 = (sh.lots || []).filter(function (l) { return (sh.lotUsed || {})[l] > 0; }).map(function (l) { return esc(l) + " (" + sh.lotUsed[l] + ")"; });
      h += '<dl class="kv m-kvp"><dt>Time</dt><dd class="m-mono">' + clock(sh.startedAt || sh.endedAt) + " – " + clock(sh.endedAt) + "</dd>" + (M.workEnd(sh) < sh.endedAt ? "<dt>Hours count to</dt><dd class=\"m-mono\">" + dayClock(M.workEnd(sh)) + "</dd>" : "") + "<dt>Trailers</dt><dd class=\"m-mono\">" + sh.trailers.length + "</dd><dt>Pallets</dt><dd class=\"m-mono\">" + sh.pallets + "</dd><dt>Avg trailer</dt><dd class=\"m-mono\">" + M.fmt(sh.avgMs) + "</dd><dt>Shift checks</dt><dd>Pre-shift " + M.checkCount(sh.checks.pre, M.PRE) + "/" + M.PRE.length + "  ·  Post-shift " + M.checkCount(sh.checks.post, M.POST) + "/" + M.POST.length + "</dd>" + (lp0.length ? "<dt>Lots run</dt><dd>" + lp0.join(", ") + "</dd>" : "") + "</dl>";
      h += '<p class="field-help m-hint">Tap a trailer to see how it was loaded or to edit it.</p><div class="m-table">' + TR_HEAD;
      var shOrd = lotOrder(sh.trailers.concat(sh.open ? [sh.open] : []), sh.lots);
      if (sh.open) h += tapRow({ trailer: sh.open.trailer, segs: sh.open.segs, total: sh.open.cnt, carried: sh.open.carried, door: sh.open.door }, sh.id + "|open", "unfinished", sh.tsz, false, false, shOrd);
      for (var ti = sh.trailers.length - 1; ti >= 0; ti--) h += tapRow(sh.trailers[ti], sh.id + "|" + ti, "done", sh.tsz, true, false, shOrd);
      h += "</div>";
      if ((sh.removed || []).length) h += '<p class="field-help m-hint">Removed trailers (not counted)</p><div class="m-table">' + removedRows(sh.removed, sh.id) + "</div>";
      h += '<div class="m-btnrow"><button class="btn m-action" data-ex="' + esc(sh.id) + '">' + icon("i-download-simple") + "Export shift</button>";
      if (sh.archivedAt) h += (sh.status === "reopened" ? "" : '<button class="btn m-action" data-restore="' + esc(sh.id) + '">' + icon("i-arrow-u-up-left") + "Restore</button>") + '<button class="btn btn-danger m-action" data-del="' + esc(sh.id) + '">' + icon("i-trash") + "Delete</button>";
      else h += '<button class="btn m-action" data-arch="' + esc(sh.id) + '">' + icon("i-folder") + "Archive</button>";
      h += "</div></div>";
    }
    return h + "</div>";
  }

  function render() {
    var st = M.stats(L.log);
    $("cnt").textContent = L.cnt;
    $("tsz").textContent = L.tsz;
    $("trn").textContent = L.trailer;
    $("trsub").textContent = L.door ? "Door " + L.door + " · " + L.cnt + " of " + L.tsz : L.cnt + " of " + L.tsz + " loaded";
    $("trnext").textContent = L.nextTrailer ? "Next: " + L.nextTrailer + (L.nextDoor ? " · Door " + L.nextDoor : "") : "Tap to edit";
    var nx = M.peekNext(L, L.lotLabel);
    $("lotbtn").classList.toggle("need", L.needLot);
    $("add1").classList.toggle("warn", L.needLot);
    if (L.needLot) {
      $("lotn").textContent = "?";
      $("lotsub").innerHTML = icon("i-warning", "sm") + "Lot needed: " + esc(L.lotLabel) + " is full";
      $("lotsub2").textContent = "Tap to enter the next lot";
      $("addb").textContent = "LOT";
      $("addsub").textContent = "ENTER NEXT LOT";
    } else {
      $("lotn").textContent = L.lotLabel;
      $("lotsub").textContent = "Pallet #" + (L.used + 1) + " next  ·  " + (L.lsz - L.used) + " left";
      $("lotsub2").textContent = "Next: " + (nx || "not set");
      $("addb").textContent = "+1";
      $("addsub").textContent = "PALLET #" + (L.used + 1);
    }
    $("togo").textContent = (L.tsz - L.cnt) + " to go";
    $("cmap").innerHTML = L.segs.length ? miniMap(L.segs, L.tsz, liveOrder(), true) : miniMap([], L.tsz, liveOrder(), true).replace('<div class="m-legend"></div>', '<div class="m-legend"><span class="m-muted">Tap +1 to start trailer ' + L.trailer + "</span></div>");
    $("last").textContent = M.fmt(st.last);
    $("avg").textContent = M.fmt(st.avg);
    $("pph").textContent = st.pph && st.sd >= 60000 ? Math.round(st.pph) : "–";
    $("undo").disabled = !undo.length;
    $("close").disabled = L.cnt === 0;
    $("tp").textContent = M.shiftPallets(L);
    $("g-tr").textContent = L.log.length;
    $("g-pal").textContent = M.shiftPallets(L);
    $("g-avg").textContent = M.fmt(st.avg);
    var h = "";
    if (L.cnt > 0) h += tapRow({ trailer: L.trailer, segs: L.segs, total: L.cnt, carried: Math.min(L.carried || 0, L.cnt), door: L.door }, "live|open", "loading", L.tsz, false, false, liveOrder());
    for (var li = L.log.length - 1; li >= 0; li--) h += tapRow(L.log[li], "live|" + li, "done", L.tsz, true, true, liveOrder());
    h = h ? TR_HEAD + h : '<div class="m-empty">No trailers yet</div>';
    $("loglist").innerHTML = h;
    var rmn = (L.removed || []).length;
    $("rm-toggle").hidden = !rmn;
    $("rm-toggle").innerHTML = icon("i-folder") + (showRm ? "Hide removed trailers" : "Removed trailers (" + rmn + ")");
    $("rmlist").hidden = !showRm || !rmn;
    $("rmlist").innerHTML = showRm && rmn ? removedRows(L.removed, "live") : "";
    $("lm-this").hidden = logMode !== "this";
    $("lm-past").hidden = logMode !== "past";
    document.querySelectorAll("[data-lm]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.lm === logMode)); });
    var live = sortedShifts(false), arch = sortedShifts(true);
    $("exall").disabled = !live.length;
    var ph = "";
    if (!live.length) ph = '<div class="card m-empty">No saved shifts yet. Use End shift on Home to save one.</div>';
    live.forEach(function (sh) { ph += shiftCard(sh); });
    $("pastlist").innerHTML = ph;
    $("toggle-arch").hidden = !arch.length;
    $("toggle-arch").innerHTML = icon("i-folder") + (showArch ? "Hide archive" : "Show archive (" + arch.length + ")");
    $("archlist").hidden = !showArch || !arch.length;
    $("archlist").innerHTML = showArch ? arch.map(shiftCard).join("") : "";
    var lh = "";
    if (!L.lots.length) lh = '<div class="m-empty">No lot list yet. Type your lots above and save.</div>';
    L.lots.forEach(function (l, i) {
      var cur = l === L.lotLabel && !L.needLot, u = cur ? L.used : (L.lotUsed[l] || 0), cls = "m-lot", rs = "";
      if (cur) { cls += " now"; rs = '<span class="badge accent">' + icon("i-caret-right", "sm") + 'Current</span><span class="m-mono">#' + (L.used + 1) + " next</span>"; }
      else if (u >= L.lsz) { cls += " done"; rs = '<span class="badge success">' + icon("i-check", "sm") + "Done</span>"; }
      else if (u > 0) rs = '<span class="m-mono">' + u + "/" + L.lsz + "</span>";
      if (!cur && l === nx) { cls += " nx"; rs = '<span class="badge info">' + icon("i-caret-right", "sm") + "Next</span>" + (u > 0 ? '<span class="m-mono">' + u + "/" + L.lsz + "</span>" : ""); }
      var removable = !cur && u === 0 && l !== L.lotLabel;
      lh += '<div class="m-lot-row"><button class="' + cls + '" data-i="' + i + '"><span class="m-lot-ix">' + (i + 1) + '</span><span class="m-lot-lb">' + esc(l) + '</span><span class="m-lot-rs">' + rs + "</span></button>" + (removable ? '<button class="btn btn-icon m-lot-x" data-rm="' + i + '" aria-label="Remove lot ' + esc(l) + '">' + icon("i-x") + "</button>" : "") + "</div>";
    });
    $("lotlist").innerHTML = lh;
    if (document.activeElement !== $("lotta")) $("lotta").value = L.lots.join("\n");
    $("post-idle").hidden = shiftRunning();
    [["pre", M.PRE], ["post", M.POST]].forEach(function (p) {
      var k = p[0], defs = p[1], d = 0, html = "";
      defs.forEach(function (it) {
        var c = !!L.checks[k][it[0]];
        if (c) d++;
        html += '<label class="check m-check' + (c ? " done" : "") + '"><input type="checkbox" data-k="' + k + '" data-id="' + it[0] + '"' + (c ? " checked" : "") + "><span>" + esc(it[1]) + "</span></label>";
      });
      $("l-" + k).innerHTML = html;
      $("fl-" + k).innerHTML = html;
      $("p-" + k).textContent = d + "/" + defs.length;
    });
    if (!document.activeElement || !document.activeElement.closest || !document.activeElement.closest("#cp-setup")) {
      $("s-tsz").value = L.tsz; $("s-lsz").value = L.lsz; $("s-tr").value = L.trailer; $("s-lot").value = L.lotLabel; $("s-cnt").value = L.cnt; $("s-used").value = L.used; if (document.activeElement !== $("s-goal")) $("s-goal").value = shiftGoal(); if (document.activeElement !== $("s-hours")) $("s-hours").value = shiftHours();
    }
    renderMaterials();
    renderHome();
    renderStrip();
    renderSettings();
    renderBanners();
    renderChrome();
    if (tool === "trends") renderTrends();
    if (tool === "pace") renderPace();
    if (tool === "stock") renderStock();
    if (tool === "down") renderDown();
    if (tool === "equip") renderEquip();
    if (tool === "reject") renderReject();
    if (tool === "sched") renderSched();
    if (tool === "rec") renderRecords();
    renderLogTiles();
    if (tool === "notes" && noteMode === "list") renderNotes();
    tick();
  }


  function shortDay(ms) {
    var d = new Date(ms);
    return d.toLocaleDateString([], { weekday: "short" }) + " " + d.toLocaleDateString([], { month: "numeric", day: "numeric" });
  }

  function rowLabel(r, rows) {
    var s = shortDay(r.startedAt), same = rows.filter(function (x) { return shortDay(x.startedAt) === s; }).length > 1;
    return same ? s + " " + new Date(r.startedAt).toLocaleTimeString([], { hour: "numeric" }) : s;
  }

  function chart(key, spec) {
    var host = $("ch-" + key);
    if (!charts[key]) charts[key] = window.DSChart.create(host, spec);
    else charts[key].update(spec);
  }


  function noteSnap(cur) {
    var sn = N.snapshot(cur || L, shifts), st;
    if (sn.source === "shift") {
      var sv = sortedShifts(false)[0];
      st = sv ? TR.shiftStats(sv) : null;
      sn.pace = { pallets: sn.pallets, goal: shiftGoal(), pph: st && st.pph != null ? Math.round(st.pph) : null, avgMs: st ? st.avgFullMs : null };
    } else {
      var ms = M.stats(L.log);
      sn.pace = { pallets: sn.pallets, goal: shiftGoal(), pph: ms.pph && ms.sd >= 60000 ? Math.round(ms.pph) : null, avgMs: ms.avg };
    }
    var li = latestInv();
    if (li) sn.stock = { when: dayLabel(li.at) + " " + clock(li.at), low: MAT.suggest(li.counts).order.map(function (o) { return { name: o.name, short: o.short, unit: o.unit || "" }; }) };
    return sn;
  }

  function snapHtml(sn) {
    if (!sn) return "";
    var li = [];
    if (sn.trailer) li.push(icon("i-clock", "sm") + "<span>Trailer " + sn.trailer.trailer + " open: " + sn.trailer.cnt + " of " + sn.trailer.tsz + " loaded</span>");
    else li.push(icon("i-check", "sm") + "<span>No open trailer. Next is trailer " + sn.nextTrailer + "</span>");
    if (sn.needLot || !sn.lot) li.push(icon("i-warning", "sm") + "<span>Lot list ran out: next lot number needed</span>");
    else li.push(icon("i-caret-right", "sm") + "<span>Lot " + esc(sn.lot.lot) + ": pallet #" + sn.lot.next + " next</span>");
    var q = sn.queue.slice(sn.lot && sn.queue.length && sn.queue[0].lot === sn.lot.lot ? 1 : 0);
    if (q.length) li.push(icon("i-columns", "sm") + "<span>Lot queue: " + q.map(function (x) { return esc(x.lot) + (x.used ? " (" + x.used + " done)" : ""); }).join(", ") + "</span>");
    if (sn.unchecked.pre.length) li.push(icon("i-warning", "sm") + "<span>Pre-shift check not done: " + sn.unchecked.pre.map(esc).join(", ") + "</span>");
    if (sn.unchecked.post.length) li.push(icon("i-warning", "sm") + "<span>Post-shift check not done: " + sn.unchecked.post.map(esc).join(", ") + "</span>");
    if (!sn.unchecked.pre.length && !sn.unchecked.post.length) li.push(icon("i-check-circle", "sm") + "<span>All shift checks done</span>");
    li.push(icon("i-info", "sm") + "<span>" + sn.pallets + " pallets on " + sn.trailers + " finished trailer" + (sn.trailers === 1 ? "" : "s") + (sn.source === "shift" ? " (last saved shift)" : " (shift in progress)") + "</span>");
    if (sn.pace) li.push(icon("i-graph", "sm") + "<span>Pace: " + sn.pace.pallets + " of " + sn.pace.goal + " goal (" + Math.round(sn.pace.pallets / sn.pace.goal * 100) + "%)" + (sn.pace.pph != null ? ", " + sn.pace.pph + " pallets/hr" : "") + (sn.pace.avgMs ? ", " + M.fmt(sn.pace.avgMs) + " avg trailer" : "") + "</span>");
    if (sn.stock) li.push(sn.stock.low.length ? icon("i-warning", "sm") + "<span>Low stock (inventory count " + esc(sn.stock.when) + "): " + sn.stock.low.map(function (o) { return esc(o.name) + " need " + o.short + (o.unit ? " " + esc(o.unit) : ""); }).join(", ") + "</span>" : icon("i-check", "sm") + "<span>Stock: nothing below minimum (inventory count " + esc(sn.stock.when) + ")</span>");
    return '<ul class="m-snap">' + li.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul>";
  }

  function equipBadge(k) {
    var ic = { ok: "i-check-circle", issue: "i-warning", down: "i-x-circle" }[k] || "i-check-circle";
    return '<span class="m-eq ' + esc(k) + '">' + icon(ic, "sm") + esc(N.equipLabel(k)) + "</span>";
  }

  function noteCard(n, open, unread) {
    var h = '<div class="card m-note-card' + (unread ? " unread" : "") + '">';
    h += '<button data-nt="' + esc(n.id) + '" aria-expanded="' + open + '" class="m-shift-hd m-note-hd"><div><div class="m-shift-d">' + (unread ? icon("i-info", "sm") + " " : "") + "Handoff · " + esc(dayLabel(n.createdAt) + ", " + clock(n.createdAt)) + '</div><div class="m-muted">' + (n.issues ? esc(n.issues.split("\n")[0]) : "No issues noted") + "</div></div>" + equipBadge(n.equip) + "</button>";
    if (open) {
      if (n.equipText) h += '<div class="m-note-sec"><h3>Equipment</h3><p class="m-note-body">' + esc(n.equipText) + "</p></div>";
      if (n.issues) h += '<div class="m-note-sec"><h3>Issues</h3><p class="m-note-body">' + esc(n.issues) + "</p></div>";
      if (n.left) h += '<div class="m-note-sec"><h3>What\'s left</h3><p class="m-note-body">' + esc(n.left) + "</p></div>";
      h += '<div class="m-note-sec"><h3>Status at handoff</h3>' + snapHtml(n.snapshot) + "</div>";
      h += '<div class="m-btnrow">';
      if (unread) h += '<button class="btn btn-primary m-action" data-nt-read="' + esc(n.id) + '">' + icon("i-check") + "Mark as read</button>";
      if (n.archivedAt) h += '<button class="btn m-action" data-nt-restore="' + esc(n.id) + '">' + icon("i-arrow-u-up-left") + "Restore</button>";
      else h += '<button class="btn m-action" data-nt-arch="' + esc(n.id) + '">' + icon("i-folder") + "Archive</button>";
      h += "</div>";
    }
    return h + "</div>";
  }

  function renderNotes() {
    $("nt-list").hidden = noteMode !== "list";
    $("nt-compose").hidden = noteMode !== "compose";
    if (noteMode === "compose") { $("nt-snap").innerHTML = snapHtml(noteSnap()); return; }
    var un = N.latestUnread(notes);
    $("nt-unread").innerHTML = un ? noteCard(un, true, true) : "";
    var rest = notes.filter(function (n) { return !n.archivedAt && (!un || n.id !== un.id); }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    $("nt-hist").innerHTML = rest.length ? rest.map(function (n) { return noteCard(n, ntOpen === n.id, false); }).join("") : (un ? "" : '<div class="card m-empty">No handoff notes yet.' + (draft && !N.isBlank(draft) ? " A draft is waiting." : "") + "</div>");
    var ar = notes.filter(function (n) { return n.archivedAt; }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    $("nt-toggle-arch").hidden = !ar.length;
    $("nt-toggle-arch").innerHTML = icon("i-folder") + (ntShowArch ? "Hide archive" : "Show archive (" + ar.length + ")");
    $("nt-arch").hidden = !ntShowArch || !ar.length;
    $("nt-arch").innerHTML = ntShowArch ? ar.map(function (n) { return noteCard(n, ntOpen === n.id, false); }).join("") : "";
    $("nt-new").innerHTML = icon(draft && !N.isBlank(draft) ? "i-file" : "i-plus") + (draft && !N.isBlank(draft) ? "Continue draft note" : "New handoff note");
  }

  function openCompose() {
    draft = draft || N.blankDraft();
    noteMode = "compose";
    document.querySelectorAll('#nt-compose input[name=equip]').forEach(function (r) { r.checked = r.value === (draft.equip || "ok"); });
    $("nt-equip").value = draft.equipText || "";
    $("nt-issues").value = draft.issues || "";
    $("nt-left").value = draft.left || "";
    $("nt-draft-state").textContent = N.isBlank(draft) ? "Drafts save as you type." : "Draft restored. It saves as you type.";
    var fin = top().r === "e-note";
    $("nt-step").innerHTML = fin ? stepText() : "";
    $("nt-save").hidden = fin;
    $("nt-none").hidden = !fin;
    showEquipText();
    renderNotes();
    $("tool-notes").scrollTop = 0;
  }

  function showEquipText() {
    var eq = document.querySelector('#nt-compose input[name=equip]:checked');
    $("nt-equip-w").hidden = (!eq || eq.value === "ok") && !$("nt-equip").value.trim();
  }

  function readDraft() {
    var eq = document.querySelector('#nt-compose input[name=equip]:checked');
    return { equip: eq ? eq.value : "ok", equipText: $("nt-equip").value, issues: $("nt-issues").value, left: $("nt-left").value };
  }

  function saveDraftSoon() {
    draft = readDraft();
    try { localStorage.setItem("shift-buddy-note-draft", JSON.stringify(draft)); } catch (e) {}
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      var d = draft;
      enqueue(function () { return db.setMeta("noteDraft", d); }).then(function () { if (noteMode === "compose") $("nt-draft-state").textContent = "Draft saved on this phone."; });
    }, 400);
  }

  function updateNote(id, patch, msg) {
    return enqueue(function () { return db.updateRecord("notes", id, patch); }).then(function () {
      if (saveFailed) return;
      notes.forEach(function (n) { if (n.id === id) Object.assign(n, patch); });
      renderNotes(); if (msg) toast(msg, "success");
    });
  }

  function renderTrends() {
    var t = TR.summary(shifts, trRange, now());
    document.querySelectorAll("[data-tr]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.tr === trRange)); });
    $("tr-empty").hidden = t.count > 0;
    $("tr-body").hidden = t.count === 0;
    if (!t.count) return;
    $("tr-shifts").textContent = t.count;
    $("tr-pallets").textContent = t.pallets;
    $("tr-avg").textContent = M.fmt(t.avgFullMs);
    $("tr-pph").textContent = t.pph != null ? Math.round(t.pph) : "–";
    var last = t.rows.slice(-10), goal = shiftGoal(), hit = t.rows.filter(function (r) { return r.pallets >= goal; }).length;
    $("tr-goal").innerHTML = '<h2 class="form-title">Pallets per shift vs goal</h2><p class="m-gp">' + (hit ? '<span class="badge success">' + icon("i-check-circle", "sm") : '<span class="badge">' + icon("i-info", "sm")) + hit + " of " + t.count + " shifts hit " + goal + "</span></p>" +
      hbars(last.map(function (r) { return { label: rowLabel(r, last), value: r.pallets, cls: r.pallets >= goal ? "met" : "", text: r.pallets + (r.pallets >= goal ? " <small>" + icon("i-check", "sm") + "</small>" : "") }; }), Math.max.apply(null, last.map(function (r) { return r.pallets; })), { value: goal, label: "Goal " + goal + " pallets" + (last.length < t.rows.length ? " · latest 10 of " + t.rows.length : "") });
    var rangeTxt = trRange === "all" ? "all saved shifts" : "last " + trRange + " days";
    chart("pph", { type: "hbar", title: "Pallets per hour by shift", desc: (last.length < t.rows.length ? "Latest 10 of " + t.rows.length + " shifts" : rangeTxt), xName: "Shift", x: last.map(function (r) { return rowLabel(r, last); }), series: [{ id: "pph", name: "Pallets per hour", values: last.map(function (r) { return r.pph == null ? null : Math.round(r.pph); }) }], format: function (v) { return v == null ? "no data" : Math.round(v) + " /hr"; } });
    chart("time", { type: "hbar", title: "Average full-trailer time by shift", desc: "Minutes per full trailer; early closes left out", xName: "Shift", x: last.map(function (r) { return rowLabel(r, last); }), series: [{ id: "min", name: "Minutes per trailer", values: last.map(function (r) { return r.avgFullMs == null ? null : Math.round(r.avgFullMs / 6000) / 10; }) }], format: function (v) { return v == null ? "no data" : v.toFixed(1); } });
    chart("dow", { type: "bar", title: "Pallets per hour by day of week", desc: "Average of shifts that started that day, " + rangeTxt, xName: "Day", x: t.weekday.map(function (d) { return d.day; }), series: [{ id: "dow", name: "Pallets per hour", values: t.weekday.map(function (d) { return d.pph == null ? null : Math.round(d.pph); }) }], format: function (v) { return v == null ? "no data" : Math.round(v) + " /hr"; } });
    var sp = t.spread;
    $("ch-spread").hidden = !sp.n;
    if (sp.n) chart("spread", { type: "bar", title: "Trailer time spread", desc: sp.n + " full trailers · median " + sp.median.toFixed(1) + " min · middle 80% " + sp.p10.toFixed(1) + "–" + sp.p90.toFixed(1) + " min", xName: "Minutes", x: sp.bins.map(function (b) { return b.from + "–" + b.to; }), series: [{ id: "n", name: "Trailers", values: sp.bins.map(function (b) { return b.n; }) }], format: function (v) { return v == null ? "no data" : v + " trailers"; } });
    var rk = t.rank, rh = "";
    function rrow(r, kind) {
      return '<div class="m-rank"><span class="m-rank-tag ' + kind + '">' + icon(kind === "best" ? "i-arrow-up" : "i-arrow-down", "sm") + (kind === "best" ? "Best" : "Worst") + '</span><div class="m-rank-main"><div>' + esc(dayLabel(r.startedAt) + ", " + clock(r.startedAt)) + '</div><div class="m-muted">' + r.pallets + " pallets · " + r.trailers + ' trailers</div></div><div class="m-rank-val">' + Math.round(r.pph) + "/hr</div></div>";
    }
    rk.best.forEach(function (r) { rh += rrow(r, "best"); });
    rk.worst.forEach(function (r) { rh += rrow(r, "worst"); });
    $("tr-rank").innerHTML = rh || '<p class="m-muted">Needs shifts with timed trailers.</p>';
    var ck = t.checklist, pct = function (x) { return x == null ? "–" : Math.round(x * 100) + "%"; };
    var chh = '<dl class="kv m-kvp"><dt>Pre-shift items done</dt><dd>' + pct(ck.prePct) + "</dd><dt>Post-shift items done</dt><dd>" + pct(ck.postPct) + "</dd></dl>";
    if (ck.mostMissed.length) chh += '<p class="m-muted">Most missed</p><dl class="kv m-kvp">' + ck.mostMissed.map(function (m) { return "<dt>" + icon("i-warning", "sm") + " " + m.list + ": " + esc(m.label) + "</dt><dd>" + m.missed + " of " + ck.shifts + "</dd>"; }).join("") + "</dl>";
    else chh += '<p class="m-status ok">' + icon("i-check-circle", "sm") + "Every item done on every shift</p>";
    $("tr-checks").innerHTML = chh;
    $("tr-lots").innerHTML = '<dl class="kv m-kvp"><dt>Lots run</dt><dd>' + t.lots.lotRuns + "</dd><dt>Different lot numbers</dt><dd>" + t.lots.distinct + "</dd><dt>Lots per shift</dt><dd>" + (t.lots.lotRuns / t.count).toFixed(1) + "</dd></dl>";
  }

  function tick() {
    $("el").textContent = L.tStart ? M.fmt(now() - L.tStart) : "0:00";
    var od = LG.openDown(logs);
    if (od && tool === "down" && $("dn-el")) $("dn-el").textContent = M.fmt(now() - od.start);
    if (++autoTicks % 30 === 0) { renderPaceChip(); if (tool === "home" && homePage === "main") renderHome(); autoCheck("tick"); }
  }

  function daysSince(ms) { return ms ? (now() - ms) / 86400000 : Infinity; }

  function remindOn() { return meta.backupReminders !== false; }

  function backupDue() {
    var live = sortedShifts(false);
    if (!live.length) return false;
    if (!meta.lastBackupAt) return true;
    return daysSince(meta.lastBackupAt) >= BACKUP_DAYS || live.some(function (s) { return (s.importedAt || s.endedAt) > meta.lastBackupAt && daysSince(meta.lastBackupAt) >= 1; });
  }

  function renderBanners() {
    var h = "", quiet = tool === "counter" && cpane === "count";
    if (saveFailed) h += banner("danger", "i-x-circle", "Last change was not saved", "The phone refused the write. Keep the app open and back up now from Settings.", "");
    if (swState === "waiting" && (tool === "settings" || (tool === "home" && homePage === "main"))) h += banner("info", "i-arrows-clockwise", "Update ready" + (waitingVer ? ": v" + waitingVer : ""), "Your data stays on this phone. The update applies when you tap Update.", '<button class="btn btn-primary" id="apply-update">Update</button>');
    var hm = tool === "home" && homePage === "main", sa = hm && shiftRunning() ? stopAt() : null, ac = hm && !shiftRunning() ? meta.autoClosed : null;
    if (sa && sa > now() && sa - now() <= SC.AUTO.warn) h += banner("warning", "i-clock", "Shift ends at " + clock(sa), fmtMin(sa - now()) + " left.", '<button class="btn btn-primary" id="end-soon">End shift</button>');
    if (ac) h += banner("info", "i-clock", "Shift closed at " + dayClock(ac.end), "It was open more than 24 hours past its end. " + (ac.id ? ac.pallets + " pallet" + (ac.pallets === 1 ? "" : "s") + " saved to the log." : "Nothing was counted."), '<button class="btn" id="ac-undo">Undo</button><button class="btn btn-primary" id="ac-ok">OK</button>');
    var as = autoState();
    if (as && as.act === "start" && ((tool === "home" && homePage === "main") || tool === "notes")) h += banner("info", "i-calendar-blank", SC.TYPES[as.win.type] + " shift " + clock(as.win.start) + " – " + clock(as.win.end), as.win.start > now() ? "Starts in " + fmtMin(as.win.start - now()) + "." : "Started at " + clock(as.win.start) + ". No shift running.", '<button class="btn btn-primary" id="auto-go">Start shift setup</button>');
    if (tool === "home" && homePage === "main" && !schedCfg() && SC.partial(meta.schedule)) h += banner("warning", "i-calendar-blank", "Enter your rotation", "It now lives only on this phone. Auto start and end are off until you add it.", '<button class="btn btn-primary" id="rot-go">Set up</button>');
    if (remindOn() && backupDue() && tool !== "settings" && !quiet && !inFlow()) h += banner("warning", "i-warning", "Back up your shifts", meta.lastBackupAt ? "Last backup " + Math.floor(daysSince(meta.lastBackupAt)) + " days ago." : "No backup yet. One file keeps everything.", '<button class="btn" id="go-backup">Back up</button>');
    $("banners").innerHTML = h;
    $("strip").hidden = quiet && !saveFailed;
  }

  function banner(kind, ic, title, msg, act) {
    return '<div class="banner ' + kind + '" role="status">' + icon(ic) + '<div class="b-body"><div class="b-title">' + esc(title) + '</div><div class="b-msg">' + esc(msg) + "</div></div>" + (act ? '<div class="b-act">' + act + "</div>" : "") + "</div>";
  }

  function renderSettings() {
    $("set-upd").hidden = swState !== "waiting";
    $("set-upd").textContent = waitingVer ? "Update to v" + waitingVer : "Update";
    $("bk-remind").setAttribute("aria-checked", String(remindOn()));
    $("bk-remind-s").textContent = remindOn() ? "On" : "Off";
    $("upd-txt").textContent = waitingVer ? "Update to v" + waitingVer : "Update";
    $("about-ver").textContent = "v" + window.APP_VERSION + " (" + window.BUILD_DATE + ")";
    $("about-schema").textContent = "v" + (meta.schemaVersion || X.SCHEMA);
    $("about-sw").innerHTML = swState === "active" || swState === "waiting" ? icon("i-check-circle", "sm") + "Installed for offline use" : swState === "unsupported" ? icon("i-x-circle", "sm") + "Not supported in this browser" : icon("i-clock", "sm") + "Not installed yet";
    var all = sortedShifts(false).length, ar = sortedShifts(true).length;
    $("about-shifts").textContent = all + (ar ? " (+" + ar + " archived)" : "");
    $("backup-status").innerHTML = meta.lastBackupAt ? icon("i-check-circle", "sm") + "Last backup " + new Date(meta.lastBackupAt).toLocaleString() : icon("i-warning", "sm") + "No backup made on this phone yet";
  }

  function setTool(t) {
    tool = t;
    ["home", "tools", "counter", "pace", "stock", "down", "equip", "reject", "sched", "rec", "trends", "notes", "settings", "link"].forEach(function (k) { $("tool-" + k).hidden = k !== t; });
    if (t !== "link" && window.WSHPhoneLink) window.WSHPhoneLink.leave();
    if (t === "settings") { refreshStorage(); chartEdit = false; renderSetChart(); }
    render();
    renderChrome();
    if (t === "notes") renderNotes();
  }

  function setPane(p) {
    cpane = p;
    ["count", "check", "lots", "log", "setup"].forEach(function (k) { $("cp-" + k).hidden = k !== p; });
    renderBanners();
    renderChrome();
  }

  var PANE_TITLE = { count: "Count", check: "Checks", lots: "Lots", log: "Log", setup: "Settings" };
  var HOME_TITLE = { main: "Shift Buddy", inv: "Inventory count", invdone: "Order suggestions", loaded: "Start shift", proj: "Projections", pre: "Start shift", slots: "Start shift", review: "End shift", post: "End shift", tdone: "Trailer done" };
  var TABS = ["home", "count", "lots", "log", "tools"];
  var HOME_PAGES = { home: "main", inv: "inv", invdone: "invdone", proj: "proj", "s-pre": "pre", "s-inv": "inv", "s-tr": "loaded", "s-lots": "slots", "e-rev": "review", "e-post": "post", "t-done": "tdone" };
  var SC_PAGES = { rota: "My rotation", schours: "Hours", scauto: "Auto start and alerts" };
  var FLOW_NAME = { start: "Start shift", end: "End shift" };
  var FLOW_NEXT = { "s-pre": "Next: Inventory", "s-inv": "Next: Trailer", "s-tr": "Next: Lots", "s-lots": "Start counting", "e-rev": "Next: Post-shift check", "e-post": "Next: Note", "e-note": "Save and end shift" };
  var FLOW_ICON = { "s-lots": "i-play", "t-done": "i-play" };
  var FLOW_KEY = "shift-buddy-flow";
  var trail = [{ r: "count", y: 0 }], histAt = 0, histBusy = 0;

  function top() { return trail[trail.length - 1]; }
  function scroller() { var v = $("tool-" + tool); return v.classList.contains("m-scroll") ? v : $("cp-" + cpane); }
  function routeName(r) {
    if (r === "home") return "Home";
    if (SC_PAGES[r]) return SC_PAGES[r];
    if (r === "compose") return "Handoff note";
    if (r === "e-note") return "End shift";
    if (HOME_PAGES[r]) return HOME_TITLE[HOME_PAGES[r]];
    if (PANE_TITLE[r]) return PANE_TITLE[r];
    return $("tool-" + r).dataset.title;
  }

  function show(r) {
    if (noteMode === "compose" && r !== "compose" && r !== "e-note") { saveDraftSoon(); noteMode = "list"; }
    scPage = SC_PAGES[r] ? r : "main";
    if (HOME_PAGES[r]) { homePage = HOME_PAGES[r]; setTool("home"); }
    else if (PANE_TITLE[r]) { setPane(r); setTool("counter"); }
    else if (SC_PAGES[r]) setTool("sched");
    else if (r === "compose" || r === "e-note") { setTool("notes"); openCompose(); }
    else setTool(r);
    if (inFlow()) openStep(r);
  }

  function go(r, swap) {
    var at = -1;
    top().y = scroller().scrollTop;
    trail.forEach(function (t, i) { if (t.r === r && at < 0) at = i; });
    if (TABS.indexOf(r) >= 0) {
      if (inFlow()) leaveFlow();
      trail = [{ r: r, y: 0 }];
    }
    else if (at >= 0) trail.length = at + 1;
    else {
      if (swap) trail.pop();
      trail.push({ r: r, y: 0 });
    }
    if (!trail.length) trail = [{ r: r, y: 0 }];
    show(r);
    scroller().scrollTop = 0;
    syncHistory();
  }

  function backTo(depth) {
    var was = inFlow();
    trail.length = Math.max(1, depth + 1);
    if (was && !inFlow()) leaveFlow();
    show(top().r);
    scroller().scrollTop = top().y;
    syncHistory();
  }
  function back() { if (trail.length > 1) backTo(trail.length - 2); }

  function syncHistory() {
    if (histBusy) return;
    var want = trail.length - 1;
    while (histAt < want) { histAt++; history.pushState({ depth: histAt }, ""); }
    if (histAt > want) {
      histBusy = setTimeout(function () { histBusy = 0; histAt = (history.state && history.state.depth) || 0; }, 1000);
      history.go(want - histAt);
    }
  }

  function onPop(e) {
    histAt = (e.state && e.state.depth) || 0;
    if (histBusy) { clearTimeout(histBusy); histBusy = 0; syncHistory(); return; }
    if (anyDialog() || histAt >= trail.length - 1) { syncHistory(); return; }
    backTo(histAt);
  }

  function renderChrome() {
    var t = tool === "counter" ? PANE_TITLE[cpane] : tool === "home" ? HOME_TITLE[homePage] : tool === "sched" && SC_PAGES[scPage] ? SC_PAGES[scPage] : $("tool-" + tool).dataset.title;
    $("tool-title").textContent = inFlow() ? (flow.kind === "done" ? "Trailer " + flow.no + " done" : FLOW_NAME[flow.kind]) : t;
    var launcher = tool === "home" && homePage === "main";
    $("dock").hidden = trail.length < 2;
    var ins = inFlow(), outside = trail.length > 1 && !FL.has(flow, trail[trail.length - 2].r);
    if (trail.length > 1) $("dock-back-t").textContent = !ins ? "Back to " + routeName(trail[trail.length - 2].r) : flow.kind === "done" ? "Skip" : outside ? "Home" : "Back";
    $("dock-back").querySelector(".icon").toggleAttribute("hidden", ins && flow.kind === "done");
    $("dock").classList.toggle("m-dock-flow", ins);
    $("flow-next").hidden = !ins;
    if (ins) renderFlowNext();
    $("tabs").hidden = ins;
    document.querySelectorAll("[data-tab]").forEach(function (b) { if (b.dataset.tab === trail[0].r) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    $("upd-btn").hidden = swState !== "waiting" || !launcher;
    renderPaceChip();
    renderBanners();
  }

  function openApp(a) {
    if (a === "sched") { scWeek = null; scFrom = null; scDraft = null; }
    if (a === "proj") pjOpen = "f0";
    if (a === "log") { logMode = "this"; openShift = null; }
    go(a);
  }
  function openLast() {
    var last = sortedShifts(false)[0];
    openApp("log");
    if (last) { logMode = "past"; openShift = last.id; render(); }
  }

  var ovMode = null;
  function openEdit(mode, o) {
    ovMode = mode;
    $("dlg-edit").dataset.mode = mode;
    $("ov-t").textContent = o.title;
    $("ov-p").textContent = o.sub;
    $("ov-l1").textContent = o.l1;
    var i = $("ov-i");
    i.type = o.num1 ? "number" : "text";
    i.setAttribute("inputmode", "numeric");
    i.placeholder = o.ph || "";
    i.value = o.v1;
    $("ov-w2").hidden = !o.l2;
    if (o.l2) { $("ov-l2").textContent = o.l2; $("ov-j").value = o.v2; }
    i.enterKeyHint = o.l2 ? "next" : "done";
    $("ov-w3").hidden = o.d1 == null;
    $("ov-w4").hidden = o.d2 == null;
    if (o.d1 != null) { $("ov-l3").textContent = o.ld1; $("ov-d").value = o.d1; }
    if (o.d2 != null) { $("ov-l4").textContent = o.ld2; $("ov-e").value = o.d2; }
    $("ov-s").textContent = o.ok || "Save";
    $("ov-c").textContent = o.cancel || "Cancel";
    window.DSPanel.open($("dlg-edit"), { opener: document.activeElement });
    setTimeout(function () { i.focus(); i.select(); }, 60);
  }

  function splitRef(ref) {
    var k = ref.lastIndexOf("|");
    return { src: ref.slice(0, k), i: ref.slice(k + 1) };
  }

  function findShift(id) { return shifts.filter(function (s) { return s.id === id; })[0] || null; }

  function tdGet() {
    if (!td) return null;
    if (td.src === "live") {
      if (td.i === "open") return L.cnt > 0 ? { t: { trailer: L.trailer, segs: L.segs, total: L.cnt, start: L.tStart }, tsz: L.tsz, open: true } : null;
      var lt = L.log[+td.i];
      return lt ? { t: lt, tsz: L.tsz, open: false } : null;
    }
    var sh = findShift(td.src);
    if (!sh) return null;
    if (td.i === "open") return sh.open ? { t: { trailer: sh.open.trailer, segs: sh.open.segs, total: sh.open.cnt, start: sh.open.start }, tsz: sh.tsz, open: true } : null;
    var st = sh.trailers[+td.i];
    return st ? { t: st, tsz: sh.tsz, open: false, shift: sh } : null;
  }

  function segFields(segs) {
    return segs.map(function (s, i) {
      return '<div class="m-segrow" data-seg="' + i + '"><div class="field-group"><label class="field-label" for="te-l' + i + '">Lot</label><input class="input m-input" id="te-l' + i + '" data-f="lot" type="text" inputmode="numeric" autocomplete="off" value="' + esc(s.lot) + '"></div>' +
        '<div class="field-group"><label class="field-label" for="te-f' + i + '">First #</label><input class="input m-input" id="te-f' + i + '" data-f="from" type="number" inputmode="numeric" min="1" value="' + (s.from == null ? "" : s.from) + '"></div>' +
        '<div class="field-group"><label class="field-label" for="te-n' + i + '">Pallets</label><input class="input m-input" id="te-n' + i + '" data-f="n" type="number" inputmode="numeric" min="0" value="' + s.n + '"></div></div>';
    }).join("");
  }

  function readEdit() {
    var segs = [];
    document.querySelectorAll("#td-b .m-segrow").forEach(function (r) {
      segs.push({ lot: r.querySelector('[data-f="lot"]').value, from: r.querySelector('[data-f="from"]').value, n: r.querySelector('[data-f="n"]').value });
    });
    return { trailer: $("te-tr").value, segs: segs, note: $("te-note").value, door: $("te-door").value };
  }

  function renderTd() {
    var g = tdGet();
    if (!g || g.open) { if ($("dlg-trailer").open) $("dlg-trailer").close(); td = null; return; }
    var t = g.t, b = "";
    $("td-t").textContent = "Edit trailer " + t.trailer;
    var segs = td.draft ? td.draft.segs : t.segs;
    b += '<p>Fixes this trailer\'s record. The current lot and pallet # stay as they are. Set a row to 0 pallets to drop it. The old version is kept.</p>';
    b += '<div class="field-group"><label class="field-label" for="te-tr">Trailer #</label><input class="input m-input" id="te-tr" type="number" inputmode="numeric" min="1" value="' + esc(td.draft ? td.draft.trailer : t.trailer) + '"></div>';
    b += '<div class="field-group"><label class="field-label" for="te-door">Dock door (optional)</label><input class="input m-input" id="te-door" type="text" inputmode="numeric" autocomplete="off" value="' + esc(td.draft ? td.draft.door : t.door || "") + '"></div>';
    b += '<div id="te-segs">' + segFields(segs) + "</div>";
    b += '<button class="btn m-wide" type="button" data-td="addseg">' + icon("i-plus") + "Add a lot row</button>";
    b += '<div class="field-group"><label class="field-label" for="te-note">Note</label><input class="input m-input" id="te-note" type="text" autocomplete="off" value="' + esc(td.draft ? td.draft.note : t.note || "") + '"></div>';
    $("td-b").innerHTML = b;
    $("td-f").innerHTML = '<button class="btn m-action" value="cancel">Cancel</button><button class="btn btn-primary m-action grow" type="button" data-td="save">Save trailer</button>';
  }

  function openTd(ref) {
    var r = splitRef(ref);
    td = { src: r.src, i: r.i, mode: "edit", draft: null };
    renderTd();
    if (td) window.DSPanel.open($("dlg-trailer"), { opener: document.activeElement });
  }

  function persistShift(sh, msg) {
    return enqueue(function () { return db.put("shifts", sh); }).then(function () {
      if (saveFailed) { toast("Could not save the change", "danger"); return; }
      shifts = shifts.map(function (s) { return s.id === sh.id ? sh : s; });
      render(); toast(msg, "success");
    });
  }

  function saveTd() {
    var g = tdGet(); if (!g || g.open) return;
    var patch = readEdit(), t = now(), res = M.editTrailer(g.t, patch, t);
    if (res.error) { toast(res.error, "warning"); return; }
    if (res.same) { $("dlg-trailer").close(); return; }
    var msg = "Trailer " + res.trailer.trailer + " updated";
    if (td.src === "live") {
      push(); L.log[+td.i] = res.trailer; save(); $("dlg-trailer").close(); render(); toast(msg, "success"); buzz(15);
    } else {
      var sh = JSON.parse(JSON.stringify(g.shift));
      sh.trailers[+td.i] = res.trailer;
      M.refreshShift(sh, t);
      $("dlg-trailer").close();
      persistShift(sh, msg);
    }
  }

  function removeTd() {
    var g = tdGet(); if (!g || g.open) return;
    var num = g.t.trailer;
    confirmBox("Remove trailer " + num + "?", "<p>It leaves this shift's totals, times and Trends. It is kept under Removed trailers, where you can restore it.</p>", "Remove trailer", false).then(function (ok) {
      if (!ok) return;
      var t = now();
      openTr = null;
      if (td.src === "live") {
        push(); M.removeTrailer(L.log, L.removed, +td.i, t); save();
        $("dlg-trailer").close(); render(); toast("Trailer " + num + " removed. Restore it under Removed trailers.", "info");
      } else {
        var sh = JSON.parse(JSON.stringify(g.shift));
        sh.removed = sh.removed || [];
        M.removeTrailer(sh.trailers, sh.removed, +td.i, t);
        M.refreshShift(sh, t);
        $("dlg-trailer").close();
        persistShift(sh, "Trailer " + num + " removed. Restore it under Removed trailers.");
      }
    });
  }

  function restoreRef(ref) {
    var r = splitRef(ref), i = +r.i, t = now();
    if (r.src === "live") {
      var rt = L.removed[i]; if (!rt) return;
      push(); M.restoreTrailer(L.log, L.removed, i, t); save(); render(); toast("Trailer " + rt.trailer + " restored", "success");
      return;
    }
    var sh0 = findShift(r.src); if (!sh0 || !(sh0.removed || [])[i]) return;
    var sh = JSON.parse(JSON.stringify(sh0)), num = sh.removed[i].trailer;
    M.restoreTrailer(sh.trailers, sh.removed, i, t);
    M.refreshShift(sh, t);
    persistShift(sh, "Trailer " + num + " restored");
  }

  var MAT_HEAD = '<div class="m-table-head m-mrow-cols" aria-hidden="true"><span>Material and minimum</span><span>Kept</span><span></span></div>';
  var PLACE_SHORT = { warehouse: "Warehouse", machine: "Machine", both: "Both" };

  function matRow(m, archived) {
    var mn = m.min != null ? "Min " + m.min + (m.unit ? " " + esc(m.unit) : "") : "No minimum" + (m.unit ? " · " + esc(m.unit) : "");
    var cells = '<span class="m-c-name"><span>' + esc(m.name) + '</span><small>' + mn + '</small></span><span><span class="badge">' + esc(PLACE_SHORT[m.place] || "Warehouse") + "</span></span>";
    if (archived) return '<div class="m-trow m-mrow-cols">' + cells + '<button class="btn m-action" data-mat-restore="' + esc(m.id) + '" aria-label="Restore ' + esc(m.name) + '">' + icon("i-arrow-u-up-left") + "</button></div>";
    return '<button class="m-trow m-mrow-cols m-li-tap" data-mat="' + esc(m.id) + '" aria-label="Edit ' + esc(m.name) + '">' + cells + '<span class="m-li-go">' + icon("i-caret-right") + "</span></button>";
  }

  function renderMaterials() {
    var act = MAT.sorted(materials, false), arc = MAT.sorted(materials, true);
    $("matlist").innerHTML = act.length ? MAT_HEAD + act.map(function (m) { return matRow(m, false); }).join("") : '<div class="m-empty">No materials yet</div>';
    $("mat-starter").hidden = materials.length > 0;
    $("mat-arch-toggle").hidden = !arc.length;
    $("mat-arch-toggle").innerHTML = icon("i-folder") + (showMatArch ? "Hide archived materials" : "Archived materials (" + arc.length + ")");
    $("matarch").hidden = !showMatArch || !arc.length;
    $("matarch").innerHTML = showMatArch ? MAT_HEAD + arc.map(function (m) { return matRow(m, true); }).join("") : "";
  }

  function openMat(m) {
    matEdit = m ? m.id : "new";
    $("mt-t").textContent = m ? "Edit " + m.name : "Add a material";
    $("mt-name").value = m ? m.name : "";
    $("mt-unit").value = m ? m.unit : "";
    $("mt-min").value = m && m.min != null ? m.min : "";
    var pl = m ? m.place : "warehouse";
    document.querySelectorAll('input[name="mt-place"]').forEach(function (r) { r.checked = r.value === pl; });
    $("mt-arch").hidden = !m;
    window.DSPanel.open($("dlg-mat"), { opener: document.activeElement });
    if (!m) setTimeout(function () { $("mt-name").focus(); }, 60);
  }

  function putMaterials(list, msg) {
    return enqueue(function () { return Promise.all(list.map(function (m) { return db.put("materials", m); })); }).then(function () {
      if (saveFailed) { toast("Could not save materials", "danger"); return false; }
      list.forEach(function (m) {
        var i = materials.map(function (x) { return x.id; }).indexOf(m.id);
        if (i >= 0) materials[i] = m; else materials.push(m);
      });
      renderMaterials(); if (msg) toast(msg, "success");
      return true;
    });
  }

  function saveMat() {
    var pr = document.querySelector('input[name="mt-place"]:checked');
    var v = { name: $("mt-name").value, unit: $("mt-unit").value, min: $("mt-min").value, place: pr ? pr.value : "warehouse" }, t = now();
    var cur = matEdit === "new" ? null : materials.filter(function (m) { return m.id === matEdit; })[0];
    var r = cur ? MAT.edit(cur, v, materials, t) : MAT.create(v, materials, t);
    if (r.error) { toast(r.error, "warning"); return; }
    $("dlg-mat").close();
    if (r.same) return;
    putMaterials([r.material], (cur ? "Saved " : "Added ") + r.material.name);
  }

  function archiveMat(id, on) {
    var cur = materials.filter(function (m) { return m.id === id; })[0]; if (!cur) return;
    if (!on) {
      var clash = materials.some(function (m) { return !m.archivedAt && m.id !== id && m.name.toLowerCase() === cur.name.toLowerCase(); });
      if (clash) { toast("A material called " + cur.name + " is already in the list. Rename one first.", "warning"); return; }
    }
    putMaterials([MAT.setArchived(cur, on, now())], on ? cur.name + " archived. Restore it under Archived materials." : cur.name + " restored");
  }

  function renderStrip() {
    var on = navigator.onLine !== false, lb = meta.lastBackupAt;
    var days = lb ? Math.floor((now() - lb) / 86400000) : null;
    $("strip").innerHTML = (saveFailed ? '<span class="m-sb bad">' + icon("i-x-circle", "sm") + "Save failed</span>" : '<span class="m-sb ok">' + icon("i-check-circle", "sm") + "Saved on phone</span>") +
      '<span class="m-sb">' + icon(on ? "p-wifi-high" : "p-wifi-slash", "sm") + (on ? "Online" : "Offline") + "</span>" +
      (remindOn() ? '<span class="grow"></span><button type="button" data-go="settings" class="m-sb m-sb-go' + (lb && days < 7 ? "" : " warn") + '">' + icon("i-floppy-disk", "sm") + (lb ? "Backup " + (days < 1 ? "today" : days + (days === 1 ? " day ago" : " days ago")) : "No backup") + icon("i-caret-right", "sm") + "</button>" : "");
  }

  function shiftHours() { var h = parseFloat(meta.shiftHours); return h > 0 && h <= 24 ? h : 12; }

  function shiftGoal() { var g = parseInt(meta.shiftGoal, 10); return g > 0 ? g : 4 * L.tsz; }

  function gauge(val, goal, label) {
    var pct = goal > 0 ? Math.min(100, Math.round(val / goal * 100)) : 0, met = val >= goal;
    var arc = "M 10 50 A 40 40 0 0 1 90 50";
    return '<div class="m-gauge" role="img" aria-label="' + val + " of " + goal + " pallets, " + pct + ' percent of the shift goal">' +
      '<svg viewBox="0 0 100 56" aria-hidden="true"><path class="m-gauge-track" d="' + arc + '" pathLength="100"/>' + (pct > 0 ? '<path class="m-gauge-fill' + (met ? " met" : "") + '" d="' + arc + '" pathLength="100" stroke-dasharray="' + pct + ' 100"/>' : "") + "</svg>" +
      '<div class="m-gauge-val"><b>' + val + "</b><span>of " + goal + " pallets</span></div></div>" +
      '<div class="m-gauge-side"><span class="m-gauge-lbl">' + esc(label) + '</span><span class="m-gauge-pct">' + pct + "%</span>" +
      (met ? '<span class="badge success">' + icon("i-check-circle", "sm") + "Goal met</span>" : '<span class="badge">' + icon("i-clock", "sm") + (goal - val) + " to goal</span>") + "</div>";
  }

  function hbars(rows, max, ref) {
    max = Math.max(max, ref ? ref.value : 0, 1);
    var h = '<div class="m-hbars">';
    rows.forEach(function (x) {
      h += '<div class="m-hbar"><span class="m-hbar-l">' + x.label + (x.sub ? "<small>" + x.sub + "</small>" : "") + '</span><span class="m-hbar-t"><i class="' + (x.cls || "") + '" style="width:' + Math.max(1, Math.round(x.value / max * 100)) + '%"></i>' + (ref ? '<u style="left:' + Math.round(ref.value / max * 100) + '%"></u>' : "") + '</span><span class="m-hbar-v">' + x.text + "</span></div>";
    });
    if (ref) h += '<div class="m-hbar-ref"><u></u>' + esc(ref.label) + "</div>";
    return h + "</div>";
  }

  function loadBars(log, n) {
    var tt = log.filter(function (t) { return t.dur > 0 && t.note !== "closed early" && !t.carried; });
    if (!tt.length) return "";
    var avg = tt.reduce(function (a, t) { return a + t.dur; }, 0) / tt.length, show = n ? tt.slice(-n) : tt;
    var max = Math.max.apply(null, show.map(function (t) { return t.dur; }));
    return hbars(show.map(function (t) {
      var d = t.dur - avg, dm = Math.round(Math.abs(d) / 1000) >= 30 ? (d > 0 ? "+" : "−") + M.fmt(Math.abs(d)) : "avg";
      return { label: "Trailer " + t.trailer, value: t.dur, cls: d > 30000 ? "slow" : "", text: M.fmt(t.dur) + ' <small>' + dm + "</small>" };
    }), max, { value: avg, label: "Average " + M.fmt(avg) + " (" + tt.length + " full trailer" + (tt.length === 1 ? "" : "s") + ")" });
  }

  function lotText(l) { return PJ.isUnknown(l) ? PJ.lotName({ unknown: true, unknownIndex: parseInt(String(l).slice(2), 10) }) : "Lot " + l; }

  function avgPph() {
    var rows = shifts.filter(function (x) { return !x.archivedAt; }).map(TR.shiftStats).filter(function (r) { return r.pph != null; }).slice(-20);
    if (!rows.length) return null;
    return rows.reduce(function (a, r) { return a + r.pph; }, 0) / rows.length;
  }

  function paceStatus() {
    var st = M.stats(L.log), cur = st.pph && st.sd >= 60000 ? st.pph : null, avg = avgPph();
    if (cur == null) return { html: '<span class="badge">' + icon("i-info", "sm") + "Not enough data yet</span>", cur: cur, avg: avg };
    if (avg == null) return { html: '<span class="badge">' + icon("i-info", "sm") + "No past shifts to compare</span>", cur: cur, avg: avg };
    var diff = Math.round(cur - avg);
    if (cur >= avg * 0.95) return { html: '<span class="badge success">' + icon("i-check-circle", "sm") + "On pace" + (diff > 0 ? ": " + diff + "/hr above average" : "") + "</span>", cur: cur, avg: avg, ok: true };
    return { html: '<span class="badge warning">' + icon("i-warning", "sm") + "Behind: " + Math.abs(diff) + "/hr below average</span>", cur: cur, avg: avg, ok: false };
  }

  function paceGlance() {
    var od = LG.openDown(logs), ps = paceStatus(), t = now(), tg;
    if (od) return { k: "warning", ic: "p-pause-circle", t: "Down", d: od.reason };
    if (ps.cur != null && ps.avg != null) return ps.ok ? { k: "success", ic: "i-check-circle", t: "On pace", d: Math.round(ps.cur) + " vs " + Math.round(ps.avg) + "/hr" } : { k: "warning", ic: "i-warning", t: "Behind", d: Math.round(ps.cur) + " vs " + Math.round(ps.avg) + "/hr" };
    tg = PC.timeToGoal(L, t, shiftGoal(), liveHours());
    if (tg && (tg.met || tg.byEnd)) return { k: "success", ic: "i-check-circle", t: "On pace", d: "for goal " + shiftGoal() };
    if (tg && tg.needRate) return { k: "warning", ic: "i-warning", t: "Behind", d: "need " + Math.ceil(tg.needRate) + "/hr" };
    return { k: "", ic: "p-gauge", t: "Not enough data yet", d: "" };
  }
  function paceBadge(g) { return '<span class="badge' + (g.k ? " " + g.k : "") + '">' + icon(g.ic, "sm") + g.t + "</span>"; }

  function renderPaceChip() {
    var on = tool === "counter" && cpane === "count" && shiftRunning();
    $("pace-chip").hidden = !on;
    if (!on) return;
    var g = paceGlance(), h = paceBadge(g);
    if ($("pace-chip").dataset.h === h) return;
    $("pace-chip").dataset.h = h;
    $("pace-chip").innerHTML = h;
    $("pace-chip").setAttribute("aria-label", "Pace: " + g.t + (g.d ? ", " + g.d : "") + ". Open Pace");
  }

  function renderPace() {
    var h = "", ps = paceStatus(), tot = M.shiftPallets(L);
    h += '<div class="m-gauge-card">' + gauge(tot, shiftGoal(), "This shift") + "</div>";
    h += '<div class="card"><h2 class="form-title">Pace</h2><p id="pace-status">' + ps.html + '</p><dl class="kv m-kvp"><dt>This shift</dt><dd class="m-mono">' + (ps.cur != null ? Math.round(ps.cur) + " /hr" : "–") + '</dd><dt>Average</dt><dd class="m-mono">' + (ps.avg != null ? Math.round(ps.avg) + " /hr" : "–") + "</dd></dl><p class=\"field-help\">Pallets per hour on timed trailers, against your last 20 saved shifts.</p></div>";
    var t = now(), hrs = liveHours(), goal = shiftGoal(), pe = PC.projectEnd(L, t, hrs), tg = PC.timeToGoal(L, t, goal, hrs), tv = PC.trailerVsAvg(L, t);
    var o = '<div class="card" id="pace-outlook"><h2 class="form-title">Shift outlook</h2>';
    if (!pe) o += '<p class="m-muted">' + icon("i-info", "sm") + " Starts when the shift does.</p>";
    else {
      o += '<dl class="kv m-kvp"><dt>Shift ends</dt><dd><span>' + clock(pe.end) + " (" + fmtH(hrs) + ")</span></dd>";
      o += "<dt>At shift end</dt><dd>" + (pe.projected == null ? '<span class="m-muted">Not enough data yet</span>' : '<span class="' + (pe.projected >= goal ? "badge success" : "badge warning") + '">' + icon(pe.projected >= goal ? "i-check-circle" : "i-warning", "sm") + pe.projected + " pallets</span>") + "</dd>";
      o += "<dt>Goal reached</dt><dd>" + (tg.met ? '<span class="badge success">' + icon("i-check-circle", "sm") + "Goal met</span>" : tg.unknown ? '<span class="m-muted">Not enough data yet</span>' : tg.byEnd ? '<span class="badge success">' + icon("i-clock", "sm") + "About " + clock(tg.at) + "</span>" : '<span class="badge warning">' + icon("i-warning", "sm") + "Not by shift end: need " + Math.ceil(tg.needRate) + "/hr</span>") + "</dd>";
      o += "<dt>This trailer</dt><dd>" + (tv ? '<span class="badge ' + (tv.diff <= 0 ? "success" : "warning") + '">' + icon(tv.diff <= 0 ? "i-check-circle" : "i-warning", "sm") + (Math.abs(tv.diff) < 30000 ? "On average" : (tv.diff <= 0 ? "Ahead by " : "Behind by ") + M.fmt(Math.abs(tv.diff))) + "</span>" : '<span class="m-muted">After your first full trailer</span>') + "</dd>";
      o += "<dt>Pallets/hr</dt><dd class=\"m-mono\">" + (pe.perHour == null ? "–" : Math.round(pe.perHour) + " overall") + "</dd></dl>";
      var dsh = downShift(t), wk = PC.start(L) ? t - PC.start(L) - dsh.total : 0;
      if (dsh.total > 0) o += '<dl class="kv m-kvp"><dt>Downtime</dt><dd><span>' + fmtMin(dsh.total) + (dsh.byReason[0] ? " · most " + esc(dsh.byReason[0].reason) : "") + "</span></dd><dt>Working rate</dt><dd class=\"m-mono\">" + (wk >= 300000 ? Math.round(M.shiftPallets(L) / (wk / 3600000)) + " /hr" : "–") + "</dd></dl>";
      o += '<p class="field-help">Projections use your overall rate since the shift started, breaks included.' + (dsh.total > 0 ? " Working rate leaves out logged downtime." : "") + "</p>";
    }
    o += "</div>";
    h += o;
    var bh = PC.byHour(L, t, new Date(t).getTimezoneOffset() * 60000);
    if (bh.length) {
      var gp = goal / hrs;
      h += '<div class="card" id="pace-hours"><h2 class="form-title">Pallets per hour, by hour</h2>' + hbars(bh.map(function (x, i) { var v = Math.round(x.pallets), cur = i === bh.length - 1 && L.cnt > 0; return { label: new Date(x.start).toLocaleTimeString([], { hour: "numeric" }), sub: cur ? "so far" : "", value: x.pallets, cls: v >= gp ? "met" : "", text: String(v) }; }), Math.max.apply(null, bh.map(function (x) { return x.pallets; })), { value: gp, label: "Goal pace " + (Math.round(gp * 10) / 10) + "/hr (" + goal + " in " + fmtH(hrs) + ")" }) + "</div>";
    }
    var lb = loadBars(L.log, 0);
    h += '<div class="card" id="pace-load"><h2 class="form-title">Load time per trailer</h2>' + (lb || '<p class="m-muted">' + icon("i-info", "sm") + " Finish a full trailer to see load times.</p>") + "</div>";
    var fc = PJ.forecast(L, PJ.AHEAD, now()), fOrd = liveOrder(fc);
    h += '<div class="card" id="pace-next"><h2 class="form-title">Next ' + fc.length + " trailers</h2>";
    fc.forEach(function (f) {
      h += '<div class="m-pace-tr"><h3 class="m-pace-trh">Trailer ' + f.trailer + (f.current ? ' <span class="badge accent">' + icon("i-clock", "sm") + "Current: " + f.loaded + "/" + L.tsz + "</span>" : "") + "</h3>" + miniMap(f.segs, L.tsz, fOrd) + "</div>";
    });
    h += "</div>";
    $("pace-body").innerHTML = h;
  }

  function linkExtra(t) {
    var hrs = liveHours(), goal = shiftGoal(), pe = PC.projectEnd(L, t, hrs), tg = PC.timeToGoal(L, t, goal, hrs), tv = PC.trailerVsAvg(L, t), ps = paceStatus();
    var x = { goalRate: Math.round(goal / hrs * 10) / 10 };
    x.pace = pe ? { end: pe.end, projected: pe.projected, perHour: pe.perHour == null ? null : Math.round(pe.perHour * 10) / 10, met: !!(tg && tg.met), at: tg && tg.at || null, byEnd: tg && tg.byEnd != null ? tg.byEnd : null, needRate: tg && tg.needRate ? Math.ceil(tg.needRate) : null } : null;
    x.vs = { cur: ps.cur == null ? null : Math.round(ps.cur * 10) / 10, avg: ps.avg == null ? null : Math.round(ps.avg * 10) / 10 };
    x.hours = PC.byHour(L, t, new Date(t).getTimezoneOffset() * 60000).map(function (h) { return { start: h.start, pallets: Math.round(h.pallets * 10) / 10 }; });
    x.trailer = tv ? { avg: Math.round(tv.avg), elapsed: Math.round(tv.elapsed), diff: Math.round(tv.diff), projected: tv.projected == null ? null : Math.round(tv.projected) } : null;
    var od = LG.openDown(logs), dsh = downShift(t);
    var eq = logs.filter(function (r) { return r.kind === "equip"; }).sort(function (a, b) { return b.at - a.at; })[0];
    x.down = { open: od ? { reason: od.reason, start: od.start } : null, total: dsh.total, stops: dsh.list.length, top: dsh.byReason[0] ? dsh.byReason[0].reason : null };
    x.floor = { rejects: logs.filter(function (r) { return r.kind === "reject" && r.status === "open"; }).length, equip: eq ? { at: eq.at, ok: !LG.equipResult(eq).problems.length } : null };
    var li = latestInv();
    x.stock = li ? { at: li.at, order: MAT.suggest(li.counts).order.map(function (o) { return { name: o.name, short: o.short, unit: o.unit || "" }; }), items: li.counts.filter(function (c) { return MAT.total(c) != null; }).map(function (c) { return { name: c.name, unit: c.unit || "", have: MAT.total(c), min: c.min }; }) } : null;
    var ld = shifts.filter(function (sh) { return !sh.archivedAt && sh.status !== "discarded"; }).sort(function (a, b) { return b.startedAt - a.startedAt; }).slice(0, 20).map(TR.shiftStats).filter(function (q) { return q.fullCount; }), ln = ld.reduce(function (a, q) { return a + q.fullCount; }, 0);
    x.load = ln ? { avg: Math.round(ld.reduce(function (a, q) { return a + q.avgFullMs * q.fullCount; }, 0) / ln), trailers: ln, shifts: ld.length } : null;
    var ch = weightChart();
    x.next = PJ.forecast(L, 3, t).map(function (f) { return { n: f.trailer, loaded: f.loaded, current: f.current, segs: f.segs.map(function (g) { return { lot: PJ.isUnknown(g.lot) ? "" : String(g.lot), from: g.from != null ? g.from : null, n: g.n }; }) }; });
    x.chart = ch ? { bags: ch.bags, lbs: ch.lbs } : null;
    var rc = RC.compute(shifts, goal);
    x.rec = { best: rc.best ? rc.best.value : null, fastest: rc.fastest ? rc.fastest.value : null, streak: rc.streak };
    var scc = schedCfg(), nx = scc ? SC.next(scc, SC.overrides(logs), t) : null;
    x.sched = L.shiftEnd ? { start: shiftBegan(), end: L.shiftEnd, now: true } : nx ? { start: nx.start, end: nx.end, now: nx.now } : null;
    return x;
  }

  var stockOpen = null;
  function renderStock() {
    var li = latestInv(), h = "";
    if (li) {
      var s = MAT.suggest(li.counts), rows = [], max = 1;
      li.counts.forEach(function (c) { var have = MAT.total(c); if (have == null) return; max = Math.max(max, have, c.min || 0); rows.push(c); });
      h += '<div class="card"><h2 class="form-title">On hand vs minimum</h2><p class="m-muted">Counted ' + dayLabel(li.at) + " " + clock(li.at) + "</p>";
      h += '<div class="m-hbars">' + rows.map(function (c) {
        var have = MAT.total(c), low = c.min != null && have < c.min;
        return '<div class="m-hbar"><span class="m-hbar-l">' + esc(c.name) + (low ? '<small><span class="badge warning">' + icon("i-warning", "sm") + "Low</span></small>" : "") + '</span><span class="m-hbar-t"><i class="' + (low ? "low" : "") + '" style="width:' + Math.max(1, Math.round(have / max * 100)) + '%"></i>' + (c.min != null ? '<u style="left:' + Math.round(c.min / max * 100) + '%"></u>' : "") + '</span><span class="m-hbar-v">' + have + (c.min != null ? " <small>min " + c.min + "</small>" : "") + "</span></div>";
      }).join("") + '<div class="m-hbar-ref"><u></u>Minimum</div></div>';
      if (s.order.length) h += '<div class="banner warning" role="status">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Order ' + s.order.length + '</div><div class="b-msg">' + s.order.map(function (o) { return esc(o.name) + ": " + o.short + (o.unit ? " " + esc(o.unit) : ""); }).join(", ") + "</div></div></div>";
      else h += '<div class="banner success" role="status">' + icon("i-check-circle") + '<div class="b-body"><div class="b-title">Nothing below minimum</div></div></div>';
      h += "</div>";
    } else h += '<div class="card"><p class="m-muted">' + icon("i-info", "sm") + " No inventory counts yet. Start one to compare stock with minimums.</p></div>";
    $("stock-body").innerHTML = h;
    var list = inventories.slice().sort(function (a, b) { return b.at - a.at; }).slice(0, 15), hh = "";
    if (list.length) {
      hh = '<div class="card"><h2 class="form-title">Inventory count history</h2><div class="m-table">';
      list.forEach(function (iv) {
        var s2 = MAT.suggest(iv.counts), open = stockOpen === iv.id;
        hh += '<div class="m-tr' + (open ? " open" : "") + '"><button class="m-trow m-ih-cols m-li-tap" data-ih="' + esc(iv.id) + '" aria-expanded="' + open + '"><span>' + dayLabel(iv.at) + " " + clock(iv.at) + '</span><span>' + (iv.kind === "start" ? "Start of shift" : "Count") + "</span><span>" + (s2.order.length ? '<span class="badge warning">' + icon("i-warning", "sm") + s2.order.length + " low</span>" : '<span class="badge success">' + icon("i-check", "sm") + "OK</span>") + '</span><span class="m-li-go">' + icon(open ? "i-caret-up" : "i-caret-down") + "</span></button>";
        if (open) hh += '<div class="m-tr-dt"><dl class="kv m-kvp">' + iv.counts.map(function (c) { var t = MAT.total(c); return "<dt>" + esc(c.name) + '</dt><dd class="m-mono">' + (t == null ? "–" : t) + (c.min != null ? " / min " + c.min : "") + "</dd>"; }).join("") + "</dl></div>";
        hh += "</div>";
      });
      hh += "</div></div>";
    }
    var ol = inventories.filter(function (iv) { return MAT.suggest(iv.counts).order.length; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 15);
    if (ol.length) {
      hh = '<div class="card" id="order-hist"><h2 class="form-title">Order list history</h2><div class="m-table">' + ol.map(function (iv) {
        var o = MAT.suggest(iv.counts).order;
        return '<div class="m-trow m-ol-cols"><span><b>' + dayLabel(iv.at) + " " + clock(iv.at) + '</b><small class="m-muted">' + o.map(function (x) { return esc(x.name) + " " + x.short + (x.unit ? " " + esc(x.unit) : ""); }).join(", ") + '</small></span><button class="btn" data-ol="' + esc(iv.id) + '">' + icon("i-copy") + "Copy</button></div>";
      }).join("") + "</div></div>" + hh;
    }
    $("stock-hist").innerHTML = hh;
  }

  function shiftRunning() { return !M.isEmpty(L) || !!L.shiftStart; }

  function homeRow(label, val, to) {
    var tag = to ? "button" : "div";
    return "<" + tag + ' class="m-kvrow"' + (to ? ' type="button" data-go="' + to + '"' : "") + '><span class="m-kvrow-l">' + label + '</span><span class="m-kvrow-v">' + val + "</span>" + (to ? icon("i-caret-right", "sm") : "") + "</" + tag + ">";
  }

  function renderHome() {
    var d = new Date(now());
    $("home-day").textContent = d.toLocaleDateString([], { weekday: "long" });
    $("home-date").textContent = d.toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" });
    var st = M.stats(L.log), tot = M.shiftPallets(L), last = sortedShifts(false)[0], pg = paceGlance(), h;
    if (shiftRunning()) {
      h = homeRow("Status", '<span class="badge success">' + icon("i-clock", "sm") + "Shift in progress</span>") + (L.shiftStart ? homeRow("Started", '<span class="m-mono">' + clock(L.shiftStart) + "</span>") : "") + homeRow("Pace", "<span>" + paceBadge(pg) + (pg.d ? ' <span class="m-muted">' + esc(pg.d) + "</span>" : "") + "</span>", "pace") + homeRow("Trailers done", '<span class="m-mono">' + L.log.length + "</span>", "log") + homeRow("Current trailer", "<span>" + L.trailer + " · " + L.cnt + "/" + L.tsz + " · lot " + esc(L.needLot ? "needed" : L.lotLabel) + "</span>", "count");
      $("home-start-t").textContent = "Continue shift";
      $("home-end").hidden = false;
    } else {
      h = homeRow("Status", '<span class="badge">' + icon("i-info", "sm") + "No shift in progress</span>") + (last ? homeRow("Last shift", "<span>" + dayLabel(last.endedAt) + "</span>", "last") + homeRow("Pallets", '<span class="m-mono">' + last.pallets + "</span>") + homeRow("Trailers", '<span class="m-mono">' + last.trailers.length + "</span>") : homeRow("Last shift", "<span>None saved yet</span>"));
      $("home-start-t").textContent = startSaved() ? "Continue setup" : "Start shift";
      $("home-end").hidden = true;
    }
    var odh = LG.openDown(logs);
    h = '<div class="m-kvlist">' + h + "</div>";
    if (odh) h = '<div class="banner warning" id="home-down">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Down: ' + esc(odh.reason) + '</div><div class="b-text">Since ' + clock(odh.start) + '. Count a pallet or tap Open to end it.</div></div><div class="b-act"><button class="btn" data-go="down">Open</button></div></div>' + h;
    $("home-status").innerHTML = h;
    $("home-gauge").dataset.go = shiftRunning() ? "pace" : "last";
    var gv = shiftRunning() ? tot : last ? last.pallets : null;
    $("home-gauge").hidden = gv == null;
    $("home-gauge").innerHTML = gv == null ? "" : gauge(gv, shiftGoal(), shiftRunning() ? "This shift" : "Last shift");
    var hb = shiftRunning() ? loadBars(L.log, 5) : "";
    $("home-bars").hidden = !hb;
    $("home-bars").innerHTML = hb ? '<h2 class="form-title">This shift\'s trailers</h2>' + hb : "";
    var li = latestInv();
    $("tool-inv-s").textContent = li ? "Counted " + new Date(li.at).toLocaleDateString([], { weekday: "short" }) + " " + clock(li.at) : "See what to order";
    ["main", "inv", "invdone", "loaded", "proj", "pre", "slots", "review", "post", "tdone"].forEach(function (k) { $("home-" + k).hidden = homePage !== k; });
    if (homePage === "proj") renderProj();
  }

  function weightChart() { return PJ.normChart(meta.weightChart); }

  function chartHint() {
    return weightChart() ? "" : '<div class="banner info m-chart-hint" role="note">' + icon("i-info") + '<div class="b-body"><div class="b-title">No weight chart on this phone</div><div class="b-msg">Bags and weight show once you enter bags and lbs per pallet.</div></div><div class="b-act"><button class="btn" type="button" data-chart-go>Enter weights</button></div></div>';
  }

  function goChart() {
    if ($("dlg-quick").open) $("dlg-quick").close();
    go("settings");
    chartEdit = true; renderSetChart();
    $("set-chart").scrollIntoView();
    $("pj-bags").focus();
  }

  function bolCard(b, key) {
    return '<div class="card m-bol"><div class="m-card-head"><h3 class="form-title">Bill of lading · ' + (b.unknown ? esc(PJ.lotName(b)) : "Lot " + esc(b.lot)) + '</h3><button class="btn" type="button" data-bol="' + esc(key) + '">' + icon("i-copy") + "Copy</button></div>" +
      '<dl class="kv m-kvp"><dt>Date</dt><dd>' + esc(b.date) + "</dd><dt>Lot #</dt><dd>" + (b.unknown ? '<span class="m-muted">Not entered yet</span>' : esc(b.lot)) + '</dd><dt>Trailer #</dt><dd class="m-mono">' + b.trailer + '</dd><dt>Pallets</dt><dd class="m-mono">' + b.pallets + (b.ranges.length ? ' <span class="m-muted">' + b.ranges.join(", ") + "</span>" : "") + '</dd><dt>Bags</dt><dd class="m-mono">' + (b.bags == null ? "–" : b.bags) + '</dd><dt>Total weight</dt><dd class="m-mono">' + PJ.fmtLbs(b.lbs) + "</dd></dl></div>";
  }

  var bolIndex = {};
  function bolSet(list, prefix) {
    return list.map(function (b, i) { bolIndex[prefix + i] = b; return bolCard(b, prefix + i); }).join("");
  }

  function copyBol(b) {
    if (!b) return;
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(PJ.bolText(b)).then(function () { toast("Bill of lading copied", "success"); }, function () { toast("Could not copy on this phone", "warning"); });
    else toast("Could not copy on this phone", "warning");
  }

  var tqBills = [], tqTab = "map";
  var TQ = { bol: ["Bills of lading", quickBol], plan: ["Plan", quickPlan] };

  function quickState(p) {
    if (p.next) return '<p class="m-status">' + icon("i-caret-right", "sm") + "Loads after trailer " + L.trailer + ", which has " + (L.tsz - L.cnt) + " to go</p>";
    return '<p class="m-status">' + icon("i-clock", "sm") + p.loaded + " of " + p.size + " loaded, " + p.left + " to go</p>";
  }

  function quickLots(p) {
    return p.unknown ? '<p class="m-status warn">' + icon("i-warning", "sm") + "Your lot list doesn't fill this trailer. Add lots to finish the plan.</p>" : "";
  }

  function quickBol(p) {
    return quickState(p) + quickLots(p) + chartHint() + p.bills.map(function (b, i) { return bolCard(b, "q" + i); }).join("");
  }

  function quickPlan(p) {
    var tabs = [["map", "Trailer map"], ["bol", "BOL"]];
    return '<div class="tabs m-qtabs" role="tablist" aria-label="Next trailer">' + tabs.map(function (t) { return '<button class="tab" type="button" role="tab" id="tq-tab-' + t[0] + '" data-tqt="' + t[0] + '" aria-selected="' + (tqTab === t[0]) + '" aria-controls="tq-panel">' + t[1] + "</button>"; }).join("") + '</div><div class="m-qpanel" id="tq-panel" role="tabpanel" aria-labelledby="tq-tab-' + tqTab + '">' + (tqTab === "bol" ? quickBol(p) : quickMap(p)) + "</div>";
  }

  function quickMap(p) {
    var segs = p.next ? p.segs : L.segs;
    return quickState(p) + (p.next ? quickLots(p) : "") + '<div class="m-qmap">' + miniMap(segs, p.size, liveOrder([{ segs: p.segs }]), !p.next, true) + "</div>";
  }

  function openQuick(kind) {
    var p = PJ.plan(L, weightChart(), now(), kind === "plan" ? 1 : 0), q = TQ[kind];
    if (!p) { toast("Set pallets per trailer and per lot in Settings first", "warning"); return; }
    tqBills = p.bills;
    $("tq-t").textContent = (p.next ? "Next trailer: " + p.trailer : "Trailer " + p.trailer + " · " + q[0]);
    $("tq-b").innerHTML = q[1](p);
    $("dlg-quick").dataset.kind = kind;
    if (!$("dlg-quick").open) window.DSPanel.open($("dlg-quick"), { opener: document.activeElement });
    $("tq-b").scrollTop = 0;
  }

  var chartEdit = false, chartCheck = false;
  function renderSetChart() {
    var c = weightChart(), ch = '<h2 class="form-title">Weight chart</h2>';
    if (chartEdit || !c) {
      ch += '<p class="field-help">Used for bags and weight on bills of lading. Kept on this phone and in backups.</p><div class="m-form-grid">' +
        '<div class="field-group"><label class="field-label" for="pj-bags">Bags per pallet</label><input class="input m-input" id="pj-bags" type="number" inputmode="numeric" min="1" value="' + (c ? c.bags : "") + '"></div>' +
        '<div class="field-group"><label class="field-label" for="pj-lbs">Lbs per pallet</label><input class="input m-input" id="pj-lbs" type="number" inputmode="decimal" min="1" step="any" value="' + (c ? c.lbs : "") + '"></div></div>' +
        '<div class="form-actions">' + (c ? '<button class="btn m-action" id="pj-cancel">Cancel</button>' : "") + '<button class="btn btn-primary m-action" id="pj-save">Save chart</button></div>';
    } else {
      ch += '<dl class="kv m-kvp"><dt>Bags per pallet</dt><dd class="m-mono">' + c.bags + '</dd><dt>Lbs per pallet</dt><dd class="m-mono">' + c.lbs + '</dd><dt>20 pallets</dt><dd class="m-mono">' + PJ.fmtLbs(PJ.weight(20, c)) + '</dd></dl><div class="m-btnrow"><button class="btn m-action" id="pj-edit">Change</button><button class="btn m-action" id="pj-check" aria-expanded="' + chartCheck + '">' + icon(chartCheck ? "i-caret-up" : "i-caret-down") + "Check 1 to " + L.tsz + "</button></div>";
      if (chartCheck) ch += '<div class="m-table"><div class="m-table-head m-pjrow-cols"><span>Pallets</span><span class="r">Bags</span><span class="r">Weight (lbs)</span></div>' + PJ.table(c, L.tsz).map(function (r) { return '<div class="m-trow m-pjrow-cols"><span class="m-mono">' + r.pallets + '</span><span class="m-c-num">' + r.bags + '</span><span class="m-c-num">' + r.lbs.toLocaleString("en-US") + "</span></div>"; }).join("") + "</div>";
    }
    $("set-chart").innerHTML = ch;
  }

  function renderProj() {
    var c = weightChart();
    bolIndex = {};
    var b = "", today = M.ymd(now());
    var fc = PJ.forecast(L, PJ.AHEAD, now()), anyUnk = false;
    b += '<h3 class="form-title m-pj-h">Next ' + fc.length + " trailers</h3>";
    b += chartHint() + '<p class="field-help">' + L.lsz + " pallets per lot, " + L.tsz + " per trailer (Settings)" + (c ? "; " + c.bags + " bags and " + c.lbs.toLocaleString("en-US") + " lbs per pallet from your weight chart" : "") + ". Lots fill in list order and spill into the next trailer. Tap a trailer for its bills of lading.</p>";
    b += '<div class="m-table" id="pj-fc">';
    fc.forEach(function (f, k) {
      var ls = PJ.bols(f.segs, f.trailer, today, c), open = pjOpen === "f" + k;
      if (ls.some(function (x) { return x.unknown; })) anyUnk = true;
      b += '<div class="m-tr' + (open ? " open" : "") + '"><button class="m-trow m-pjt-cols m-li-tap" data-pj="f' + k + '" aria-expanded="' + open + '" aria-label="Trailer ' + f.trailer + (f.current ? ", current trailer" : "") + '"><span class="m-c-tr">' + f.trailer + '</span><span class="m-c-lots">' + ls.map(function (x) { return "<span" + (x.unknown ? ' class="m-muted"' : "") + ">" + esc(PJ.lotName(x)) + ' <span class="m-mono">' + x.pallets + "</span></span>"; }).join("") + (f.current ? '<span class="badge accent">' + icon("i-clock", "sm") + "Current: " + f.loaded + "/" + L.tsz + "</span>" : "") + '</span><span class="m-c-num">' + (c ? PJ.fmtLbs(PJ.weight(L.tsz, c)) : L.tsz) + '</span><span class="m-li-go">' + icon(open ? "i-caret-up" : "i-caret-down") + "</span></button>";
      if (open) b += '<div class="m-tr-dt">' + bolSet(ls, "f" + k + "-") + "</div>";
      b += "</div>";
    });
    b += "</div>";
    if (anyUnk) b += '<p class="field-help">Next lot: your lot list runs out there. Add lots on Count or Lots and the lot numbers fill in.</p>';
    if (L.log.length) {
      b += '<h3 class="form-title m-pj-h">Finished this shift</h3><div class="m-table">';
      for (var i = L.log.length - 1; i >= 0; i--) {
        var t = L.log[i], ls = PJ.bols(t.segs, t.trailer, t.end ? M.ymd(t.end) : today, c), open = pjOpen === "t" + i;
        b += '<div class="m-tr' + (open ? " open" : "") + '"><button class="m-trow m-pjt-cols m-li-tap" data-pj="t' + i + '" aria-expanded="' + open + '"><span class="m-c-tr">' + t.trailer + '</span><span class="m-c-lots">' + ls.map(function (x) { return "<span>" + esc(x.lot) + ' <span class="m-mono">' + x.pallets + "</span></span>"; }).join("") + '</span><span class="m-c-num">' + (c ? PJ.fmtLbs(PJ.weight(t.total, c)) : t.total) + '</span><span class="m-li-go">' + icon(open ? "i-caret-up" : "i-caret-down") + "</span></button>";
        if (open) b += '<div class="m-tr-dt">' + bolSet(ls, "t" + i + "-") + "</div>";
        b += "</div>";
      }
      b += "</div>";
    }
    $("pj-body").innerHTML = b;
  }

  function latestInv() { return inventories.slice().sort(function (a, b) { return b.at - a.at; })[0] || null; }

  function inFlow() { return FL.has(flow, top().r); }
  function startSaved() { return !!flow && flow.kind === "start" && FL.valid(flow, shiftRunning(), now()); }

  function saveFlow() {
    try { if (flow) localStorage.setItem(FLOW_KEY, JSON.stringify(flow)); else localStorage.removeItem(FLOW_KEY); } catch (e) {}
  }

  function readFlow() {
    var f = null;
    try { f = JSON.parse(localStorage.getItem(FLOW_KEY)); } catch (e) {}
    flow = FL.valid(f, shiftRunning(), now()) ? f : null;
    saveFlow();
  }

  function endFlow() { flow = null; saveFlow(); }

  function leaveFlow() {
    if (flow.kind === "start" && FL.started(flow, Object.keys(L.checks.pre).some(function (k) { return L.checks.pre[k]; }))) return;
    endFlow();
  }

  function resumeFlow() {
    trail = [{ r: flow.kind === "done" ? "count" : "home", y: 0 }];
    var rs = FL.trail(flow), last = rs.pop();
    rs.forEach(function (r) { trail.push({ r: r, y: 0 }); });
    go(last);
  }

  function fval(id, dflt) { return flow.v[id] != null ? flow.v[id] : dflt; }

  function stepText() {
    if (!inFlow()) return "";
    var s = FL.STEPS[flow.kind], n = s.indexOf(top().r);
    return '<ol class="steps m-steps" aria-hidden="true">' + s.map(function (r, i) {
      var done = i < n && flow.seen.indexOf(r) >= 0;
      return '<li class="step' + (done ? " done" : "") + '"' + (i === n ? ' aria-current="step"' : "") + '><span class="step-num">' + (done ? icon("i-check", "sm") : i + 1) + "</span></li>";
    }).join("") + '</ol><p class="m-note m-step-n">Step ' + (n + 1) + " of " + s.length + "</p>";
  }

  function renderFlowNext() {
    var r = top().r, ic = FLOW_ICON[r];
    $("flow-next").innerHTML = (ic ? icon(ic) : "") + "<span>" + esc(r === "t-done" ? "Start trailer " + (parseInt($("dn-tr").value, 10) || L.trailer) : FLOW_NEXT[r]) + "</span>";
  }

  function openStep(r) {
    FL.visit(flow, r);
    if (r === "s-pre") $("pre-step").innerHTML = stepText();
    else if (r === "s-inv") openInvForm();
    else if (r === "s-tr") openLoaded();
    else if (r === "s-lots") openStartLots();
    else if (r === "e-rev") renderReview();
    else if (r === "e-post") $("post-step").innerHTML = stepText();
    else if (r === "t-done") openDone();
    saveFlow();
    renderFlowNext();
  }

  function flowNext() {
    var r = top().r;
    if (r === "s-pre") go("s-inv");
    else if (r === "s-inv") saveInv().then(function (ok) { if (ok && top().r === "s-inv") go("s-tr"); });
    else if (r === "s-tr") {
      if (flow.on && !LM.count(ldCells)) { toast("Tap the last loaded pallet, or choose Empty", "warning"); return; }
      if (flow.on && LM.count(ldCells) >= L.tsz) { toast("That trailer is full. Enter the next empty one instead.", "warning"); return; }
      go("s-lots");
    }
    else if (r === "s-lots") startCounting();
    else if (r === "e-rev") go("e-post");
    else if (r === "e-post") go("e-note");
    else if (r === "e-note") finishShift(true);
    else if (r === "t-done") finishDone();
  }

  function openInv() { openInvForm(); go("inv"); }

  function openInvForm() {
    var act = MAT.sorted(materials, false), h = "", ff = inFlow();
    if (!act.length) h = '<div class="card"><p class="m-status warn">' + icon("i-warning", "sm") + 'No materials set up yet</p><p class="m-muted">Add the materials you keep stocked in Inventory, with their minimums.</p><button class="btn m-wide" id="inv-setup">Set up materials</button></div>';
    act.forEach(function (m) {
      var two = m.place === "both", f = function (k, lb) { var id = "iv-" + k + "-" + m.id; return '<div class="field-group"><label class="' + (two ? "field-label" : "sr-only") + '" for="' + esc(id) + '">' + (two ? lb : esc(m.name) + ", " + lb.toLowerCase()) + '</label><input class="input m-input" id="' + esc(id) + '" data-iv="' + esc(m.id) + '" data-k="' + k + '" type="number" inputmode="numeric" min="0" value="' + esc(ff && flow.v[id] != null ? flow.v[id] : "") + '"></div>'; };
      h += '<div class="m-inv' + (two ? " two" : "") + '"><div class="m-inv-hd"><b>' + esc(m.name) + '</b><span class="m-muted">' + (m.min != null ? "Min " + m.min + (m.unit ? " " + esc(m.unit) : "") : (m.unit ? esc(m.unit) : "No minimum")) + '</span></div><div class="m-inv-st" data-ivs="' + esc(m.id) + '"></div><div class="m-inv-in">';
      if (m.place !== "machine") h += f("warehouse", "In warehouse");
      if (m.place !== "warehouse") h += f("machine", "In machine");
      h += "</div></div>";
    });
    if (act.length) h = '<div class="m-table">' + h + "</div>";
    $("inv-list").innerHTML = h;
    $("inv-save").hidden = !act.length || ff;
    $("inv-skip").hidden = ff;
    $("inv-step").innerHTML = stepText();
    renderInvState();
  }

  function readCounts() {
    return MAT.sorted(materials, false).map(function (m) {
      var g = function (k) { var el = document.querySelector('[data-iv="' + m.id + '"][data-k="' + k + '"]'); return !el || el.value === "" ? null : Math.max(0, Math.floor(Number(el.value)) || 0); };
      return { materialId: m.id, name: m.name, unit: m.unit, min: m.min, place: m.place, warehouse: g("warehouse"), machine: g("machine") };
    });
  }

  function renderInvState() {
    var counts = readCounts(), n = 0;
    counts.forEach(function (c) {
      var s = MAT.suggest([c]), el = document.querySelector('[data-ivs="' + c.materialId + '"]');
      if (!el) return;
      if (s.order.length) n++;
      el.innerHTML = s.order.length ? '<span class="badge warning">' + icon("i-warning", "sm") + "Order " + s.order[0].short + "</span>" : s.ok.length ? '<span class="badge success">' + icon("i-check", "sm") + "OK</span>" : "";
    });
    $("inv-list-copy").hidden = !n;
    $("inv-list-copy-t").textContent = "Copy order list (" + n + ")";
  }

  function copyOrder(counts, at) {
    var txt = MAT.orderText(MAT.suggest(counts), dayLabel(at) + " " + clock(at));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { toast("Order list copied", "success"); }, function () { toast("Could not copy on this phone", "warning"); });
    else toast("Could not copy on this phone", "warning");
  }

  function saveInv() {
    var t = now(), ff = inFlow(), counts = readCounts(), any = counts.some(function (c) { return c.warehouse != null || c.machine != null; });
    if (!any && ff && !flow.invId) return Promise.resolve(true);
    if (!any && !ff) { toast("Nothing entered. Count at least one item, or cancel.", "warning"); return Promise.resolve(false); }
    var old = ff && flow.invId ? inventories.filter(function (x) { return x.id === flow.invId; })[0] : null;
    if (old && JSON.stringify(old.counts) === JSON.stringify(counts)) return Promise.resolve(true);
    var rec = old ? Object.assign({}, old, { counts: counts, updatedAt: t }) : { id: M.newId("i", t), at: t, kind: ff ? "start" : "check", counts: counts, updatedAt: t };
    return enqueue(function () { return db.put("inventories", rec); }).then(function () {
      if (saveFailed) { toast("Could not save the inventory count. Try again.", "danger"); return false; }
      inventories = inventories.filter(function (x) { return x.id !== rec.id; }).concat([rec]); lastInv = rec;
      if (ff && flow) { flow.invId = rec.id; saveFlow(); }
      if (!ff) showInvDone(rec);
      return true;
    });
  }

  function showInvDone(rec) {
    var s = MAT.suggest(rec.counts), h = "";
    var u = function (x, n) { return n + (x.unit ? " " + esc(x.unit) : ""); };
    if (s.order.length) h += '<div class="banner warning" role="status">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Below minimum: order ' + s.order.length + '</div><ul class="m-snap b-msg">' + s.order.map(function (o) { return "<li><span><b>" + esc(o.name) + "</b>: need " + u(o, o.short) + " (have " + o.have + ", minimum " + o.min + ")</span></li>"; }).join("") + "</ul></div></div>";
    else h += '<div class="banner success" role="status">' + icon("i-check-circle") + '<div class="b-body"><div class="b-title">Nothing below minimum</div></div></div>';
    if (s.ok.length) h += '<p class="m-muted">' + icon("i-check", "sm") + " Enough on hand: " + s.ok.map(function (o) { return esc(o.name) + " (" + o.have + ")"; }).join(", ") + "</p>";
    if (s.skipped.length) h += '<p class="m-muted">' + icon("i-info", "sm") + " Not counted: " + s.skipped.map(function (o) { return esc(o.name); }).join(", ") + "</p>";
    $("inv-sum").innerHTML = h;
    $("inv-copy").hidden = !s.order.length;
    go("invdone", true);
  }

  var ldCells = [], ldMode = "fill";

  function lotChoices() { return FL.lotGroups(L.lots, FL.carryLots(FL.lastShift(shifts), 4)); }

  function chipGroups(groups, attr, chip) {
    return groups.map(function (g) {
      return '<div class="m-chipset"><span class="field-label">' + g.label + '</span><div class="m-ld-lots" role="group" aria-label="' + g.label + '">' + g.lots.map(function (l) { return chip(l, attr + '="' + esc(l) + '"'); }).join("") + "</div></div>";
    }).join("");
  }


  function ldLot() { return $("ld-lot").value.trim(); }

  function renderLd() {
    var cur = ldLot(), groups = lotChoices(), known = [].concat.apply([], groups.map(function (g) { return g.lots; })), order = LM.lotList(ldCells, [], cur), segs = LM.runs(ldCells);
    var cmap = lotColors(order.map(function (l) { return { lot: l }; }), order), h = "";
    ldCells.forEach(function (c, i) {
      var row = Math.floor(i / 2) + 1, side = i % 2 ? "right" : "left";
      h += '<button type="button" class="m-ld-cell' + (c ? " m-lc-" + cmap[c] : "") + '" data-ldc="' + i + '" aria-pressed="' + !!c + '" aria-label="Pallet ' + (i + 1) + ", row " + row + " " + side + (c ? ", " + esc(lotText(c)) : ", empty") + '"><small>' + (i + 1) + "</small>" + (c ? "<b>" + esc(c) + "</b>" : "") + "</button>";
    });
    $("ld-map").innerHTML = h;
    var typed = order.filter(function (l) { return known.indexOf(l) < 0 && ldCells.indexOf(l) >= 0; });
    if (typed.length) groups.unshift({ label: "On this trailer", lots: typed });
    $("ld-lots").innerHTML = chipGroups(groups, "data-ldl", function (l, a) { return '<button type="button" class="btn m-ld-lot' + (cmap[l] != null ? " m-lc-" + cmap[l] : "") + '" ' + a + ' aria-pressed="' + (l === cur) + '">' + (cmap[l] != null ? '<i aria-hidden="true"></i>' : "") + esc(l) + "</button>"; });
    document.querySelectorAll("[data-ldm]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.ldm === ldMode)); });
    $("ld-help").textContent = ldMode === "fill" ? "Tap the last loaded pallet. Everything from the front to it fills with the lot above." : "Tap a spot to add or remove one pallet. Pick another lot first to change a pallet's lot.";
    var n = LM.count(ldCells), gp = LM.gaps(ldCells), sum;
    if (!n) sum = '<span class="m-status">' + icon("i-info", "sm") + "Nothing marked yet</span>";
    else sum = '<span class="m-status ok">' + icon("i-check-circle", "sm") + n + " on the trailer: " + segs.map(function (x) { return esc(lotText(x.lot)) + " " + x.n; }).join(", ") + "</span>";
    if (gp) sum += '<span class="m-status warn">' + icon("i-warning", "sm") + gp + (gp === 1 ? " empty spot" : " empty spots") + " before the last pallet. The count uses the total.</span>";
    $("ld-sum").innerHTML = sum;
  }

  function setLoaded(on) {
    flow.on = on;
    $("ld-form").hidden = !on;
    document.querySelectorAll("[data-ldon]").forEach(function (b) { b.setAttribute("aria-pressed", String((b.dataset.ldon === "1") === !!on)); });
  }

  function keepCells() { flow.cells = ldCells; saveFlow(); }

  function openLoaded() {
    $("ld-tr").value = fval("ld-tr", L.trailer);
    $("ld-door").value = fval("ld-door", L.door || "");
    $("ld-lot").value = fval("ld-lot", "");
    ldCells = flow.cells && flow.cells.length === L.tsz ? flow.cells : LM.blank(L.tsz); ldMode = "fill";
    setLoaded(!!flow.on);
    renderLd();
    $("ld-step").innerHTML = stepText();
  }

  function trailerCells() { return flow.on && flow.cells ? flow.cells : []; }

  function openStartLots() {
    var is = FL.trailerLot(trailerCells());
    flow.lots = FL.placeTrailerLot(flow.lots || L.lots, flow.trLot || null, is);
    flow.trLot = is;
    $("sl-step").innerHTML = stepText();
    $("sl-add").value = fval("sl-add", "");
    renderStartLots();
  }

  function renderStartLots() {
    var h = "", first = flow.lots[0], cells = trailerCells();
    flow.lots.forEach(function (l, i) {
      var held = l === flow.trLot;
      h += '<div class="m-trow m-sl-cols"><span class="m-lot-ix">' + (i + 1) + '</span><span class="m-c-name"><span>' + esc(l) + "</span><small>" + (held ? "On the current trailer" : i ? "After " + esc(flow.lots[i - 1]) : "Counting starts here") + "</small></span>" + (held ? "" : '<button type="button" class="btn btn-icon m-lot-x" data-slx="' + i + '" aria-label="Remove lot ' + esc(l) + '">' + icon("i-x") + "</button>") + "</div>";
    });
    $("sl-list").innerHTML = h || '<div class="m-empty">No lots yet. Add the first one below.</div>';
    $("sl-next-w").hidden = !first;
    if (first) {
      var dflt = first === flow.trLot ? LM.defaultNext(cells) : (L.lotUsed[first] || 0) < L.lsz ? (L.lotUsed[first] || 0) + 1 : 1, key = first + "|" + dflt;
      if (flow.nextKey !== key) { flow.nextKey = key; delete flow.v["ld-next"]; }
      $("ld-next-l").textContent = "Next pallet # for lot " + first;
      if (document.activeElement !== $("ld-next")) $("ld-next").value = fval("ld-next", dflt);
    }
    var gs = lotChoices().map(function (g) { return { label: g.label, lots: g.lots.filter(function (l) { return flow.lots.indexOf(l) < 0; }) }; }).filter(function (g) { return g.lots.length; });
    $("sl-chips").innerHTML = chipGroups(gs, "data-sla", function (l, a) { return '<button type="button" class="btn m-ld-lot" ' + a + ' aria-label="Add lot ' + esc(l) + '">' + icon("i-plus", "sm") + esc(l) + "</button>"; });
    saveFlow();
  }

  function addStartLot(l) {
    l = String(l).trim();
    if (!l) return false;
    if (flow.lots.indexOf(l) >= 0) toast("Lot " + l + " is already on the list", "info");
    else flow.lots.push(l);
    $("sl-add").value = ""; delete flow.v["sl-add"];
    renderStartLots();
    return true;
  }

  function startCounting() {
    if ($("sl-add").value.trim()) addStartLot($("sl-add").value);
    if (!flow.lots.length) { toast("Add the first lot you will run", "warning"); $("sl-add").focus(); return; }
    var snap = M.snapshot(L), next = JSON.parse(snap);
    var r = FL.commitStart(next, { trailer: fval("ld-tr", L.trailer), door: fval("ld-door", L.door), cells: trailerCells(), lots: flow.lots, next: $("ld-next").value, at: flow.at }, now());
    if (r.error) { toast(r.error, "warning"); return; }
    undo.push(snap);
    L = next;
    endFlow(); save(); go("count"); render();
    toast((r.pallets ? "Trailer " + L.trailer + ": " + r.pallets + " already on it. " : "") + "Lot " + L.lotLabel + ", pallet #" + (L.used + 1) + " next", "success");
  }

  function renderReview() {
    var t = flow.at, from = shiftBegan() || t, dn = LG.downIn(logs, from, t), od = LG.openDown(logs), lots = [], src;
    var stp = stopAt(), base = stp ? Math.min(t, stp) : t, ot = M.overtime(L, base);
    if (!ot) flow.move = false;
    src = flow.move ? M.splitAt(L, base).done : L;
    src.log.concat([{ segs: src.segs }]).forEach(function (x) { x.segs.forEach(function (s) { if (lots.indexOf(s.lot) < 0) lots.push(s.lot); }); });
    var otBox = !ot ? "" : '<div class="banner ' + (flow.move ? "info" : "warning") + '" id="rev-ot">' + icon(flow.move ? "i-info" : "i-clock") + '<div class="b-body"><div class="b-title">' + ot + " pallet" + (ot === 1 ? "" : "s") + " after " + esc(dayClock(base)) + '</div><div class="b-msg">' + (flow.move ? "Moving to the next shift, which starts when you save." : "Kept in this shift and flagged as overtime.") + '</div></div></div><button class="btn m-wide" id="rev-move">' + icon(flow.move ? "i-arrow-u-up-left" : "i-caret-right") + (flow.move ? "Keep in this shift as overtime" : "Move to the next shift") + "</button>";
    $("rev-step").innerHTML = stepText();
    $("rev-body").innerHTML = '<div class="m-kvlist">' + homeRow("Pallets", M.shiftPallets(src) + " of " + shiftGoal() + " goal") + homeRow("Trailers done", src.log.length) + (src.cnt ? homeRow("Still open", "Trailer " + src.trailer + ", " + src.cnt + " of " + L.tsz) : "") + homeRow("Lots", esc(lots.join(", "))) + homeRow("Downtime", dn.total ? fmtMin(dn.total) : "None") + homeRow("Shift", dayClock(from) + " – " + clock(flow.move ? base : t)) + "</div>" + otBox +
      '<button class="btn m-wide" id="rev-times">' + icon("i-clock") + "Correct shift times</button>" + (flow.stop ? '<button class="btn m-wide" id="rev-save">' + "Save now, skip check and note</button>" : "") +
      (od ? '<div class="banner warning">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Downtime is still running: ' + esc(od.reason) + '</div><div class="b-msg">Started ' + clock(od.start) + "." + (flow.stop ? " It ends with the shift at " + clock(t) + "." : "") + "</div></div></div>" : "");
  }

  function openDone() {
    $("dn-tr").value = fval("dn-tr", L.trailer);
    $("dn-door").value = fval("dn-door", L.door || "");
    $("dn-lot").value = fval("dn-lot", "");
    $("dn-lot").placeholder = M.nextLabel(L.lotLabel);
    $("dn-st").value = fval("dn-st", 1);
    $("dn-time").innerHTML = icon("i-check-circle", "sm") + flow.total + " pallets" + (flow.dur ? " in " + M.fmt(flow.dur) : "");
    $("dn-lot-w").hidden = !L.needLot;
    $("dn-lot-t").innerHTML = icon("i-warning", "sm") + "Lot " + esc(L.lotLabel) + " is full and the list has no more";
    document.querySelectorAll("[data-dep]").forEach(function (c) { c.checked = !!flow.dep[c.dataset.dep]; });
  }

  function finishDone() {
    var no = flow.no, nt = parseInt($("dn-tr").value, 10), nd = M.normDoor($("dn-door").value), lot = L.needLot ? $("dn-lot").value.trim() : "", st = parseInt($("dn-st").value, 10);
    if (isNaN(nt) || nt < 1) nt = L.trailer;
    if (lot && !isNaN(st) && (st < 1 || st > L.lsz)) { toast("The first pallet # must be 1 to " + L.lsz, "warning"); $("dn-st").focus(); return; }
    var miss = [].filter.call(document.querySelectorAll("[data-dep]"), function (c) { return !c.checked; }).map(function (c) { return c.nextElementSibling.textContent.toLowerCase(); });
    if (nt !== L.trailer || nd !== L.door || lot) {
      push(); L.trailer = nt; L.door = nd;
      if (lot) M.switchLot(L, lot, isNaN(st) ? undefined : st - 1);
      save();
    }
    endFlow(); go("count"); render();
    if (miss.length) toast("Trailer " + no + ": not checked: " + miss.join(", "), "warning"); else toast("Trailer " + no + " ready to go", "success");
  }

  function askLot() {
    openEdit("needlot", { title: "Which lot is next?", sub: "Lot " + L.lotLabel + " is full and your list has no more lots. Enter the next lot number to keep counting.", l1: "Next lot number", v1: "", ph: M.nextLabel(L.lotLabel), l2: "First pallet #", v2: 1, ok: "Start lot" });
  }

  function afterFinish(t) {
    flow = FL.begin("done", now(), { no: t.trailer, total: t.total, dur: t.dur, dep: {} });
    go("t-done");
  }

  function commitEdit() {
    var v = $("ov-i").value.trim(), pn = parseInt($("ov-j").value, 10);
    if (!v) return ovMode !== "needlot";
    if (ovMode === "trailer") {
      var t = parseInt(v, 10);
      if (isNaN(t) || t < 1) return true;
      push(); L.trailer = t;
      L.nextTrailer = !isNaN(pn) && pn >= 1 && pn !== t ? pn : null;
      L.door = M.normDoor($("ov-d").value);
      L.nextDoor = L.nextTrailer ? M.normDoor($("ov-e").value) : "";
    } else if (ovMode === "lot") {
      push();
      M.renameLot(L, L.lotLabel, v);
      if (!isNaN(pn)) L.used = M.clamp(pn - 1, 0, L.lsz - 1);
      L.lotUsed[L.lotLabel] = L.used;
    } else if (ovMode === "newlot" || ovMode === "needlot") {
      push();
      M.switchLot(L, v, isNaN(pn) ? undefined : pn - 1);
    }
    save(); render(); buzz(15);
    return true;
  }

  function add(n) {
    if (L.needLot) { askLot(); return; }
    push();
    var r = M.add(L, n, now());
    save();
    var od = LG.openDown(logs);
    if (od) { var ended = LG.endDown(od, now()); putLog(ended); toast("Back to work. " + od.reason + ": " + fmtMin(ended.end - ended.start), "info"); }
    render();
    buzz(r.needLot ? [60, 80, 60] : r.done ? [40, 60, 40] : 12);
    if (r.done) afterFinish(r.done);
    else if (r.needLot) askLot();
    else if (r.rolled) toast("Lot full. Now Lot " + L.lotLabel, "info");
    requestPersist(false);
  }

  function confirmBox(title, bodyHtml, okLabel, danger, cancelLabel) {
    return new Promise(function (res) {
      var d = $("dlg-confirm");
      $("cf-cancel").textContent = cancelLabel || "Cancel";
      $("cf-t").textContent = title;
      $("cf-b").innerHTML = bodyHtml;
      var ok = $("cf-ok");
      ok.textContent = okLabel;
      ok.className = "btn m-action grow " + (danger ? "btn-danger-solid" : "btn-primary");
      d.returnValue = "";
      d.onclose = function () { d.onclose = null; res(d.returnValue === "ok"); };
      window.DSPanel.open(d, { opener: document.activeElement });
    });
  }

  function startEnd(at) {
    flow = FL.begin("end", at || now(), { stop: !!at });
    trail = [{ r: "home", y: 0 }];
    go("e-rev");
  }

  var finishing = false;
  function finishShift(withNote) {
    if (finishing) return;
    finishing = true;
    if (noteMode === "compose") saveDraftSoon();
    clearTimeout(draftTimer);
    var d = draft || N.blankDraft(), at = flow.at, stop = flow.stop, move = !!flow.move;
    closeShift("saved", at, { move: move }).then(function (rec) {
      if (!rec) {
        if (saveFailed) return;
        endFlow(); noteMode = "list"; go(shiftRunning() ? "count" : "home"); render();
        toast("Nothing was counted before the end. Your pallets are in the next shift.", "info");
        return;
      }
      if (stop || move) stopDown(rec.endedAt, move);
      var msg = "Shift saved: " + rec.pallets + " pallets, " + rec.trailers.length + " trailers", n = withNote ? N.build(d, noteSnap(M.fresh(L)), now()) : null;
      endFlow(); noteMode = "list";
      if (move && shiftRunning()) { msg += ". " + M.shiftPallets(L) + " moved to the next shift"; go("count"); } else go("home");
      render();
      if (!n) { enqueue(function () { return db.setMeta("noteDraft", N.isBlank(d) ? null : d); }); toast(msg, "success"); return; }
      return enqueue(function () { return db.addNote(n).then(function () { return db.setMeta("noteDraft", null); }); }).then(function () {
        if (saveFailed) { toast("Shift saved. The note was not saved, and your draft is kept.", "danger"); return; }
        try { localStorage.removeItem("shift-buddy-note-draft"); } catch (err) {}
        notes.push(n); draft = null; render(); toast(msg + ", with a handoff note", "success"); buzz(15);
      });
    }).then(function () { finishing = false; }, function (e) { finishing = false; console.error(e); });
  }

  function startSetup() {
    if (shiftRunning()) { go("count"); return; }
    var as = autoState();
    if (as && as.act === "start" && !as.seen) markSeen(as.win.key);
    if (startSaved()) { resumeFlow(); return; }
    flow = FL.begin("start", now());
    trail = [{ r: "home", y: 0 }];
    go("s-pre");
  }

  var autoTicks = 0, autoBusy = false;
  function autoOn() { return meta.autoShift !== false; }
  function shiftBegan() { return L.shiftStart || (L.log.length && L.log[0].start) || L.tStart || null; }
  function autoState() {
    var cfg = schedCfg();
    if (!db || !cfg && !L.shiftEnd) return null;
    return SC.auto({ cfg: cfg, ovr: SC.overrides(logs), now: now(), running: shiftRunning(), shiftStart: shiftBegan(), shiftEnd: L.shiftEnd, shifts: shifts, seen: meta.autoSeen, snooze: meta.autoSnooze, off: !autoOn() });
  }
  function stopAt() {
    var cfg = schedCfg(), s = shiftBegan(), w = !L.shiftEnd && cfg && s && autoOn() ? SC.windowAt(cfg, SC.overrides(logs), s, SC.AUTO.lead) : null;
    return L.shiftEnd || w && w.end || null;
  }
  function liveHours() { var s = shiftBegan(), e = stopAt(); return s && e > s ? (e - s) / 3600000 : shiftHours(); }
  function markSeen(k) { meta.autoSeen = k; enqueue(function () { return db.setMeta("autoSeen", k); }); }
  function anyDialog() { return !!document.querySelector("dialog[open]"); }

  function autoCheck(src) {
    if (autoBusy) return;
    var as = autoState(), busy = anyDialog() || inFlow() || noteMode === "compose";
    if (!as || busy && (src === "tick" || as.act !== "end")) return;
    if (as.act === "end") {
      if (src !== "tick" && !L.noAuto && SC.stale(as.win.end, M.lastWork(L), now())) closeStale(as.win);
      else if (!(inFlow() && flow.kind === "end")) askShiftEnd(as.win);
      return;
    }
    if (as.seen || meta.autoClosed || src === "tick" && !(tool === "home" && homePage === "main")) { renderBanners(); return; }
    markSeen(as.win.key);
    if (N.latestUnread(notes)) { go("notes"); toast("Read the handoff note, then tap Start shift setup", "info"); return; }
    startSetup();
    toast(SC.TYPES[as.win.type] + " shift " + clock(as.win.start) + " – " + clock(as.win.end) + ": shift setup", "info");
  }

  function dayClock(ms) { return (M.ymd(ms) === M.ymd(now()) ? "" : dayLabel(ms) + ", ") + clock(ms); }

  function shiftSoFar() {
    if (M.isEmpty(L)) return "Nothing was counted, so there is nothing to save.";
    var n = M.shiftPallets(L), t = L.log.length;
    return "<strong>" + n + " pallet" + (n === 1 ? "" : "s") + "</strong> and <strong>" + t + " finished trailer" + (t === 1 ? "" : "s") + "</strong> are waiting to be saved.";
  }

  function askShiftEnd(win) {
    var d = $("dlg-end"), late = now() - win.end, last = M.lastWork(L), ot = M.overtime(L, win.end);
    $("se-t").textContent = "Shift ended at " + dayClock(win.end);
    $("se-b").innerHTML = "<p>Your " + (win.type ? "scheduled " + SC.TYPES[win.type].toLowerCase() + " " : "") + "shift ended" + (late >= 60000 ? " " + fmtMin(late) + " ago" : "") + ". " + shiftSoFar() + "</p>" +
      (ot ? '<p class="m-status warn">' + icon("i-warning", "sm") + "<span>" + ot + " pallet" + (ot === 1 ? "" : "s") + " counted after that, last at " + esc(dayClock(last)) + ". Kept as overtime, or move to the next shift in the review.</span></p>" : "");
    $("se-end-t").textContent = "End shift at " + clock(win.end);
    d.returnValue = "";
    d.onclose = function () {
      d.onclose = null;
      autoBusy = false;
      if (d.returnValue === "end") endAt(win.end);
      else if (d.returnValue === "keep") {
        snoozeEnd(now() + SC.AUTO.snooze);
        toast("Shift continues. Asks again at " + clock(meta.autoSnooze), "info");
      } else if (d.returnValue === "fix") askTimes(win.end, function (r) {
        if (!r) askShiftEnd(win);
        else if (r.over) endAt(L.shiftEnd);
      });
    };
    autoBusy = window.DSPanel.open(d, { opener: document.activeElement });
  }

  function closeStale(win) {
    var at = flow && flow.kind === "end" ? flow.at : win.end;
    autoBusy = true;
    document.querySelectorAll("dialog[open]").forEach(function (x) { x.close("cancel"); });
    closeShift("saved", at, { auto: true }).then(function () {
      autoBusy = false;
      if (saveFailed) return;
      stopDown(at); endFlow(); go("home"); render();
    });
  }

  function clearAutoClosed() {
    meta.autoClosed = null;
    enqueue(function () { return db.setMeta("autoClosed", null); });
    render();
  }

  function reopenAuto() {
    var ac = meta.autoClosed, t = now();
    if (!ac || shiftRunning()) return;
    var back = X.normLive(ac.live);
    back.noAuto = true;
    enqueue(function () { return db.reopenShift(ac.id, back, t); }).then(function () {
      if (saveFailed) { toast("Could not reopen the shift. It is still in the log.", "danger"); return; }
      mirror(back, t);
      shifts = shifts.map(function (s) { return s.id === ac.id ? Object.assign({}, s, { status: "reopened", archivedAt: t, updatedAt: t, revs: (s.revs || []).concat([t]) }) : s; });
      meta.autoClosed = null; L = back; undo = [];
      if (window.WSHPhoneLink) window.WSHPhoneLink.changed();
      endFlow(); go("count"); render(); autoCheck("show");
    });
  }

  function snoozeEnd(t) {
    meta.autoSnooze = t;
    enqueue(function () { return db.setMeta("autoSnooze", t); });
  }

  function endAt(at) {
    document.querySelectorAll("dialog[open]").forEach(function (x) { x.close("cancel"); });
    if (!M.isEmpty(L)) { startEnd(at); return; }
    closeShift("saved").then(function () {
      if (saveFailed) return;
      stopDown(at); endFlow(); go("home");
      toast("Shift ended. Nothing was counted, so nothing was saved.", "info");
    });
  }

  function stopDown(at, move) {
    var od = LG.openDown(logs);
    if (od && !(move && od.start >= at)) putLog(Object.assign(LG.endDown(od, at), { updatedAt: now() }));
  }

  function inputTime(ms) { var x = new Date(ms); return SC.key(x) + "T" + SC.hhmm(x.getHours() * 60 + x.getMinutes()); }

  function askTimes(end, done) {
    var d = $("dlg-times"), was = { s: shiftBegan() || now(), e: end }, last = M.lastWork(L), first = L.log.length ? L.log[0].start : L.cnt > (L.carried || 0) ? L.tStart : null, res = null;
    function read(id, ms) { var v = $(id).value; return v === inputTime(ms) ? ms : new Date(v).getTime(); }
    function paint() {
      var s = read("tm-s", was.s), e = read("tm-e", was.e), t = now(), r = M.setTimes(JSON.parse(JSON.stringify(L)), s, e, t), h = "";
      if (r.error) h = '<p class="m-status warn">' + icon("i-warning", "sm") + esc(r.error) + "</p>";
      else {
        h = '<p class="m-status">' + icon("i-clock", "sm") + fmtMin(e - s) + (r.over ? "" : ", " + fmtMin(e - t) + " left") + "</p>";
        if (first && s > first) h += '<p class="m-status warn">' + icon("i-warning", "sm") + "Loading started at " + esc(dayClock(first)) + ", before that start</p>";
        if (last && e < last) h += '<p class="m-status warn">' + icon("i-warning", "sm") + "Last pallet counted at " + esc(dayClock(last)) + ", after that end</p>";
      }
      $("tm-i").innerHTML = h;
      $("tm-ok").disabled = !!r.error;
      $("tm-ok").textContent = r.over || r.error ? "Save and end shift" : "Save times";
    }
    $("tm-s").value = inputTime(was.s);
    $("tm-e").value = inputTime(was.e);
    $("tm-s").oninput = $("tm-e").oninput = paint;
    $("tm-ok").onclick = function () {
      var r = M.setTimes(L, read("tm-s", was.s), read("tm-e", was.e), now());
      if (r.error) { paint(); return; }
      res = r;
      snoozeEnd(0); save(); render();
      if (!r.over) toast("Shift now ends at " + dayClock(L.shiftEnd), "success");
      d.close("ok");
    };
    d.onclose = function () { d.onclose = null; autoBusy = false; done(res); };
    paint();
    autoBusy = window.DSPanel.open(d, { opener: document.activeElement });
  }

  function closeShift(status, at, o) {
    o = o || {};
    var t = now(), was = JSON.parse(JSON.stringify(L));
    var c = M.closeOut(L, at || t, { status: status, stop: stopAt(), move: o.move, auto: o.auto });
    var rec = c.rec, nl = c.next || M.fresh(L);
    var ac = o.auto ? { at: t, end: at, id: rec ? rec.id : null, pallets: rec ? rec.pallets : 0, live: was } : null;
    return enqueue(function () { return db.closeShift(rec, nl, t, ac ? { key: "autoClosed", value: ac } : null); }).then(function () {
      if (saveFailed) { toast("Could not save. Nothing was cleared.", "danger"); return null; }
      mirror(nl, t);
      if (rec && window.WSHPhoneLink) window.WSHPhoneLink.closed(t, rec.endedAt);
      if (rec) shifts.push(rec);
      if (ac) meta.autoClosed = ac;
      undo = [];
      L = nl;
      if (window.WSHPhoneLink) window.WSHPhoneLink.changed();
      render();
      return rec;
    });
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var file = null;
    try { file = new File([blob], name, { type: type }); } catch (e) {}
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: name }).then(function () { return true; }, function (e) {
        if (e && e.name === "AbortError") return false;
        return saveLink(blob, name);
      });
    }
    return Promise.resolve(saveLink(blob, name));
  }

  function saveLink(blob, name) {
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return true;
  }

  function backupNow() {
    return db.exportAll().then(function (d) {
      var t = now();
      var b = X.buildBackup(d.meta, d.live, d.shifts, d.notes, t, window.APP_VERSION, d.materials, d.inventories, d.logs);
      var name = "shift-buddy-backup-" + M.ymd(t) + ".json";
      return download(name, JSON.stringify(b, null, 1), "application/json").then(function (ok) {
        if (!ok) return;
        meta.lastBackupAt = t;
        return db.setMeta("lastBackupAt", t).then(function () { render(); toast("Backup saved: " + b.shifts.length + " shifts", "success"); });
      });
    }).catch(function (e) { console.error(e); toast("Could not make the backup. Close the app, open it and try again.", "danger"); });
  }

  function exportCsv(list, name) {
    if (!list.length) return;
    download(name, M.csv(list), "text/csv").then(function (ok) { if (ok) toast("CSV saved", "success"); });
  }

  function importText(text, sourceName) {
    var parsed, inc;
    try { parsed = JSON.parse(text); } catch (e) { toast("That is not a backup file. Choose a Shift Buddy backup.", "danger"); return Promise.resolve(); }
    try { inc = X.readIncoming(parsed); } catch (e) { toast(e.message, "danger"); return Promise.resolve(); }
    var t = now();
    var adopt = null, liveRec = null, liveKey = inc.live ? X.hash(X.canon(inc.live)) : null;
    var seenLive = meta.importedLive || [];
    if (inc.live && !M.isEmpty(inc.live) && seenLive.indexOf(liveKey) < 0) {
      if (M.isEmpty(L) && !L.lots.length) adopt = inc.live;
      else liveRec = X.liveRecord(inc.live, t, inc.kind === "hub" ? "hub" : "prototype");
    }
    var incoming = inc.shifts.slice();
    if (liveRec) incoming.push(liveRec);
    var tomb = X.tombstones(meta.deletedShifts, inc.meta), dd = X.dropDeleted(incoming, tomb), newTomb = tomb.length > (meta.deletedShifts || []).length;
    incoming = dd.kept;
    var plan = X.planMerge(shifts, incoming, t);
    var nplan = X.planMerge(notes, inc.notes.map(N.normNote).filter(Boolean), t, ["readAt"]);
    var mplan = X.planMerge(materials, inc.materials || [], t, ["order"]);
    var iplan = X.planMerge(inventories, inc.inventories || [], t);
    var lplan = X.planMerge(logs, inc.logs || [], t);
    var inChart = !PJ.normChart(meta.weightChart) && inc.meta ? PJ.normChart(inc.meta.weightChart) : null;
    var inSched = inc.meta ? SC.adopt(meta.schedule, inc.meta.schedule) : null;
    var haveNames = materials.filter(function (m) { return !m.archivedAt; }).map(function (m) { return m.name.toLowerCase(); });
    mplan.add = mplan.add.filter(function (m) { return m.archivedAt || haveNames.indexOf(m.name.toLowerCase()) < 0; });
    var body = "<p>From <strong>" + esc(sourceName) + "</strong> (" + (inc.kind === "hub" ? "Shift Buddy backup" : "prototype data") + ")</p><ul class='m-ul'>" +
      "<li>" + icon("i-plus", "sm") + plan.add.length + " shift record" + (plan.add.length === 1 ? "" : "s") + " to add</li>" +
      "<li>" + icon("i-check", "sm") + plan.same + " already on this phone, skipped</li>" +
      (nplan.add.length ? "<li>" + icon("i-file", "sm") + nplan.add.length + " handoff note" + (nplan.add.length === 1 ? "" : "s") + " to add</li>" : "") +
      (mplan.add.length ? "<li>" + icon("i-database", "sm") + mplan.add.length + " material" + (mplan.add.length === 1 ? "" : "s") + " to add</li>" : "") +
      (inChart ? "<li>" + icon("i-graph", "sm") + "Weight chart (you have none set)</li>" : "") +
      (inSched ? "<li>" + icon("i-calendar-blank", "sm") + "Rotation settings (you have none set)</li>" : "") +
      (iplan.add.length ? "<li>" + icon("i-database", "sm") + iplan.add.length + " inventory count" + (iplan.add.length === 1 ? "" : "s") + " to add</li>" : "") +
      (lplan.add.length ? "<li>" + icon("i-file", "sm") + lplan.add.length + " log entr" + (lplan.add.length === 1 ? "y" : "ies") + " (downtime, equipment, rejects) to add</li>" : "") +
      (dd.dropped ? "<li>" + icon("i-x-circle", "sm") + dd.dropped + " shift" + (dd.dropped === 1 ? "" : "s") + " you deleted, skipped</li>" : "") +
      (plan.conflicts ? "<li>" + icon("i-copy", "sm") + plan.conflicts + " differ from the copy here, added as separate records</li>" : "") +
      (adopt ? "<li>" + icon("i-caret-right", "sm") + "Unfinished shift becomes your current shift (yours is empty)</li>" : "") +
      (liveRec ? "<li>" + icon("i-folder", "sm") + "Unfinished shift saved as a record; your current shift is untouched</li>" : "") +
      "</ul><p>Nothing on this phone is replaced.</p>";
    if (!plan.add.length && !nplan.add.length && !mplan.add.length && !iplan.add.length && !lplan.add.length && !inChart && !inSched && !adopt) { if (newTomb) saveTomb(tomb); toast("Nothing new in that file", "info"); return Promise.resolve(); }
    return confirmBox("Import data", body, "Import", false).then(function (ok) {
      if (!ok) return;
      var snap = { id: "import-" + t, kind: "import-log", at: t, source: sourceName, added: plan.add.map(function (r) { return r.id; }), adoptedLive: !!adopt };
      var seen = (adopt || liveRec) ? seenLive.concat([liveKey]) : seenLive;
      return enqueue(function () { return db.applyImport({ shifts: plan.add, notes: nplan.add, materials: mplan.add, inventories: iplan.add, logs: lplan.add }, adopt, t, snap).then(function () { return db.setMeta("importedLive", seen); }); }).then(function () {
        if (saveFailed) { toast("Import failed. Nothing changed.", "danger"); return; }
        meta.importedLive = seen;
        if (adopt) mirror(adopt, t);
        shifts = shifts.concat(plan.add);
        notes = notes.concat(nplan.add);
        materials = materials.concat(mplan.add);
        inventories = inventories.concat(iplan.add);
        logs = logs.concat(lplan.add);
        if (newTomb) saveTomb(tomb);
        if (inSched) { meta.schedule = inSched; enqueue(function () { return db.setMeta("schedule", inSched); }); }
        if (inChart) { meta.weightChart = inChart; enqueue(function () { return db.setMeta("weightChart", inChart); }); }
        if (adopt) { L = adopt; undo = []; }
        render();
        toast("Imported " + plan.add.length + " shifts" + (nplan.add.length ? ", " + nplan.add.length + " notes" : "") + (adopt ? " and your open shift" : ""), "success");
      });
    });
  }

  function saveTomb(list) {
    meta.deletedShifts = list;
    var gone = shifts.filter(function (s) { return list.indexOf(s.id) >= 0 || (s.conflictOf && list.indexOf(s.conflictOf) >= 0); });
    shifts = shifts.filter(function (s) { return gone.indexOf(s) < 0; });
    enqueue(function () { return gone.reduce(function (p, s) { return p.then(function () { return db.deleteShift(s.id, list); }); }, db.setMeta("deletedShifts", list)); });
  }

  function deleteShift(id) {
    var sh = shifts.filter(function (s) { return s.id === id; })[0];
    if (!sh) return;
    var body = "<p>This removes the shift of <strong>" + dayLabel(sh.endedAt) + "</strong> (" + sh.pallets + " pallets, " + sh.trailers.length + " trailers) from this phone for good. It cannot be restored.</p><p>Backups made earlier still hold it, but importing them will skip it.</p>" +
      '<div class="field-group"><label class="field-label" for="cf-type">Type DELETE to confirm</label><input class="input" id="cf-type" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>';
    confirmBox("Delete this shift?", body, "Delete shift", true).then(function (ok) {
      if (!ok) return;
      if (($("cf-type").value || "").trim().toUpperCase() !== "DELETE") { toast("Not deleted. Type DELETE to confirm.", "warning"); return; }
      var list = (meta.deletedShifts || []).concat([id]);
      enqueue(function () { return db.deleteShift(id, list); }).then(function () {
        if (saveFailed) { toast("Could not delete the shift", "danger"); return; }
        meta.deletedShifts = list;
        shifts = shifts.filter(function (s) { return s.id !== id; });
        openShift = null; render(); toast("Shift deleted", "info");
      });
    });
  }

  function fmtMin(ms) { var m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60); return h ? h + " h " + (m % 60) + " min" : m + " min"; }

  function downShift(t) {
    var st = shiftRunning() && PC.start(L) ? PC.start(L) : t - 43200000;
    return LG.downIn(logs, st, t);
  }

  function putLog(rec, msg) {
    var i = logs.map(function (x) { return x.id; }).indexOf(rec.id);
    if (i >= 0) logs[i] = rec; else logs.push(rec);
    return enqueue(function () { return db.put("logs", rec); }).then(function () {
      if (saveFailed) { toast("Could not save that entry", "danger"); return false; }
      if (msg) toast(msg, "success");
      if (window.WSHPhoneLink) window.WSHPhoneLink.changed();
      render();
      return true;
    });
  }

  function renderLogTiles() {
    var od = LG.openDown(logs), op = logs.filter(function (r) { return r.kind === "reject" && r.status === "open"; }).length;
    function alertSpan(el, on, text) { el.innerHTML = (on ? icon("i-warning", "sm") : "") + esc(text); el.classList.toggle("on", !!on); }
    alertSpan($("tool-down-s"), od, od ? "Down: " + od.reason : "Why you stopped");
    alertSpan($("tool-reject-s"), op, op ? op + " open" : "None open");
    var scc = schedCfg();
    $("tool-sched-s").textContent = scc ? (function (n) { return n ? (n.now ? "On shift now" : "Next " + dayLabel(n.start)) : "Rotation and hours"; })(SC.next(scc, SC.overrides(logs), now())) : "Set up rotation";
  }

  function renderDown() {
    var t = now(), od = LG.openDown(logs), h = "";
    if (od) {
      h += '<div class="banner warning" id="dn-open">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Down: ' + esc(od.reason) + '</div><div class="b-text">Since ' + clock(od.start) + ' · <span class="m-mono" id="dn-el">' + M.fmt(t - od.start) + "</span></div></div></div>";
      h += '<button class="btn btn-primary m-wide m-action" id="dn-stop">' + icon("i-play") + "Back to work</button>";
      h += '<p class="field-help">Counting a pallet also ends downtime.</p>';
    } else {
      h += '<div class="card"><h2 class="form-title">Why are you stopped?</h2><p class="field-help">Tap a reason to start the clock.</p><div class="m-tiles">';
      LG.DOWN_REASONS.forEach(function (r) { h += '<button class="btn m-tile m-tile-s" data-dn="' + esc(r) + '"><b>' + esc(r) + "</b></button>"; });
      h += "</div></div>";
    }
    var d = downShift(t), title = shiftRunning() ? "This shift" : "Last 12 hours";
    h += '<div class="card" id="dn-sum"><h2 class="form-title">' + title + "</h2>";
    if (!d.list.length) h += '<p class="m-muted">' + icon("i-info", "sm") + " No downtime logged.</p>";
    else {
      h += '<dl class="kv m-kvp"><dt>Total</dt><dd class="m-mono">' + fmtMin(d.total) + "</dd><dt>Stops</dt><dd class=\"m-mono\">" + d.list.length + "</dd></dl>";
      var mx = d.byReason[0].ms;
      h += hbars(d.byReason.map(function (x) { return { label: esc(x.reason), value: x.ms, text: fmtMin(x.ms) }; }), mx);
      h += '<div class="m-table">';
      d.list.forEach(function (r) {
        var dur = (r.end == null ? t : r.end) - r.start;
        h += '<div class="m-trow m-dn-cols"><span>' + esc(r.reason) + '</span><span class="m-mono">' + clock(r.start) + " – " + (r.end == null ? "now" : clock(r.end)) + '</span><span class="m-c-num">' + fmtMin(dur) + "</span></div>";
      });
      h += "</div>";
    }
    h += "</div>";
    $("down-body").innerHTML = h;
  }

  var eqDraft = { answers: {}, note: "" }, eqOpen = null;
  function renderEquip() {
    var h = '<div class="card m-form"><h2 class="form-title">Equipment check</h2>';
    h += '<div class="field-group"><label class="field-label" for="eq-unit">Unit</label><input class="input" id="eq-unit" autocomplete="off" value="' + esc(eqDraft.unit != null ? eqDraft.unit : meta.lastUnit || "") + '"></div>';
    h += '<button class="btn m-wide m-action" id="eq-all">' + icon("i-check-circle") + "Mark all OK</button>";
    h += '<div class="m-eq-list">';
    LG.EQUIP_ITEMS.forEach(function (it) {
      var v = eqDraft.answers[it[0]];
      h += '<div class="m-eq-row"><span class="m-eq-l">' + esc(it[1]) + '</span><div class="m-seg" role="group" aria-label="' + esc(it[1]) + '">' +
        '<button class="btn' + "" + '" data-eq="' + it[0] + '" data-v="1" aria-pressed="' + (v === true) + '">' + icon("i-check", "sm") + "OK</button>" +
        '<button class="btn' + "" + '" data-eq="' + it[0] + '" data-v="0" aria-pressed="' + (v === false) + '">' + icon("i-x", "sm") + "Problem</button></div></div>";
    });
    h += "</div>";
    h += '<div class="field-group"><label class="field-label" for="eq-note">Note</label><textarea class="textarea" id="eq-note" rows="2">' + esc(eqDraft.note || "") + "</textarea></div>";
    var n = Object.keys(eqDraft.answers).length;
    h += '<button class="btn btn-primary m-wide m-action" id="eq-save">' + "Save check (" + n + " of " + LG.EQUIP_ITEMS.length + ")</button></div>";
    var hist = logs.filter(function (r) { return r.kind === "equip"; }).sort(function (a, b) { return b.at - a.at; }).slice(0, 30);
    h += '<div class="card" id="eq-hist"><h2 class="form-title">History</h2>';
    if (!hist.length) h += '<p class="m-muted">' + icon("i-info", "sm") + " No equipment checks saved yet.</p>";
    else {
      h += '<div class="m-table">';
      hist.forEach(function (r) {
        var res = LG.equipResult(r), open = eqOpen === r.id;
        var bd = res.problems.length ? '<span class="badge warning">' + icon("i-warning", "sm") + res.problems.length + " problem" + (res.problems.length === 1 ? "" : "s") + "</span>" : res.skipped.length ? '<span class="badge">' + icon("i-info", "sm") + res.skipped.length + " not checked</span>" : '<span class="badge success">' + icon("i-check-circle", "sm") + "OK</span>";
        h += '<div class="m-tr' + (open ? " open" : "") + '"><button class="m-trow m-eqh-cols m-li-tap" data-eqh="' + esc(r.id) + '" aria-expanded="' + open + '"><span>' + dayLabel(r.at) + " " + clock(r.at) + '</span><span>' + esc(r.unit || "–") + "</span>" + bd + "</button>";
        if (open) h += '<div class="m-tr-dt"><dl class="kv m-kvp">' + r.items.map(function (i) { return "<dt>" + esc(i.label) + "</dt><dd>" + (i.ok === true ? '<span class="badge success">' + icon("i-check", "sm") + "OK</span>" : i.ok === false ? '<span class="badge warning">' + icon("i-warning", "sm") + "Problem</span>" : '<span class="badge">Not checked</span>') + "</dd>"; }).join("") + (r.note ? "<dt>Note</dt><dd><span>" + esc(r.note) + "</span></dd>" : "") + "</dl></div>";
        h += "</div>";
      });
      h += "</div>";
    }
    h += "</div>";
    $("equip-body").innerHTML = h;
  }

  var rjShowDone = false, rjDraft = null;
  function renderReject() {
    var d = rjDraft || { lot: L.lotLabel || "", sticker: "", reason: LG.REJECT_REASONS[0], held: meta.lastHeld || "", note: "" };
    var h = '<div class="card m-form"><h2 class="form-title">Log a reject pallet</h2><p class="field-help">For the record only. Trailer, lot and shift counts do not change: the sticker goes on a good pallet.</p>';
    h += '<div class="m-form-2"><div class="field-group"><label class="field-label" for="rj-lot">Lot</label><input class="input m-input" id="rj-lot" inputmode="numeric" autocomplete="off" value="' + esc(d.lot) + '"></div>';
    h += '<div class="field-group"><label class="field-label" for="rj-st">Pallet #</label><input class="input m-input" id="rj-st" inputmode="numeric" autocomplete="off" value="' + esc(d.sticker) + '"></div></div>';
    h += '<div class="field-group"><label class="field-label" for="rj-rs">Reason</label><select class="select" id="rj-rs">' + LG.REJECT_REASONS.map(function (r) { return "<option" + (r === d.reason ? " selected" : "") + ">" + esc(r) + "</option>"; }).join("") + "</select></div>";
    h += '<div class="field-group"><label class="field-label" for="rj-held">Held where</label><input class="input" id="rj-held" autocomplete="off" value="' + esc(d.held) + '"></div>';
    h += '<div class="field-group"><label class="field-label" for="rj-note">Note</label><textarea class="textarea" id="rj-note" rows="2">' + esc(d.note) + "</textarea></div>";
    h += '<button class="btn btn-primary m-wide m-action" id="rj-save">' + icon("p-prohibit") + "Log reject</button></div>";
    var all = logs.filter(function (r) { return r.kind === "reject"; }).sort(function (a, b) { return b.at - a.at; });
    var op = all.filter(function (r) { return r.status === "open"; }), dn = all.filter(function (r) { return r.status !== "open"; });
    function row(r) {
      return '<div class="m-rj"><div class="m-rj-hd"><b>Lot ' + esc(r.lot || "–") + (r.sticker ? " · #" + esc(r.sticker) : "") + "</b>" + (r.status === "open" ? '<span class="badge warning">' + icon("i-warning", "sm") + "Open</span>" : '<span class="badge success">' + icon("i-check-circle", "sm") + "Resolved</span>") + '</div><div class="m-muted">' + esc(r.reason) + (r.held ? " · held at " + esc(r.held) : "") + " · " + dayLabel(r.at) + " " + clock(r.at) + "</div>" + (r.note ? "<div>" + esc(r.note) + "</div>" : "") +
        '<button class="btn m-action" data-rj="' + esc(r.id) + '" data-on="' + (r.status === "open" ? 1 : 0) + '">' + (r.status === "open" ? icon("i-check") + "Resolve" : icon("i-arrow-u-up-left") + "Reopen") + "</button></div>";
    }
    h += '<div class="card" id="rj-open"><h2 class="form-title">Open (' + op.length + ")</h2>" + (op.length ? op.map(row).join("") : '<p class="m-muted">' + icon("i-check-circle", "sm") + " No open rejects.</p>") + "</div>";
    if (dn.length) {
      h += '<button class="btn m-wide" id="rj-toggle">' + icon("i-folder") + (rjShowDone ? "Hide resolved" : "Resolved (" + dn.length + ")") + "</button>";
      if (rjShowDone) h += '<div class="card" id="rj-done">' + dn.map(row).join("") + "</div>";
    }
    $("reject-body").innerHTML = h;
  }

  function rjRead() { return { lot: $("rj-lot").value, sticker: $("rj-st").value, reason: $("rj-rs").value, held: $("rj-held").value, note: $("rj-note").value }; }

  function bindLogs() {
    $("down-body").addEventListener("click", function (e) {
      var b = e.target.closest("[data-dn]");
      if (b) { if (LG.openDown(logs)) return; putLog(LG.startDown(b.dataset.dn, now()), "Downtime started: " + b.dataset.dn); return; }
      if (e.target.closest("#dn-stop")) { var od = LG.openDown(logs); if (!od) return; var en = LG.endDown(od, now()); putLog(en, "Back to work. " + od.reason + ": " + fmtMin(en.end - en.start)); }
    });
    $("equip-body").addEventListener("input", function (e) {
      if (e.target.id === "eq-unit") eqDraft.unit = e.target.value;
      if (e.target.id === "eq-note") eqDraft.note = e.target.value;
    });
    $("equip-body").addEventListener("click", function (e) {
      var b = e.target.closest("[data-eq]");
      if (b) { var k = b.dataset.eq, v = b.dataset.v === "1"; if (eqDraft.answers[k] === v) delete eqDraft.answers[k]; else eqDraft.answers[k] = v; renderEquip(); return; }
      if (e.target.closest("#eq-all")) { LG.EQUIP_ITEMS.forEach(function (it) { eqDraft.answers[it[0]] = true; }); renderEquip(); return; }
      var hb = e.target.closest("[data-eqh]");
      if (hb) { eqOpen = eqOpen === hb.dataset.eqh ? null : hb.dataset.eqh; renderEquip(); return; }
      if (e.target.closest("#eq-save")) {
        if (!Object.keys(eqDraft.answers).length) { toast("Mark at least one item first", "warning"); return; }
        var unit = $("eq-unit").value.trim(), rec = LG.equipCheck(unit, eqDraft.answers, $("eq-note").value, now()), res = LG.equipResult(rec);
        if (unit && unit !== meta.lastUnit) { meta.lastUnit = unit; enqueue(function () { return db.setMeta("lastUnit", unit); }); }
        eqDraft = { answers: {}, note: "" };
        putLog(rec, res.problems.length ? "Saved with " + res.problems.length + " problem" + (res.problems.length === 1 ? "" : "s") + ". Report it before use." : "Check saved");
      }
    });
    $("reject-body").addEventListener("input", function () { rjDraft = rjRead(); });
    $("reject-body").addEventListener("change", function () { rjDraft = rjRead(); });
    $("reject-body").addEventListener("click", function (e) {
      if (e.target.closest("#rj-save")) {
        var v = rjRead();
        if (!v.lot.trim() && !v.sticker.trim()) { toast("Enter the lot or pallet number", "warning"); return; }
        var held = v.held.trim();
        if (held && held !== meta.lastHeld) { meta.lastHeld = held; enqueue(function () { return db.setMeta("lastHeld", held); }); }
        rjDraft = null;
        putLog(LG.reject(v, now()), "Reject logged. Counts unchanged.");
        return;
      }
      if (e.target.closest("#rj-toggle")) { rjShowDone = !rjShowDone; renderReject(); return; }
      var b = e.target.closest("[data-rj]");
      if (b) { var r = logs.filter(function (x) { return x.id === b.dataset.rj; })[0]; if (r) putLog(LG.setResolved(r, b.dataset.on === "1", now()), b.dataset.on === "1" ? "Marked resolved" : "Reopened"); }
    });
  }

  var SC = window.WSHSchedule, RC = window.WSHRecords, scWeek = null, scFrom = null, scPage = "main", scDraft = null, scEdit = null, scGuide = false;
  function fmtH(x) { return (Math.round(x * 10) / 10) + " h"; }
  function schedCfg() { return SC.norm(meta.schedule); }
  function workedList() {
    var l = shifts.filter(function (s) { return !s.archivedAt; }).map(function (s) { return { startedAt: s.startedAt, endedAt: M.workEnd(s) }; }), t = now(), e = stopAt();
    if (shiftRunning() && L.shiftStart) l.push({ startedAt: L.shiftStart, endedAt: e && t > e ? Math.max(e, M.lastWork(L) || 0) : t });
    return l;
  }
  function typeBadge(t) {
    var m = { day: ["info", "i-clock"], night: ["accent", "i-clock"], otday: ["warning", "i-plus"], otnight: ["warning", "i-plus"], off: ["", "i-minus"] }[t] || ["", "i-minus"];
    return '<span class="badge ' + m[0] + '">' + icon(m[1], "sm") + SC.TYPES[t] + "</span>";
  }
  function t12(hm) { var m = SC.mins(hm); if (m == null) return ""; var d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60); return d.toLocaleTimeString([], m % 60 ? { hour: "numeric", minute: "2-digit" } : { hour: "numeric" }); }
  function nextText(n) {
    if (!n) return "No shift in the next 10 weeks";
    return (n.now ? "" : dayLabel(n.start) + " · ") + SC.TYPES[n.plan.type] + " " + clock(n.start) + " – " + clock(n.end);
  }

  function mdy(k, o) { return SC.parse(k).toLocaleDateString([], o || { month: "short", day: "numeric" }); }
  function longDay(k) { return mdy(k, { weekday: "long", month: "long", day: "numeric" }); }
  function hrs(st, hours) { return t12(st) + " – " + t12(SC.hhmm(SC.mins(st) + hours * 60)); }
  function calGrid(from, n, cell) {
    var h = '<div class="m-cal">', today = SC.keyOf(now());
    for (var d = 0; d < 7; d++) h += '<span class="m-cal-h" aria-hidden="true">' + mdy(SC.add(from, d), { weekday: "short" }) + "</span>";
    for (var i = 0; i < n; i++) {
      var k = SC.add(from, i), c = cell(k, i);
      h += '<button type="button" class="m-cal-d ' + c.type + (k === today ? " today" : "") + (k < today ? " past" : "") + '" ' + c.attr + ' aria-label="' + esc(longDay(k) + (k === today ? ", today" : "") + ", " + SC.TYPES[c.type] + (c.edited ? ", changed" : "")) + '"><b>' + SC.parse(k).getDate() + (c.edited ? "*" : "") + "</b><small>" + SC.TYPES[c.type] + "</small></button>";
    }
    return h + "</div>";
  }

  function rotaForm(cfg) {
    var d = scDraft || (scDraft = Object.assign(SC.draft(cfg, SC.keyOf(now()), SC.partial(meta.schedule)), { brush: "D", times: false })), w = d.len / 7;
    var h = '<div class="card m-form" id="sc-setup"><h2 class="form-title">' + (cfg ? "Change your rotation" : "Set your rotation") + "</h2>";
    h += '<p class="m-step"><b>1.</b> Pick a shift, then tap the dates you work it.</p><div class="m-pick m-pick-3" role="group" aria-label="Shift to mark">';
    [["D", "i-clock"], ["N", "i-clock"], ["O", "i-minus"]].forEach(function (b) {
      h += '<button class="btn m-pick-b" type="button" data-brush="' + b[0] + '" aria-pressed="' + (d.brush === b[0]) + '">' + icon(d.brush === b[0] ? "i-check" : b[1], "sm") + SC.TYPES[SC.letterType(b[0])] + "</button>";
    });
    h += '</div><div id="sc-pat">' + calGrid(d.from, d.len, function (k, i) { return { type: SC.letterType(d.days[i]), attr: 'data-pat="' + i + '"' }; }) + "</div>";
    h += '<p class="m-step"><b>2.</b> Then it repeats every</p><div class="m-stepper"><button class="btn m-appbar-btn" type="button" id="sc-wk-less" aria-label="One week less"' + (w <= 1 ? " disabled" : "") + ">" + icon("i-minus") + '</button><b id="sc-wk" aria-live="polite">' + w + (w === 1 ? " week" : " weeks") + '</b><button class="btn m-appbar-btn" type="button" id="sc-wk-more" aria-label="One week more"' + (w >= SC.MAX_WEEKS ? " disabled" : "") + ">" + icon("i-plus") + "</button></div>";
    var nx = SC.after(d, 3);
    h += '<p class="m-step"><b>3.</b> Check the next shifts after that</p><div id="sc-check">' + (nx.length ? nx.map(function (x) { return "<p><b>" + mdy(x.date, { weekday: "short", month: "short", day: "numeric" }) + "</b> · " + SC.TYPES[x.type] + "</p>"; }).join("") : '<p class="m-muted">Shows here once you mark a shift.</p>') + "</div>";
    if (d.times) h += '<div class="m-form-2"><div class="field-group"><label class="field-label" for="sc-ds">Day shift starts</label><input class="input" type="time" id="sc-ds" value="' + esc(d.dayStart) + '"></div><div class="field-group"><label class="field-label" for="sc-ns">Night shift starts</label><input class="input" type="time" id="sc-ns" value="' + esc(d.nightStart) + '"></div></div>';
    else h += '<div class="m-pair"><span id="sc-times-now">Day ' + hrs(d.dayStart, d.hours) + "<br>Night " + hrs(d.nightStart, d.hours) + '</span><button class="btn" type="button" id="sc-times-t">Change times</button></div>';
    h += '<div class="m-btnrow">' + (cfg ? '<button class="btn m-action" id="sc-setup-cancel">Cancel</button>' : "") + '<button class="btn btn-primary m-action grow" id="sc-setup-save">' + "Save rotation</button></div>";
    return h + (cfg ? '<p class="field-help">Single days you changed on the calendar stay changed.</p>' : "") + "</div>";
  }

  function schedMain(cfg) {
    var t = now(), today = SC.keyOf(t), ovr = SC.overrides(logs), n = SC.next(cfg, ovr, t), from = scFrom || SC.weekStart(today), to = SC.add(from, 27);
    var h = '<div class="card" id="sc-next"><h2 class="form-title">' + (n && n.now ? "On shift now" : "Next shift") + "</h2><p><b>" + esc(nextText(n)) + "</b></p>";
    if (n && !n.now) h += '<p class="m-muted">' + icon("i-clock", "sm") + " Starts in " + fmtMin(n.start - t) + "</p>";
    if (n && n.now) { var n2 = SC.next(cfg, ovr, n.end); if (n2) h += '<p class="m-muted">Next: ' + esc(dayLabel(n2.start) + " · " + SC.TYPES[n2.plan.type] + " " + clock(n2.start)) + "</p>"; }
    h += '</div><div class="card" id="sc-cal"><div class="m-card-head"><button class="btn m-appbar-btn" id="sc-cal-prev" aria-label="Previous 4 weeks">' + icon("i-caret-left") + '</button><h2 class="form-title">' + mdy(from) + " – " + mdy(to) + '</h2><button class="btn m-appbar-btn" id="sc-cal-next" aria-label="Next 4 weeks">' + icon("i-caret-right") + "</button></div>";
    h += calGrid(from, 28, function (k) { var p = SC.plan(cfg, ovr, k); return { type: p.type, edited: p.src === "edit", attr: 'data-scd="' + k + '"' }; });
    h += '<p class="field-help">Tap a day to change it. * marks a day you changed.</p></div>';
    var wk = SC.summary(cfg, ovr, workedList(), SC.weekStart(today), 7).total;
    h += '<button class="btn m-wide" id="sc-settings">' + icon("p-calendar-dots") + "Change my rotation</button>";
    h += '<button class="btn m-wide m-linkrow" id="sc-hours"><span>Hours: ' + fmtH(wk.sched + wk.schedOT) + " this week</span>" + icon("i-caret-right") + "</button>";
    return h + '<button class="btn m-wide m-linkrow" id="sc-auto-go"><span>Auto start and alerts: ' + (autoOn() ? "On" : "Off") + "</span>" + icon("i-caret-right") + "</button>";
  }

  function schedHours(cfg) {
    var h = "", today = SC.keyOf(now()), ovr = SC.overrides(logs);
    var ws = scWeek || SC.weekStart(today), wk = SC.summary(cfg, ovr, workedList(), ws, 7);
    h += '<div class="card" id="sc-week"><div class="m-card-head"><button class="btn m-appbar-btn" id="sc-prev" aria-label="Previous week">' + icon("i-caret-left") + '</button><h2 class="form-title">Week of ' + new Date(SC.parse(ws)).toLocaleDateString([], { month: "short", day: "numeric" }) + '</h2><button class="btn m-appbar-btn" id="sc-next-w" aria-label="Next week">' + icon("i-caret-right") + "</button></div><div class=\"m-table\">";
    wk.rows.forEach(function (r) {
      var p = r.plan, d = SC.parse(r.date), isT = r.date === today;
      h += '<button class="m-trow m-sc-cols m-li-tap' + (isT ? " m-sc-today" : "") + '" data-scd="' + r.date + '" aria-label="' + esc(d.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }) + ", " + SC.TYPES[p.type]) + '"><span class="m-sc-d"><b>' + d.toLocaleDateString([], { weekday: "short" }) + "</b><small>" + d.toLocaleDateString([], { month: "short", day: "numeric" }) + "</small></span><span>" + typeBadge(p.type) + (p.src === "edit" ? '<small class="m-muted"> edited</small>' : "") + (isT ? '<small class="m-muted"> today</small>' : "") + '</span><span class="m-mono">' + (p.type === "off" ? "" : t12(p.start) + " – " + t12(p.end)) + '</span><span class="m-c-num">' + (r.worked ? fmtH(r.worked) : "") + "</span></button>";
    });
    h += '</div><p class="field-help">The right column is hours you worked. Tap a day to change it.</p></div>';
    function hoursCard(id, title, s) {
      var tt = s.total;
      return '<div class="card" id="' + id + '"><h2 class="form-title">' + title + '</h2><div class="m-table"><div class="m-table-head m-hr-cols"><span></span><span class="r">Scheduled</span><span class="r">Worked</span></div>' +
        '<div class="m-trow m-hr-cols"><span>Regular</span><span class="m-c-num">' + fmtH(tt.sched) + '</span><span class="m-c-num">' + fmtH(tt.worked) + "</span></div>" +
        '<div class="m-trow m-hr-cols"><span>OT</span><span class="m-c-num">' + fmtH(tt.schedOT) + '</span><span class="m-c-num">' + fmtH(tt.workedOT) + "</span></div>" +
        '<div class="m-trow m-hr-cols"><b>Total</b><b class="m-c-num">' + fmtH(tt.sched + tt.schedOT) + '</b><b class="m-c-num">' + fmtH(tt.worked + tt.workedOT) + "</b></div></div></div>";
    }
    h += hoursCard("sc-hours-w", "Hours this week", wk);
    var ps = SC.periodStart(cfg, ws);
    h += hoursCard("sc-hours-p", "Hours this rotation (" + new Date(SC.parse(ps)).toLocaleDateString([], { month: "short", day: "numeric" }) + " – " + new Date(SC.parse(SC.add(ps, cfg.pattern.length - 1))).toLocaleDateString([], { month: "short", day: "numeric" }) + ")", SC.summary(cfg, ovr, workedList(), ps, cfg.pattern.length));
    h += '<p class="field-help">Worked hours come from your shift start and end. Hours on an OT or off day count as OT.</p>';
    return h;
  }

  function renderSched() {
    var cfg = schedCfg();
    $("sched-body").innerHTML = !cfg || scPage === "rota" ? rotaForm(cfg) : scPage === "schours" ? schedHours(cfg) : scPage === "scauto" ? autoCard(cfg) : schedMain(cfg);
  }

  function autoCard(cfg) {
    var on = autoOn(), da = SC.alertTime(cfg.dayStart, 15), na = SC.alertTime(cfg.nightStart, 15);
    var h = '<div class="card" id="sc-auto"><h2 class="form-title">Start and end from the schedule</h2>';
    h += '<div class="switch-row m-switch" id="sc-auto-row"><button class="switch" role="switch" aria-checked="' + on + '" id="sc-auto-sw" aria-labelledby="sc-auto-l"></button><span id="sc-auto-l">Auto start and end</span><span class="switch-state">' + (on ? "On" : "Off") + "</span></div>";
    h += '<p class="field-help">Opening the app from an hour before a scheduled shift goes straight to shift setup. After the scheduled end, it asks to end the shift at that time, continue it or correct the times. Off days do nothing.</p>';
    h += '<button class="btn m-wide m-action" id="sc-guide-t" aria-expanded="' + scGuide + '">' + icon(scGuide ? "i-caret-up" : "i-caret-down") + "Shift-start alert on iPhone</button>";
    if (scGuide) {
      h += '<div id="sc-guide"><p class="field-help">The Shortcuts app opens Shift Buddy at shift time. No signal needed. Set it up once for each start time.</p><ol class="m-guide">';
      h += "<li>Open the <b>Shortcuts</b> app and tap <b>Automation</b>, then <b>+</b> (New Automation).</li>";
      h += "<li>Choose <b>Time of Day</b>. Set <b class=\"m-mono\">" + esc(t12(da)) + "</b>, repeat <b>Daily</b>, and pick <b>Run Immediately</b>. Tap <b>Next</b>.</li>";
      h += "<li>Tap <b>New Blank Automation</b>, add the <b>Open App</b> action, tap <b>App</b> and pick <b>Shift Buddy</b>. Tap <b>Done</b>.</li>";
      h += "<li>Repeat for night shift at <b class=\"m-mono\">" + esc(t12(na)) + "</b>.</li>";
      h += "<li>Optional: one more at each shift end time (" + esc(t12(SC.hhmm(SC.mins(cfg.dayStart) + cfg.hours * 60))) + " and " + esc(t12(SC.hhmm(SC.mins(cfg.nightStart) + cfg.hours * 60))) + ") so the app asks to end the shift on time.</li>";
      h += "</ol>";
      h += '<div class="banner info" role="note">' + icon("i-info") + '<div class="b-body"><div class="b-title">If Shift Buddy is not in the Open App list</div><div class="b-msg">Use the <b>Show Notification</b> action instead, with the text "Shift starts. Open Shift Buddy." Then open the app from the Home Screen. Do not use Open URL: it opens Safari, which keeps separate data from the installed app.</div></div></div>';
      h += '<p class="field-help">The automation runs every day. On off days the app just opens Home.</p></div>';
    }
    return h + "</div>";
  }

  function openSchedDay(date) {
    var cfg = schedCfg(), p = SC.plan(cfg, SC.overrides(logs), date), rot = SC.base(cfg, date), w = SC.workedOn(workedList(), date);
    scEdit = { orig: date, src: p.src, type: p.type, more: false };
    $("sc-t").textContent = longDay(date);
    $("sc-rot").textContent = "Rotation: " + SC.TYPES[rot.type] + (w ? " · Worked " + fmtH(w) : "");
    $("sc-date").value = date;
    $("sc-start").value = p.start || cfg.dayStart;
    $("sc-end").value = p.end || SC.hhmm(SC.mins(cfg.dayStart) + cfg.hours * 60);
    $("sc-note").value = p.note || "";
    $("sc-reset").hidden = p.src !== "edit";
    scDayShow();
    $("dlg-sched").returnValue = "";
    window.DSPanel.open($("dlg-sched"), { opener: document.activeElement });
  }

  function scDayShow() {
    var off = scEdit.type === "off", note = $("sc-note").value.trim();
    document.querySelectorAll("[data-sct]").forEach(function (b) {
      var on = b.dataset.sct === scEdit.type;
      b.setAttribute("aria-pressed", String(on));
      b.innerHTML = (on ? icon("i-check", "sm") : "") + SC.TYPES[b.dataset.sct];
    });
    $("sc-sum").hidden = scEdit.more;
    $("sc-more").hidden = !scEdit.more;
    $("sc-times").hidden = off;
    $("sc-sum-t").textContent = (off ? "No shift" : t12($("sc-start").value) + " – " + t12($("sc-end").value)) + (note ? " · " + note : "");
  }

  function scPick(t) {
    var cfg = schedCfg();
    scEdit.type = t;
    if (t !== "off") { var st = t === "night" || t === "otnight" ? cfg.nightStart : cfg.dayStart; $("sc-start").value = st; $("sc-end").value = SC.hhmm(SC.mins(st) + cfg.hours * 60); }
    scDayShow();
  }

  function saveSchedDay() {
    var e = scEdit, d = $("sc-date").value, t = e.type, st = $("sc-start").value, en = $("sc-end").value, note = $("sc-note").value.trim(), recs = [], tm = now(), cfg = schedCfg(), ovr = SC.overrides(logs);
    if (!SC.valid(d)) { toast("Pick a date", "warning"); return; }
    if (t !== "off" && (SC.mins(st) == null || SC.mins(en) == null)) { toast("Enter start and end times", "warning"); return; }
    var prev = function (k) { return ovr[k] ? { revs: ovr[k].revs } : {}; }, b = SC.base(cfg, d);
    var same = !note && t === b.type && (t === "off" || st === b.start && en === b.end), was = SC.plan(cfg, ovr, d).src === "edit";
    if (!same || was) recs.push(SC.editRec(d, Object.assign(prev(d), same ? { type: "rot" } : { type: t, start: st, end: en, note: note }), tm));
    if (e.orig !== d) recs.push(SC.editRec(e.orig, Object.assign(prev(e.orig), { type: "off", note: "Moved to " + d }), tm));
    if (!recs.length) return;
    recs.reduce(function (pr, r) { return pr.then(function () { return putLog(r); }); }, Promise.resolve()).then(function () { toast(e.orig !== d ? "Shift moved" : "Day saved", "success"); });
  }

  function renderRecords() {
    var g = shiftGoal(), r = RC.compute(shifts, g), h = "";
    if (!r.shifts) { $("rec-body").innerHTML = '<div class="card m-empty">' + icon("i-info", "sm") + " Records start after your first saved shift.</div>"; return; }
    var tot = M.shiftPallets(L);
    h += '<div class="card" id="rec-best"><h2 class="form-title">Personal bests</h2><dl class="kv m-kvp">';
    h += "<dt>Most pallets</dt><dd><span><b>" + r.best.value + "</b> · " + dayLabel(r.best.at) + "</span></dd>";
    if (r.bestPph) h += "<dt>Best pallets/hr</dt><dd><span><b>" + Math.round(r.bestPph.value) + "</b> · " + dayLabel(r.bestPph.at) + "</span></dd>";
    if (r.fastest) h += "<dt>Fastest trailer</dt><dd><span><b>" + M.fmt(r.fastest.value) + "</b> · trailer " + esc(r.fastest.trailer) + ", " + dayLabel(r.fastest.at) + "</span></dd>";
    h += "<dt>Most trailers</dt><dd><span><b>" + r.most.value + "</b> · " + dayLabel(r.most.at) + "</span></dd></dl>";
    if (shiftRunning()) h += "<p>" + (tot > r.best.value ? '<span class="badge success">' + icon("i-trophy", "sm") + "New best this shift: " + tot + " pallets</span>" : '<span class="badge">' + icon("i-trophy", "sm") + (r.best.value - tot + 1) + " more pallets to beat your best</span>") + "</p>";
    h += "</div>";
    h += '<div class="card" id="rec-streak"><h2 class="form-title">Goal streak</h2><dl class="kv m-kvp"><dt>Current</dt><dd><span><b>' + r.streak + "</b> shift" + (r.streak === 1 ? "" : "s") + " at " + g + "+ pallets</span></dd><dt>Best</dt><dd><span><b>" + r.bestStreak + "</b> shift" + (r.bestStreak === 1 ? "" : "s") + (r.bestStreakEnd ? " · ended " + dayLabel(r.bestStreakEnd) : "") + "</span></dd></dl><p class=\"field-help\">Counts saved shifts that reached your shift goal (" + g + ", set in Settings).</p></div>";
    h += '<div class="card" id="rec-tot"><h2 class="form-title">All time</h2><dl class="kv m-kvp"><dt>Shifts</dt><dd class="m-mono">' + r.shifts + '</dd><dt>Pallets</dt><dd class="m-mono">' + r.pallets.toLocaleString("en-US") + '</dd><dt>Trailers</dt><dd class="m-mono">' + r.trailers + "</dd></dl></div>";
    $("rec-body").innerHTML = h;
  }

  function bindSched() {
    $("sched-body").addEventListener("input", function (e) {
      if (!scDraft) return;
      if (e.target.id === "sc-ds") scDraft.dayStart = e.target.value;
      if (e.target.id === "sc-ns") scDraft.nightStart = e.target.value;
    });
    function redraw(sel) { renderSched(); var f = document.querySelector(sel); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    $("sched-body").addEventListener("click", function (e) {
      if (e.target.closest("#sc-setup-save")) {
        if (!SC.validPattern(SC.draftPattern(scDraft))) { toast("Mark at least one day or night shift", "warning"); return; }
        var c = SC.commit(meta.schedule, scDraft);
        meta.schedule = c; scDraft = null; scFrom = null; if (top().r === "rota") back();
        enqueue(function () { return db.setMeta("schedule", c); }).then(function () { if (!saveFailed) toast("Rotation saved", "success"); render(); });
        return;
      }
      var br = e.target.closest("[data-brush]");
      if (br) { scDraft.brush = br.dataset.brush; redraw('[data-brush="' + scDraft.brush + '"]'); return; }
      var pd = e.target.closest("[data-pat]");
      if (pd) {
        var pi = +pd.dataset.pat;
        scDraft.days[pi] = scDraft.days[pi] === scDraft.brush ? "O" : scDraft.brush;
        redraw('[data-pat="' + pi + '"]');
        return;
      }
      var less = e.target.closest("#sc-wk-less"), more = e.target.closest("#sc-wk-more");
      if (less || more) { scDraft.len = Math.max(7, Math.min(SC.MAX_WEEKS * 7, scDraft.len + (more ? 7 : -7))); redraw(more ? "#sc-wk-more" : "#sc-wk-less"); return; }
      if (e.target.closest("#sc-times-t")) { scDraft.times = true; redraw("#sc-ds"); return; }
      if (e.target.closest("#sc-setup-cancel")) { scDraft = null; back(); return; }
      if (e.target.closest("#sc-settings")) { go("rota"); return; }
      if (e.target.closest("#sc-hours")) { scWeek = null; go("schours"); return; }
      if (e.target.closest("#sc-auto-go")) { go("scauto"); return; }
      var cp = e.target.closest("#sc-cal-prev"), cn = e.target.closest("#sc-cal-next");
      if (cp || cn) { scFrom = SC.add(scFrom || SC.weekStart(SC.keyOf(now())), cn ? 28 : -28); redraw(cn ? "#sc-cal-next" : "#sc-cal-prev"); return; }
      if (e.target.closest("#sc-prev")) { scWeek = SC.add(scWeek || SC.weekStart(SC.keyOf(now())), -7); renderSched(); return; }
      if (e.target.closest("#sc-next-w")) { scWeek = SC.add(scWeek || SC.weekStart(SC.keyOf(now())), 7); renderSched(); return; }
      if (e.target.closest("#sc-guide-t")) { scGuide = !scGuide; renderSched(); return; }
      if (e.target.closest("#sc-auto-row")) {
        var v = !autoOn();
        enqueue(function () { return db.setMeta("autoShift", v); }).then(function () {
          if (saveFailed) { toast("Could not save the setting", "danger"); return; }
          meta.autoShift = v; render(); toast("Auto start and end " + (v ? "on" : "off"), "info");
        });
        return;
      }
      var d = e.target.closest("[data-scd]");
      if (d) openSchedDay(d.dataset.scd);
    });
    $("dlg-sched").addEventListener("click", function (e) { var b = e.target.closest("[data-sct]"); if (b) scPick(b.dataset.sct); });
    $("sc-more-t").onclick = function () { scEdit.more = true; scDayShow(); };
    $("sc-reset").onclick = function () {
      var k = scEdit && scEdit.orig; if (!k) return;
      var o = SC.overrides(logs)[k];
      putLog(SC.editRec(k, { type: "rot", revs: o ? o.revs : [] }, now()), "Back to the rotation");
      $("dlg-sched").close();
    };
    $("dlg-sched").addEventListener("close", function () { if ($("dlg-sched").returnValue === "ok") saveSchedDay(); });
  }

  function fmtBytes(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + " GB" : n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }

  function storageMeter(e) {
    var q = e.quota || 0, pct = q ? e.usage / q * 100 : 0;
    return '<div class="m-meter"><div class="progress-meta"><span>Space used</span><span>' + fmtBytes(e.usage) + (q ? " of " + fmtBytes(q) : "") + "</span></div>" + (q ? '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '" aria-label="Storage used"><div style="width:' + Math.max(1, Math.min(100, pct)).toFixed(1) + '%"></div></div><p class="m-muted">' + (pct < 0.1 ? "Less than 0.1" : pct.toFixed(1)) + "% of what this phone allows the app</p>" : "") + "</div>";
  }

  function refreshStorage() {
    var el = $("storage-status");
    if (!navigator.storage || !navigator.storage.persisted) { el.innerHTML = '<p class="m-muted">' + icon("i-info", "sm") + "This browser does not report storage status.</p>"; $("persist-btn").hidden = true; return; }
    Promise.all([navigator.storage.persisted(), navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve(null)]).then(function (r) {
      var p = r[0], e = r[1];
      el.innerHTML = '<p class="m-status ' + (p ? "ok" : "warn") + '">' + (p ? icon("i-lock", "sm") + "Persistent: the phone will not clear this data on its own" : icon("i-warning", "sm") + "Not persistent yet: the phone may clear data under storage pressure. Back up regularly.") + "</p>" +
        (e && e.usage != null ? storageMeter(e) : "");
      $("persist-btn").hidden = p;
    });
  }

  var persistAsked = false;
  function requestPersist(force) {
    if ((persistAsked && !force) || !navigator.storage || !navigator.storage.persist) return Promise.resolve(false);
    persistAsked = true;
    return navigator.storage.persist().then(function (g) { if (tool === "settings") refreshStorage(); return g; }, function () { return false; });
  }

  function legacyLocal() {
    try {
      var a = localStorage.getItem(X.PROTO_LIVE), b = localStorage.getItem(X.PROTO_SHIFTS);
      if (!a && !b) return null;
      var o = {}; o[X.PROTO_LIVE] = a; o[X.PROTO_SHIFTS] = b;
      return JSON.stringify(o);
    } catch (e) { return null; }
  }

  function bind() {
    document.querySelectorAll("[data-app]").forEach(function (b) { b.onclick = function () { openApp(b.dataset.app); }; });
    document.querySelectorAll("[data-tab]").forEach(function (b) { b.onclick = function () { openApp(b.dataset.tab); }; });
    document.querySelectorAll("[data-swap]").forEach(function (b) { b.onclick = function () { if (b.dataset.swap !== top().r) go(b.dataset.swap, true); }; });
    $("dock-back").onclick = back;
    $("app").addEventListener("click", function (e) {
      var g = e.target.closest("[data-go]");
      if (g) { if (g.dataset.go === "last") openLast(); else openApp(g.dataset.go); }
    });
    $("add1").onclick = function () { add(1); };
    $("add5").onclick = function () { add(5); };
    $("undo").onclick = function () {
      var s = undo.pop(); if (!s) return;
      L = M.keepTimes(JSON.parse(s), L); save(); render(); buzz(15);
    };
    $("close").onclick = function () {
      push();
      var t = M.closeTrailer(L, now());
      if (!t) { undo.pop(); return; }
      save(); render(); buzz([40, 60, 40]);
      afterFinish(t);
    };
    $("trbtn").onclick = function () { openEdit("trailer", { title: "Trailers", sub: "Set the current trailer and, if you know it, the next one.", l1: "Current trailer #", v1: L.trailer, num1: true, l2: "Next trailer # (optional)", v2: L.nextTrailer || "", ld1: "Current door", d1: L.door || "", ld2: "Next door", d2: L.nextDoor || "" }); };
    $("lotbtn").onclick = function () {
      if (L.needLot) { askLot(); return; }
      openEdit("lot", { title: "Lot and pallet", sub: "Fix the lot number or the next pallet number.", l1: "Lot number", v1: L.lotLabel, l2: "Next pallet # (1–" + L.lsz + ")", v2: L.used + 1 });
    };
    $("newlot").onclick = function () {
      if (L.needLot) { askLot(); return; }
      var nx = M.peekNext(L, L.lotLabel);
      openEdit("newlot", { title: "Next lot", sub: "Ends this lot and starts the one below.", l1: "Lot number", v1: nx || "", ph: M.nextLabel(L.lotLabel), l2: "First pallet #", v2: nx ? (L.lotUsed[nx] || 0) + 1 : 1, ok: "Start lot" });
    };
    $("ov-i").addEventListener("input", function () {
      if (ovMode === "newlot" || ovMode === "needlot") {
        var u = L.lotUsed[this.value.trim()];
        $("ov-j").value = u != null ? Math.min(u, L.lsz - 1) + 1 : 1;
      }
    });
    $("ov-i").addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !$("ov-w2").hidden) { e.preventDefault(); $("ov-j").focus(); $("ov-j").select(); }
    });
    $("ov-form").addEventListener("submit", function (e) {
      var v = e.submitter ? e.submitter.value : "ok";
      if (v === "cancel") return;
      if (!commitEdit()) { e.preventDefault(); $("ov-i").focus(); }
    });
    $("dlg-edit").addEventListener("close", function () { ovMode = null; });
    $("flow-next").onclick = flowNext;
    $("app").addEventListener("input", function (e) {
      if (!inFlow() || !e.target.id || !e.target.closest("#tool-home") || e.target.type === "checkbox") return;
      flow.v[e.target.id] = e.target.value;
      saveFlow();
    });
    $("inv-list").addEventListener("input", renderInvState);
    $("home-tdone").addEventListener("change", function (e) { if (e.target.dataset.dep && flow) { flow.dep[e.target.dataset.dep] = e.target.checked; saveFlow(); buzz(8); } });
    $("dn-tr").addEventListener("input", renderFlowNext);
    $("dn-lot").addEventListener("input", function () { var u = L.lotUsed[this.value.trim()]; $("dn-st").value = u != null ? Math.min(u, L.lsz - 1) + 1 : 1; if (flow) { flow.v["dn-st"] = $("dn-st").value; saveFlow(); } });
    $("pre-skip").onclick = function () { go("s-lots"); };
    $("sl-add-btn").onclick = function () { if (!addStartLot($("sl-add").value)) $("sl-add").focus(); };
    $("sl-add").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addStartLot(this.value); } });
    $("home-slots").addEventListener("click", function (e) {
      var a = e.target.closest("[data-sla]"), x = e.target.closest("[data-slx]");
      if (a) addStartLot(a.dataset.sla);
      if (x) { flow.lots.splice(+x.dataset.slx, 1); renderStartLots(); }
    });
    $("nt-none").onclick = function () { finishShift(false); };
    $("savelist").onclick = function () {
      push();
      var msg = M.saveList(L, $("lotta").value);
      $("lotta").blur();
      save(); render(); toast(msg, "success"); buzz(15);
    };
    function addLot() {
      var inp = $("lot-add"), v = inp.value.trim();
      if (!v) { inp.focus(); return; }
      if (L.lots.indexOf(v) >= 0) { toast("Lot " + v + " is already in the list", "warning"); inp.select(); return; }
      push();
      var msg = M.saveList(L, L.lots.concat([v]).join("\n"));
      inp.value = "";
      save(); render(); buzz(12);
      toast(msg === "Lot list saved" ? "Added lot " + v : msg, "success");
      inp.focus();
    }
    $("lot-add-btn").onclick = addLot;
    $("lot-add").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addLot(); } });
    $("lot-text-toggle").onclick = function () {
      var h = !$("lot-text").hidden;
      $("lot-text").hidden = h;
      $("lot-text-toggle").textContent = h ? "Edit the whole list as text" : "Hide text editor";
      if (!h) $("lotta").value = L.lots.join("\n");
    };
    $("lotlist").addEventListener("click", function (e) {
      var rm = e.target.closest("[data-rm]");
      if (rm) {
        var lr = L.lots[parseInt(rm.dataset.rm, 10)];
        if (lr == null) return;
        push(); L.lots.splice(parseInt(rm.dataset.rm, 10), 1); save(); render(); toast("Removed lot " + lr + ". Undo on Count puts it back.", "info");
        return;
      }
      var b = e.target.closest("button.m-lot"); if (!b) return;
      var l = L.lots[parseInt(b.dataset.i, 10)];
      if (l == null || (l === L.lotLabel && !L.needLot)) return;
      push(); M.switchLot(L, l); save(); render(); buzz(15);
      toast("Lot " + l + " now  ·  pallet #" + (L.used + 1) + " next", "info");
      go("count");
    });
    $("goal-save").onclick = function () {
      var g = parseInt($("s-goal").value, 10), hr = parseFloat($("s-hours").value);
      if (!(g > 0)) { toast("Enter the pallets you aim to load in a shift", "warning"); return; }
      if (!(hr > 0 && hr <= 24)) { toast("Enter a shift length from 1 to 24 hours", "warning"); return; }
      document.activeElement.blur();
      enqueue(function () { return db.setMeta("shiftGoal", g).then(function () { return db.setMeta("shiftHours", hr); }); }).then(function () {
        if (saveFailed) { toast("Could not save the goal. Try again.", "danger"); return; }
        meta.shiftGoal = g; meta.shiftHours = hr; render(); toast("Goal " + g + " pallets in " + hr + " hours", "success");
      });
    };
    $("apply").onclick = function () {
      function n(id, min) { var x = parseInt($(id).value, 10); return isNaN(x) ? min : Math.max(min, x); }
      push();
      M.applySetup(L, { tsz: n("s-tsz", 1), lsz: n("s-lsz", 1), trailer: n("s-tr", 1), lot: $("s-lot").value.trim(), used: n("s-used", 0), cnt: n("s-cnt", 0) }, now());
      document.activeElement.blur();
      save(); render(); toast("Position saved", "success"); go("count");
    };
    document.addEventListener("change", function (e) {
      var t = e.target;
      if (t.dataset && t.dataset.k && t.dataset.id) { L.checks[t.dataset.k][t.dataset.id] = t.checked; save(); render(); buzz(8); }
    });
    document.querySelectorAll("[data-reset]").forEach(function (b) {
      b.onclick = function () {
        confirmBox("Reset " + b.dataset.reset + "-shift check?", "<p>Unchecks every item in this list for the current shift.</p>", "Reset check", false).then(function (ok) {
          if (!ok) return; push(); L.checks[b.dataset.reset] = {}; save(); render();
        });
      };
    });
    function endShift() {
      if (M.isEmpty(L)) {
        confirmBox("Start a new shift?", "<p>Nothing was counted this shift, so there is nothing to save. Your lot list and shift checks start fresh.</p>", "Start new shift", false).then(function (ok) { if (ok) closeShift("saved").then(function () { toast("New shift started", "info"); }); });
        return;
      }
      startEnd();
    }
    $("home-end").onclick = endShift;
    $("rev-body").addEventListener("click", function (e) {
      if (e.target.closest("#rev-save")) finishShift(false);
      else if (e.target.closest("#rev-move")) { flow.move = !flow.move; saveFlow(); renderReview(); }
      else if (e.target.closest("#rev-times")) askTimes(flow.at, function (r) {
        if (!r) return;
        if (r.over) { flow.at = L.shiftEnd; flow.stop = true; saveFlow(); renderReview(); }
        else go("count");
      });
    });
    document.querySelectorAll("[data-tr]").forEach(function (b) { b.onclick = function () { trRange = b.dataset.tr; renderTrends(); }; });
    document.querySelectorAll("[data-lm]").forEach(function (b) { b.onclick = function () { logMode = b.dataset.lm; render(); }; });
    $("exall").onclick = function () { exportCsv(sortedShifts(false), "shift-buddy-shifts-" + M.ymd(now()) + ".csv"); };
    $("export-csv").onclick = $("exall").onclick;
    $("toggle-arch").onclick = function () { showArch = !showArch; render(); };
    $("rm-toggle").onclick = function () { showRm = !showRm; render(); };
    $("home-start").onclick = function () {
      if (shiftRunning()) { go("count"); return; }
      startSetup();
    };
    $("set-chart").addEventListener("click", function (e) {
      var t = e.target;
      if (t.closest("#pj-edit")) { chartEdit = true; renderSetChart(); return; }
      if (t.closest("#pj-cancel")) { chartEdit = false; renderSetChart(); return; }
      if (t.closest("#pj-check")) { chartCheck = !chartCheck; renderSetChart(); return; }
      var c = null;
      if (t.closest("#pj-save")) {
        c = PJ.normChart({ bags: $("pj-bags").value, lbs: $("pj-lbs").value });
        if (!c) { toast("Enter bags per pallet and lbs per pallet", "warning"); return; }
      } else return;
      enqueue(function () { return db.setMeta("weightChart", c); }).then(function () {
        if (saveFailed) { toast("Could not save the chart", "danger"); return; }
        meta.weightChart = c; chartEdit = false; renderSetChart(); toast("Weight chart saved", "success");
      });
    });
    $("home-proj").addEventListener("click", function (e) {
      var t = e.target;
      var r = t.closest("[data-pj]");
      if (r) { pjOpen = pjOpen === r.dataset.pj ? null : r.dataset.pj; renderProj(); return; }
      var bc = t.closest("[data-bol]");
      if (bc) {
        copyBol(bolIndex[bc.dataset.bol]);
      }
    });
    $("tool-home").addEventListener("click", function (e) {
      if (e.target.closest("#auto-go")) { startSetup(); return; }
      if (e.target.closest("#inv-setup")) { openApp("stock"); }
    });
    $("inv-save").onclick = saveInv;
    $("inv-skip").onclick = function () { lastInv = null; back(); };
    $("inv-next").onclick = back;
    $("inv-list-copy").onclick = function () { copyOrder(readCounts(), now()); };
    $("stock-count").onclick = openInv;
    $("stock-hist").addEventListener("click", function (e) {
      var c = e.target.closest("[data-ol]");
      if (c) {
        var iv = inventories.filter(function (x) { return x.id === c.dataset.ol; })[0]; if (!iv) return;
        copyOrder(iv.counts, iv.at);
        return;
      }
      var b = e.target.closest("[data-ih]"); if (b) { stockOpen = stockOpen === b.dataset.ih ? null : b.dataset.ih; renderStock(); } });
    $("inv-copy").onclick = function () {
      if (!lastInv) return;
      copyOrder(lastInv.counts, lastInv.at);
    };
    document.querySelectorAll("[data-ldon]").forEach(function (b) { b.onclick = function () { setLoaded(b.dataset.ldon === "1"); saveFlow(); }; });
    $("ld-form").addEventListener("click", function (e) {
      var m = e.target.closest("[data-ldm]");
      if (m) { ldMode = m.dataset.ldm; renderLd(); return; }
      var l = e.target.closest("[data-ldl]");
      if (l) { $("ld-lot").value = l.dataset.ldl; flow.v["ld-lot"] = l.dataset.ldl; saveFlow(); renderLd(); return; }
      var c = e.target.closest("[data-ldc]");
      if (!c) return;
      var lot = ldLot(), k = parseInt(c.dataset.ldc, 10);
      if (!lot && !(ldMode === "one" && ldCells[k])) { toast("Pick or enter the lot first", "warning"); $("ld-lot").focus(); return; }
      ldCells = ldMode === "fill" ? LM.fill(ldCells, k, lot) : (ldCells[k] && !lot ? LM.toggle(ldCells, k, ldCells[k]) : LM.toggle(ldCells, k, lot));
      keepCells(); renderLd();
    });
    $("ld-lot").addEventListener("input", renderLd);
    $("ld-clear").onclick = function () { ldCells = LM.blank(L.tsz); keepCells(); renderLd(); };
    $("mat-add").onclick = function () { openMat(null); };
    $("mt-save").onclick = saveMat;
    $("mt-arch").onclick = function () { var id = matEdit; $("dlg-mat").close(); archiveMat(id, true); };
    $("dlg-mat").addEventListener("close", function () { matEdit = null; });
    $("mat-arch-toggle").onclick = function () { showMatArch = !showMatArch; renderMaterials(); };
    $("mat-starter").onclick = function () {
      var t = now(), list = [], made = [];
      MAT.STARTER.forEach(function (s, i) { var r = MAT.create({ name: s[0], unit: s[1], min: "", place: "warehouse" }, list, t + i); if (r.material) { list.push(r.material); made.push(r.material); } });
      putMaterials(made, "Added " + made.length + " materials. Tap one to set its minimum.");
    };
    $("mat-card").addEventListener("click", function (e) {
      var b = e.target.closest("[data-mat]");
      if (b) { openMat(materials.filter(function (m) { return m.id === b.dataset.mat; })[0]); return; }
      var r = e.target.closest("[data-mat-restore]");
      if (r) archiveMat(r.dataset.matRestore, false);
    });
    $("dlg-quick").addEventListener("click", function (e) {
      var tb = e.target.closest("[data-tqt]");
      if (tb) { tqTab = tb.dataset.tqt; openQuick("plan"); $("tq-tab-" + tqTab).focus(); return; }
      var c = e.target.closest("[data-bol]");
      if (c) copyBol(tqBills[+c.dataset.bol.slice(1)]);
    });
    $("tq-all").onclick = function () { $("dlg-quick").close(); openApp("proj"); };
    $("tool-counter").addEventListener("click", function (e) {
      var tq = e.target.closest("[data-tq]");
      if (tq) { openQuick(tq.dataset.tq); return; }
      var v = e.target.closest("[data-tv]");
      if (v) { openTr = openTr === v.dataset.tv ? null : v.dataset.tv; render(); return; }
      var te = e.target.closest("[data-tx-edit]");
      if (te) { openTd(te.dataset.txEdit); return; }
      var tr = e.target.closest("[data-tx-rm]");
      if (tr) { var rr = splitRef(tr.dataset.txRm); td = { src: rr.src, i: rr.i, mode: "rm", draft: null }; removeTd(); return; }
      var r = e.target.closest("[data-trs]");
      if (r) restoreRef(r.dataset.trs);
    });
    $("dlg-trailer").addEventListener("click", function (e) {
      var b = e.target.closest("[data-td]"); if (!b || !td) return;
      var a = b.dataset.td;
      if (a === "addseg") { td.draft = readEdit(); var ls = td.draft.segs[td.draft.segs.length - 1]; td.draft.segs.push({ lot: ls ? ls.lot : "", from: 1, n: 0 }); renderTd(); }
      else if (a === "save") saveTd();
    });
    $("dlg-trailer").addEventListener("close", function () { td = null; });
    $("lm-past").addEventListener("click", function (e) {
      var h = e.target.closest("[data-sh]");
      if (h) { openShift = openShift === h.dataset.sh ? null : h.dataset.sh; render(); return; }
      var x = e.target.closest("[data-ex]");
      if (x) {
        var sh = shifts.filter(function (s) { return s.id === x.dataset.ex; })[0];
        if (sh) exportCsv([sh], "shift-buddy-shift-" + M.ymd(sh.endedAt) + ".csv");
        return;
      }
      var a = e.target.closest("[data-arch]");
      if (a) {
        confirmBox("Archive this shift?", "<p>It leaves your history and stats. It stays on this phone and in backups, and you can restore it from the archive.</p>", "Archive shift", false).then(function (ok) {
          if (!ok) return;
          var t = now();
          enqueue(function () { return db.updateShift(a.dataset.arch, { archivedAt: t, updatedAt: t }); }).then(function () {
            if (saveFailed) return;
            shifts.forEach(function (s) { if (s.id === a.dataset.arch) { s.archivedAt = t; s.updatedAt = t; } });
            openShift = null; render(); toast("Shift archived", "info");
          });
        });
        return;
      }
      var dl = e.target.closest("[data-del]");
      if (dl) { deleteShift(dl.dataset.del); return; }
      var r = e.target.closest("[data-restore]");
      if (r) {
        var t2 = now();
        enqueue(function () { return db.updateShift(r.dataset.restore, { archivedAt: null, updatedAt: t2 }); }).then(function () {
          if (saveFailed) return;
          shifts.forEach(function (s) { if (s.id === r.dataset.restore) { s.archivedAt = null; s.updatedAt = t2; } });
          openShift = null; render(); toast("Shift restored", "success");
        });
      }
    });
    $("nt-new").onclick = function () { go("compose"); };
    $("nt-compose").addEventListener("input", saveDraftSoon);
    $("nt-compose").addEventListener("change", function () { saveDraftSoon(); showEquipText(); });
    $("nt-compose").addEventListener("submit", function (e) {
      e.preventDefault();
      if (inFlow()) return;
      var t = now(), n = N.build(readDraft(), noteSnap(), t);
      clearTimeout(draftTimer);
      enqueue(function () { return db.addNote(n).then(function () { return db.setMeta("noteDraft", null); }); }).then(function () {
        if (saveFailed) { toast("Note not saved. Your draft is kept.", "danger"); return; }
        try { localStorage.removeItem("shift-buddy-note-draft"); } catch (err) {}
        notes.push(n); draft = null; noteMode = "list"; ntOpen = null; if (top().r === "compose") back();
        renderNotes(); toast("Handoff note saved. It opens first next time.", "success"); buzz(15);
      });
    });
    $("nt-toggle-arch").onclick = function () { ntShowArch = !ntShowArch; renderNotes(); };
    $("tool-notes").addEventListener("click", function (e) {
      var h = e.target.closest("[data-nt]");
      if (h) { var un = N.latestUnread(notes); if (un && un.id === h.dataset.nt) return; ntOpen = ntOpen === h.dataset.nt ? null : h.dataset.nt; renderNotes(); return; }
      var r = e.target.closest("[data-nt-read]");
      if (r) { updateNote(r.dataset.ntRead, { readAt: now() }, "Marked as read"); return; }
      var a = e.target.closest("[data-nt-arch]");
      if (a) {
        confirmBox("Archive this note?", "<p>It leaves the list but stays on this phone and in backups. You can restore it.</p>", "Archive note", false).then(function (ok) {
          if (ok) updateNote(a.dataset.ntArch, { archivedAt: now(), readAt: now() }, "Note archived");
        });
        return;
      }
      var rs = e.target.closest("[data-nt-restore]");
      if (rs) updateNote(rs.dataset.ntRestore, { archivedAt: null }, "Note restored");
    });
    $("backup-now").onclick = backupNow;
    $("upd-btn").onclick = applyUpdate;
    $("check-upd").onclick = function () { checkUpdate(true); };
    $("set-upd").onclick = applyUpdate;
    $("bk-remind-row").onclick = function () {
      var v = !remindOn();
      enqueue(function () { return db.setMeta("backupReminders", v); }).then(function () {
        if (saveFailed) { toast("Could not save the setting", "danger"); return; }
        meta.backupReminders = v; render(); toast("Backup reminders " + (v ? "on" : "off"), "info");
      });
    };
    $("import-file").addEventListener("change", function () {
      var f = this.files && this.files[0]; if (!f) return;
      var inp = this;
      f.text().then(function (txt) { return importText(txt, f.name); }).then(function () { inp.value = ""; });
    });
    $("persist-btn").onclick = function () {
      requestPersist(true).then(function (g) { toast(g ? "The phone will keep this data" : "The phone declined. Installing to the home screen usually fixes this.", g ? "success" : "warning"); refreshStorage(); });
    };
    document.addEventListener("click", function (e) { if (e.target.closest("[data-chart-go]")) goChart(); });
    $("banners").addEventListener("click", function (e) {
      if (e.target.closest("#go-backup")) go("settings");
      if (e.target.closest("#apply-update")) applyUpdate();
      if (e.target.closest("#auto-go")) startSetup();
      if (e.target.closest("#rot-go")) openApp("sched");
      if (e.target.closest("#end-soon")) $("home-end").click();
      if (e.target.closest("#ac-undo")) reopenAuto();
      if (e.target.closest("#ac-ok")) clearAutoClosed();
    });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) { render(); autoCheck("show"); } });
  }

  function applyUpdate() {
    if (!waitingSW) return;
    writeQ.then(function () {
      navigator.serviceWorker.addEventListener("controllerchange", function () { location.reload(); });
      waitingSW.postMessage({ type: "skip-waiting" });
    });
  }

  function askVersion(w) {
    if (!w || !window.MessageChannel) return;
    var ch = new MessageChannel();
    ch.port1.onmessage = function (e) { if (e.data && e.data.version) { waitingVer = e.data.version; render(); } };
    try { w.postMessage({ type: "version" }, [ch.port2]); } catch (e) {}
  }

  function setWaiting(w) {
    waitingSW = w; swState = "waiting"; askVersion(w); render();
  }

  function checkUpdate(manual) {
    if (!swReg) { if (manual) toast("Offline copy not installed yet", "warning"); return Promise.resolve(); }
    if (!navigator.onLine) { if (manual) toast("No signal. Updates are checked when you're online.", "info"); return Promise.resolve(); }
    return swReg.update().then(function () {
      if (!manual) return;
      setTimeout(function () { toast(swState === "waiting" ? "Update ready. Tap Update at the top." : "You're on the latest version (v" + window.APP_VERSION + ")", swState === "waiting" ? "info" : "success"); }, 1500);
    }, function () { if (manual) toast("Couldn't reach the update server", "warning"); });
  }

  function initSW() {
    if (!("serviceWorker" in navigator)) { swState = "unsupported"; return; }
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
      swReg = reg;
      function track(w) {
        if (!w) return;
        w.addEventListener("statechange", function () {
          if (w.state === "installed" && navigator.serviceWorker.controller) setWaiting(w);
          if (w.state === "activated" && !navigator.serviceWorker.controller) { swState = "active"; render(); }
        });
      }
      if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
      else if (reg.active) swState = "active";
      track(reg.installing);
      reg.addEventListener("updatefound", function () { track(reg.installing); });
      render();
      checkUpdate(false);
      setInterval(function () { if (!document.hidden) checkUpdate(false); }, 1800000);
      document.addEventListener("visibilitychange", function () { if (!document.hidden) checkUpdate(false); });
    }).catch(function () { swState = "none"; render(); });
  }

  function boot() {
    window.DSPanel.init();
    bind();
    bindLogs();
    bindSched();
    setPane("count");
    return DB.open().then(function (d) {
      db = d;
      return Promise.all([db.all("meta"), db.getLiveRow(), db.all("shifts"), db.all("notes"), db.all("materials"), db.all("inventories"), db.all("logs")]);
    }).then(function (r) {
      r[0].forEach(function (m) { meta[m.key] = m.value; });
      shifts = r[2] || [];
      notes = (r[3] || []).map(N.normNote).filter(Boolean);
      materials = (r[4] || []).map(MAT.norm).filter(Boolean);
      inventories = (r[5] || []).map(X.normInventory).filter(Boolean);
      logs = (r[6] || []).map(X.normLog).filter(Boolean);
      draft = meta.noteDraft || null;
      try { var ld = JSON.parse(localStorage.getItem("shift-buddy-note-draft")); if (ld) draft = ld; } catch (e) {}
      var first = !meta.schemaVersion;
      var row = r[1], mir = readMirror(), tasks = [];
      if (mir && (!row || mir.t > row.updatedAt)) {
        L = X.normLive(mir.state) || M.fresh();
        tasks.push(db.saveLive(L, mir.t));
      } else if (row) L = X.normLive(row.state) || M.fresh();
      if (first) {
        meta.schemaVersion = X.SCHEMA; meta.createdAt = now();
        tasks.push(db.setMeta("schemaVersion", X.SCHEMA), db.setMeta("createdAt", meta.createdAt));
      } else if (meta.schemaVersion < X.SCHEMA) {
        tasks.push(db.setMeta("schemaFrom", meta.schemaVersion));
        meta.schemaVersion = X.SCHEMA;
        tasks.push(db.setMeta("schemaVersion", X.SCHEMA));
      }
      if (meta.lastVersion !== window.APP_VERSION) { meta.lastVersion = window.APP_VERSION; tasks.push(db.setMeta("lastVersion", window.APP_VERSION)); }
      if (!row && !mir) tasks.push(db.saveLive(L, now()));
      return Promise.all(tasks).then(function () { return first; });
    }).then(function (first) {
      render();
      if (window.WSHPhoneLink) window.WSHPhoneLink.init({ live: function () { return L; }, goal: shiftGoal, hours: liveHours, extra: linkExtra, panels: function () { return meta.dashPanels || null; }, setPanels: function (v) { meta.dashPanels = v; return enqueue(function () { return db.setMeta("dashPanels", v); }); }, icon: icon, esc: esc, toast: toast, download: download, confirm: confirmBox });
      setInterval(tick, 1000);
      histAt = (history.state && history.state.depth) || 0;
      window.addEventListener("popstate", onPop);
      readFlow();
      go(shiftRunning() ? "count" : "home");
      if (flow) resumeFlow();
      else if (N.latestUnread(notes)) go("notes");
      else if (shiftRunning() && L.needLot) setTimeout(function () { if (!anyDialog() && !inFlow() && L.needLot) askLot(); }, 500);
      var qs = new URLSearchParams(location.search);
      if (qs.get("start") === "1") {
        try { history.replaceState(history.state, "", location.pathname + location.hash); } catch (e) {}
        startSetup();
        if (shiftRunning()) autoCheck("boot");
      } else autoCheck("boot");
      var legacy = legacyLocal();
      if (legacy && !meta.legacyChecked) {
        meta.legacyChecked = true;
        db.setMeta("legacyChecked", true);
        importText(legacy, "prototype data in this browser");
      }
      initSW();
    }).catch(function (e) {
      $("banners").innerHTML = banner("danger", "i-x-circle", "Could not open the database", (/^Database upgrade/.test(e.message) ? e.message : "Close the app and open it again.") + " Data already on this phone is untouched.", "");
    });
  }

  window.addEventListener("online", function () { renderStrip(); });
  window.addEventListener("offline", function () { renderStrip(); });

  window.WSHApp = { importText: importText, state: function () { return L; }, shifts: function () { return shifts; } };
  boot();
})();

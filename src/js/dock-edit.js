(function () {
  var D = window.WSHDock, V = window.WSHDockView, esc = V.esc, icon = V.icon;
  var host = null, lay = null, sel = "", undo = [], cb = null, drag = null, base = null, writes = Promise.resolve(), fromDraft = false, rowErr = "";

  function $(id) { return document.getElementById(id); }
  function item() { return lay.items.filter(function (i) { return i.id === sel; })[0] || null; }
  function keep() { undo.push(D.clone(lay)); if (undo.length > 100) undo.shift(); }
  function draft(v) { writes = writes.then(function () { return V.set("draft", v); }).catch(function (e) { console.error(e); cb.toast("Could not save the draft. Save the layout before you close.", "danger"); }); return writes; }
  function changed(focus) { draft(D.clone(lay)); paint(focus); }

  function field(id, label, val, num) { return '<div class="field-group"><label class="field-label" for="' + id + '">' + label + '</label><input class="input' + (num ? " input-mono" : "") + '" id="' + id + '" ' + (num ? 'type="number" inputmode="numeric" min="0"' : 'type="text" maxlength="40"') + ' autocomplete="off" value="' + esc(val) + '"></div>'; }

  function side() {
    var i = item(), dup = D.dupes(lay), h = "";
    if (i) {
      h += "<h2>" + D.TYPES[i.type].label + "</h2>" + (i.type === "wall" ? "" : field("dk-label", i.type === "door" || i.type === "bay" ? "Door number" : "Label", i.label));
      if (i.type === "bay") h += '<div class="field-group"><label class="field-label" for="dk-back">Back of the trailer faces</label><select class="select" id="dk-back">' + D.BACKS.map(function (b) { return '<option value="' + b + '"' + (b === i.back ? " selected" : "") + ">" + b.charAt(0).toUpperCase() + b.slice(1) + "</option>"; }).join("") + "</select></div>";
      h += '<div class="dk-pair">' + field("dk-x", "From left", i.x, true) + field("dk-y", "From top", i.y, true) + field("dk-w", "Width", i.w, true) + field("dk-h", "Height", i.h, true) + "</div>";
      h += '<div class="d-row"><button class="btn" data-dk="copy">' + icon("i-copy", "sm") + 'Duplicate</button><button class="btn btn-danger" data-dk="del">' + icon("i-trash", "sm") + "Remove</button></div>";
      h += '<p class="field-help">Drag to move. Drag the corner to resize. Arrow keys move, Shift and arrows resize, Delete removes.</p>';
    } else {
      h += "<h2>Row of doors</h2>" + '<div class="dk-pair">' + field("dk-r-first", "First door #", D.nextDoor(lay), true) + field("dk-r-count", "How many", 8, true) + field("dk-r-w", "Door width", 2, true) + field("dk-r-gap", "Gap between", 0, true) + field("dk-r-x", "From left", 0, true) + field("dk-r-y", "From top", 0, true) + "</div>";
      h += '<label class="check"><input type="checkbox" id="dk-r-rev">Numbers run high to low</label><label class="check"><input type="checkbox" id="dk-r-down">Doors run top to bottom</label><button class="btn btn-primary" data-dk="row">' + icon("i-plus", "sm") + "Add the row</button>" + (rowErr ? '<span class="field-error" role="alert">' + icon("i-warning", "sm") + esc(rowErr) + "</span>" : "");
      h += "<h2>Map</h2>" + field("dk-name", "Name", lay.name) + '<div class="dk-pair">' + field("dk-cols", "Squares wide", lay.cols, true) + field("dk-rows", "Squares high", lay.rows, true) + "</div>";
      h += '<p class="field-help">Select anything on the map to rename, move or resize it.</p>';
    }
    if (dup.length) h += '<div class="banner warning" role="status">' + icon("i-warning") + '<div class="b-body"><div class="b-title">Door ' + esc(dup.join(", ")) + ' is on the map twice</div><div class="b-msg">Trailers show at the first one.</div></div></div>';
    return h;
  }

  function board() {
    return '<div class="dk dk-edit" id="dk-board" role="group" aria-label="Dock layout" style="--dc:' + lay.cols + ";--dr:" + lay.rows + '">' + lay.items.map(function (i) {
      return '<div class="dk-i dk-' + i.type + (i.id === sel ? " sel" : "") + '" data-id="' + esc(i.id) + '" tabindex="0" role="button" aria-pressed="' + (i.id === sel) + '" aria-label="' + esc(D.TYPES[i.type].label + " " + i.label) + '" style="' + V.box(i, lay) + '"><div class="dk-in">' + V.inner(i) + "</div>" + (i.id === sel ? '<span class="dk-grip" data-grip="1"></span>' : "") + "</div>";
    }).join("") + "</div>";
  }

  function paint(focus) {
    var tools = ["door", "bay", "floor", "wall", "lane", "area", "label"].map(function (t) { return '<button class="btn" data-add="' + t + '">' + icon("i-plus", "sm") + D.TYPES[t].label + "</button>"; }).join("");
    host.innerHTML = '<div class="dk-editor"><div class="d-row dk-tools"><h1 class="d-title">Dock layout</h1>' + (fromDraft ? '<span class="badge info">' + icon("i-info", "sm") + 'Unsaved draft</span><button class="btn btn-ghost" data-dk="reset">Start over from the saved map</button>' : "") + '<span class="d-grow"></span><button class="btn" data-dk="undo"' + (undo.length ? "" : " disabled") + ">" + icon("i-arrow-u-up-left", "sm") + 'Undo</button><button class="btn" data-dk="close">Close</button><button class="btn btn-primary" data-dk="save">' + icon("i-floppy-disk", "sm") + 'Save layout</button></div><div class="d-row dk-tools">' + tools + '</div><div class="dk-body"><div class="dk-fit" id="dk-fit">' + board() + '</div><aside class="panel dk-side" id="dk-side">' + side() + "</aside></div></div>";
    V.fit(host);
    if (focus && sel) { var el = host.querySelector(".dk-i.sel"); if (el) el.focus(); }
  }

  function sync() {
    draft(D.clone(lay));
    $("dk-fit").innerHTML = board();
    V.fit(host);
    var i = item(), u = host.querySelector("[data-dk=undo]");
    if (u) u.disabled = !undo.length;
    if (i) ["x", "y", "w", "h"].forEach(function (k) { $("dk-" + k).value = i[k]; });
    else { $("dk-cols").value = lay.cols; $("dk-rows").value = lay.rows; }
  }

  function type(fn) { keep(); fromDraft = true; fn(); sync(); }

  function edit(fn) { keep(); fromDraft = true; rowErr = ""; fn(); changed(); }

  function onClick(e) {
    var b = e.target.closest("[data-add],[data-dk]");
    if (!b) return;
    if (b.dataset.add) { edit(function () { sel = D.add(lay, b.dataset.add).id; }); return; }
    var a = b.dataset.dk;
    if (a === "del") edit(function () { lay.items = lay.items.filter(function (i) { return i.id !== sel; }); sel = ""; });
    if (a === "copy") edit(function () { var i = item(); var o = { w: i.w, h: i.h, x: i.x + i.w, y: i.y }; if (i.type === "bay") { o.back = i.back; o.x = i.x; o.y = i.y + i.h; } else if (i.type !== "door") o.label = i.label; sel = D.add(lay, i.type, o).id; });
    if (a === "undo" && undo.length) { lay = undo.pop(); if (!item()) sel = ""; changed(); }
    if (a === "reset") { keep(); lay = D.clone(base); sel = ""; fromDraft = false; draft(null); paint(); }
    if (a === "row") {
      var o = { first: $("dk-r-first").value, count: $("dk-r-count").value, w: $("dk-r-w").value, gap: $("dk-r-gap").value, x: $("dk-r-x").value, y: $("dk-r-y").value, reverse: $("dk-r-rev").checked, dir: $("dk-r-down").checked ? "down" : "right" };
      var probe = D.addDoors(D.clone(lay), o);
      if (probe.error) { rowErr = probe.error; paint(); return; }
      edit(function () { D.addDoors(lay, o); });
    }
    if (a === "close") close(false);
    if (a === "save") V.saveLayout(lay).then(function (rec) { return draft(null).then(function () { close(true, rec); }); }).catch(function (er) { console.error(er); cb.toast("Could not save the layout. Try again.", "danger"); });
  }

  function onChange(e) {
    var id = e.target.id, v = e.target.value, i = item(), k = { "dk-x": "x", "dk-y": "y", "dk-w": "w", "dk-h": "h" }[id];
    if (k && i && v !== "") type(function () { i[k] = v; D.fit(i, lay); });
    if (id === "dk-label" && i) type(function () { i.label = v.trim(); });
    if (id === "dk-back" && i) type(function () { D.turn(i, v, lay); });
    if (id === "dk-name") type(function () { lay.name = v.trim() || "My dock"; });
    if (id === "dk-cols") type(function () { D.resizeGrid(lay, v, lay.rows); });
    if (id === "dk-rows") type(function () { D.resizeGrid(lay, lay.cols, v); });
  }

  function onKey(e) {
    var tag = e.target.tagName;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && tag !== "INPUT") { e.preventDefault(); if (undo.length) { lay = undo.pop(); if (!item()) sel = ""; changed(); } return; }
    var el = e.target.closest(".dk-i");
    if (!el) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = el.dataset.id; paint(true); return; }
    if (sel !== el.dataset.id) return;
    var dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0, dy = { ArrowUp: -1, ArrowDown: 1 }[e.key] || 0;
    if (dx || dy) { e.preventDefault(); edit(function () { var i = item(); if (e.shiftKey) { i.w += dx; i.h += dy; } else { i.x += dx; i.y += dy; } D.fit(i, lay); }); paint(true); }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); edit(function () { lay.items = lay.items.filter(function (i) { return i.id !== sel; }); sel = ""; }); }
  }

  function onDown(e) {
    var bd = e.target.closest("#dk-board"), el = e.target.closest(".dk-i");
    if (!bd || e.button) return;
    if (document.activeElement && document.activeElement.tagName === "INPUT") document.activeElement.blur();
    if (!el) { if (sel) { sel = ""; paint(); } return; }
    e.preventDefault();
    var grip = !!e.target.closest("[data-grip]");
    if (sel !== el.dataset.id) { sel = el.dataset.id; paint(true); }
    var r = $("dk-board").getBoundingClientRect(), i = item();
    drag = { grip: grip, px: e.clientX, py: e.clientY, sx: r.width / lay.cols, sy: r.height / lay.rows, o: { x: i.x, y: i.y, w: i.w, h: i.h }, before: D.clone(lay), moved: false };
  }

  function onMove(e) {
    if (!drag) return;
    var i = item(), dx = Math.round((e.clientX - drag.px) / drag.sx), dy = Math.round((e.clientY - drag.py) / drag.sy);
    if (drag.grip) { i.w = Math.max(1, Math.min(lay.cols - drag.o.x, drag.o.w + dx)); i.h = Math.max(1, Math.min(lay.rows - drag.o.y, drag.o.h + dy)); }
    else { i.x = drag.o.x + dx; i.y = drag.o.y + dy; }
    D.fit(i, lay);
    drag.moved = i.x !== drag.o.x || i.y !== drag.o.y || i.w !== drag.o.w || i.h !== drag.o.h;
    var el = host.querySelector(".dk-i.sel");
    if (el) el.setAttribute("style", V.box(i, lay));
  }

  function onUp() {
    if (!drag) return;
    var d = drag;
    drag = null;
    if (d.moved) { undo.push(d.before); fromDraft = true; changed(true); }
  }

  function close(saved, rec) {
    host.removeEventListener("click", onClick); host.removeEventListener("change", onChange); host.removeEventListener("keydown", onKey); host.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
    host.innerHTML = "";
    var f = cb;
    f.done(saved, rec);
  }

  function open(el, start, o) {
    host = el; cb = o; sel = ""; undo = []; drag = null; rowErr = "";
    base = D.clone(start || D.blank());
    return V.get("draft").then(function (dr) {
      var ok = dr ? D.check(dr) : null;
      fromDraft = !!(ok && ok.ok);
      lay = fromDraft ? ok.layout : D.clone(base);
      host.addEventListener("click", onClick); host.addEventListener("change", onChange); host.addEventListener("keydown", onKey); host.addEventListener("pointerdown", onDown);
      window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
      paint();
    });
  }

  window.WSHDockEdit = { open: open, layout: function () { return lay; } };
})();

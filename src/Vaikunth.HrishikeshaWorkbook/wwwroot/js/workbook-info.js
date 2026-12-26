/* Hrishikesha Workbook · File › Info (password with AES-GCM in the browser, open read-only, mark as final, protect the
   workbook's structure, inspect, properties, unsaved copies), hidden sheets, notes, the change log (Show changes),
   custom views, a new window, macros (replay ribbon commands only, never code), Dictate, and co-authoring over the
   suite's SignalR hub (cell by cell, last writer wins). The password never leaves the browser and is never saved.
   Our own design and wording. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function meta() { return WB.book.meta || (WB.book.meta = {}); }
    var key = null, salt = null, ITER = 250000, locked = WB.rawData && WB.rawData.enc ? WB.rawData : null;

    // ------------------------------------------------------------ crypto
    function b64(buf) { var s = "", a = new Uint8Array(buf); for (var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); }
    function unb64(s) { var t = atob(s), a = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; }
    function derive(pw, sl, it) { return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (k) { return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sl, iterations: it || ITER, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]); }); }
    var hint = "";
    function encrypt(text) { var iv = crypto.getRandomValues(new Uint8Array(12)); return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(text)).then(function (ct) { return JSON.stringify({ enc: { v: 1, alg: "AES-GCM-256/PBKDF2-SHA256", it: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }, hint: hint }); }); }
    function decrypt(o, pw) { var sl = unb64(o.enc.salt); return derive(pw, sl, o.enc.it).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(o.enc.iv) }, k, unb64(o.enc.data)).then(function (pt) { key = k; salt = sl; hint = o.hint || ""; return new TextDecoder().decode(pt); }); }); }
    WB.isProtected = function () { return !!key; };

    // ------------------------------------------------------------ saving: encrypted when protected, nothing while locked or read-only, a local copy until the server has it
    var readOnly = false;
    function backupKey() { return "vk-unsaved-workbook-" + (VK.docId || "new"); }
    function track(p, content) { return Promise.resolve(p).then(function (res) { try { if (res && res.ok) localStorage.removeItem(backupKey()); else localStorage.setItem(backupKey(), JSON.stringify({ at: new Date().toISOString(), content: content })); } catch (e) { } return res; }); }
    var save0 = VK.save;
    VK.save = function (content) {
        if (locked) return Promise.resolve({ ok: false, error: "Type the password to open the workbook first." });
        if (readOnly) { var st = document.getElementById("saveState"); if (st) st.innerHTML = '<i class="fa fa-eye"></i> Read-only'; return Promise.resolve({ ok: false, error: "The workbook is open read-only. Press Edit anyway to make changes." }); }
        if (!key) return track(save0(content), content);
        return encrypt(content).then(function (c) { return track(save0(c), c); });
    };
    function applyBook(o) {
        WB.book.sheets = (o.sheets || []).map(WB.norm); if (!WB.book.sheets.length) WB.book.sheets.push(WB.norm({ name: "Sheet1" }));
        WB.book.names = o.names || {}; WB.book.versions = o.versions || []; WB.book.meta = o.meta || {};
        WB.si = 0; E.clear(); WB.build(); if (WB.drawTabs) WB.drawTabs(); WB.select(0, 1);
    }
    WB.applyBook = applyBook;
    function lockScreen() {
        var el = document.createElement("div"); el.className = "wb-lock";
        el.innerHTML = "<form class='wb-lock-card' autocomplete='off'><div class='wb-lock-ico'><i class='fa fa-lock'></i></div><h3>This workbook is protected</h3><p>Type the password to open <b>" + esc(document.getElementById("docTitle").value || "it") + "</b>.</p>" +
            "<input type='password' class='wb-lock-in' placeholder='Password' autocomplete='current-password' />" + (locked.hint ? "<p class='wb-lock-hint'><i class='fa fa-lightbulb-o'></i> Hint: " + esc(locked.hint) + "</p>" : "") +
            "<p class='wb-lock-err' role='alert'></p><div class='wb-lock-btns'><a class='vk-btn vk-btn-light' href='/'>Back to files</a><button type='submit' class='vk-btn vk-btn-primary'><i class='fa fa-unlock'></i> Open</button></div></form>";
        document.body.appendChild(el);
        var inp = el.querySelector("input"), err = el.querySelector(".wb-lock-err"), btn = el.querySelector("button[type=submit]");
        setTimeout(function () { inp.focus(); }, 80);
        el.querySelector("form").addEventListener("submit", function (e) {
            e.preventDefault(); if (!inp.value) { err.textContent = "Type the password."; return; }
            btn.disabled = true; err.textContent = "";
            decrypt(locked, inp.value).then(function (text) { locked = null; inp.value = ""; applyBook(JSON.parse(text)); el.remove(); VK.toast("Opened. Changes are saved encrypted with the same password.", "success"); askReadOnly(); })
                .catch(function () { btn.disabled = false; err.textContent = "That password isn't right. Passwords are case-sensitive."; inp.select(); });
        });
    }
    function setReadOnly(v, why) {
        readOnly = v; var bar = document.getElementById("wbRoBar");
        document.body.classList.toggle("wb-ro", !!v);
        if (!v) { if (bar) bar.remove(); return; }
        if (!bar) { bar = document.createElement("div"); bar.id = "wbRoBar"; bar.className = "wb-robar"; document.getElementById("formulaRow").insertAdjacentElement("beforebegin", bar); } bar.className = "wb-robar" + (why === "final" ? " final" : "");
        bar.innerHTML = "<i class='fa fa-" + (why === "final" ? "certificate" : "eye") + "'></i><span>" + (why === "final" ? "<b>Marked as final.</b> The author marked this workbook as finished, so it opens read-only." : "<b>Read-only.</b> The author asks you to open this workbook read-only unless you need to change it.") + "</span><button type='button' class='vk-btn vk-btn-light' data-cmd='editAnyway'>Edit anyway</button>";
    }
    on("editAnyway", function () { setReadOnly(false); VK.toast("You can edit now.", "info"); });
    function askReadOnly() { var m = meta(); if (m.final) setReadOnly(true, "final"); else if (m.roAsk) setReadOnly(true, "ask"); }
    var mark0 = WB.mark, markCells0 = WB.markCells;
    WB.mark = function (force) { if (readOnly || locked) { VK.toast(locked ? "Open the workbook first." : "This workbook is read-only. Press Edit anyway to change it.", "info"); return false; } return mark0(force); };
    WB.markCells = function () { if (readOnly || locked) { VK.toast("This workbook is read-only. Press Edit anyway to change it.", "info"); return false; } return markCells0(); };

    // ------------------------------------------------------------ File › Info
    var infoSec = document.querySelector('#wbFileDialog [data-bs-panel="info"]');
    if (infoSec) infoSec.insertAdjacentHTML("afterbegin", "<div class='wb-info'>" +
        "<div class='wb-info-card'><i class='fa fa-lock'></i><div><b>Protect workbook</b><small id='infoProt'></small><div class='wb-info-btns'><button type='button' class='vk-btn vk-btn-light' data-cmd='protectPw'><i class='fa fa-key'></i> Password</button><button type='button' class='vk-btn vk-btn-light' data-cmd='roAsk'><i class='fa fa-eye'></i> Always open read-only</button><button type='button' class='vk-btn vk-btn-light' data-cmd='markFinal'><i class='fa fa-certificate'></i> Mark as final</button><button type='button' class='vk-btn vk-btn-light' data-cmd='protectBook'><i class='fa fa-sitemap'></i> Protect structure</button></div></div></div>" +
        "<div class='wb-info-card'><i class='fa fa-search'></i><div><b>Inspect workbook</b><small>Look for hidden sheets, rows and columns, comments, notes and people's names before you share it.</small><div class='wb-info-btns'><button type='button' class='vk-btn vk-btn-light' data-cmd='inspectBook'><i class='fa fa-search'></i> Check for issues</button><button type='button' class='vk-btn vk-btn-light' data-cmd='a11y'><i class='fa fa-universal-access'></i> Accessibility</button></div></div></div>" +
        "<div class='wb-info-card'><i class='fa fa-history'></i><div><b>Manage workbook</b><small id='infoUnsaved'>Earlier versions are under Versions.</small><div class='wb-info-btns'><button type='button' class='vk-btn vk-btn-light' data-cmd='recoverUnsaved'><i class='fa fa-life-ring'></i> Recover unsaved changes</button></div></div></div>" +
        "<div class='wb-info-card'><i class='fa fa-tags'></i><div><b>Properties</b><small id='infoProps'></small><div class='wb-info-btns'><button type='button' class='vk-btn vk-btn-light' data-cmd='bookProps'><i class='fa fa-pencil'></i> Edit properties</button></div></div></div></div>");
    function paintInfo() {
        var m = meta(), p = m.props || {}, el = document.getElementById("infoProt");
        if (el) el.textContent = (key ? "A password is needed to open this workbook. " : "Anyone with access can open it. ") + (m.final ? "Marked as final. " : "") + (m.roAsk ? "Opens read-only. " : "") + (m.structure ? "Sheets can't be added, deleted, moved or renamed." : "");
        var pr = document.getElementById("infoProps"); if (pr) pr.textContent = [p.subject && "Subject: " + p.subject, p.tags && "Tags: " + p.tags, p.category && "Category: " + p.category, p.author && "Author: " + p.author].filter(Boolean).join(" · ") || "No properties yet.";
        var un = document.getElementById("infoUnsaved"); try { var b = JSON.parse(localStorage.getItem(backupKey()) || "null"); if (un) un.textContent = b ? "There is an unsaved copy from " + new Date(b.at).toLocaleString() + "." : "Earlier versions are under Versions. No unsaved changes are waiting."; } catch (e) { }
    }
    document.querySelectorAll('[data-bs="info"]').forEach(function (b) { b.addEventListener("click", paintInfo); });
    on("protectPw", function () {
        WB.panel(key ? "Change or remove the password" : "Encrypt with a password", "key", "<p class='vk-muted'>The workbook is encrypted in your browser (AES-256). The password is never sent or saved, so if it's lost the workbook can't be opened. Leave both boxes empty to remove the password.</p><label class='vk-field'>Password<input type='password' id='pw1' autocomplete='new-password'/></label><label class='vk-field'>Type it again<input type='password' id='pw2' autocomplete='new-password'/></label><label class='vk-field'>Hint (optional, not secret)<input id='pwHint' value='" + esc(hint) + "'/></label>", "Save", function () {
            var a = WB.fval("pw1"), b = WB.fval("pw2"); if (a !== b) { VK.toast("The two passwords don't match.", "error"); return false; }
            if (!a) { key = null; hint = ""; WB.changed(); paintInfo(); VK.toast("Password removed.", "success"); return; }
            if (a.length < 4) { VK.toast("Use at least 4 characters.", "info"); return false; }
            salt = crypto.getRandomValues(new Uint8Array(16)); hint = WB.fval("pwHint");
            derive(a, salt).then(function (k) { key = k; WB.changed(); VK.save(WB.content()); paintInfo(); VK.toast("Encrypted. The password is needed to open it from now on.", "success"); });
        }, "460px");
    });
    on("roAsk", function () { var m = meta(); m.roAsk = !m.roAsk; WB.changed(); paintInfo(); VK.toast(m.roAsk ? "It will open read-only for everyone." : "It opens normally again.", "success"); });
    on("markFinal", function () { var m = meta(); m.final = !m.final; WB.changed(); paintInfo(); if (m.final) { VK.save(WB.content()); setReadOnly(true, "final"); } else setReadOnly(false); });
    on("protectBook", function () { var m = meta(); m.structure = !m.structure; WB.changed(); paintInfo(); WB.toggles(); VK.toast(m.structure ? "Structure protected: sheets can't be added, deleted, moved, hidden or renamed." : "Structure unprotected.", "success"); });
    // structure protection blocks the sheet commands
    ["addSheet", "deleteSheet", "renameSheet", "duplicateSheet", "moveSheet", "tabColor", "hideSheet", "unhideSheet"].forEach(function (cmd) {
        var f = VK.handlers[cmd]; if (!f) return;
        VK.handlers[cmd] = function () { if (meta().structure) { VK.toast("The workbook's structure is protected. Turn it off under Review › Protect workbook.", "info"); return; } return f.apply(this, arguments); };
    });
    on("inspectBook", function () {
        var out = [], hs = WB.book.sheets.filter(function (s) { return s.hiddenSheet; }).length, rows = 0, cols = 0, cm = 0, notes = 0, names = {};
        WB.book.sheets.forEach(function (s) { rows += s.hiddenRows.length; cols += s.hiddenCols.length; Object.keys(s.comments).forEach(function (a) { cm++; var c = s.comments[a]; (c.thread || [c]).forEach(function (t) { if (t.by) names[t.by] = 1; }); }); notes += Object.keys(s.notes || {}).length; });
        out.push([hs, "hidden sheet", "unhideAllSheets"], [rows, "hidden row", null], [cols, "hidden column", null], [cm, "comment", "inspectClear"], [notes, "note", "inspectNotes"]);
        var who = Object.keys(names), props = meta().props || {};
        WB.panel("Inspect workbook", "search", out.map(function (x) { return "<div class='wb-scn'><b>" + (x[0] ? x[0] + " " + x[1] + (x[0] === 1 ? "" : "s") : "No " + x[1] + "s") + "</b><small>" + (x[0] ? "Check these before you share the file." : "Nothing found.") + "</small>" + (x[0] && x[2] ? "<span><button type='button' class='vk-btn vk-btn-light' data-cmd='" + x[2] + "'>Remove all</button></span>" : "") + "</div>"; }).join("") +
            "<div class='wb-scn'><b>People's names</b><small>" + (who.length || props.author ? esc(who.concat(props.author ? [props.author] : []).join(", ")) : "None found.") + "</small>" + (who.length || props.author ? "<span><button type='button' class='vk-btn vk-btn-light' data-cmd='inspectNames'>Remove</button></span>" : "") + "</div>", null, null, "560px");
    });
    on("inspectClear", function () { if (!WB.mark()) return; WB.book.sheets.forEach(function (s) { s.comments = {}; }); WB.commit(); VK.handlers.inspectBook(); });
    on("inspectNotes", function () { if (!WB.mark()) return; WB.book.sheets.forEach(function (s) { s.notes = {}; }); WB.commit(); VK.handlers.inspectBook(); });
    on("inspectNames", function () { if (!WB.mark()) return; WB.book.sheets.forEach(function (s) { Object.keys(s.comments).forEach(function (a) { var c = s.comments[a]; (c.thread || [c]).forEach(function (t) { t.by = "Author"; }); }); }); if (meta().props) meta().props.author = ""; WB.commit(); VK.handlers.inspectBook(); });
    on("bookProps", function () {
        var p = meta().props || {};
        WB.panel("Properties", "tags", ["title|Title|" + (document.getElementById("docTitle").value || ""), "subject|Subject", "author|Author", "company|Company", "category|Category", "tags|Tags", "status|Status", "comments|Comments"].map(function (x) { var q = x.split("|"); return "<label class='vk-field'>" + q[1] + "<input id='pp_" + q[0] + "' value='" + esc(q[0] === "title" ? q[2] : p[q[0]] || "") + "'" + (q[0] === "title" ? " disabled" : "") + "/></label>"; }).join(""), "Save", function () {
            var m = meta(); m.props = {}; ["subject", "author", "company", "category", "tags", "status", "comments"].forEach(function (k) { var v = WB.fval("pp_" + k); if (v) m.props[k] = v; }); WB.changed(); paintInfo();
        }, "480px");
    });
    on("recoverUnsaved", function () {
        var b = null; try { b = JSON.parse(localStorage.getItem(backupKey()) || "null"); } catch (e) { }
        if (!b) { VK.toast("No unsaved changes are waiting. Everything reached the server.", "success"); return; }
        WB.confirm("Recover unsaved changes", "Bring back the copy from " + new Date(b.at).toLocaleString() + "? It replaces what is open now (you can undo with Versions).", "Recover", function () {
            var o; try { o = JSON.parse(b.content); } catch (e) { return; }
            if (o.enc) { VK.toast("That copy is encrypted; open it from the server instead.", "info"); return; }
            applyBook(o); WB.changed(); VK.toast("Recovered.", "success");
        });
    });

    // ------------------------------------------------------------ hide and unhide sheets (hidden sheets keep their tab out of the strip)
    on("hideSheet", function () {
        if (WB.book.sheets.filter(function (s) { return !s.hiddenSheet; }).length < 2) { VK.toast("A workbook needs at least one sheet showing.", "info"); return; }
        if (!WB.mark(true)) return; sh().hiddenSheet = true; var i = WB.book.sheets.map(function (s) { return !s.hiddenSheet; }).indexOf(true); WB.goSheet(i); WB.commit(true); paintTabs();
    });
    on("unhideSheet", function () {
        var hidden = WB.book.sheets.map(function (s, i) { return s.hiddenSheet ? i : -1; }).filter(function (i) { return i >= 0; });
        if (!hidden.length) { VK.toast("No sheets are hidden.", "info"); return; }
        WB.panel("Unhide sheet", "eye", "<div class='vk-checks'>" + hidden.map(function (i) { return "<label><input type='checkbox' value='" + i + "' checked/> " + esc(WB.book.sheets[i].name) + "</label>"; }).join("") + "</div>", "Unhide", function (body) { if (!WB.mark(true)) return; [].forEach.call(body.querySelectorAll("input:checked"), function (x) { WB.book.sheets[+x.value].hiddenSheet = false; }); WB.commit(true); paintTabs(); }, "400px");
    });
    on("unhideAllSheets", function () { if (!WB.mark(true)) return; WB.book.sheets.forEach(function (s) { s.hiddenSheet = false; }); WB.commit(true); paintTabs(); });
    function paintTabs() { var tabs = document.querySelectorAll("#sheetTabs [data-sheet]"); [].forEach.call(tabs, function (t) { var s = WB.book.sheets[+t.getAttribute("data-sheet")]; if (s) t.hidden = !!s.hiddenSheet; }); }
    var tabsBox = document.getElementById("sheetTabs"); if (tabsBox && window.MutationObserver) new MutationObserver(function () { paintTabs(); }).observe(tabsBox, { childList: true });
    setTimeout(paintTabs, 0);

    // ------------------------------------------------------------ notes: plain sticky notes on cells (comments stay threaded)
    on("noteEdit", function () {
        var a = WB.curAddr(), s = sh(); s.notes = s.notes || {};
        WB.ask("Note on " + a, "Note (leave empty to delete)", s.notes[a] || "", function (v) { if (!WB.mark()) return; if (v) s.notes[a] = v; else delete s.notes[a]; WB.commit(); });
    });
    on("notesShowAll", function () { WB.showNotes = !WB.showNotes; WB.paint(true); WB.setOn("notesShowAll", null, WB.showNotes); });
    on("noteToComment", function () { var s = sh(); if (!s.notes || !Object.keys(s.notes).length) { VK.toast("No notes on this sheet.", "info"); return; } if (!WB.mark()) return; var n = 0; Object.keys(s.notes).forEach(function (a) { if (!s.comments[a]) { s.comments[a] = { text: s.notes[a], by: VK.me || "Me", at: new Date().toISOString() }; n++; } }); s.notes = {}; WB.commit(); VK.toast(n + " notes turned into comments.", "success"); });
    WB.lookHooks.push(function (k) { var n = sh().notes; if (n && n[k.a]) { k.cls += " has-note"; if (WB.showNotes) k.cls += " note-open"; } });
    var paint0 = WB.onPaint; WB.onPaint = function () {
        if (paint0) paint0(); var n = sh().notes || {};
        Object.keys(n).forEach(function (a) { var td = WB.td(a); if (!td) return; td.setAttribute("title", "Note: " + n[a]); if (WB.showNotes) td.insertAdjacentHTML("beforeend", "<span class='wb-notepop'>" + esc(n[a]) + "</span>"); });
    };

    // ------------------------------------------------------------ Show changes: a log of who changed which cells, kept in the file (last 500)
    var lastCells = null;
    function snapCells() { var o = {}; var s = sh(); if (Object.keys(s.cells).length > 60000) return null; Object.keys(s.cells).forEach(function (a) { o[a] = s.cells[a].input; }); return { si: WB.si, cells: o }; }
    var ch0 = WB.onChange; WB.onChange = function () {
        if (ch0) ch0();
        var now = snapCells(); if (!now) { lastCells = null; send(); return; }
        if (lastCells && lastCells.si === now.si) {
            var diff = [], seen = {};
            Object.keys(now.cells).forEach(function (a) { seen[a] = 1; if (now.cells[a] !== lastCells.cells[a]) diff.push([a, lastCells.cells[a] == null ? "" : lastCells.cells[a], now.cells[a]]); });
            Object.keys(lastCells.cells).forEach(function (a) { if (!seen[a] && lastCells.cells[a]) diff.push([a, lastCells.cells[a], ""]); });
            if (diff.length && diff.length < 2000) { var m = meta(); m.changes = m.changes || []; m.changes.unshift({ at: new Date().toISOString(), by: VK.me || "", sheet: sh().name, n: diff.length, list: diff.slice(0, 20) }); m.changes = m.changes.slice(0, 500); }
        }
        lastCells = now;
        send();
    };
    setTimeout(function () { lastCells = snapCells(); }, 500);
    var sheet0 = WB.goSheet; WB.goSheet = function (i) { sheet0(i); lastCells = snapCells(); };
    on("showChanges", function () {
        var list = meta().changes || [];
        WB.panel("Changes", "history", list.length ? "<div class='wb-changes'>" + list.slice(0, 120).map(function (c) { return "<div class='wb-chg'><b>" + esc(c.by || "Someone") + "</b> changed " + c.n + " cell" + (c.n === 1 ? "" : "s") + " on " + esc(c.sheet) + " <small>" + new Date(c.at).toLocaleString() + "</small><ul>" + c.list.slice(0, 6).map(function (d) { return "<li><a href='#' data-goto='" + esc(c.sheet) + "!" + d[0] + "'>" + d[0] + "</a> <s>" + esc(String(d[1]).slice(0, 40)) + "</s> → <b>" + esc(String(d[2]).slice(0, 40)) + "</b></li>"; }).join("") + (c.list.length > 6 ? "<li>…</li>" : "") + "</ul></div>"; }).join("") + "</div>" : "<p class='vk-muted'>No changes recorded yet. Changes are kept from now on.</p>", null, null, "620px");
    });
    document.addEventListener("click", function (e) { var g = e.target.closest("[data-goto]"); if (!g) return; e.preventDefault(); var p = g.getAttribute("data-goto").split("!"), si = E.host.sheetIndex(p[0]), at = E.parseAddr(p[1]); if (si >= 0 && at) { WB.close("wbxDialog"); WB.goSheet(si); WB.select(at.c, at.r); } });

    // ------------------------------------------------------------ View: custom views and a new window
    on("customViews", function () {
        var m = meta(); m.views = m.views || [];
        WB.panel("Custom views", "eye", (m.views.length ? m.views.map(function (v, i) { return "<div class='wb-scn'><b>" + esc(v.name) + "</b><small>" + esc(v.sheet) + " · zoom " + v.zoom + "%</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='viewShow' data-arg='" + i + "'>Show</button><button type='button' class='vk-btn vk-btn-light' data-cmd='viewDel' data-arg='" + i + "'><i class='fa fa-trash-o'></i></button></span></div>"; }).join("") : "<p class='vk-muted'>A custom view remembers the sheet, zoom, hidden rows and columns, filters and the selected cell.</p>") + "<label class='vk-field'>Save the current view as<input id='cvName' placeholder='e.g. Print view'/></label>", "Add view", function () {
            var n = WB.fval("cvName"); if (!n) return false; var s = sh();
            m.views.push({ name: n, sheet: s.name, zoom: VK.zoom || 100, hiddenRows: s.hiddenRows.slice(), hiddenCols: s.hiddenCols.slice(), filterOut: JSON.parse(JSON.stringify(s.filterOut)), cell: WB.curAddr() }); WB.changed(); VK.toast("View saved.", "success");
        }, "520px");
    });
    on("viewShow", function (i) { var v = meta().views[+i], si = E.host.sheetIndex(v.sheet); if (si < 0) return; WB.close("wbxDialog"); WB.goSheet(si); var s = sh(); s.hiddenRows = v.hiddenRows.slice(); s.hiddenCols = v.hiddenCols.slice(); s.filterOut = JSON.parse(JSON.stringify(v.filterOut)); if (VK.setZoom) VK.setZoom(v.zoom); WB.commit(true); var p = E.parseAddr(v.cell); if (p) WB.select(p.c, p.r); });
    on("viewDel", function (i) { meta().views.splice(+i, 1); WB.changed(); VK.handlers.customViews(); });
    on("newWindow", function () { window.open(location.href, "_blank"); });

    // ------------------------------------------------------------ macros: record ribbon commands, replay them later (no code is ever stored or run)
    var rec = null, SKIP = { macroRecord: 1, macroStop: 1, macroRun: 1, macros: 1, macroPlay: 1, macroDel: 1, wbxOk: 1, fileMenu: 1, promptOk: 1 };
    Object.keys(VK.handlers).forEach(wrap);
    function wrap(k) { var f = VK.handlers[k]; if (SKIP[k] || f.__mac) return; var g = function () { if (rec) rec.steps.push({ c: k, a: [].slice.call(arguments, 0, 2), at: WB.curAddr() }); return f.apply(this, arguments); }; g.__mac = 1; VK.handlers[k] = g; }
    on("macroRecord", function () { WB.ask("Record macro", "Macro name", "Macro" + ((meta().macros || []).length + 1), function (n) { rec = { name: n || "Macro", steps: [], rel: true }; Object.keys(VK.handlers).forEach(wrap); document.body.classList.add("wb-recording"); VK.toast("Recording. Use the ribbon as usual, then press Stop recording.", "info"); }); });
    on("macroStop", function () { if (!rec) { VK.toast("Nothing is being recorded.", "info"); return; } var m = meta(); m.macros = m.macros || []; m.macros.push(rec); var n = rec.steps.length; rec = null; document.body.classList.remove("wb-recording"); WB.changed(); VK.toast("Macro saved with " + n + " steps.", "success"); });
    on("macros", function () {
        var list = meta().macros || [];
        WB.panel("Macros", "play-circle", list.length ? list.map(function (m, i) { return "<div class='wb-scn'><b>" + esc(m.name) + "</b><small>" + m.steps.length + " steps: " + esc(m.steps.slice(0, 5).map(function (s) { return s.c; }).join(", ")) + (m.steps.length > 5 ? "…" : "") + "</small><span><button type='button' class='vk-btn vk-btn-light' data-cmd='macroPlay' data-arg='" + i + "'><i class='fa fa-play'></i> Run</button><button type='button' class='vk-btn vk-btn-light' data-cmd='macroDel' data-arg='" + i + "'><i class='fa fa-trash-o'></i></button></span></div>"; }).join("") : "<p class='vk-muted'>No macros yet. Press Record macro, use the ribbon, then Stop recording. Macros replay ribbon commands on the cells you select; they never contain code.</p>", null, null, "560px");
    });
    on("macroPlay", function (i) { var m = (meta().macros || [])[+i]; if (!m) return; WB.close("wbxDialog"); m.steps.forEach(function (s) { var f = VK.handlers[s.c]; if (f) try { f.apply(null, s.a); } catch (x) { } }); VK.toast(m.name + " ran " + m.steps.length + " steps.", "success"); });
    on("macroDel", function (i) { meta().macros.splice(+i, 1); WB.changed(); VK.handlers.macros(); });

    // ------------------------------------------------------------ Dictate: speak into the selected cell
    var speech = null;
    on("dictate", function () {
        var SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { VK.toast("This browser can't take dictation. Try Chrome or Edge.", "info"); return; }
        if (speech) { speech.stop(); return; }
        speech = new SR(); speech.lang = navigator.language || "en-IN"; speech.interimResults = false; speech.continuous = true;
        speech.onresult = function (e) { var t = ""; for (var i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) t += e.results[i][0].transcript; t = t.trim(); if (!t) return; if (!WB.mark()) return; var a = WB.curAddr(), c = WB.cell(a, true); c.input = /^next$/i.test(t) ? c.input : (c.input ? c.input + " " : "") + t; WB.commit(); if (/^next$/i.test(t)) WB.select(WB.cur().c, WB.cur().r + 1); };
        speech.onend = function () { speech = null; WB.setOn("dictate", null, false); };
        speech.start(); WB.setOn("dictate", null, true); VK.toast("Listening. Speak into the selected cell; say \"next\" to move down. Press Dictate again to stop.", "info");
    });

    // ------------------------------------------------------------ co-authoring: cells travel as small changes to everyone in the same workbook
    // Everything travels: cells (value and look), each sheet's settings (sizes, merges, hidden rows and columns,
    // freeze, charts, tables, pivots, filters...), the sheet list (add, delete, rename, move) and the book's names.
    // After every change the browser compares the book with what it last sent and sends only what differs, so row
    // and column inserts, sorts and fills reach everyone too. Someone who opens the workbook later gets the whole
    // current book from a person already in it, so nobody starts from an older save.
    var conn = null, people = {}, applying = false, base = null, diffT = 0, LIVE_MAX = 150000, FULL_MAX = 12 * 1024 * 1024;
    function liveOn() { return conn && !key && !WB.big; }
    function uidOf(s, i) { if (!s.uid) s.uid = i != null ? "s" + i : "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); return s.uid; }
    WB.book.sheets.forEach(function (s, i) { uidOf(s, i); });
    function propsOf(s) { var o = {}; Object.keys(s).forEach(function (k) { if (k !== "cells") o[k] = JSON.stringify(s[k]); }); return o; }
    function cellsOf(s) { var o = {}; Object.keys(s.cells).forEach(function (a) { o[a] = JSON.stringify(s.cells[a]); }); return o; }
    function countCells() { var n = 0; WB.book.sheets.forEach(function (s) { n += Object.keys(s.cells).length; }); return n; }
    /** What the book looks like now, as strings that are cheap to compare. Cells of other sheets only when the book is small enough. */
    function capture() {
        var all = countCells() <= LIVE_MAX, o = { order: [], names: {}, props: {}, cells: {}, meta: JSON.stringify(WB.book.meta || {}), bnames: JSON.stringify(WB.book.names || {}) };
        WB.book.sheets.forEach(function (s, i) { var u = uidOf(s); o.order.push(u); o.props[u] = propsOf(s); if (all || i === WB.si) o.cells[u] = cellsOf(s); });
        return o;
    }
    function rebase() { base = liveOn() ? capture() : null; }
    function post(op) { conn.invoke("Op", JSON.stringify(op)).catch(function () { }); }
    /** Sends what changed since the last call. */
    function flush() {
        clearTimeout(diffT); diffT = 0;
        if (!liveOn() || applying) return;
        if (!base) { rebase(); return; }
        var now = capture(), B = WB.book;
        var added = {}, struct = now.order.join("|") !== base.order.join("|");
        now.order.forEach(function (u, i) { if (!base.props[u]) { added[u] = B.sheets[i]; struct = true; } });
        if (struct || now.bnames !== base.bnames || now.meta !== base.meta) post({ t: "book", order: now.order, added: added, names: B.names || {}, meta: B.meta || {} });
        now.order.forEach(function (u, i) {
            if (added[u]) return;
            var s = B.sheets[i], was = base.props[u], is = now.props[u], ch = {}, gone = [], any = false;
            Object.keys(is).forEach(function (k) { if (is[k] !== was[k]) { ch[k] = s[k]; any = true; } });
            Object.keys(was).forEach(function (k) { if (!(k in is)) { gone.push(k); any = true; } });
            if (any) post({ t: "props", uid: u, props: ch, gone: gone });
            var ci = now.cells[u], cw = base.cells[u]; if (!ci || !cw) return;
            var cells = {}, n = 0;
            Object.keys(ci).forEach(function (a) { if (ci[a] !== cw[a]) { cells[a] = s.cells[a]; n++; } });
            Object.keys(cw).forEach(function (a) { if (!(a in ci)) { cells[a] = null; n++; } });
            if (n) post({ t: "cells", uid: u, cells: cells });
        });
        base = now;
    }
    function send() { if (!liveOn() || applying) return; clearTimeout(diffT); diffT = setTimeout(flush, 120); }
    function byUid(u) { for (var i = 0; i < WB.book.sheets.length; i++) if (WB.book.sheets[i].uid === u) return i; return -1; }
    function redraw(full) {
        if (full) { E.clear(); WB.build(); if (WB.refreshTabs) WB.refreshTabs(); }
        lastCells = snapCells(); VK.changed(WB.content);
    }
    function receive(id, raw) {
        var op; try { op = JSON.parse(raw); } catch (e) { return; }
        if (op.t === "where" && people[id]) { people[id].where = op.where; paintPeople(); return; }
        // letter by letter: what they are typing into a cell shows in that cell before they press Enter
        if (op.t === "typing" && people[id]) { people[id].typing = op.text == null ? null : { sheet: op.sheet, a: op.a, text: String(op.text).slice(0, 500), at: Date.now() }; paintLive(); return; }
        if (op.t === "hello") { if (op.to === conn.connectionId && op.book && !WB.big && !key) applyFull(op.book, people[id]); return; }
        if (["book", "props", "cells"].indexOf(op.t) < 0 || WB.big || key) return;
        if (WB.editing && WB.editing() && op.t !== "cells") WB.commitEdit(0, 0);
        flush();   // our own unsent change goes first, so it is not mistaken for theirs
        applying = true;
        try {
            var B = WB.book, cur = B.sheets[WB.si] && B.sheets[WB.si].uid, p = people[id];
            if (op.t === "book") {
                var list = [];
                op.order.forEach(function (u) { var i = byUid(u); if (i >= 0) list.push(B.sheets[i]); else if (op.added && op.added[u]) list.push(WB.norm(op.added[u])); });
                if (list.length) { B.sheets = list; var k = byUid(cur); WB.si = k >= 0 ? k : Math.min(WB.si, list.length - 1); }
                B.names = op.names || {}; B.meta = op.meta || {};
                redraw(true);
            } else {
                var si = byUid(op.uid); if (si < 0) return;
                var s = B.sheets[si];
                if (op.t === "props") {
                    Object.keys(op.props).forEach(function (k) { s[k] = op.props[k]; });
                    (op.gone || []).forEach(function (k) { delete s[k]; });
                    if (si === WB.si) redraw(true); else { E.clear(); redraw(false); }
                } else {
                    var dirty = [];
                    Object.keys(op.cells).forEach(function (a) { if (op.cells[a]) s.cells[a] = op.cells[a]; else delete s.cells[a]; dirty.push({ si: si, a: a }); });
                    E.dirty(dirty); if (si === WB.si) WB.paint(true); redraw(false);
                    if (p) { flash(p, Object.keys(op.cells)[0], si); if (p.typing) { p.typing = null; paintLive(); } }
                }
            }
        } catch (x) { if (window.console) console.error("Live change could not be applied", x); }
        finally { applying = false; rebase(); }
    }
    /** A newcomer takes the book as the people already in it have it (their unsaved changes included). */
    function applyFull(book, from) {
        if (WB.editing && WB.editing()) WB.commitEdit(0, 0);
        var cur = WB.book.sheets[WB.si] && WB.book.sheets[WB.si].uid;
        applying = true;
        try {
            WB.book.sheets = (book.sheets || []).map(WB.norm); WB.book.names = book.names || {}; if (book.meta) WB.book.meta = book.meta;
            var k = byUid(cur); WB.si = k >= 0 ? k : 0;
            redraw(true);
        } finally { applying = false; rebase(); }
        if (from) VK.toast("You have " + from.name + "'s latest version of this workbook.", "info");
    }
    /** When someone opens the workbook, one person already in it (the first by connection) sends them the whole book. */
    function greet(newId) {
        if (!liveOn()) return;
        var ids = Object.keys(people).filter(function (x) { return x !== newId; }).concat([conn.connectionId]).sort();
        if (ids[0] !== conn.connectionId) return;
        flush();
        var book = { sheets: WB.book.sheets, names: WB.book.names, meta: WB.book.meta }, json = JSON.stringify(book);
        if (json.length > FULL_MAX) return;
        post({ t: "hello", to: newId, book: book });
    }
    // their selected cell (a coloured frame with their name) and their unfinished typing
    function paintLive() {
        var wrapEl = document.getElementById("sheetWrap"); if (!wrapEl) return;
        [].forEach.call(wrapEl.querySelectorAll(".wb-peer-at"), function (x) { x.remove(); });
        Object.keys(people).forEach(function (id) {
            var p = people[id], w = String(p.where || ""), k = w.lastIndexOf("!"); if (k < 0) return;
            var t = p.typing && Date.now() - p.typing.at < 15000 ? p.typing : null;
            var sheetName = t ? t.sheet : w.slice(0, k), a = t ? t.a : w.slice(k + 1);
            if (sheetName !== sh().name) return;
            var at = E.parseAddr(a), b = at && WB.boxOf({ c1: at.c, r1: at.r, c2: at.c, r2: at.r }); if (!b) return;
            var el = document.createElement("div"); el.className = "wb-peer-at" + (t ? " typing" : "");
            el.style.cssText = "left:" + b.x + "px;top:" + b.y + "px;min-width:" + b.w + "px;height:" + b.h + "px;--p:" + (p.color || p.tone || "#B0306E");
            el.innerHTML = "<span class='wb-peer-tag'>" + esc(p.name) + (t ? " is typing" : "") + "</span>" + (t ? "<em>" + esc(t.text) + "<i></i></em>" : "");
            wrapEl.appendChild(el);
        });
    }
    var livePaint0 = WB.paint; WB.paint = function () { var r = livePaint0.apply(this, arguments); if (conn && Object.keys(people).length) paintLive(); return r; };
    setInterval(function () { if (conn && Object.keys(people).some(function (k) { return people[k].typing; })) paintLive(); }, 5000);
    var typeT = 0, typedAt = "";
    function sendTyping(text) {
        if (!conn || key) return; clearTimeout(typeT);
        typeT = setTimeout(function () { var a = WB.curAddr(); typedAt = text == null ? "" : a; conn.invoke("Op", JSON.stringify({ t: "typing", sheet: sh().name, a: a, text: text })).catch(function () { }); }, 90);
    }
    document.addEventListener("input", function (e) { var t = e.target; if (t && (t.id === "formulaBar" || (t.tagName === "TEXTAREA" && t.closest && t.closest("#sheetWrap, #work")))) sendTyping(t.value); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && typedAt) sendTyping(null); }, true);
    function flash(p, a, si) { if (si !== WB.si) return; var at = E.parseAddr(a), b = at && WB.boxOf({ c1: at.c, r1: at.r, c2: at.c, r2: at.r }); if (!b) return; var el = document.createElement("div"); el.className = "wb-peer"; el.style.cssText = "left:" + b.x + "px;top:" + b.y + "px;width:" + b.w + "px;height:" + b.h + "px;--peer:" + (p.color || p.tone || "#B0306E"); el.innerHTML = "<span>" + esc(p.name) + "</span>"; document.getElementById("sheetWrap").appendChild(el); setTimeout(function () { el.remove(); }, 2500); }
    function paintPeople() {
        var box = document.getElementById("wbPeople"); if (!box) { box = document.createElement("div"); box.id = "wbPeople"; box.className = "wb-people"; var at = document.querySelector(".vk-appbar .vk-appbar-about, .vk-appbar-about"); if (at) at.insertAdjacentElement("beforebegin", box); else { var ab = document.querySelector(".vk-appbar"); if (ab) ab.appendChild(box); else return; } }
        var list = Object.keys(people).map(function (k) { return people[k]; });
        box.innerHTML = list.map(function (p) { return "<span class='wb-person' title='" + esc(p.name + (p.where ? " · " + p.where : "")) + "' style='background:" + (p.color || p.tone || "#B0306E") + "'>" + esc((p.name || "?").split(/\s+/).map(function (w) { return w[0]; }).join("").slice(0, 2).toUpperCase()) + "</span>"; }).join("");
        box.hidden = !list.length;
    }
    function start() {
        if (locked || key || !VK.docId || !VK.loadScript) { setTimeout(start, 5000); return; }
        VK.loadScript("/_content/Vaikunth.UI/lib/signalr/signalr.min.js").then(function () {
            var c = new signalR.HubConnectionBuilder().withUrl("/hubs/coedit").withAutomaticReconnect([0, 2000, 5000, 10000, 30000]).configureLogging(signalR.LogLevel.None).build();
            c.on("joined", function (p) { people[p.id] = p; paintPeople(); greet(p.id); VK.toast(p.name + " opened this workbook. You can edit together.", "info"); });
            c.on("left", function (id) { var p = people[id]; delete people[id]; paintPeople(); paintLive(); if (p) VK.toast(p.name + " closed the workbook."); });
            c.on("where", function (id, w) { if (people[id]) { people[id].where = w; paintPeople(); paintLive(); } });
            c.on("op", receive);
            c.onreconnected(function () { join(c); });
            return c.start().then(function () { conn = c; rebase(); return join(c); });
        }).catch(function () { conn = null; });
    }
    function join(c) { return c.invoke("Join", VK.docId).then(function (list) { people = {}; (list || []).forEach(function (p) { people[p.id] = p; }); paintPeople(); paintLive(); }).catch(function () { }); }
    var liveGo0 = WB.goSheet; WB.goSheet = function () { var r = liveGo0.apply(this, arguments); if (conn) setTimeout(paintLive, 0); return r; };
    var lastWhere = "", sel0 = WB.onSelect; WB.onSelect = function (a, g) { if (sel0) sel0(a, g); var w = sh().name + "!" + a; if (conn && w !== lastWhere) { lastWhere = w; conn.invoke("Where", w).catch(function () { }); } };
    setTimeout(start, 1500);

    // ------------------------------------------------------------ start: locked files ask for the password first
    var tog0 = WB.moreToggles; WB.moreToggles = function () { if (tog0) tog0(); WB.setOn("protectBook", null, !!meta().structure); };
    if (locked) lockScreen(); else setTimeout(askReadOnly, 0);
})();

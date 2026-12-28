/* Hrishikesha Workbook · protection: sheets protected with a password (as Excel files keep it), what may still be done on
   them, the protected sheet list, and sheets that are hidden. Loaded last, so it stands in front of every command.
   The lock is { algorithm, hash, salt, spin } or { legacy }, with allow: [...]; the password itself is never kept. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB;
    if (!WB || !window.VK) return;
    function sh() { return WB.sh(); }
    function meta() { return WB.book.meta || (WB.book.meta = {}); }
    function words(s) { var o = {}; s.split(" ").forEach(function (k) { o[k] = 1; }); return o; }
    function hasPw(l) { return !!(l && (l.hash || l.legacy)); }
    function call(password, lock) {
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        return fetch("/workbook/editor/sheetlock", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify({ password: password, lock: lock || null }) })
            .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    }

    // ------------------------------------------------------------ what a protected sheet still lets people do
    /** May this kind of change (Excel's names: sort, autoFilter, formatColumns...) be made here? Says so when not. */
    WB.may = function (what) {
        var s = sh(); if (!s.protected || ((s.lock || {}).allow || []).indexOf(what) >= 0) return true;
        VK.toast("The sheet is protected, so this isn't allowed. Use Unprotect sheet on the Review tab first.", "info"); return false;
    };
    var ASK = {
        formatCells: "bold italic underline strike color fill font fontSize growFont shrinkFont border align valign wrap rotate indent format decimals cellStyle formatCells clearFormat copyStyle pasteFormats cfAdd cfAsk cfBars2 cfClear cfDate cfFormula cfIcons cfOk cfScale2 cfUnique",
        formatColumns: "colWidth autoCol hideCols", formatRows: "rowHeight autoRow hideRows", insertRows: "insertRows", insertColumns: "insertCols", deleteRows: "deleteRows", deleteColumns: "deleteCols",
        sort: "sortAsc sortDesc sortDialog sortOk", autoFilter: "clearFilter reapplyFilter", insertHyperlinks: "link linkOk clearLinks"
    }, FLAG = {}, k0;
    for (k0 in ASK) ASK[k0].split(" ").forEach(function (c) { FLAG[c] = k0; });
    // never on a protected sheet
    var NEVER = words("merge tableStyle tableStyleDefault tableRemove tableTotal tdName tdOpt tdResize tdToRange textToCols textColsOk removeDups validation validOk clearValidation cfManage clearAll insertCellsDown deleteCellsUp " +
        "filter groupRows groupCols ungroup subtotals consolidate dataTable goalSeek goalOk solver scenarioShow replaceAll unhideAll checkbox sparkline toBig");
    // changes to what's in the cells: every selected cell has to be unlocked
    var CELLS = words("clear paste pasteValues pasteFormulas pasteTranspose fillDown fillRight fillSeries flashFill autoSum insertDate symbol trimCells dictate translate spellApply fnPick fnInsert replaceOne");
    var FOLLOW = words("promptOk wbxOk editOk editCancel sortOk linkOk validOk");

    /** The cells of the selected rows (or columns) that already exist are all unlocked. */
    function linesOpen(rows) {
        var g = WB.range(), s = sh(), ok = true;
        Object.keys(s.cells).forEach(function (a) { if (!ok || s.cells[a].unlocked) return; var p = E.parseAddr(a); if (p && (rows ? p.r >= g.r1 && p.r <= g.r2 : p.c >= g.c1 && p.c <= g.c2)) ok = false; });
        if (!ok) WB.lockedToast();
        return ok;
    }
    function here(fn) { if (WB.big && WB.big.withSel) WB.big.withSel(fn); else fn(); }
    function guard(k) {
        var f = VK.handlers[k];
        if (typeof f !== "function") return;
        VK.handlers[k] = function () {
            var self = this, args = arguments, go = function () { return f.apply(self, args); };
            if (!FOLLOW[k]) WB.granted = false;
            if (!sh().protected) return go();
            if (NEVER[k]) { VK.toast("The sheet is protected, so this isn't allowed. Use Unprotect sheet on the Review tab first.", "info"); return; }
            if (FLAG[k]) {
                if (!WB.may(FLAG[k])) return;
                if (k === "deleteRows" || k === "deleteCols") {
                    var rows = k === "deleteRows", g = WB.range(), s = sh();
                    WB.setRange(rows ? { c1: 0, r1: g.r1, c2: s.cols - 1, r2: g.r2 } : { c1: g.c1, r1: 1, c2: g.c2, r2: s.rows });
                    here(function () { if (linesOpen(rows)) { WB.granted = true; go(); } });
                    return;
                }
                if (/^sort/.test(k) && k !== "sortDialog") {
                    var r = WB.range(), one = r.r1 === r.r2;
                    if (one && !sh().filter) { VK.toast("Select the rows to sort.", "info"); return; }
                    if (!one) { here(function () { if (WB.openFor(WB.range())) { WB.granted = true; go(); } }); return; }
                    var fg = E.parseRange(sh().filter);
                    if (!WB.openFor({ c1: fg.c1, c2: fg.c2, r1: fg.r1 + 1, r2: WB.big ? fg.r1 + 1 : fg.r2 })) return;
                    if (k === "sortOk") { VK.toast("Select the rows to sort.", "info"); return; }
                    var col = Math.max(fg.c1, Math.min(fg.c2, WB.cur().c));
                    if (WB.bigSort) { WB.bigSort(fg, col, k === "sortDesc"); return; }
                    if (WB.mark(true)) { WB.sortRows(fg, [{ c: col, dir: k === "sortDesc" ? -1 : 1 }], true); WB.commit(true); }
                    return;
                }
                WB.granted = true; return go();
            }
            if (CELLS[k]) { here(function () { if (WB.openFor(WB.range())) go(); }); return; }
            return go();
        };
    }

    // ------------------------------------------------------------ Protect sheet
    var RIGHTS = [["formatCells", "Change how cells look"], ["formatColumns", "Change column widths"], ["formatRows", "Change row heights"], ["insertRows", "Insert rows"], ["deleteRows", "Delete rows"], ["sort", "Sort"], ["autoFilter", "Use the filter"]];
    function pwField(id, label) { return "<label class='vk-field'>" + label + "<input type='password' id='" + id + "' maxlength='255' autocomplete='new-password'/></label>"; }
    /** Asks for the password of a lock, then runs fn. A lock without a password opens straight away. */
    function openLock(title, text, lock, fn) {
        if (!hasPw(lock)) { fn(); return; }
        var busy = false;
        WB.panel(title, "unlock", "<p class='vk-muted'>" + text + "</p>" + pwField("lockPw", "Password"), "Unprotect", function () {
            if (busy) return false;
            busy = true;
            call(WB.fval("lockPw"), lock).then(function (r) {
                busy = false;
                if (!r.ok) { VK.toast("That password isn't right. Passwords are case-sensitive.", "error"); var i = document.getElementById("lockPw"); if (i) { i.value = ""; i.focus(); } return; }
                WB.close("wbxDialog"); fn();
            }, function () { busy = false; VK.toast("The password couldn't be checked. Check the connection and try again.", "error"); });
            return false;
        }, "420px");
        setTimeout(function () { var i = document.getElementById("lockPw"); if (i) i.focus(); }, 60);
    }
    /** Asks for a new password (or none), then runs fn(lock). */
    function makeLock(title, text, rights, fn) {
        var busy = false;
        WB.panel(title, "lock", "<p class='vk-muted'>" + text + "</p>" + pwField("lockPw", "Password (leave empty for none)") + pwField("lockPw2", "Type it again") +
            (rights ? "<p class='vk-muted'>People may still:</p><div class='vk-checks'>" + RIGHTS.map(function (x) { return "<label><input type='checkbox' data-right='" + x[0] + "'/> " + x[1] + "</label>"; }).join("") + "</div>" : ""), "Protect", function (body) {
            var a = WB.fval("lockPw"), box = body || document.getElementById("wbxDialog");
            if (busy) return false;
            if (a !== WB.fval("lockPw2")) { VK.toast("The two passwords don't match.", "error"); return false; }
            var allow = [].map.call(box.querySelectorAll("[data-right]:checked"), function (i) { return i.getAttribute("data-right"); });
            function finish(l) { if (rights) l.allow = allow; fn(l); }
            if (!a) { finish({}); return; }
            busy = true;
            call(a, null).then(function (r) { busy = false; if (!r.ok) throw new Error(); WB.close("wbxDialog"); finish(r.made); }).catch(function () { busy = false; VK.toast("The sheet couldn't be protected. Check the connection and try again.", "error"); });
            return false;
        }, "440px");
    }
    function sheetDone(text) { WB.clearUndo(); WB.drawTabs(); WB.toggles(); WB.select(WB.cur().c, WB.cur().r); WB.changed(); VK.toast(text, "success"); }
    VK.on("protect", function () {
        var s = sh();
        if (s.protected) {
            openLock("Unprotect sheet", "Type the password of " + WB.esc(s.name) + " to change its locked cells.", s.lock, function () {
                if (!WB.mark(true)) return; s.protected = false; delete s.lock; sheetDone("Sheet unprotected.");
            });
        } else makeLock("Protect sheet", "Locked cells can't be changed. Every cell is locked unless you unlock it first under Format cells, Protection.", true, function (l) {
            if (!WB.mark(true)) return; s.protected = true; s.lock = l; sheetDone("Sheet protected. Unlocked cells can still be filled in.");
        });
        WB.toggles();
    });

    // ------------------------------------------------------------ Protect workbook: the list of sheets
    VK.on("protectBook", function () {
        var m = meta();
        function done(t) { WB.clearUndo(); WB.changed(); WB.toggles(); VK.toast(t, "success"); }
        if (m.structure) openLock("Unprotect workbook", "Type the password to add, delete, rename, move or unhide sheets.", m.structLock, function () { if (!WB.mark(true)) return; m = meta(); m.structure = false; delete m.structLock; done("Structure unprotected."); });
        else makeLock("Protect workbook", "Sheets can't be added, deleted, moved, renamed, hidden or unhidden.", false, function (l) { if (!WB.mark(true)) return; m = meta(); m.structure = true; m.structLock = l; done("Structure protected."); });
        WB.toggles();
    });
    ["hideSheet", "unhideSheet", "unhideAllSheets", "pivotNew", "pivotRecommend", "scenarioSummary", "forecast", "dataModelReport", "slicerNewSheet"].forEach(function (cmd) {
        var f = VK.handlers[cmd]; if (!f) return;
        VK.handlers[cmd] = function () { if (meta().structure) { VK.toast("The workbook's structure is protected. Turn it off with Protect workbook on the Review tab.", "info"); return; } return f.apply(this, arguments); };
    });

    Object.keys(VK.handlers).forEach(guard);

    // ------------------------------------------------------------ hidden sheets stay hidden, whatever leads to them
    function firstShown() { for (var i = 0; i < WB.book.sheets.length; i++) if (!WB.book.sheets[i].hiddenSheet) return i; return 0; }
    var go0 = WB.goSheet;
    WB.goSheet = function (i) {
        i = Math.max(0, Math.min(WB.book.sheets.length - 1, i));
        if (!WB.showHidden && WB.book.sheets[i] && WB.book.sheets[i].hiddenSheet) {
            if (sh() && !sh().hiddenSheet) { VK.toast(WB.book.sheets[i].name + " is a hidden sheet." + (meta().structure ? "" : " Right-click a sheet tab and choose Unhide to see it."), "info"); return; }
            i = firstShown();
        }
        return go0.call(this, i);
    };
    function away() { if (sh() && sh().hiddenSheet && WB.book.sheets.some(function (s) { return !s.hiddenSheet; })) WB.goSheet(firstShown()); }
    var apply0 = WB.applyBook; if (apply0) WB.applyBook = function (o) { apply0(o); away(); };
    setTimeout(away, 0);

    // Copies opened from Excel before protection was kept have none of it, and nothing in them says so. New copies carry meta.xl.
    VK.on("oldCopyOk", function () { var b = document.getElementById("wbOldBar"); if (b) b.remove(); if (!WB.mark(true)) return; meta().xl = 1; WB.changed(); });
    function oldCopy() {
        var row = document.getElementById("formulaRow"), all = WB.book.sheets;
        if (!row || meta().xl || meta().structure || document.getElementById("wbOldBar") || all.some(function (s) { return s.protected; }) || !(WB.big || all.some(function (s) { return s.hiddenSheet; }))) return;
        var bar = document.createElement("div"); bar.id = "wbOldBar"; bar.className = "wb-robar";
        bar.innerHTML = "<i class='fa fa-unlock-alt'></i><span><b>This copy is not protected.</b> If its Excel file has a password, open the Excel file again to bring in the locked cells and hidden sheets.</span>" +
            "<button type='button' class='vk-btn vk-btn-light' data-cmd='openExcel'>Open Excel file</button><button type='button' class='vk-btn vk-btn-light' data-cmd='oldCopyOk'>Not needed</button>";
        row.insertAdjacentElement("beforebegin", bar);
    }
    setTimeout(oldCopy, 0);

    // the Review buttons say what they will do
    var tog0 = WB.toggles;
    WB.toggles = function () {
        var r = tog0.apply(this, arguments), on = !!sh().protected;
        [].forEach.call(document.querySelectorAll('[data-cmd="protect"]'), function (b) {
            var walk = document.createTreeWalker(b, NodeFilter.SHOW_TEXT, null, false), n;
            while ((n = walk.nextNode())) if (/^\s*(Unprotect|Protect) sheet\s*$/.test(n.nodeValue)) n.nodeValue = on ? "Unprotect sheet" : "Protect sheet";
        });
        return r;
    };
    WB.toggles();
})();

/* Hrishikesha Workbook · ribbon commands: Home, Insert (cells), Formulas, Data and Review. */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB, on = VK.on;
    function sh() { return WB.sh(); }
    function esc(s) { return WB.esc(s); }
    function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ""; }
    function set(id, v) { var e = document.getElementById(id); if (e) e.value = v == null ? "" : v; }
    function dlg(id) { var d = document.getElementById(id); if (d && !d.open) d.showModal(); return d; }
    function close(id) { var d = document.getElementById(id); if (d && d.open) d.close(); }
    WB.dlg = dlg; WB.close = close; WB.val = WB.val || null;
    function confirmBox(title, text, yes, fn, danger) {
        if (typeof window.confirmMessageBox === "function") window.confirmMessageBox({ title: title, text: text, type: danger ? "warning" : "question", danger: !!danger, confirmText: yes, cancelText: "Cancel", onConfirm: fn });
        else if (window.confirm(text)) fn();
    }
    WB.confirm = confirmBox;
    var askFn = null;
    /** A small window with one box. */
    WB.ask = function (title, label, value, fn) {
        var d = document.getElementById("promptDialog");
        d.querySelector("h3").textContent = title;
        var lab = d.querySelector(".vk-dialog-body label"); if (lab) lab.textContent = label;
        set("promptText", value); askFn = fn; d.showModal();
        setTimeout(function () { var i = document.getElementById("promptText"); i.focus(); i.select(); }, 60);
    };
    on("promptOk", function () { var v = val("promptText"); close("promptDialog"); var f = askFn; askFn = null; if (f) f(v); });
    document.getElementById("promptText").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.promptOk(); } });

    /** Changes every selected cell. */
    function each(fn) { if (!WB.mark()) return false; WB.eachSel(function (a, c, r) { fn(WB.cell(a, true), a, c, r); WB.tidy(a); }); WB.commit(); return true; }
    WB.each = each;
    function curCell() { return WB.cell(WB.curAddr()) || {}; }

    // ------------------------------------------------------------ undo, clipboard
    on("undo", function () { WB.undo(); });
    on("redo", function () { WB.redo(); });
    on("fileSaveQuiet", function () { WB.snapshot(true); VK.save(WB.content()); });
    on("copy", function () { var t = WB.copy(false); try { navigator.clipboard.writeText(t); } catch (e) { } VK.toast("Copied. Paste with Ctrl+V."); });
    on("cut", function () { var t = WB.copy(true); try { navigator.clipboard.writeText(t); } catch (e) { } });
    function paste(how) {
        if (WB.clip() && WB.pasteClip(how)) return;
        if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { WB.pasteText(t); }).catch(function () { VK.toast("Press Ctrl+V to paste from another app.", "info"); });
        else VK.toast("Press Ctrl+V to paste from another app.", "info");
    }
    on("paste", function () { paste("all"); });
    on("pasteValues", function () { paste("values"); });
    on("pasteFormats", function () { paste("formats"); });
    on("pasteFormulas", function () { paste("formulas"); });
    on("pasteTranspose", function () { paste("transpose"); });

    // copy style (format painter): the next cells you select get the look
    var painter = null;
    on("copyStyle", function () {
        if (painter) { painter = null; WB.setOn("copyStyle", null, false); document.body.classList.remove("wb-painting"); return; }
        var c = curCell(); painter = JSON.parse(JSON.stringify(c)); delete painter.input;
        WB.setOn("copyStyle", null, true); document.body.classList.add("wb-painting");
        VK.toast("Now select the cells that should look the same.", "info");
    });
    WB.onCellsUp = function () {
        if (!painter) return;
        var p = painter; painter = null; WB.setOn("copyStyle", null, false); document.body.classList.remove("wb-painting");
        each(function (c) { var keep = c.input, link = c.link; Object.keys(c).forEach(function (k) { delete c[k]; }); Object.assign(c, JSON.parse(JSON.stringify(p))); c.input = keep; if (link) c.link = link; });
    };

    // ------------------------------------------------------------ font
    var SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 60, 72];
    function toggle(key) { var onNow = !curCell()[key]; each(function (c) { c[key] = onNow; }); }
    on("bold", function () { toggle("bold"); });
    on("italic", function () { toggle("italic"); });
    on("underline", function () { toggle("underline"); });
    on("strike", function () { toggle("strike"); });
    on("font", function (v) { each(function (c) { c.font = v === "Inter" ? null : v; }); });
    on("fontSize", function (v) { var n = parseFloat(v); if (!n) return; each(function (c) { c.size = n === 11 ? null : n; }); });
    on("growFont", function () { var s = curCell().size || 11, n = SIZES.filter(function (x) { return x > s; })[0] || s; each(function (c) { c.size = n === 11 ? null : n; }); });
    on("shrinkFont", function () { var s = curCell().size || 11, l = SIZES.filter(function (x) { return x < s; }), n = l[l.length - 1] || s; each(function (c) { c.size = n === 11 ? null : n; }); });
    function remember(cmd, v) { var b = document.querySelector('.vk-rmenu [data-cmd="' + cmd + '"].vk-rb-main'); if (b && v) { b.setAttribute("data-arg", v); b.style.setProperty("--swatch", v); } }
    on("fill", function (v) { each(function (c) { c.fill = v || null; }); remember("fill", v); });
    on("color", function (v) { each(function (c) { c.color = v || null; }); remember("color", v); });
    function addBorder(c, letters) {
        var b = c.border || "";
        letters.split("").forEach(function (l) { b = b.replace(new RegExp(l, "i"), "") + l; });
        c.border = b || null;
    }
    on("border", function (kind) {
        var g = WB.range();
        each(function (c, a, col, row) {
            var edges = (row === g.r1 ? "t" : "") + (row === g.r2 ? "b" : "") + (col === g.c1 ? "l" : "") + (col === g.c2 ? "r" : "");
            switch (kind) {
                case "none": c.border = null; break;
                case "all": addBorder(c, "tblr"); break;
                case "outside": if (edges) addBorder(c, edges); break;
                case "thick": if (edges) addBorder(c, edges.toUpperCase()); break;
                case "bottom": if (row === g.r2) addBorder(c, "b"); break;
                case "top": if (row === g.r1) addBorder(c, "t"); break;
                case "left": if (col === g.c1) addBorder(c, "l"); break;
                case "right": if (col === g.c2) addBorder(c, "r"); break;
                case "bottomThick": if (row === g.r2) addBorder(c, "B"); break;
                case "double": if (row === g.r1) addBorder(c, "t"); if (row === g.r2) addBorder(c, "B"); break;
            }
        });
        var b = document.querySelector('.vk-rmenu [data-cmd="border"].vk-rb-main'); if (b && kind !== "none") b.setAttribute("data-arg", kind);
    });

    // ------------------------------------------------------------ alignment
    on("align", function (v) { var same = curCell().align === v; each(function (c) { c.align = same ? null : v; }); });
    on("valign", function (v) { var same = (curCell().valign || "") === v; each(function (c) { c.valign = same || v === "bottom" ? null : v; }); });
    on("wrap", function () { toggle("wrap"); });
    // Orientation: degrees counterclockwise (45, 90), clockwise (-45, -90), or 255 for letters stacked one under another, as in Excel
    on("rotate", function (d) {
        var v = +d || 0, rh = sh().rowH;
        each(function (c, a, cc, r) {
            c.rot = v || null;
            var t = WB.show(WB.val(a), c); if (!v || !t) return;
            var need = Math.round(Math.abs(v) === 45 ? t.length * 5.4 + 14 : v === 255 ? t.length * 15 + 10 : t.length * 7.4 + 14);
            if (!rh[r] || rh[r] < need) rh[r] = Math.min(240, Math.max(24, need));
        });
    });
    on("indent", function (d) { each(function (c) { c.indent = Math.max(0, Math.min(15, (c.indent || 0) + (+d))) || null; if (c.indent && !c.align) c.align = "left"; }); });
    on("merge", function (kind) {
        var g = WB.range(), s = sh();
        if (!WB.mark()) return;
        var touching = function (m) { return !(m.c2 < g.c1 || m.c1 > g.c2 || m.r2 < g.r1 || m.r1 > g.r2); };
        s.merges = s.merges.filter(function (m) { return !touching(E.parseRange(m)); });
        if (kind === "un") { WB.commit(true); return; }
        var areas = kind === "across" ? (function () { var l = []; for (var r = g.r1; r <= g.r2; r++) l.push({ c1: g.c1, c2: g.c2, r1: r, r2: r }); return l; })() : [g];
        var lost = 0;
        areas.forEach(function (ar) {
            if (ar.c1 === ar.c2 && ar.r1 === ar.r2) return;
            var keep = null;
            WB.eachSel(function (a) { var c = s.cells[a]; if (c && c.input !== "" && c.input != null) { if (keep === null) keep = a; else { lost++; c.input = ""; WB.tidy(a); } } }, ar);
            var top = E.addr(ar.c1, ar.r1);
            if (keep && keep !== top) { s.cells[top] = s.cells[keep]; delete s.cells[keep]; }
            if (kind !== "cells") { var c = s.cells[top] || (s.cells[top] = { input: "" }); c.align = "center"; }
            s.merges.push(E.rangeStr(ar));
        });
        WB.commit(true);
        WB.select(g.c1, g.r1);
        if (lost) VK.toast("Merged. Only the first value was kept (" + lost + " other " + (lost === 1 ? "value was" : "values were") + " removed). Undo brings them back.", "info");
    });

    // ------------------------------------------------------------ numbers
    on("format", function (v) {
        if (v === "comma") { each(function (c) { c.format = "comma"; }); return; }
        each(function (c) { c.format = v === "general" ? null : v; if (v === "general") c.decimals = null; if (v === "check") c.format = "check"; });
    });
    on("decimals", function (d) {
        var a = WB.curAddr(), cell = curCell(), shown = WB.show(WB.val(a), cell), now = cell.decimals != null ? cell.decimals : ((/[.](\d+)/.exec(shown.replace(/[^\d.]/g, "")) || [, ""])[1].length);
        var n = Math.max(0, Math.min(10, now + (+d)));
        each(function (c) { c.decimals = n; });
    });

    // ------------------------------------------------------------ styles
    var STYLES = {
        normal: {}, good: { fill: "#C6EFCE", color: "#006100" }, bad: { fill: "#FFC7CE", color: "#9C0006" }, neutral: { fill: "#FFEB9C", color: "#9C5700" },
        input: { fill: "#FFCC99", color: "#3F3F76", border: "tblr" }, note: { fill: "#FFFFCC", border: "tblr" }, title: { size: 18, bold: true, color: "#1E2060" },
        h1: { size: 15, bold: true, color: "#115C45", border: "B" }, h2: { size: 13, bold: true, color: "#115C45", border: "b" }, total: { bold: true, border: "tB" },
        accent: { fill: "#115C45", color: "#FFFFFF", bold: true }, warn: { color: "#C0392B", italic: true },
        calc: { fill: "#F2F2F2", color: "#FA7D00", bold: true, border: "tblr" }, check: { fill: "#A5A5A5", color: "#FFFFFF", bold: true, border: "TBLR" },
        explain: { color: "#7F7F7F", italic: true }, linked: { color: "#FA7D00", border: "B" }, output: { fill: "#F2F2F2", color: "#3F3F3F", bold: true, border: "tblr" },
        h3: { size: 11, bold: true, color: "#115C45", border: "b" }
    };
    on("cellStyle", function (name) {
        var st = STYLES[name] || {};
        each(function (c) { ["fill", "color", "bold", "italic", "size", "border", "underline", "strike", "font"].forEach(function (k) { delete c[k]; }); Object.assign(c, st); });
    });
    /** The block of filled cells around (c, r), like Ctrl+A in a list. */
    WB.region = function (c, r) {
        var has = function (cc, rr) { return cc >= 0 && rr >= 1 && WB.val(E.addr(cc, rr)) !== ""; };
        var g = { c1: c, c2: c, r1: r, r2: r }, grew = true;
        if (!has(c, r)) return g;
        // grow a whole side at a time: growing one row per pass rescanned every row each time, which took minutes on long lists
        var rowHas = function (rr) { for (var x = g.c1; x <= g.c2; x++) if (has(x, rr)) return true; return false; };
        var colHas = function (cc) { for (var y = g.r1; y <= g.r2; y++) if (has(cc, y)) return true; return false; };
        while (grew) {
            grew = false;
            while (rowHas(g.r1 - 1)) { g.r1--; grew = true; }
            while (g.r2 < 1048576 && rowHas(g.r2 + 1)) { g.r2++; grew = true; }
            while (colHas(g.c1 - 1)) { g.c1--; grew = true; }
            while (g.c2 < 16383 && colHas(g.c2 + 1)) { g.c2++; grew = true; }
        }
        // a merged title row on top is not part of the list
        while (g.r1 < g.r2) { var m = WB.mergeAt(g.c1, g.r1); if (m && m.r1 === g.r1 && m.r2 === g.r1 && m.c2 >= g.c2) g.r1++; else break; }
        return g;
    };
    function selOrRegion() { var g = WB.range(); if (g.c1 === g.c2 && g.r1 === g.r2) { var c = WB.cur(); g = WB.region(c.c, c.r); } return g; }
    WB.selOrRegion = selOrRegion;
    function tableAt(c, r) { var s = sh(); for (var i = 0; i < s.tables.length; i++) { var g = E.parseRange(s.tables[i].range); if (g && E.inRange(g, c, r)) return s.tables[i]; } return null; }
    WB.tableAt = tableAt;
    on("tableStyle", function (style) {
        var c = WB.cur(), t = tableAt(c.c, c.r);
        if (!WB.mark()) return;
        if (t) { t.style = style; WB.commit(); return; }
        var g = selOrRegion();
        if (g.r1 === g.r2) { VK.toast("Select the rows of your list first (with its heading row).", "info"); return; }
        var s = sh();
        s.tables = s.tables.filter(function (x) { var h = E.parseRange(x.range); return h.c2 < g.c1 || h.c1 > g.c2 || h.r2 < g.r1 || h.r1 > g.r2; });
        s.tables.push({ name: "Table" + (s.tables.length + 1), range: E.rangeStr(g), style: style, banded: true, totalRow: false });
        if (!s.filter) { s.filter = E.rangeStr(g); s.filterOut = {}; }
        WB.commit(true);
        VK.toast("It's a table now, with filter buttons on its heading row.", "success");
    });
    on("tableStyleDefault", function () { VK.handlers.tableStyle("green"); });
    on("tableTotal", function () {
        var c = WB.cur(), t = tableAt(c.c, c.r); if (!t) { VK.toast("Click inside a table first.", "info"); return; }
        if (!WB.mark()) return;
        var g = E.parseRange(t.range), s = sh();
        if (t.totalRow) {
            for (var x = g.c1; x <= g.c2; x++) delete s.cells[E.addr(x, g.r2)];
            g.r2--; t.totalRow = false;
        } else {
            g.r2++;
            for (x = g.c1; x <= g.c2; x++) {
                var a = E.addr(x, g.r2), nums = false;
                for (var r = g.r1 + 1; r < g.r2; r++) if (typeof WB.val(E.addr(x, r)) === "number") nums = true;
                WB.setInput(a, x === g.c1 ? "Total" : nums ? "=SUM(" + E.addr(x, g.r1 + 1) + ":" + E.addr(x, g.r2 - 1) + ")" : "");
            }
            t.totalRow = true;
        }
        t.range = E.rangeStr(g);
        if (s.filter) { var f = E.parseRange(s.filter); if (f.r1 === g.r1) { f.r2 = g.r2 - (t.totalRow ? 1 : 0); s.filter = E.rangeStr(f); } }
        WB.commit(true);
    });
    on("tableRemove", function () {
        var c = WB.cur(), t = tableAt(c.c, c.r); if (!t) { VK.toast("Click inside a table first.", "info"); return; }
        if (!WB.mark()) return;
        sh().tables.splice(sh().tables.indexOf(t), 1);
        if (sh().filter === t.range) { sh().filter = null; sh().filterOut = {}; }
        WB.commit(true);
    });

    // highlight rules
    var cfKind = null, CF_TEXT = { gt: "Colour cells greater than", lt: "Colour cells less than", between: "Colour cells between", eq: "Colour cells equal to", text: "Colour cells that contain the text", top: "Colour the top items (how many?)", bottom: "Colour the bottom items (how many?)" };
    on("cfAsk", function (kind) {
        cfKind = kind;
        document.getElementById("cfWhat").textContent = CF_TEXT[kind] + " in " + E.rangeStr(selOrRegion()) + ":";
        document.getElementById("cfV2Wrap").hidden = kind !== "between";
        set("cfV1", kind === "top" || kind === "bottom" ? "10" : ""); set("cfV2", "");
        dlg("cfDialog");
        setTimeout(function () { document.getElementById("cfV1").focus(); }, 60);
    });
    on("cfOk", function () {
        var v1 = val("cfV1"); if (!v1) { VK.toast("Type a value first.", "info"); return; }
        close("cfDialog"); addRule(cfKind, v1, val("cfV2"), val("cfStyle"));
    });
    on("cfAdd", function (kind) { addRule(kind, null, null, kind === "bars" ? "green" : kind === "dup" ? "red" : kind === "below" ? "red" : "green"); });
    function addRule(kind, v1, v2, style) {
        if (!WB.mark()) return;
        sh().rules.push({ range: E.rangeStr(selOrRegion()), kind: kind, value: v1, value2: v2, style: style || "red" });
        WB.commit();
        VK.toast("Highlight rule added. Manage rules lists them.", "success");
    }
    on("cfClear", function () {
        var g = WB.range(); if (!WB.mark()) return;
        var n = sh().rules.length;
        sh().rules = sh().rules.filter(function (r) { var h = E.parseRange(r.range); return h.c2 < g.c1 || h.c1 > g.c2 || h.r2 < g.r1 || h.r1 > g.r2; });
        WB.commit(); VK.toast((n - sh().rules.length) + " rule(s) removed.");
    });
    var RULE_NAME = { gt: "Greater than", lt: "Less than", between: "Between", eq: "Equal to", text: "Contains", dup: "Duplicates", blank: "Empty cells", top: "Top", bottom: "Bottom", above: "Above average", below: "Below average", bars: "Data bars", scale: "Colour scale" };
    function drawRules() {
        var list = document.getElementById("cfList"), rules = sh().rules;
        list.innerHTML = rules.length ? rules.map(function (r, i) {
            return "<div class='wb-rule'><span class='wb-rule-sw cf-" + esc(r.style) + "'></span><span><b>" + esc(RULE_NAME[r.kind] || r.kind) + (r.value ? " " + esc(r.value) : "") + (r.value2 ? " and " + esc(r.value2) : "") + "</b><small>" + esc(r.range) + "</small></span><button type='button' class='vk-btn vk-btn-light' data-del-rule='" + i + "'><i class='fa fa-trash-o'></i> Remove</button></div>";
        }).join("") : "<p class='vk-muted'>No highlight rules on this sheet yet.</p>";
    }
    on("cfManage", function () { drawRules(); dlg("cfManageDialog"); });
    document.getElementById("cfList").addEventListener("click", function (e) { var b = e.target.closest("[data-del-rule]"); if (!b || !WB.mark()) return; sh().rules.splice(+b.getAttribute("data-del-rule"), 1); WB.commit(); drawRules(); });

    // ------------------------------------------------------------ inserting and deleting rows and columns
    function shiftKey(a, axis, at, delta) {
        var p = E.parseAddr(a); if (!p) return a;
        var i = axis === "row" ? p.r : p.c;
        if (i < at) return a;
        if (delta < 0 && i < at - delta) return null;
        i += delta;
        if (i < (axis === "row" ? 1 : 0)) return null;
        return axis === "row" ? E.addr(p.c, i) : E.addr(i, p.r);
    }
    function shiftRange(str, axis, at, delta) {
        var g = E.parseRange(str); if (!g) return str;
        var f = function (i, end) { if (i < at) return i; if (delta < 0 && i < at - delta) return end ? at - 1 : at; return i + delta; };
        if (axis === "row") { g.r1 = f(g.r1, false); g.r2 = f(g.r2, true); if (g.r2 < g.r1) return null; }
        else { g.c1 = f(g.c1, false); g.c2 = f(g.c2, true); if (g.c2 < g.c1) return null; }
        return E.rangeStr(g);
    }
    function moveMap(obj, axis, at, delta) { var out = {}; Object.keys(obj).forEach(function (k) { var n = shiftKey(k, axis, at, delta); if (n) out[n] = obj[k]; }); return out; }
    /** Insert (delta > 0) or delete (delta < 0) rows or columns at index `at`, and fix everything that points there. */
    function shift(axis, at, delta) {
        var s = sh(), name = s.name;
        s.cells = moveMap(s.cells, axis, at, delta);
        s.comments = moveMap(s.comments, axis, at, delta);
        var idx = function (list) { return list.map(function (i) { return i >= at ? (delta < 0 && i < at - delta ? null : i + delta) : i; }).filter(function (i) { return i != null; }); };
        var idxMap = function (o) { var out = {}; Object.keys(o).forEach(function (k) { var i = +k; if (i >= at) { if (delta < 0 && i < at - delta) return; i += delta; } out[i] = o[k]; }); return out; };
        if (axis === "row") { s.hiddenRows = idx(s.hiddenRows); s.rowH = idxMap(s.rowH); if (delta > 0) s.rows += delta; }
        else { s.hiddenCols = idx(s.hiddenCols); s.colW = idxMap(s.colW); if (delta > 0) s.cols += delta; s.filterOut = idxMap(s.filterOut); }
        s.merges = s.merges.map(function (m) { return shiftRange(m, axis, at, delta); }).filter(Boolean);
        s.rules.forEach(function (r) { r.range = shiftRange(r.range, axis, at, delta); }); s.rules = s.rules.filter(function (r) { return r.range; });
        s.validations.forEach(function (r) { r.range = shiftRange(r.range, axis, at, delta); }); s.validations = s.validations.filter(function (r) { return r.range; });
        WB.book.sheets.forEach(function (o) { o.validations.forEach(function (r) { if (r.kind === "list" && r.value) r.value = E.adjust(r.value, o.name, name, axis, at, delta); }); });
        s.tables.forEach(function (r) { r.range = shiftRange(r.range, axis, at, delta); }); s.tables = s.tables.filter(function (r) { return r.range; });
        s.charts.forEach(function (r) { r.range = shiftRange(r.range, axis, at, delta) || r.range; });
        if (s.filter) s.filter = shiftRange(s.filter, axis, at, delta);
        if (s.page.printArea) s.page.printArea = shiftRange(s.page.printArea, axis, at, delta);
        if (axis === "row" && s.freezeRows >= at) s.freezeRows = Math.max(0, s.freezeRows + delta);
        if (axis === "col" && s.freezeCols > at) s.freezeCols = Math.max(0, s.freezeCols + delta);
        WB.book.sheets.forEach(function (o) {
            Object.keys(o.cells).forEach(function (a) { var c = o.cells[a]; if (c && String(c.input)[0] === "=") c.input = E.adjust(c.input, o.name, name, axis, at, delta); });
        });
        Object.keys(WB.book.names).forEach(function (k) { WB.book.names[k] = E.adjust("=" + WB.book.names[k], "", name, axis, at, delta).slice(1); });
    }
    WB.shift = shift;
    on("insertRows", function () { var g = WB.range(); if (!WB.mark()) return; shift("row", g.r1, g.r2 - g.r1 + 1); WB.commit(true); });
    on("insertCols", function () { var g = WB.range(); if (!WB.mark()) return; shift("col", g.c1, g.c2 - g.c1 + 1); WB.commit(true); });
    on("deleteRows", function () { var g = WB.range(); if (!WB.mark()) return; shift("row", g.r1, -(g.r2 - g.r1 + 1)); WB.commit(true); WB.select(g.c1, g.r1); });
    on("deleteCols", function () { var g = WB.range(); if (!WB.mark()) return; shift("col", g.c1, -(g.c2 - g.c1 + 1)); WB.commit(true); WB.select(g.c1, g.r1); });
    function shiftCells(g, down) {
        var s = sh(), h = g.r2 - g.r1 + 1, out = {};
        Object.keys(s.cells).forEach(function (a) {
            var p = E.parseAddr(a);
            if (p.c < g.c1 || p.c > g.c2 || p.r < g.r1) { out[a] = s.cells[a]; return; }
            if (down) { if (p.r + h <= s.rows) out[E.addr(p.c, p.r + h)] = s.cells[a]; }
            else if (p.r > g.r2) out[E.addr(p.c, p.r - h)] = s.cells[a];
        });
        s.cells = out;
    }
    on("insertCellsDown", function () { var g = WB.range(); if (!WB.mark()) return; shiftCells(g, true); WB.commit(); });
    on("deleteCellsUp", function () { var g = WB.range(); if (!WB.mark()) return; shiftCells(g, false); WB.commit(); });

    // cell size, hiding
    on("rowHeight", function () {
        var g = WB.range();
        WB.ask("Row height", "Height in pixels (normal is 24)", sh().rowH[g.r1] || 24, function (v) {
            var n = parseInt(v, 10); if (!(n >= 8 && n <= 400) || !WB.mark()) return;
            for (var r = g.r1; r <= g.r2; r++) { if (n === 24) delete sh().rowH[r]; else sh().rowH[r] = n; }
            WB.commit(true);
        });
    });
    on("colWidth", function () {
        var g = WB.range();
        WB.ask("Column width", "Width in pixels (normal is 96)", WB.colWidth(g.c1), function (v) {
            var n = parseInt(v, 10); if (!(n >= 10 && n <= 1200) || !WB.mark()) return;
            for (var c = g.c1; c <= g.c2; c++) { if (n === 96) delete sh().colW[c]; else sh().colW[c] = n; }
            WB.commit(true);
        });
    });
    var measure = document.createElement("canvas").getContext("2d");
    /** Fit columns to their widest text, one pass over the cells. Empty columns keep their width. */
    WB.autoFitCol = function (cols, noMark) {
        if (!noMark && !WB.mark()) return;
        var s = sh(), want = {}, best = {}, fg = s.filter && E.parseRange(s.filter);
        cols.forEach(function (c) { want[c] = true; });
        Object.keys(s.cells).forEach(function (a) {
            var p = E.parseAddr(a); if (!p || !want[p.c] || WB.rowHidden(p.r)) return;
            var mg = WB.mergeAt(p.c, p.r); if (mg && mg.c1 !== mg.c2) return;
            var cell = s.cells[a] || {}, text = WB.show(WB.val(a), cell); if (text === "" || text == null) return;
            if (cell.wrap) return;
            measure.font = (cell.bold ? "700 " : "") + (cell.italic ? "italic " : "") + (cell.size ? cell.size * 4 / 3 : 13) + "px " + (cell.font || "Inter") + ", sans-serif";
            var lw = 0; String(text).split("\n").forEach(function (l) { lw = Math.max(lw, measure.measureText(l).width); });
            var w = lw + 16 + (cell.indent || 0) * 14 + (fg && p.r === fg.r1 && p.c >= fg.c1 && p.c <= fg.c2 ? 20 : 0);
            best[p.c] = Math.max(best[p.c] || 30, w);
        });
        cols.forEach(function (c) { if (best[c]) s.colW[c] = Math.min(600, Math.ceil(best[c])); });
        if (!noMark) WB.commit(true);
    };
    /** Rows go back to the height their content needs. */
    WB.autoFitRow = function (rows, noMark) {
        if (!noMark && !WB.mark()) return;
        var s = sh();
        if (rows === "all") s.rowH = {}; else rows.forEach(function (r) { delete s.rowH[r]; });
        if (!noMark) WB.commit(true);
    };
    /** Like Excel: double-clicking the top-left corner fits every column and row. */
    WB.autoFitAll = function () {
        if (!WB.mark()) return;
        var s = sh(), l = []; for (var c = 0; c < s.cols; c++) l.push(c);
        WB.autoFitCol(l, true); WB.autoFitRow("all", true);
        WB.commit(true); VK.toast("Columns and rows fitted to their contents.");
    };
    on("autoCol", function () { var g = WB.range(), l = []; for (var c = g.c1; c <= g.c2; c++) l.push(c); WB.autoFitCol(l); });
    on("autoRow", function () { var g = WB.range(), l = []; for (var r = g.r1; r <= g.r2; r++) l.push(r); WB.autoFitRow(l); });
    on("hideRows", function () { var g = WB.range(); if (!WB.mark()) return; for (var r = g.r1; r <= g.r2; r++) if (sh().hiddenRows.indexOf(r) < 0) sh().hiddenRows.push(r); WB.commit(true); WB.select(g.c1, g.r2 + 1); VK.toast("Rows hidden. Show all brings them back."); });
    on("hideCols", function () { var g = WB.range(); if (!WB.mark()) return; for (var c = g.c1; c <= g.c2; c++) if (sh().hiddenCols.indexOf(c) < 0) sh().hiddenCols.push(c); WB.commit(true); WB.select(g.c2 + 1, g.r1); VK.toast("Columns hidden. Show hidden rows and columns brings them back."); });
    on("unhideAll", function () { if (!WB.mark()) return; sh().hiddenRows = []; sh().hiddenCols = []; WB.commit(true); });

    // ------------------------------------------------------------ editing group
    on("autoSum", function (fn) {
        fn = fn || "SUM";
        var g = WB.range(), s = sh();
        if (!WB.mark()) return;
        if (g.r1 !== g.r2 || g.c1 !== g.c2) {
            var lastEmpty = true;
            for (var c = g.c1; c <= g.c2; c++) if (WB.val(E.addr(c, g.r2)) !== "") lastEmpty = false;
            var top = g.r1, bottom = lastEmpty && g.r2 > g.r1 ? g.r2 - 1 : g.r2, at = lastEmpty && g.r2 > g.r1 ? g.r2 : g.r2 + 1;
            for (c = g.c1; c <= g.c2; c++) WB.setInput(E.addr(c, at), "=" + fn + "(" + E.addr(c, top) + ":" + E.addr(c, bottom) + ")");
            WB.commit(); WB.select(g.c1, at); return;
        }
        var cur = WB.cur(), r = cur.r - 1;
        while (r >= 1 && typeof WB.val(E.addr(cur.c, r)) === "number") r--;
        if (r < cur.r - 1) { WB.setInput(WB.curAddr(), "=" + fn + "(" + E.addr(cur.c, r + 1) + ":" + E.addr(cur.c, cur.r - 1) + ")"); WB.commit(); WB.select(cur.c, cur.r); return; }
        var c2 = cur.c - 1; while (c2 >= 0 && typeof WB.val(E.addr(c2, cur.r)) === "number") c2--;
        if (c2 < cur.c - 1) { WB.setInput(WB.curAddr(), "=" + fn + "(" + E.addr(c2 + 1, cur.r) + ":" + E.addr(cur.c - 1, cur.r) + ")"); WB.commit(); WB.select(cur.c, cur.r); return; }
        void s; WB.startEdit("=" + fn + "(", "edit");
    });
    function fillFrom(dir) {
        var g = WB.range(); if (!WB.mark()) return;
        if (dir === "down") { if (g.r1 === g.r2) { if (g.r1 === 1) return; g = { c1: g.c1, c2: g.c2, r1: g.r1 - 1, r2: g.r2 }; } WB.fillSeriesCopy({ c1: g.c1, c2: g.c2, r1: g.r1, r2: g.r1 }, g, "down"); }
        else { if (g.c1 === g.c2) { if (g.c1 === 0) return; g = { c1: g.c1 - 1, c2: g.c2, r1: g.r1, r2: g.r2 }; } WB.fillSeriesCopy({ c1: g.c1, c2: g.c1, r1: g.r1, r2: g.r2 }, g, "right"); }
        WB.commit();
    }
    /** Copies (not counts on) the first row or column into the rest, moving formulas along. */
    WB.fillSeriesCopy = function (src, t, dir) {
        var s = sh();
        WB.eachSel(function (a, c, r) {
            if (dir === "down" ? r === src.r1 : c === src.c1) return;
            var from = s.cells[dir === "down" ? E.addr(c, src.r1) : E.addr(src.c1, r)];
            if (!from) { delete s.cells[a]; return; }
            var n = JSON.parse(JSON.stringify(from));
            if (String(n.input)[0] === "=") n.input = E.shift(n.input, dir === "down" ? 0 : c - src.c1, dir === "down" ? r - src.r1 : 0);
            s.cells[a] = n;
        }, t);
    };
    on("fillDown", function () { fillFrom("down"); });
    on("fillRight", function () { fillFrom("right"); });
    on("fillSeries", function () {
        var g = WB.range(); if (g.r1 === g.r2 && g.c1 === g.c2) { VK.toast("Select the first value and the empty cells to fill.", "info"); return; }
        if (!WB.mark()) return;
        var vertical = g.r2 > g.r1, n = 0;
        // the filled cells at the start are the pattern
        if (vertical) { while (g.r1 + n <= g.r2 && WB.val(E.addr(g.c1, g.r1 + n)) !== "") n++; } else { while (g.c1 + n <= g.c2 && WB.val(E.addr(g.c1 + n, g.r1)) !== "") n++; }
        n = Math.max(1, n);
        var src = vertical ? { c1: g.c1, c2: g.c2, r1: g.r1, r2: g.r1 + n - 1 } : { c1: g.c1, c2: g.c1 + n - 1, r1: g.r1, r2: g.r2 };
        WB.fillSeries(src, g, vertical ? "down" : "right");
        WB.commit();
    });
    on("clear", function () { each(function (c) { c.input = ""; }); });
    on("clearAll", function () { var g = WB.range(); if (!WB.mark()) return; WB.eachSel(function (a) { delete sh().cells[a]; delete sh().comments[a]; }, g); WB.commit(); });
    on("clearFormat", function () { each(function (c) { var i = c.input, l = c.link; Object.keys(c).forEach(function (k) { delete c[k]; }); c.input = i; if (l) c.link = l; }); });
    on("clearComments", function () { var g = WB.range(); if (!WB.mark()) return; WB.eachSel(function (a) { delete sh().comments[a]; }, g); WB.commit(); });
    on("clearLinks", function () { each(function (c) { c.link = null; }); });

    // sort
    function sortRows(g, keys, header) {
        var s = sh(), from = header ? g.r1 + 1 : g.r1, rows = [];
        for (var r = from; r <= g.r2; r++) {
            var row = []; for (var c = g.c1; c <= g.c2; c++) row.push(s.cells[E.addr(c, r)]);
            rows.push({ row: row, keys: keys.map(function (k) { return WB.val(E.addr(k.c, r)); }), r: r });
        }
        var rank = function (v) { return v === "" ? 3 : typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2; };
        rows.sort(function (a, b) {
            for (var i = 0; i < keys.length; i++) {
                var x = a.keys[i], y = b.keys[i], d;
                if (x === "" || y === "") { d = rank(x) - rank(y); if (d) return d; continue; }   // empty cells always go last
                d = rank(x) - rank(y) || (typeof x === "string" ? x.localeCompare(y, undefined, { numeric: true, sensitivity: "base" }) : (x > y ? 1 : x < y ? -1 : 0));
                if (d) return d * keys[i].dir;
            }
            return a.r - b.r;
        });
        rows.forEach(function (x, i) {
            x.row.forEach(function (cell, j) {
                var a = E.addr(g.c1 + j, from + i);
                if (cell) { if (String(cell.input)[0] === "=") cell.input = E.shift(cell.input, 0, from + i - x.r); s.cells[a] = cell; } else delete s.cells[a];
            });
        });
        return rows.length;
    }
    function looksLikeHeader(g) {
        if (g.r1 === g.r2) return false;
        var allText = true, belowNum = false;
        for (var c = g.c1; c <= g.c2; c++) { var v = WB.val(E.addr(c, g.r1)); if (typeof v !== "string" || v === "") allText = false; if (typeof WB.val(E.addr(c, g.r1 + 1)) === "number") belowNum = true; }
        var t = WB.tableAt(g.c1, g.r1), f = sh().filter && E.parseRange(sh().filter);
        return !!(t && E.parseRange(t.range).r1 === g.r1) || !!(f && f.r1 === g.r1) || (allText && belowNum);
    }
    WB.looksLikeHeader = looksLikeHeader;
    function quickSort(dir) {
        var g = selOrRegion(), col = WB.cur().c; if (g.r1 === g.r2) { VK.toast("Select the rows to sort.", "info"); return; }
        if (!WB.mark()) return;
        bigSort(g, [{ c: col, dir: dir }], looksLikeHeader(g), function (n) { WB.commit(); VK.toast("Sorted " + n.toLocaleString("en-IN") + " rows by column " + E.colName(col) + "."); });
    }
    on("sortAsc", function () { quickSort(1); });
    on("sortDesc", function () { quickSort(-1); });
    WB.sortRows = sortRows;
    /** Sorts like sortRows; a long list (over 20,000 rows) is read in steps, sorted on a helper thread and put back in steps,
        with a progress bar, so the page never freezes. */
    function bigSort(g, keys, header, done) {
        var from = header ? g.r1 + 1 : g.r1, count = g.r2 - from + 1;
        if (count <= 20000 || !window.Worker) { done(sortRows(g, keys, header)); return; }
        var s = sh(), packed = new Array(count);
        function pack(v) { return v === "" ? [3] : typeof v === "number" ? [0, v] : typeof v === "string" ? [1, v] : [2, String(v)]; }
        WB.busy("Sorting " + count.toLocaleString("en-IN") + " rows", 0);
        WB.steps(count, 5000, function (i) { var r = from + i; packed[i] = keys.map(function (k) { return pack(WB.val(E.addr(k.c, r))); }); }, function (f) { WB.busy(null, f * 0.4); })
            .then(function () { return WB.work("sort", { keys: packed, dirs: keys.map(function (k) { return k.dir; }) }, function (f) { WB.busy(null, 0.4 + f * 0.2); }); })
            .then(function (order) {
                var old = {}, w = g.c2 - g.c1 + 1;
                for (var r = from; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) { var a = E.addr(c, r); if (s.cells[a]) old[a] = s.cells[a]; }
                return WB.steps(count, 5000, function (i) {
                    var src = from + order[i], dst = from + i;
                    for (var j = 0; j < w; j++) {
                        var cell = old[E.addr(g.c1 + j, src)], a = E.addr(g.c1 + j, dst);
                        if (cell) { if (String(cell.input)[0] === "=") cell.input = E.shift(cell.input, 0, dst - src); s.cells[a] = cell; } else delete s.cells[a];
                    }
                }, function (f) { WB.busy(null, 0.6 + f * 0.4); });
            })
            .then(function () { WB.busy(false); done(count); }, function (x) { WB.busy(false); VK.toast("The sort couldn't finish: " + (x && x.message || x), "error"); });
    }
    WB.bigSort = bigSort;
    var sortRange = null;
    on("sortDialog", function () {
        sortRange = selOrRegion();
        var hdr = looksLikeHeader(sortRange), opts = "";
        for (var c = sortRange.c1; c <= sortRange.c2; c++) { var name = hdr ? String(WB.val(E.addr(c, sortRange.r1))) : ""; opts += "<option value='" + c + "'>Column " + E.colName(c) + (name ? " · " + esc(name) : "") + "</option>"; }
        document.getElementById("sortCol").innerHTML = opts; document.getElementById("sortCol2").innerHTML = "<option value=''>(none)</option>" + opts;
        set("sortCol", WB.cur().c); document.getElementById("sortHeader").checked = hdr;
        dlg("sortDialogBox");
    });
    on("sortOk", function () {
        close("sortDialogBox"); if (!sortRange || !WB.mark()) return;
        var dir = +val("sortOrder"), keys = [{ c: +val("sortCol"), dir: dir }]; if (val("sortCol2") !== "") keys.push({ c: +val("sortCol2"), dir: dir });
        bigSort(sortRange, keys, document.getElementById("sortHeader").checked, function (n) { WB.commit(); VK.toast("Sorted " + n.toLocaleString("en-IN") + " rows."); });
    });

    // filter
    on("filter", function () {
        var s = sh(); if (!WB.mark()) return;
        if (s.filter) { s.filter = null; s.filterOut = {}; WB.commit(true); VK.toast("Filter removed."); return; }
        var g = selOrRegion(); if (g.r1 === g.r2) { VK.toast("Click inside your list first (with its heading row).", "info"); WB.undo(); return; }
        s.filter = E.rangeStr(g); s.filterOut = {}; WB.commit(true);
        VK.toast("Use the ▾ buttons on the heading row to filter or sort.", "info");
    });
    on("clearFilter", function () { if (!WB.mark()) return; sh().filterOut = {}; WB.commit(true); });
    on("reapplyFilter", function () { WB.build(); });

    // find and replace
    var findAt = null;
    function matches() {
        var t = val("findText"); if (!t) return [];
        var s = sh(), out = [], cs = document.getElementById("findCase").checked, whole = document.getElementById("findWhole").checked, inF = document.getElementById("findFormulas").checked;
        var needle = cs ? t : t.toLowerCase();
        Object.keys(s.cells).forEach(function (a) {
            var c = s.cells[a]; if (!c || c.input === "") return;
            var hay = inF ? String(c.input) : WB.show(WB.val(a), c); if (!cs) hay = hay.toLowerCase();
            if (whole ? hay === needle : hay.indexOf(needle) >= 0) out.push(a);
        });
        return out.sort(function (x, y) { var p = E.parseAddr(x), q = E.parseAddr(y); return p.r - q.r || p.c - q.c; });
    }
    function showCount() { var n = matches().length; document.getElementById("findCount").textContent = val("findText") ? (n ? n + (n === 1 ? " cell matches" : " cells match") : "No matches") : ""; return n; }
    ["findText", "findCase", "findWhole", "findFormulas"].forEach(function (id) { document.getElementById(id).addEventListener("input", showCount); document.getElementById(id).addEventListener("change", showCount); });
    on("find", function () { var d = dlg("findDialog"); d.classList.remove("wb-replace"); showCount(); setTimeout(function () { var i = document.getElementById("findText"); i.focus(); i.select(); }, 60); });
    on("replace", function () { var d = dlg("findDialog"); d.classList.add("wb-replace"); showCount(); setTimeout(function () { document.getElementById("findText").focus(); }, 60); });
    document.getElementById("findText").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.findGo(e.shiftKey ? -1 : 1); } });
    on("findGo", function (dir) {
        var list = matches(); if (!list.length) { showCount(); return; }
        var here = WB.curAddr(), p = E.parseAddr(here), i;
        if (+dir < 0) { i = list.length - 1; for (var k = list.length - 1; k >= 0; k--) { var q = E.parseAddr(list[k]); if (q.r < p.r || (q.r === p.r && q.c < p.c)) { i = k; break; } } }
        else { i = 0; for (var j = 0; j < list.length; j++) { var w = E.parseAddr(list[j]); if (w.r > p.r || (w.r === p.r && w.c > p.c)) { i = j; break; } } }
        findAt = list[i]; var x = E.parseAddr(findAt); WB.select(x.c, x.r);
        document.getElementById("findCount").textContent = (i + 1) + " of " + list.length;
    });
    function replaceIn(a) {
        var c = sh().cells[a], t = val("findText"), r = document.getElementById("replaceText").value, cs = document.getElementById("findCase").checked;
        var re = new RegExp(t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), cs ? "g" : "gi");
        if (document.getElementById("findWhole").checked) c.input = r; else c.input = String(c.input).replace(re, r.replace(/\$/g, "$$$$"));
    }
    on("replaceOne", function () {
        var list = matches(); if (!list.length) { showCount(); return; }
        if (findAt && list.indexOf(findAt) >= 0 && WB.curAddr() === findAt) { if (!WB.mark()) return; replaceIn(findAt); WB.commit(); }
        VK.handlers.findGo(1); showCount();
    });
    on("replaceAll", function () { var list = matches(); if (!list.length) { showCount(); return; } if (!WB.mark()) return; list.forEach(replaceIn); WB.commit(); document.getElementById("findCount").textContent = "Replaced " + list.length + (list.length === 1 ? " cell." : " cells."); });
    on("goTo", function () {
        WB.ask("Go to", "A cell (C5), a range (A1:D9), a name, or Sheet2!B4", "", function (v) {
            var m = /^(?:'?([^'!]+)'?!)?(.+)$/.exec(v.trim()); if (!m) return;
            if (m[1]) { var i = E.host.sheetIndex(m[1]); if (i < 0) { VK.toast("There's no sheet called " + m[1] + ".", "info"); return; } WB.goSheet(i); if (WB.si !== i) return; }
            var nb = document.getElementById("nameBox"); nb.value = m[2]; nb.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
        });
    });
    on("selectKind", function (kind) {
        var s = sh(), list = [];
        if (kind === "formulas") list = Object.keys(s.cells).filter(function (a) { return String(s.cells[a].input)[0] === "="; });
        else if (kind === "comments") list = Object.keys(s.comments);
        else { var u = WB.used(); for (var r = u.r1; r <= u.r2; r++) for (var c = u.c1; c <= u.c2; c++) if (WB.val(E.addr(c, r)) === "") list.push(E.addr(c, r)); }
        if (!list.length) { VK.toast("No cells like that on this sheet."); return; }
        WB.flash(list);
        var p = E.parseAddr(list.sort(function (x, y) { var a = E.parseAddr(x), b = E.parseAddr(y); return a.r - b.r || a.c - b.c; })[0]); WB.select(p.c, p.r);
        VK.toast(list.length + (list.length === 1 ? " cell is" : " cells are") + " outlined for a few seconds.");
    });
    WB.flash = function (list) {
        list.forEach(function (a) { var el = WB.td(a); if (el) el.classList.add("wb-flash"); });
        setTimeout(function () { document.querySelectorAll(".wb-flash").forEach(function (el) { el.classList.remove("wb-flash"); }); }, 3200);
    };

    // ------------------------------------------------------------ sheets
    on("addSheet", function () {
        if (!WB.mark(true)) return;
        WB.book.sheets.splice(WB.si + 1, 0, WB.norm({ name: WB.uniqueName("Sheet" + (WB.book.sheets.length + 1)) }));
        WB.goSheet(WB.si + 1); WB.changed();
    });
    on("sheetNav", function (d) { var i = WB.si + (+d); while (WB.book.sheets[i] && WB.book.sheets[i].hiddenSheet) i += +d; if (i >= 0 && i < WB.book.sheets.length) WB.goSheet(i); });
    on("deleteSheet", function () {
        if (WB.book.sheets.length < 2) { VK.toast("A workbook needs at least one sheet.", "info"); return; }
        var name = sh().name;
        confirmBox("Delete " + name + "?", "Formulas on other sheets that use it will show #REF!. Undo brings the sheet back.", "Delete", function () {
            if (!WB.mark(true)) return;
            WB.book.sheets.splice(WB.si, 1); WB.goSheet(Math.min(WB.si, WB.book.sheets.length - 1)); WB.changed();
        }, true);
    });
    function renameRefs(oldName, newName) {
        var q = function (n) { return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) ? n : "'" + n.replace(/'/g, "''") + "'"; };
        var fix = function (f) { return E.eachRef(f, function (m, pre, ca, col, ra, row, sheet) { return sheet != null && sheet.toLowerCase() === oldName.toLowerCase() ? q(newName) + "!" + ca + col + ra + row : m; }); };
        WB.book.sheets.forEach(function (s) { Object.keys(s.cells).forEach(function (a) { var c = s.cells[a]; if (c && String(c.input)[0] === "=") c.input = fix(c.input); }); });
        Object.keys(WB.book.names).forEach(function (k) { WB.book.names[k] = fix("=" + WB.book.names[k]).slice(1); });
    }
    on("renameSheet", function () {
        var old = sh().name;
        WB.ask("Rename sheet", "Sheet name", old, function (v) {
            v = v.replace(/[:\\\/?*\[\]]/g, "").trim().slice(0, 31);
            if (!v || v === old) return;
            if (E.host.sheetIndex(v) >= 0) { VK.toast("There's already a sheet called " + v + ".", "info"); return; }
            if (!WB.mark(true)) return;
            renameRefs(old, v); sh().name = v; WB.drawTabs(); WB.commit();
        });
    });
    on("duplicateSheet", function () {
        if (!WB.mark(true)) return;
        var copy = JSON.parse(JSON.stringify(sh())); copy.name = WB.uniqueName(sh().name + " (copy)").slice(0, 31);
        copy.charts.forEach(function (c) { c.id = "c" + Math.random().toString(36).slice(2, 8); });
        WB.book.sheets.splice(WB.si + 1, 0, copy); WB.goSheet(WB.si + 1); WB.changed();
    });
    on("moveSheet", function (d) {
        var i = WB.si, j = i + (+d); if (j < 0 || j >= WB.book.sheets.length || !WB.mark(true)) return;
        var s = WB.book.sheets.splice(i, 1)[0]; WB.book.sheets.splice(j, 0, s); WB.si = j; WB.drawTabs(); WB.changed();
    });
    on("tabColor", function (v) { if (!WB.mark(true)) return; sh().tabColor = v || null; WB.drawTabs(); WB.changed(); });
    on("protect", function () {
        if (!WB.mark(true)) return;
        sh().protected = !sh().protected; WB.drawTabs(); WB.toggles(); WB.changed();
        VK.toast(sh().protected ? "Sheet protected. Nobody can change its cells until protection is turned off." : "Sheet unprotected.", "success");
    });

    // ------------------------------------------------------------ Formulas tab
    var CAT_ICONS = { money: "inr", logic: "question-circle-o", text: "font", date: "calendar", lookup: "search", math: "plus", stats: "area-chart", trig: "compass", array: "th", info: "info-circle", eng: "cogs" };
    document.querySelectorAll("[data-fn-cat]").forEach(function (box) {
        var cat = box.getAttribute("data-fn-cat");
        box.outerHTML = "<div class='vk-rmh'>" + esc(E.categories[cat]) + "</div>" + Object.keys(E.fns).filter(function (k) { return E.fns[k].cat === cat && k !== "CONCATENATE"; }).map(function (k) {
            return "<button type='button' class='vk-rmi' data-cmd='fnPick' data-arg='" + k + "' title='" + esc(E.fns[k].sig) + "'><i class='fa fa-" + CAT_ICONS[cat] + " fa-fw'></i><span><b>" + k + "</b><br><small>" + esc(E.fns[k].desc) + "</small></span></button>";
        }).join("");
    });
    on("fnPick", function (name) {
        if (WB.editing()) { var ed = document.querySelector(".wb-editor"), p = ed.selectionStart; ed.value = ed.value.slice(0, p) + name + "(" + ed.value.slice(ed.selectionEnd); ed.focus(); ed.setSelectionRange(p + name.length + 1, p + name.length + 1); ed.dispatchEvent(new Event("input")); return; }
        WB.startEdit("=" + name + "(", "edit");
    });
    var fnSel = null;
    function drawFns() {
        var q = val("fnSearch").toLowerCase(), list = Object.keys(E.fns).filter(function (k) { return k !== "CONCATENATE" && (!q || k.toLowerCase().indexOf(q) >= 0 || E.fns[k].desc.toLowerCase().indexOf(q) >= 0); });
        var cats = Object.keys(E.categories);
        document.getElementById("fnList").innerHTML = cats.map(function (cat) {
            var items = list.filter(function (k) { return E.fns[k].cat === cat; }); if (!items.length) return "";
            return "<div class='vk-rmh'>" + esc(E.categories[cat]) + "</div>" + items.map(function (k) { return "<button type='button' class='vk-rmi" + (k === fnSel ? " on" : "") + "' data-fn-pick='" + k + "'>" + k + "</button>"; }).join("");
        }).join("") || "<p class='vk-muted'>No functions match.</p>";
        if (!fnSel || list.indexOf(fnSel) < 0) fnSel = list[0] || null;
        var f = fnSel && E.fns[fnSel];
        document.getElementById("fnDesc").innerHTML = f ? "<h4>" + fnSel + "</h4><code>" + esc(f.sig) + "</code><p>" + esc(f.desc) + "</p><p class='vk-muted'>" + esc(E.categories[f.cat]) + "</p>" : "";
    }
    on("fnDialog", function () { if (!WB.editing() || true) { set("fnSearch", ""); drawFns(); dlg("fnDialogBox"); setTimeout(function () { document.getElementById("fnSearch").focus(); }, 60); } });
    document.getElementById("fnSearch").addEventListener("input", function () { fnSel = null; drawFns(); });
    document.getElementById("fnList").addEventListener("click", function (e) { var b = e.target.closest("[data-fn-pick]"); if (!b) return; fnSel = b.getAttribute("data-fn-pick"); drawFns(); });
    document.getElementById("fnList").addEventListener("dblclick", function (e) { if (e.target.closest("[data-fn-pick]")) VK.handlers.fnInsert(); });
    on("fnInsert", function () { if (!fnSel) return; close("fnDialogBox"); VK.handlers.fnPick(fnSel); });

    // names
    function drawNames() {
        var names = WB.book.names, keys = Object.keys(names);
        document.getElementById("nameList").innerHTML = keys.length ? keys.map(function (k) { return "<div class='wb-rule'><i class='fa fa-tag'></i><span><b>" + esc(k) + "</b><small>" + esc(names[k]) + "</small></span><button type='button' class='vk-btn vk-btn-light' data-del-name='" + esc(k) + "'><i class='fa fa-trash-o'></i> Remove</button></div>"; }).join("") : "<p class='vk-muted'>No names yet. A name like TaxRate for B2 lets you write =A5*TaxRate.</p>";
    }
    on("nameManager", function () { set("nmName", ""); set("nmRef", E.rangeStr(WB.range())); drawNames(); dlg("nameDialog"); });
    on("nameAdd", function () {
        var n = val("nmName"), ref = val("nmRef").toUpperCase();
        if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(n) || E.parseAddr(n) || E.fns[n.toUpperCase()]) { VK.toast("Use letters, numbers and _ for a name, starting with a letter, and not like a cell (A1).", "info"); return; }
        var g = E.parseRange(ref); if (!g) { VK.toast("Type a cell or range for Refers to, like B2 or A1:A20.", "info"); return; }
        if (!WB.mark(true)) return;
        WB.book.names[n] = "'" + sh().name.replace(/'/g, "''") + "'!" + E.rangeStr(g).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
        WB.commit(); drawNames(); set("nmName", "");
    });
    document.getElementById("nameList").addEventListener("click", function (e) { var b = e.target.closest("[data-del-name]"); if (!b || !WB.mark(true)) return; delete WB.book.names[b.getAttribute("data-del-name")]; WB.commit(); drawNames(); });

    on("showFormulas", function () { WB.showFormulas = !WB.showFormulas; WB.paint(); WB.toggles(); });
    on("calcNow", function () { WB.paint(); WB.status(); VK.toast("Calculated."); });
    on("traceRefs", function () {
        var c = WB.cell(WB.curAddr()); if (!c || String(c.input)[0] !== "=") { VK.toast("Click a cell with a formula first.", "info"); return; }
        var refs = E.refsOf(c.input, WB.si).filter(function (r) { return r.si === WB.si && r.g; });
        if (!refs.length) { VK.toast("This formula doesn't use any cells on this sheet."); return; }
        var layer = document.getElementById("sheetWrap");
        refs.forEach(function (r, i) { var box = document.createElement("div"); box.className = "wb-trace t" + (i % 4); layer.appendChild(box); WB.place(box, r.g); setTimeout(function () { box.remove(); }, 4000); });
    });
    on("nextError", function () {
        var s = sh(), here = E.parseAddr(WB.curAddr()), list = Object.keys(s.cells).filter(function (a) { return E.isErr(WB.val(a)); }).map(E.parseAddr).sort(function (a, b) { return a.r - b.r || a.c - b.c; });
        if (!list.length) { VK.toast("No errors on this sheet.", "success"); return; }
        var next = list.filter(function (p) { return p.r > here.r || (p.r === here.r && p.c > here.c); })[0] || list[0];
        WB.select(next.c, next.r);
        var v = WB.val(E.addr(next.c, next.r)), why = { "#DIV/0!": "It divides by zero or by an empty cell.", "#NAME?": "A function or name isn't known. Check the spelling.", "#REF!": "It points at a cell or sheet that was deleted.", "#VALUE!": "It does maths on text.", "#N/A": "A lookup didn't find the value.", "#CYCLE!": "It uses its own answer, directly or through other cells.", "#NUM!": "A number is out of range." };
        VK.toast(E.addr(next.c, next.r) + ": " + v.e + ". " + (why[v.e] || ""), "info");
    });

    // ------------------------------------------------------------ Insert tab (cells)
    on("insertDate", function (kind) {
        if (!WB.mark()) return;
        var now = new Date(), pad = function (n) { return ("0" + n).slice(-2); };
        WB.eachSel(function (a) { var c = WB.cell(a, true); if (kind === "time") { c.input = pad(now.getHours()) + ":" + pad(now.getMinutes()); c.format = "time"; } else { c.input = now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate()); c.format = c.format === "longdate" ? "longdate" : "date"; } });
        WB.commit();
    });
    on("checkbox", function () { each(function (c) { c.format = "check"; if (c.input !== "TRUE") c.input = "FALSE"; c.align = "center"; }); VK.toast("Tick boxes added. Click one, or press Space, to tick it. They count as TRUE or FALSE in formulas.", "info"); });
    on("symbol", function (s) {
        if (WB.editing()) { var ed = document.querySelector(".wb-editor"), p = ed.selectionStart; ed.value = ed.value.slice(0, p) + s + ed.value.slice(ed.selectionEnd); ed.setSelectionRange(p + s.length, p + s.length); ed.dispatchEvent(new Event("input")); ed.focus(); return; }
        WB.startEdit(((WB.cell(WB.curAddr()) || {}).input || "") + s, "edit");
    });
    on("link", function () {
        var c = WB.cell(WB.curAddr()) || {};
        set("linkText", ""); set("linkUrl", c.link || ""); dlg("linkDialog");
        setTimeout(function () { document.getElementById("linkUrl").focus(); }, 60);
    });
    on("linkOk", function () {
        var url = val("linkUrl"), text = val("linkText");
        if (url && !/^(https?:|mailto:|#)/i.test(url)) url = /^[\w.-]+\.[a-z]{2,}/i.test(url) ? "https://" + url : "#" + url;
        close("linkDialog");
        each(function (c) { c.link = url || null; if (text) c.input = text; else if (!c.input && url) c.input = url.replace(/^mailto:|^#/, ""); if (url) { c.color = c.color || "#1F56B8"; c.underline = true; } else { c.underline = false; c.color = null; } });
    });
    WB.openLink = function (url) {
        if (/^#/.test(url)) {
            var m = /^#(?:'?([^'!]+)'?!)?(.+)$/.exec(url); if (!m) return;
            if (m[1]) { var i = E.host.sheetIndex(m[1]); if (i >= 0) WB.goSheet(i); }
            var g = E.parseRange(m[2]); if (g) WB.setRange(g);
            return;
        }
        if (/^(https?:|mailto:)/i.test(url)) window.open(url, "_blank", "noopener");
    };
    on("comment", function () {
        var a = WB.curAddr(), old = sh().comments[a];
        WB.ask(old ? "Edit comment" : "New comment", "Comment on " + a, old ? old.text : "", function (t) {
            if (!WB.mark()) return;
            if (!t) delete sh().comments[a]; else sh().comments[a] = { text: t, by: VK.me || "", at: new Date().toISOString(), resolved: false };
            WB.commit(); if (WB.drawComments) WB.drawComments();
        });
    });
    on("deleteComment", function () { var a = WB.curAddr(); if (!sh().comments[a]) { VK.toast("This cell has no comment.", "info"); return; } if (!WB.mark()) return; delete sh().comments[a]; WB.commit(); if (WB.drawComments) WB.drawComments(); });
    on("commentNav", function (d) {
        var list = Object.keys(sh().comments).map(E.parseAddr).sort(function (a, b) { return a.r - b.r || a.c - b.c; }); if (!list.length) { VK.toast("No comments on this sheet."); return; }
        var here = E.parseAddr(WB.curAddr()), next;
        if (+d > 0) next = list.filter(function (p) { return p.r > here.r || (p.r === here.r && p.c > here.c); })[0] || list[0];
        else next = list.filter(function (p) { return p.r < here.r || (p.r === here.r && p.c < here.c); }).pop() || list[list.length - 1];
        WB.select(next.c, next.r); if (WB.showTip) WB.showTip(E.addr(next.c, next.r));
    });
    on("sparkline", function (type) {
        var g = WB.range(); if (g.c1 === g.c2) { VK.toast("Select the numbers in each row (for example B2:E6). The small charts go in the column to the right.", "info"); return; }
        if (!WB.mark()) return;
        for (var r = g.r1; r <= g.r2; r++) WB.setInput(E.addr(g.c2 + 1, r), '=SPARKLINE(' + E.addr(g.c1, r) + ":" + E.addr(g.c2, r) + ',"' + type + '")');
        WB.commit();
    });

    // ------------------------------------------------------------ Data tab
    on("removeDups", function () {
        var g = selOrRegion(), hdr = looksLikeHeader(g), s = sh(), seen = {}, keep = [], removed = 0;
        if (!WB.mark()) return;
        for (var r = hdr ? g.r1 + 1 : g.r1; r <= g.r2; r++) {
            var key = []; for (var c = g.c1; c <= g.c2; c++) key.push(String(WB.val(E.addr(c, r))).toLowerCase());
            var k = key.join("\u0001"); if (seen[k]) { removed++; continue; } seen[k] = true;
            var row = []; for (c = g.c1; c <= g.c2; c++) row.push(s.cells[E.addr(c, r)] || null); keep.push(row);
        }
        var from = hdr ? g.r1 + 1 : g.r1;
        for (r = from; r <= g.r2; r++) for (c = g.c1; c <= g.c2; c++) delete s.cells[E.addr(c, r)];
        keep.forEach(function (row, i) { row.forEach(function (cell, j) { if (cell) s.cells[E.addr(g.c1 + j, from + i)] = cell; }); });
        WB.commit();
        VK.toast(removed ? removed + " duplicate " + (removed === 1 ? "row" : "rows") + " removed, " + keep.length + " left." : "No duplicate rows found.", "success");
    });
    on("trimCells", function () { var n = 0; each(function (c) { if (c.input && String(c.input)[0] !== "=") { var t = String(c.input).replace(/\s+/g, " ").trim(); if (t !== c.input) { c.input = t; n++; } } }); VK.toast(n ? "Tidied " + n + (n === 1 ? " cell." : " cells.") : "No extra spaces found."); });
    on("textToCols", function () { document.getElementById("tcOtherWrap").hidden = true; set("tcDelim", ","); dlg("textColsDialog"); });
    document.getElementById("tcDelim").addEventListener("change", function () { document.getElementById("tcOtherWrap").hidden = this.value !== "custom"; });
    on("textColsOk", function () {
        var d = val("tcDelim"); d = d === "custom" ? document.getElementById("tcOther").value : d === "tab" ? "\t" : document.getElementById("tcDelim").value;
        if (!d) return; close("textColsDialog");
        var g = WB.range(); if (!WB.mark()) return;
        var n = 0;
        for (var r = g.r1; r <= g.r2; r++) {
            var a = E.addr(g.c1, r), c = sh().cells[a]; if (!c || !c.input || String(c.input)[0] === "=") continue;
            var parts = String(c.input).split(d); if (parts.length < 2) continue; n++;
            parts.forEach(function (p, i) { WB.setInput(E.addr(g.c1 + i, r), p.trim()); });
        }
        WB.commit(); VK.toast(n ? "Split " + n + (n === 1 ? " cell." : " cells.") : "Nothing to split with that mark.");
    });
    // allowed values (data validation)
    on("validation", function () {
        var g = WB.range(), ex = sh().validations.filter(function (v) { var h = E.parseRange(v.range); return E.inRange(h, g.c1, g.r1); })[0];
        set("vKind", ex ? ex.kind : "list"); set("vV1", ex ? ex.value : ""); set("vV2", ex ? ex.value2 : ""); set("vMsg", ex ? ex.message : "");
        vLabels(); dlg("validDialog");
    });
    function vLabels() { var k = val("vKind"); document.getElementById("vV1Label").textContent = k === "list" ? "Choices, separated by commas, or the cells that hold them" : k === "length" ? "Fewest characters" : "Lowest"; document.getElementById("vV2Wrap").hidden = k === "list"; document.getElementById("vV1").placeholder = k === "list" ? "Yes, No, Maybe   or   =Sheet2!A2:A50" : k === "date" ? "2026-01-01" : "0"; }
    document.getElementById("vKind").addEventListener("change", vLabels);
    on("validOk", function () {
        var g = WB.range(), k = val("vKind"); if (!val("vV1")) { VK.toast("Fill in the allowed values.", "info"); return; }
        var v1 = val("vV1").trim();
        // Sheet2!A2:A50 or A2:A50 typed without the "="
        if (k === "list" && v1[0] !== "=" && /^(('[^']+'|[^\s,!:]+)!)?\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+$/.test(v1)) v1 = "=" + v1;
        // typed cells stay put for every row; a list worked out from another cell (INDIRECT and so on) follows the row
        if (k === "list" && /^=(('[^']+'|[^\s,!:()]+)!)?[A-Za-z]{1,3}\d+:[A-Za-z]{1,3}\d+$/.test(v1)) v1 = v1.replace(/([A-Za-z]{1,3})(\d+):([A-Za-z]{1,3})(\d+)$/, "$$$1$$$2:$$$3$$$4");
        close("validDialog"); if (!WB.mark()) return;
        var r = E.rangeStr(g);
        sh().validations = sh().validations.filter(function (v) { return v.range !== r; });
        sh().validations.push({ range: r, kind: k, value: k === "list" ? v1 : val("vV1"), value2: val("vV2") || null, message: val("vMsg") || null });
        WB.commit(); VK.toast(k === "list" ? "A ▾ list shows when you click these cells." : "Values outside the rule are refused.", "success");
    });
    on("clearValidation", function () { var g = WB.range(); if (!WB.mark()) return; sh().validations = sh().validations.filter(function (v) { var h = E.parseRange(v.range); return h.c2 < g.c1 || h.c1 > g.c2 || h.r2 < g.r1 || h.r1 > g.r2; }); WB.commit(); });
    function ruleFor(a) { var p = E.parseAddr(a); return sh().validations.filter(function (v) { var h = E.parseRange(v.range); return h && E.inRange(h, p.c, p.r); })[0]; }
    WB.ruleFor = ruleFor;
    /** The choices of a list rule for cell a, as { text, input }. They are typed in the rule, or read from cells when it starts with "=". */
    // Large files bring their cells in pieces: until the list's cells are here the answer carries loading = true.
    function lastRow(s) { return WB.big ? Math.min(s.rows, 20000) : WB.used(s).r2; }
    WB.choices = function (v, a) {
        var src = String(v.value || "").trim(), out = [], seen = {};
        function add(text, input) { text = String(text).trim(); var k = text.toLowerCase(); if (text === "" || seen["$" + k]) return; seen["$" + k] = 1; out.push({ text: text, input: input == null ? text : String(input) }); }
        if (src[0] !== "=") { src.split(",").forEach(function (x) { add(x); }); return out; }
        try {
            var g = E.parseRange(v.range), p = E.parseAddr(a), f = E.shift(src, p.c - g.c1, p.r - g.r1);
            // a whole column is read down to the last filled row only
            f = f.replace(/((?:'[^']+'|[^\s,!:()=]+)!)?\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})(?![\w(])/g, function (m, s, c1, c2) {
                var i = s ? E.host.sheetIndex(s.slice(0, -1).replace(/^'|'$/g, "")) : WB.si; if (i < 0) return m;
                return (s || "") + c1 + "1:" + c2 + lastRow(WB.book.sheets[i]);
            });
            var miss = E.bigMiss || 0, r = E.run(f, WB.si);
            if ((E.bigMiss || 0) > miss) { out.loading = true; return out; }
            if (r && r.g) {
                var s = WB.book.sheets[r.si], last = Math.min(r.g.r2, lastRow(s));
                for (var y = r.g.r1; y <= last; y++) for (var x = r.g.c1; x <= r.g.c2; x++) {
                    var at = E.addr(x, y), c = s.cells[at], val0 = E.value(r.si, at);
                    if (val0 === "" || val0 == null || E.isErr(val0)) continue;
                    add(WB.show(val0, c), c && c.input && String(c.input)[0] !== "=" ? c.input : null);
                }
            } else if (r && r.rows) r.rows.forEach(function (row) { row.forEach(function (x) { if (x !== "" && x != null && !E.isErr(x)) add(WB.show(x)); }); });
            else if (r != null && r !== "" && !E.isErr(r)) add(WB.show(r));
        } catch (x) { return []; }
        return out;
    };
    function allowed(v, input, a) {
        if (input === "" || input == null) return true;
        var lit = E.literal(input).v, lo = v.value, hi = v.value2;
        switch (v.kind) {
            case "list": var typed = String(input).trim().toLowerCase(), list = WB.choices(v, a); return list.loading || list.some(function (x) { return x.text.toLowerCase() === typed || x.input.trim().toLowerCase() === typed; });
            case "whole": return typeof lit === "number" && Number.isInteger(lit) && (lo === "" || lit >= +lo) && (!hi || lit <= +hi);
            case "decimal": return typeof lit === "number" && (lo === "" || lit >= +lo) && (!hi || lit <= +hi);
            case "date": var l = E.literal(lo).v, h = hi ? E.literal(hi).v : Infinity; return typeof lit === "number" && lit >= l && lit <= h;
            case "length": var n = String(input).length; return n >= (+lo || 0) && (!hi || n <= +hi);
        }
        return true;
    }
    WB.validate = function (a, input) {
        var v = ruleFor(a); if (!v || String(input)[0] === "=" || allowed(v, input, a)) return true;
        var few = v.kind === "list" ? WB.choices(v, a) : [];
        VK.toast(v.message || (v.kind !== "list" ? "That value isn't allowed here." : !few.length ? "The list for this cell is empty, so nothing can be typed yet." : few.length > 8 ? "Pick a value from the list (▾)." : "Pick one of: " + few.map(function (x) { return x.text; }).join(", ")), "error");
        return false;
    };
    on("circleInvalid", function () {
        var bad = [];
        sh().validations.forEach(function (v) { var g = E.parseRange(v.range); WB.eachSel(function (a) { var c = sh().cells[a]; if (c && c.input !== "" && !allowed(v, c.input, a)) bad.push(a); }, g); });
        if (!bad.length) { VK.toast("Every value follows its rule.", "success"); return; }
        WB.flash(bad); VK.toast(bad.length + (bad.length === 1 ? " value breaks" : " values break") + " the rules (outlined).", "info");
    });
    // goal seek
    on("goalSeek", function () { set("goalCell", WB.curAddr()); set("goalValue", ""); set("goalChange", ""); dlg("goalDialog"); });
    on("goalOk", function () {
        var fa = val("goalCell").toUpperCase(), ca = val("goalChange").toUpperCase(), target = parseFloat(val("goalValue"));
        if (!E.parseAddr(fa) || !E.parseAddr(ca) || isNaN(target)) { VK.toast("Fill in all three boxes.", "info"); return; }
        var fc = sh().cells[fa]; if (!fc || String(fc.input)[0] !== "=") { VK.toast(fa + " needs a formula.", "info"); return; }
        var cc = sh().cells[ca]; if (cc && String(cc.input)[0] === "=") { VK.toast(ca + " must hold a number, not a formula.", "info"); return; }
        close("goalDialog"); if (!WB.mark()) return;
        var cell = WB.cell(ca, true), f = function (x) { cell.input = String(x); E.clear(); var v = WB.val(fa); return typeof v === "number" ? v - target : NaN; };
        var x0 = typeof WB.val(ca) === "number" ? WB.val(ca) : 0, x1 = x0 === 0 ? 1 : x0 * 1.1, f0 = f(x0), f1 = f(x1), ok = false;
        for (var i = 0; i < 100 && isFinite(f1); i++) {
            if (Math.abs(f1) < 1e-7) { ok = true; break; }
            var d = f1 - f0; if (d === 0) { x1 += 1; f1 = f(x1); continue; }
            var x2 = x1 - f1 * (x1 - x0) / d; x0 = x1; f0 = f1; x1 = x2; f1 = f(x1);
        }
        if (!ok && Math.abs(f1) < 1e-4) ok = true;
        cell.input = String(Math.round(x1 * 1e9) / 1e9);
        WB.commit();
        VK.toast(ok ? "Found it: " + ca + " = " + cell.input + " makes " + fa + " equal " + target + "." : "No answer found. Try a different starting value in " + ca + ".", ok ? "success" : "info");
    });
    // subtotals and summary tables: group by the first column
    function groups(g, hdr) {
        var out = [], from = hdr ? g.r1 + 1 : g.r1;
        for (var r = from; r <= g.r2; r++) { var k = String(WB.val(E.addr(g.c1, r))); if (!out.length || out[out.length - 1].key !== k) out.push({ key: k, r1: r, r2: r }); else out[out.length - 1].r2 = r; }
        return out;
    }
    function numberCols(g, hdr) { var l = []; for (var c = g.c1 + 1; c <= g.c2; c++) { for (var r = hdr ? g.r1 + 1 : g.r1; r <= g.r2; r++) if (typeof WB.val(E.addr(c, r)) === "number") { l.push(c); break; } } return l; }
    on("subtotals", function () {
        var g = selOrRegion(), hdr = looksLikeHeader(g); if (g.r1 === g.r2) { VK.toast("Click inside a list that is sorted by its first column.", "info"); return; }
        var nc = numberCols(g, hdr); if (!nc.length) { VK.toast("The list needs a column of numbers to total.", "info"); return; }
        if (!WB.mark()) return;
        var gs = groups(g, hdr), s = sh();
        var rows = []; for (var r = hdr ? g.r1 + 1 : g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) row.push(s.cells[E.addr(c, r)] || null); rows.push(row); }
        shift("row", g.r2 + 1, gs.length + 1);
        var at = hdr ? g.r1 + 1 : g.r1, firstRows = [];
        gs.forEach(function (grp) {
            var start = at;
            for (var r2 = grp.r1; r2 <= grp.r2; r2++) { rows[r2 - (hdr ? g.r1 + 1 : g.r1)].forEach(function (cell, j) { var a = E.addr(g.c1 + j, at); if (cell) s.cells[a] = cell; else delete s.cells[a]; }); at++; }
            for (var c2 = g.c1; c2 <= g.c2; c2++) delete s.cells[E.addr(c2, at)];
            WB.setInput(E.addr(g.c1, at), grp.key + " total"); s.cells[E.addr(g.c1, at)].bold = true;
            nc.forEach(function (c3) { WB.setInput(E.addr(c3, at), "=SUM(" + E.addr(c3, start) + ":" + E.addr(c3, at - 1) + ")"); s.cells[E.addr(c3, at)].bold = true; s.cells[E.addr(c3, at)].border = "t"; });
            firstRows.push(at); at++;
        });
        for (var c4 = g.c1; c4 <= g.c2; c4++) delete s.cells[E.addr(c4, at)];
        WB.setInput(E.addr(g.c1, at), "Grand total"); s.cells[E.addr(g.c1, at)].bold = true;
        nc.forEach(function (c5) { WB.setInput(E.addr(c5, at), "=" + firstRows.map(function (r3) { return E.addr(c5, r3); }).join("+")); var x = s.cells[E.addr(c5, at)]; x.bold = true; x.border = "tB"; });
        WB.commit(true); VK.toast("Added " + gs.length + " subtotals and a grand total.", "success");
    });
    on("summaryTable", function () {
        var g = selOrRegion(), hdr = looksLikeHeader(g); if (g.r1 === g.r2) { VK.toast("Click inside a list with a heading row first.", "info"); return; }
        var nc = numberCols(g, hdr); if (!nc.length) { VK.toast("The list needs a column of numbers to add up.", "info"); return; }
        var src = sh(), srcName = src.name, sums = {}, order = [];
        for (var r = hdr ? g.r1 + 1 : g.r1; r <= g.r2; r++) {
            var k = String(WB.val(E.addr(g.c1, r))); if (k === "") continue;
            if (!sums[k]) { sums[k] = { n: 0, v: nc.map(function () { return 0; }) }; order.push(k); }
            sums[k].n++; nc.forEach(function (c, i) { var v = WB.val(E.addr(c, r)); if (typeof v === "number") sums[k].v[i] += v; });
        }
        if (!WB.mark(true)) return;
        var s = WB.norm({ name: WB.uniqueName(("Summary of " + srcName).slice(0, 28)) });
        var head = [hdr ? String(WB.val(E.addr(g.c1, g.r1))) : "Group", "Rows"].concat(nc.map(function (c) { return hdr ? "Sum of " + WB.val(E.addr(c, g.r1)) : "Sum of " + E.colName(c); }));
        head.forEach(function (t, i) { s.cells[E.addr(i, 1)] = { input: t }; });
        order.sort(function (a, b) { return a.localeCompare(b, undefined, { numeric: true }); }).forEach(function (k, i) {
            s.cells[E.addr(0, i + 2)] = { input: k }; s.cells[E.addr(1, i + 2)] = { input: String(sums[k].n) };
            sums[k].v.forEach(function (v, j) { s.cells[E.addr(j + 2, i + 2)] = { input: String(Math.round(v * 1e6) / 1e6), format: (src.cells[E.addr(nc[j], g.r1 + 1)] || {}).format || null }; });
        });
        var last = order.length + 2;
        s.cells[E.addr(0, last)] = { input: "Total" };
        for (var c = 1; c < head.length; c++) s.cells[E.addr(c, last)] = { input: "=SUM(" + E.addr(c, 2) + ":" + E.addr(c, last - 1) + ")", format: (s.cells[E.addr(c, 2)] || {}).format || null };
        s.tables.push({ name: "Summary1", range: "A1:" + E.addr(head.length - 1, last), style: "green", banded: true, totalRow: true });
        s.colW[0] = 160;
        WB.book.sheets.splice(WB.si + 1, 0, s); WB.goSheet(WB.si + 1); WB.changed();
        VK.toast("Summary table made on a new sheet: " + order.length + " groups.", "success");
    });
    // CSV in
    on("importCsv", function () { document.getElementById("csvFile").click(); });
    function parseCsv(text) {
        var delim = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : /\t/.test(text.split("\n")[0]) ? "\t" : ",";
        var rows = [], row = [], f = "", q = false;
        for (var i = 0; i < text.length; i++) {
            var ch = text[i];
            if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; continue; }
            if (ch === '"') q = true; else if (ch === delim) { row.push(f); f = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; } else f += ch;
        }
        if (f !== "" || row.length) { row.push(f); rows.push(row); }
        return rows;
    }
    document.getElementById("csvFile").addEventListener("change", function () {
        var file = this.files[0]; this.value = ""; if (!file) return;
        if (file.size > 100 * 1048576) { VK.toast("That file is over 100 MB. Split it into smaller files first.", "error"); return; }
        var rd = new FileReader(), name = file.name;
        WB.busy("Reading " + name, 0);
        rd.onprogress = function (e) { if (e.lengthComputable) WB.busy(null, e.loaded / e.total * 0.15); };
        rd.onerror = function () { WB.busy(false); VK.toast("That file couldn't be read.", "error"); };
        rd.onload = function () {
            var text = String(rd.result).replace(/^\uFEFF/, "");
            // reading the text into rows happens on a helper thread; a small file is quicker done here
            var parsed = text.length > 2000000 && window.Worker ? WB.work("csv", text, function (f) { WB.busy(null, 0.15 + f * 0.35); }) : Promise.resolve(parseCsv(text));
            parsed.then(function (rows) {
                if (!rows.length) { WB.busy(false); VK.toast("The file is empty.", "info"); return; }
                var cells = 0; rows.forEach(function (r) { r.forEach(function (v) { if (v !== "") cells++; }); });
                if (WB.filled() + cells > WB.CAP) { WB.busy(false); VK.toast("That file has " + cells.toLocaleString("en-IN") + " filled cells. With what's already here it would pass the " + WB.CAP.toLocaleString("en-IN") + "-cell limit for a workbook. Bring it into a new workbook instead.", "error"); return; }
                if (rows.length > 1048576) { WB.busy(false); VK.toast("That file has " + rows.length.toLocaleString("en-IN") + " rows; a sheet holds up to 1,048,576.", "error"); return; }
                if (!WB.mark(true)) { WB.busy(false); return; }
                var s = WB.norm({ name: WB.uniqueName(name.replace(/\.[^.]+$/, "").replace(/[:\\\/?*\[\]]/g, "").slice(0, 31) || "Data") }), wide = 0;
                rows.forEach(function (r) { if (r.length > wide) wide = r.length; });
                s.rows = Math.max(100, rows.length + 20); s.cols = Math.min(16384, Math.max(26, wide + 2));
                WB.busy("Bringing in " + rows.length.toLocaleString("en-IN") + " rows", 0.5);
                WB.steps(rows.length, 4000, function (i) {
                    var r = rows[i];
                    for (var j = 0; j < r.length && j < 16384; j++) { var v = r[j].trim(); if (v === "") continue; var c = { input: v }; if (v[0] !== "=") { var k = E.literal(v).kind; if (k) { c.format = k; if ((k === "comma" || k === "currency")) c.decimals = ((/\.(\d+)/.exec(v) || [, ""])[1]).length; } } s.cells[E.addr(j, i + 1)] = c; }
                }, function (f) { WB.busy(null, 0.5 + f * 0.5); }).then(function () {
                    for (var c = 0; c < rows[0].length; c++) { var x = s.cells[E.addr(c, 1)] || (s.cells[E.addr(c, 1)] = { input: "" }); x.bold = true; }
                    s.freezeRows = 1;
                    WB.book.sheets.push(s); WB.goSheet(WB.book.sheets.length - 1);
                    WB.busy(false);
                    WB.commit(true); VK.toast("Brought in " + rows.length.toLocaleString("en-IN") + " rows from " + name + ".", "success");
                });
            }, function (x) { WB.busy(false); VK.toast("That file couldn't be read: " + (x && x.message || x), "error"); });
        };
        rd.readAsText(file);
    });

    // ------------------------------------------------------------ Review tab
    on("stats", function () {
        var b = WB.book, cells = 0, formulas = 0, comments = 0, charts = 0, tables = 0, pics = 0;
        b.sheets.forEach(function (s) { Object.keys(s.cells).forEach(function (a) { var c = s.cells[a]; if (c.input !== "") { cells++; if (String(c.input)[0] === "=") formulas++; } }); comments += Object.keys(s.comments).length; charts += s.charts.length; tables += s.tables.length; pics += s.images.length; });
        var u = WB.used(), row = function (k, v) { return "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>"; };
        document.getElementById("statsInfo").innerHTML = "<dt class='wb-dt-h'>This sheet</dt><dd></dd>" + row("Last cell", E.addr(u.c2, u.r2)) + row("Cells with data", Object.keys(sh().cells).filter(function (a) { return sh().cells[a].input !== ""; }).length) +
            "<dt class='wb-dt-h'>Workbook</dt><dd></dd>" + row("Sheets", b.sheets.length) + row("Cells with data", cells) + row("Formulas", formulas) + row("Tables", tables) + row("Charts", charts) + row("Pictures", pics) + row("Comments", comments) + row("Names", Object.keys(b.names).length);
        dlg("statsDialog");
    });
    function lum(hex) { var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return null; var n = parseInt(m[1], 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]; }
    on("a11y", function () {
        var issues = [];
        WB.book.sheets.forEach(function (s, i) {
            if (/^Sheet\d+$/.test(s.name) && Object.keys(s.cells).length) issues.push({ t: "Sheet " + s.name + " has a default name. A clear name helps people using screen readers.", si: i, fix: "renameSheet" });
            if (s.merges.length) issues.push({ t: s.name + " has " + s.merges.length + " merged cell area(s). Screen readers can lose their place in merged cells.", si: i, a: s.merges[0] });
            s.charts.forEach(function (c) { if (!c.title) issues.push({ t: "A chart on " + s.name + " has no title.", si: i }); });
            s.images.forEach(function () { issues.push({ t: "A picture on " + s.name + " has no description (alt text). Describe it in a nearby cell.", si: i }); });
            var low = Object.keys(s.cells).filter(function (a) { var c = s.cells[a]; if (!c.input || !(c.fill || c.color)) return false; var x = lum(c.fill || "#FFFFFF"), y = lum(c.color || "#1F2238"); if (x == null || y == null) return false; var r = (Math.max(x, y) + .05) / (Math.min(x, y) + .05); return r < 3; });
            if (low.length) issues.push({ t: low.length + " cell(s) on " + s.name + " have text that is hard to read on their fill colour.", si: i, a: low[0] });
        });
        document.getElementById("a11yList").innerHTML = issues.length ? issues.map(function (x, k) { return "<div class='vk-a11y-row'><i class='fa fa-exclamation-circle'></i><span>" + esc(x.t) + "</span>" + (x.a || x.fix ? "<button type='button' class='vk-btn vk-btn-light' data-a11y='" + k + "'>Go there</button>" : "") + "</div>"; }).join("") : "<div class='vk-a11y-ok'><i class='fa fa-check-circle'></i>No problems found. Nice work.</div>";
        document.getElementById("a11yList").onclick = function (e) { var b = e.target.closest("[data-a11y]"); if (!b) return; var x = issues[+b.getAttribute("data-a11y")]; close("a11yDialog"); WB.goSheet(x.si); if (x.a) { var g = E.parseRange(x.a); WB.select(g.c1, g.r1); } if (x.fix) VK.handlers[x.fix](); };
        dlg("a11yDialog");
    });
    on("spelling", function () {
        var list = Object.keys(sh().cells).filter(function (a) { var c = sh().cells[a]; return c.input && String(c.input)[0] !== "=" && /[A-Za-z]{3,}/.test(c.input) && typeof WB.val(a) === "string"; });
        document.getElementById("spellList").innerHTML = list.length ? "<p class='vk-muted'>Your browser underlines words it doesn't know in red. Fix them here, then press Apply. Right-click a word for suggestions.</p>" + list.slice(0, 200).map(function (a) {
            return "<div class='wb-spell'><b>" + a + "</b><textarea spellcheck='true' data-spell='" + a + "' rows='1'>" + esc(sh().cells[a].input) + "</textarea></div>";
        }).join("") + "<div class='wb-btnrow'><button type='button' class='vk-btn vk-btn-light' data-cmd='spellApply'><i class='fa fa-check'></i> Apply changes</button></div>" : "<div class='vk-a11y-ok'><i class='fa fa-check-circle'></i>No text to check on this sheet.</div>";
        dlg("spellDialog");
        setTimeout(function () { document.querySelectorAll("[data-spell]").forEach(function (t) { t.focus(); t.blur(); }); }, 80);
    });
    on("spellApply", function () {
        var changes = 0; if (!WB.mark()) return;
        document.querySelectorAll("[data-spell]").forEach(function (t) { var c = sh().cells[t.getAttribute("data-spell")]; if (c && c.input !== t.value) { c.input = t.value; changes++; } });
        close("spellDialog"); WB.commit(); VK.toast(changes ? changes + " cell(s) corrected." : "No changes.");
    });
    on("translate", function () {
        var g = WB.range(), t = []; WB.eachSel(function (a) { var v = WB.val(a); if (typeof v === "string" && v) t.push(v); }, g);
        if (!t.length) { VK.toast("Select cells with text first.", "info"); return; }
        window.open("https://translate.google.com/?sl=auto&tl=hi&op=translate&text=" + encodeURIComponent(t.join("\n").slice(0, 4500)), "_blank", "noopener");
    });

    // ------------------------------------------------------------ Add-ins: small built-in tools
    WB.inWords = VK.inWords;   // shared with Pages and Slides (vaikunth.js)
    on("addins", function () { dlg("addinsDialog"); });
    on("addinRun", function (kind) {
        close("addinsDialog");
        if (kind === "words") {
            if (!WB.mark()) return; var g = WB.range(), n = 0;
            WB.eachSel(function (a, c, r) { var v = WB.val(a); if (typeof v !== "number") return; WB.setInput(E.addr(g.c2 + 1, r), WB.inWords(v)); n++; }, { c1: g.c1, c2: g.c1, r1: g.r1, r2: g.r2 });
            WB.commit(); VK.toast(n ? "Wrote " + n + (n === 1 ? " amount" : " amounts") + " in words in column " + E.colName(g.c2 + 1) + "." : "No amounts in the selection.", n ? "success" : "info"); return;
        }
        if (kind === "serial") { var g2 = WB.range(), k = 0; each(function (c, a, cc, r) { if (cc === g2.c1) c.input = String(r - g2.r1 + 1); }); void k; return; }
        if (kind === "random") { each(function (c) { if (!c.input) c.input = String(1 + Math.floor(Math.random() * 100)); }); return; }
        if (kind === "values") { each(function (c, a) { if (String(c.input)[0] !== "=") return; var v = WB.val(a); c.input = E.isErr(v) ? v.e : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v); }); return; }
        var fix = {
            trim: function (t) { return t.replace(/\s+/g, " ").trim(); }, upper: function (t) { return t.toUpperCase(); }, lower: function (t) { return t.toLowerCase(); },
            proper: function (t) { return t.toLowerCase().replace(/(^|[\s\-\/(])([a-z\u00C0-\u024F])/g, function (m, p1, p2) { return p1 + p2.toUpperCase(); }); }
        }[kind];
        if (!fix) return;
        each(function (c) { if (c.input && String(c.input)[0] !== "=" && isNaN(+c.input)) c.input = fix(String(c.input)); });
    });
})();

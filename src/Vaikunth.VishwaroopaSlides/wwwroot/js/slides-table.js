/* Vishwaroopa Slides · Table Design and Table Layout tabs.
   Style options (b.tbo), a gallery of our own table styles (b.tableStyle "g1".."g6" with b.tableColor), cell shading and borders,
   merge and split cells, cell size, distribute, alignment, text direction and margins. Cells keep their look as inline styles. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    var A = Array.prototype;

    function tb() { var i = SL.editing() >= 0 ? SL.editing() : SL.sel[0], b = SL.box(i); return b && b.kind === "table" ? { b: b, i: i } : null; }
    function liveTable() { var t = tb(); if (!t) return null; var el = SL.boxEl(t.i); return el && el.querySelector("table"); }

    // a grid of the table where a merged cell fills every slot it covers
    function grid(tbl) {
        var g = [];
        A.forEach.call(tbl.rows, function (row, r) {
            g[r] = g[r] || []; var c = 0;
            A.forEach.call(row.cells, function (cell) {
                while (g[r][c]) c++;
                for (var dr = 0; dr < (cell.rowSpan || 1); dr++) for (var dc = 0; dc < (cell.colSpan || 1); dc++) { g[r + dr] = g[r + dr] || []; g[r + dr][c + dc] = cell; }
                c += cell.colSpan || 1;
            });
        });
        return g;
    }
    function posOf(g, cell) { for (var r = 0; r < g.length; r++) for (var c = 0; c < g[r].length; c++) if (g[r][c] === cell) return [r, c]; return null; }
    // which cells are picked: the cells the text selection runs across, else the caret's cell, else every cell
    function pickedLive() {
        var tbl = liveTable(); if (!tbl) return null;
        var cells = A.slice.call(tbl.querySelectorAll("td,th")), s = window.getSelection(), out = [];
        if (SL.editing() >= 0 && s.rangeCount) {
            var r = s.getRangeAt(0);
            out = cells.filter(function (c) { try { return r.intersectsNode(c); } catch (e) { return false; } });
        }
        var whole = !out.length; if (whole) out = cells;
        var g = grid(tbl), r1 = 1e9, c1 = 1e9, r2 = -1, c2 = -1;
        out.forEach(function (c) { var p = posOf(g, c); if (!p) return; r1 = Math.min(r1, p[0]); c1 = Math.min(c1, p[1]); r2 = Math.max(r2, p[0] + (c.rowSpan || 1) - 1); c2 = Math.max(c2, p[1] + (c.colSpan || 1) - 1); });
        return { r1: r1, c1: c1, r2: r2, c2: c2, whole: whole, caret: out.length === 1 };
    }
    /** change the table: fn(tbl, grid, rect) on a copy of the html, then save */
    function edit(fn, keepEditing) {
        var t = tb(); if (!t) { VK.toast("Click in a table first."); return; }
        var rect = pickedLive();
        SL.stopEdit(true); SL.mark();
        var d = document.createElement("div"); d.innerHTML = t.b.html; var tbl = d.querySelector("table"); if (!tbl) return;
        fn(tbl, grid(tbl), rect);
        t.b.html = d.innerHTML; t.b.h = Math.min(98, Math.max(t.b.h, tbl.rows.length * 7 + 4));
        SL.sel = [t.i]; SL.commit();
    }
    function cellsIn(g, rc) { var l = []; for (var r = rc.r1; r <= rc.r2; r++) for (var c = rc.c1; c <= rc.c2; c++) { var x = g[r] && g[r][c]; if (x && l.indexOf(x) < 0) l.push(x); } return l; }

    // ------------------------------------------------------------ Table Design: style options, styles, shading, borders
    var OPTS = [["hdr", "Header row", true], ["tot", "Total row", false], ["bandR", "Banded rows", true], ["first", "First column", false], ["last", "Last column", false], ["bandC", "Banded columns", false]];
    function tbo(b) { var o = {}; OPTS.forEach(function (x) { o[x[0]] = b.tbo && x[0] in b.tbo ? b.tbo[x[0]] : x[2]; }); return o; }
    on("tblOpt", function (k) { var t = tb(); if (!t) return; SL.stopEdit(true); SL.mark(); var o = tbo(t.b); o[k] = !o[k]; t.b.tbo = o; SL.commit(); });
    SL.boxHooks.push(function (b, mode, o) {
        if (b.kind !== "table") return;
        var x = tbo(b);
        o.cls += (x.hdr ? "" : " tbo-nohdr") + (x.tot ? " tbo-tot" : "") + (x.bandR ? "" : " tbo-noband") + (x.first ? " tbo-first" : "") + (x.last ? " tbo-last" : "") + (x.bandC ? " tbo-bandc" : "");
        if (b.tableColor) o.st += "--tc:" + b.tableColor + ";";
        if (b.cellPad != null) o.st += "--tpad:" + b.cellPad + "px;";
    });
    var VARS = [["g1", "Light, lines"], ["g2", "Light, banded"], ["g3", "Medium, banded"], ["g4", "Medium, grid"], ["g5", "Dark header, soft body"], ["g6", "Bold accent"]];
    function tcols() { var p = SL.palette(); return ["#1F2238"].concat(p.slice(0, 6).map(function (c) { return SL.resolve(c); })); }
    function miniTable(v, c) {
        var h = "<span class='sl-tsty-t sl-txt tbl ts-" + v + "' style='--tc:" + c + "'><table><tbody>";
        for (var r = 0; r < 4; r++) { h += "<tr>"; for (var k = 0; k < 4; k++) h += r === 0 ? "<th></th>" : "<td></td>"; h += "</tr>"; }
        return h + "</tbody></table></span>";
    }
    function stylesHtml(limit) {
        var cs = tcols(), h = "";
        var old = [["plain", "Plain"], ["lines", "Lines"], ["light", "Light"], ["acc", "Accent"], ["dark", "Dark"]];
        if (!limit) h += "<div class='sl-pop-h'>Simple</div><div class='sl-tsty-grid'>" + old.map(function (o) { return "<button type='button' class='sl-tsty' data-cmd='tblStyle' data-arg='" + o[0] + "' title='" + o[1] + "'>" + miniTable(o[0], cs[1]) + "</button>"; }).join("") + "</div>";
        VARS.forEach(function (v, vi) {
            if (limit && vi > 0) return;
            if (!limit) h += "<div class='sl-pop-h'>" + v[1] + "</div>";
            h += "<div class='sl-tsty-grid'>" + cs.map(function (c, ci) { return "<button type='button' class='sl-tsty' data-cmd='tblStyle' data-arg='" + v[0] + ":" + ci + "' title='" + v[1] + "'>" + miniTable(v[0], c) + "</button>"; }).join("") + "</div>";
        });
        return h;
    }
    on("tblStyle", function (arg) {
        var t = tb(); if (!t) { VK.toast("Click in a table first."); return; }
        var p = String(arg).split(":"); SL.stopEdit(true); SL.mark(); t.b.tableStyle = p[0];
        if (p.length > 1) t.b.tableColor = tcols()[+p[1]]; else delete t.b.tableColor; SL.commit();
    });
    on("tblStyles", function () { var a = document.querySelector('.vk-ribbon-panel:not([hidden]) #tblStyleStrip'); SL.popover(a, "<div class='sl-tstyles'>" + stylesHtml(false) + "</div>", "sl-optpop sl-tstypop"); });
    function drawStrip() {
        var el = document.getElementById("tblStyleStrip"); if (!el) return;
        var cs = tcols();
        el.innerHTML = "<div class='sl-strip-tiles'>" + cs.slice(0, 6).map(function (c, ci) { return "<button type='button' class='sl-tsty' data-cmd='tblStyle' data-arg='g3:" + ci + "' title='Medium, banded'>" + miniTable("g3", c) + "</button>"; }).join("") +
            "</div><div class='sl-strip-nav'><button type='button' data-cmd='tblStyles' title='All table styles'><i class='fa fa-caret-down'></i><i class='fa fa-minus sl-more-bar'></i></button></div>";
    }
    var sig = "";
    SL.refreshers.push(function () {
        var s = tcols().join(); if (s !== sig) { sig = s; drawStrip(); }
        var t = tb(); if (!t) return; var o = tbo(t.b);
        OPTS.forEach(function (x) { document.querySelectorAll('[data-cmd="tblOpt"][data-arg="' + x[0] + '"]').forEach(function (c) { c.classList.toggle("on", !!o[x[0]]); var i = c.querySelector("input"); if (i) i.checked = !!o[x[0]]; }); });
        document.querySelectorAll('[data-cmd="tblGridlines"]').forEach(function (c) { c.classList.toggle("on", gridOn); });
    });

    on("tblShade", function (c) { edit(function (tbl, g, rc) { cellsIn(g, rc).forEach(function (x) { if (c === "none") x.style.background = ""; else x.style.background = c; }); }); });
    var pen = { color: "#1F2238", w: 1, style: "solid" };
    on("tblPenColor", function (c) { pen.color = c; });
    on("tblPenWeight", function (w) { pen.w = +w; });
    on("tblPenStyle", function (s) { pen.style = s; });
    on("tblBorder", function (k) {
        edit(function (tbl, g, rc) {
            var line = pen.w + "px " + pen.style + " " + pen.color;
            for (var r = rc.r1; r <= rc.r2; r++) for (var c = rc.c1; c <= rc.c2; c++) {
                var x = g[r] && g[r][c]; if (!x) continue; var st = x.style;
                if (k === "none") { st.borderTop = st.borderBottom = st.borderLeft = st.borderRight = "0 none transparent"; continue; }
                if (k === "clear") { st.borderTop = st.borderBottom = st.borderLeft = st.borderRight = ""; continue; }
                var top = r === rc.r1, bot = r === rc.r2, lef = c === rc.c1, rig = c === rc.c2;
                if (k === "all" || (k === "outside" && top) || (k === "top" && top) || (k === "insideH" && !top)) st.borderTop = line;
                if (k === "all" || (k === "outside" && bot) || (k === "bottom" && bot) || (k === "insideH" && !bot)) st.borderBottom = line;
                if (k === "all" || (k === "outside" && lef) || (k === "left" && lef) || (k === "insideV" && !lef)) st.borderLeft = line;
                if (k === "all" || (k === "outside" && rig) || (k === "right" && rig) || (k === "insideV" && !rig)) st.borderRight = line;
                if (k === "inside") { if (!top) st.borderTop = line; if (!bot) st.borderBottom = line; if (!lef) st.borderLeft = line; if (!rig) st.borderRight = line; }
            }
        });
    });

    // ------------------------------------------------------------ Table Layout
    var gridOn = true;
    on("tblGridlines", function () { gridOn = !gridOn; document.body.classList.toggle("sl-no-tgrid", !gridOn); SL.refresh(); });
    on("tblSelect", function (what) {
        var t = tb(); if (!t) { VK.toast("Click in a table first."); return; }
        var tbl = liveTable(), rc = pickedLive(); if (!tbl) return;
        if (what === "table") { SL.stopEdit(true); SL.select([t.i]); return; }
        if (SL.editing() < 0) SL.startEdit(t.i);
        tbl = liveTable(); var g = grid(tbl), from, to;
        if (what === "row") { from = g[rc.r1][0]; to = g[rc.r2][g[rc.r2].length - 1]; }
        else if (what === "col") { from = g[0][rc.c1]; to = g[g.length - 1][rc.c2]; }
        else { from = to = g[rc.r1][rc.c1]; }
        var r = document.createRange(); r.setStartBefore(from.firstChild || from); r.setEndAfter(to.lastChild || to); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    });
    on("tblDelete", function (what) {
        var t = tb(); if (!t) { VK.toast("Click in a table first."); return; }
        if (what === "table") { SL.stopEdit(true); SL.mark(); SL.slide().boxes.splice(t.i, 1); SL.sel = []; SL.commit(); return; }
        edit(function (tbl, g, rc) {
            if (what === "rows") { if (rc.r2 - rc.r1 + 1 >= tbl.rows.length) return; for (var r = rc.r2; r >= rc.r1; r--) { unmergeRow(tbl, g, r); } g = grid(tbl); for (var r2 = rc.r2; r2 >= rc.r1; r2--) tbl.deleteRow(r2); }
            else if (what === "cols") {
                if (rc.c2 - rc.c1 + 1 >= g[0].length) return;
                for (var r3 = 0; r3 < g.length; r3++) for (var c = rc.c2; c >= rc.c1; c--) { var x = g[r3][c]; if (!x || !x.parentNode) continue; if ((x.colSpan || 1) > 1) x.colSpan--; else x.remove(); g = grid(tbl); }
            }
        });
    });
    function unmergeRow(tbl, g, r) { (g[r] || []).forEach(function (x) { if (x && (x.rowSpan || 1) > 1) splitCell(tbl, x); }); }
    on("tblInsert", function (where) {
        edit(function (tbl, g, rc) {
            var cols = g[0].length;
            if (where === "above" || where === "below") {
                var at = where === "above" ? rc.r1 : rc.r2, ref = tbl.rows[at], tr = document.createElement("tr"), bumped = [];
                for (var c = 0; c < cols; c++) {
                    var x = g[at][c], p0 = posOf(g, x)[0], crosses = where === "above" ? p0 < at : p0 + (x.rowSpan || 1) - 1 > at;
                    if (crosses) { if (bumped.indexOf(x) < 0) { bumped.push(x); x.rowSpan = (x.rowSpan || 1) + 1; } continue; }
                    var td = document.createElement("td"); td.innerHTML = "<br>"; tr.appendChild(td);
                }
                ref.parentNode.insertBefore(tr, where === "above" ? ref : ref.nextSibling);
            } else {
                var col = where === "left" ? rc.c1 : rc.c2;
                A.forEach.call(tbl.rows, function (row, r) {
                    var x = g[r][col], p = posOf(g, x), td = document.createElement(r === 0 && x.tagName === "TH" ? "th" : "td"); td.innerHTML = "<br>";
                    if (p[0] !== r) return;   // covered by a cell from a row above
                    if ((x.colSpan || 1) > 1 && !((where === "left" && p[1] === col) || (where === "right" && p[1] + x.colSpan - 1 === col))) { x.colSpan++; return; }
                    row.insertBefore(td, where === "left" ? x : x.nextSibling);
                });
            }
        });
    });
    on("tblMerge", function () {
        edit(function (tbl, g, rc) {
            if (rc.r1 === rc.r2 && rc.c1 === rc.c2) { VK.toast("Select two or more cells to merge (drag across them)."); return; }
            var first = g[rc.r1][rc.c1], html = [];
            cellsIn(g, rc).forEach(function (x) { if (x !== first) { var t = x.innerHTML.replace(/<br\s*\/?>/gi, "").trim(); if (t) html.push(x.innerHTML); x.remove(); } });
            if (html.length) first.innerHTML = (first.innerHTML.replace(/<br\s*\/?>$/i, "") + " " + html.join(" ")).trim();
            first.colSpan = rc.c2 - rc.c1 + 1; first.rowSpan = rc.r2 - rc.r1 + 1;
            // rows left empty by the merge are removed
            A.slice.call(tbl.rows).forEach(function (row) { if (!row.cells.length) { A.forEach.call(tbl.rows, function () { }); row.remove(); first.rowSpan = Math.max(1, first.rowSpan - 1); } });
        });
    });
    function splitCell(tbl, cell) {
        var g = grid(tbl), p = posOf(g, cell), rs = cell.rowSpan || 1, cs = cell.colSpan || 1, tag = cell.tagName.toLowerCase();
        cell.rowSpan = 1; cell.colSpan = 1;
        for (var k = 1; k < cs; k++) { var n = document.createElement(tag); n.innerHTML = "<br>"; cell.parentNode.insertBefore(n, cell.nextSibling); }
        for (var r = 1; r < rs; r++) {
            var row = tbl.rows[p[0] + r]; if (!row) break;
            // the new cells go before the first cell that sits to the right of this column
            var g2 = grid(tbl), after = null; for (var c = p[1] + cs; c < g2[p[0] + r].length; c++) { var x = g2[p[0] + r][c]; if (x && x.parentNode === row) { after = x; break; } }
            for (var k2 = 0; k2 < cs; k2++) { var n2 = document.createElement("td"); n2.innerHTML = "<br>"; row.insertBefore(n2, after); }
        }
    }
    on("tblSplit", function () {
        var t = tb(); if (!t) { VK.toast("Click in a table first."); return; }
        var rc = pickedLive(), live = liveTable(), cell = grid(live)[rc.r1][rc.c1];
        if ((cell.colSpan || 1) > 1 || (cell.rowSpan || 1) > 1) { edit(function (tbl, g) { splitCell(tbl, g[rc.r1][rc.c1]); }); return; }
        SL.ask("Split cells", "Columns × rows, for example 2 x 1", "2 x 1", function (v) {
            var m = /(\d+)\s*[x×*,]\s*(\d+)/i.exec(v || "") || [0, 2, 1], nc = Math.max(1, Math.min(10, +m[1])), nr = Math.max(1, Math.min(10, +m[2]));
            edit(function (tbl, g) {
                var cell2 = g[rc.r1][rc.c1], p = [rc.r1, rc.c1];
                if (nc > 1) {
                    for (var r = 0; r < g.length; r++) { var x = g[r][p[1]]; if (r === p[0] || !x || posOf(g, x)[0] !== r) continue; x.colSpan = (x.colSpan || 1) + nc - 1; }
                    for (var k = 1; k < nc; k++) { var n = document.createElement(cell2.tagName.toLowerCase()); n.innerHTML = "<br>"; cell2.parentNode.insertBefore(n, cell2.nextSibling); }
                }
                if (nr > 1) {
                    g = grid(tbl); var row = cell2.parentNode, newCells = A.filter.call(row.cells, function (c) { var q = posOf(g, c); return q[1] >= p[1] && q[1] < p[1] + nc; });
                    A.forEach.call(row.cells, function (c) { if (newCells.indexOf(c) < 0) c.rowSpan = (c.rowSpan || 1) + nr - 1; });
                    for (var r2 = 1; r2 < nr; r2++) { var tr = document.createElement("tr"); for (var k2 = 0; k2 < nc; k2++) { var n2 = document.createElement("td"); n2.innerHTML = "<br>"; tr.appendChild(n2); } row.parentNode.insertBefore(tr, row.nextSibling); }
                }
            });
        });
    });
    on("tblDistribute", function (how) {
        edit(function (tbl, g) {
            if (how === "rows") A.forEach.call(tbl.rows, function (r) { r.style.height = (100 / tbl.rows.length).toFixed(2) + "%"; });
            else { var n = g[0].length; tbl.style.tableLayout = "fixed"; A.forEach.call(tbl.rows[0].cells, function (c) { c.style.width = ((c.colSpan || 1) * 100 / n).toFixed(2) + "%"; }); }
        });
    });
    on("tblRowH", function (v) { v = +v; if (!(v > 0)) return; edit(function (tbl, g, rc) { for (var r = rc.r1; r <= rc.r2; r++) tbl.rows[r].style.height = (v / 19.05 * 540).toFixed(0) + "px"; }); });
    on("tblColW", function (v) { v = +v; if (!(v > 0)) return; var W = SL.W() === 960 ? 33.867 : 25.4; edit(function (tbl, g, rc) { tbl.style.tableLayout = "fixed"; for (var c = rc.c1; c <= rc.c2; c++) { var x = g[0][c]; if (x) x.style.width = (v / W * SL.W()).toFixed(0) + "px"; } }); });
    on("tblAlign", function (a) {
        edit(function (tbl, g, rc) { cellsIn(g, rc).forEach(function (x) { if (/^(left|center|right)$/.test(a)) x.style.textAlign = a; else x.style.verticalAlign = a; }); });
    });
    on("tblTextDir", function (d) { edit(function (tbl, g, rc) { cellsIn(g, rc).forEach(function (x) { x.style.writingMode = d === "h" ? "" : "vertical-rl"; x.style.transform = d === "up" ? "rotate(180deg)" : ""; }); }); });
    on("tblMargins", function (v) { var t = tb(); if (!t) return; SL.stopEdit(true); SL.mark(); t.b.cellPad = +v; SL.commit(); });
    on("tblSize", function (v) { var t = tb(); if (!t) return; SL.stopEdit(true); SL.mark(); t.b.fontSize = Math.max(8, Math.min(48, (t.b.fontSize || 18) + (+v))); SL.commit(); });

    // highlight the cells a selection runs across while typing
    document.addEventListener("selectionchange", function () {
        var tbl = SL.editing() >= 0 && liveTable(); if (!tbl) return;
        var s = window.getSelection(), r = s.rangeCount ? s.getRangeAt(0) : null;
        A.forEach.call(tbl.querySelectorAll("td,th"), function (c) { var on2 = !!(r && !r.collapsed && r.intersectsNode(c)); if (on2) c.setAttribute("data-csel", ""); else c.removeAttribute("data-csel"); });
    });
    // the highlight is never saved
    var _sync = SL.sync;
    SL.sync = function () { _sync(); var t = tb(); if (t && t.b.html) t.b.html = t.b.html.replace(/\sdata-csel=(""|'')?/g, ""); };

    // ------------------------------------------------------------ export: tables with merged cells, shading, borders and alignment
    function px2pt(v) { return Math.max(.25, (parseFloat(v) || 1) * .75); }
    function bline(v, hex) { if (!v || /none|transparent/.test(v)) return v && /none/.test(v) ? { type: "none" } : null; var m = /([\d.]+)px\s+(\w+)\s+(.+)/.exec(v); if (!m) return null; return { type: m[2] === "dashed" ? "dash" : "solid", pt: px2pt(m[1]), color: hex(m[3], "1F2238") }; }
    SL.exportKinds = SL.exportKinds || {};
    SL.exportKinds.table = function (o) {
        var b = o.b, hex = o.hex, d = document.createElement("div"); d.innerHTML = b.html; var tbl = d.querySelector("table"); if (!tbl) return;
        var st = b.tableStyle || "acc", tc = hex(b.tableColor || "var(--acc)", "C24A1C"), opt = tbo(b), dark = "1F2238";
        function mixHex(h, t) { var n = parseInt(h, 16), r = n >> 16 & 255, g = n >> 8 & 255, bl = n & 255; r = Math.round(r + (255 - r) * t); g = Math.round(g + (255 - g) * t); bl = Math.round(bl + (255 - bl) * t); return ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1).toUpperCase(); }
        var head = { acc: tc, dark: dark, light: "E5E7EB", g3: tc, g5: dark, g6: tc, g4: mixHex(tc, .7) }[st] || null, band = { acc: mixHex(tc, .9), dark: "F1F2F6", g2: mixHex(tc, .88), g3: mixHex(tc, .8), g4: mixHex(tc, .92), g5: mixHex(tc, .82), g6: mixHex(tc, .86) }[st] || null;
        var lastR = tbl.rows.length - 1;
        var rows = A.map.call(tbl.rows, function (r, ri) {
            return A.map.call(r.cells, function (cell, ci) {
                var isHead = opt.hdr && ri === 0, isTot = opt.tot && ri === lastR, firstC = opt.first && ci === 0, lastC = opt.last && ci === r.cells.length - 1;
                var c = { bold: isHead || isTot || firstC || lastC, color: isHead && head && st !== "light" && st !== "g4" ? "FFFFFF" : hex(b.color, "1F2238"), fontSize: Math.max(6, Math.round((b.fontSize || 18) * o.ppx)), valign: "middle", margin: b.cellPad != null ? Math.max(0, b.cellPad * .75) : 4 };
                if (isHead && head) c.fill = { color: head }; else if (opt.bandR && band && ri % 2 === (opt.hdr ? 0 : 1)) c.fill = { color: band }; else c.fill = { color: "FFFFFF" };
                var s = cell.style;
                if (s.background || s.backgroundColor) { var bg = hex(s.backgroundColor || s.background, null); if (bg) c.fill = { color: bg }; }
                if (s.textAlign) c.align = s.textAlign; if (s.verticalAlign) c.valign = s.verticalAlign;
                var bt = bline(s.borderTop, hex), br = bline(s.borderRight, hex), bb = bline(s.borderBottom, hex), bl2 = bline(s.borderLeft, hex);
                if (bt || br || bb || bl2) c.border = [bt || { type: "solid", pt: .75, color: "D5D8E2" }, br || { type: "solid", pt: .75, color: "D5D8E2" }, bb || { type: "solid", pt: .75, color: "D5D8E2" }, bl2 || { type: "solid", pt: .75, color: "D5D8E2" }];
                if (cell.colSpan > 1) c.colspan = cell.colSpan; if (cell.rowSpan > 1) c.rowspan = cell.rowSpan;
                return { text: (cell.innerText || cell.textContent || "").trim(), options: c };
            });
        });
        o.slide.addTable(rows, { x: o.x, y: o.y, w: o.w, fontFace: b.font || o.th.font, border: { type: "solid", pt: .75, color: st === "lines" || st === "g1" ? hex(b.tableColor || "#1F2238", "1F2238") : "D5D8E2" }, autoPage: false, objectName: b.id });
    };
})();

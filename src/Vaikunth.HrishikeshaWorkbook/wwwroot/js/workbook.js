/* Hrishikesha Workbook · the sheet: drawing the grid, selecting, typing, the fill handle, copy and paste, undo,
   freeze panes, merged cells, filters, highlight rules, tables, sheet tabs and saving.
   The ribbon's commands are in workbook-cmds.js and workbook-more.js; formulas in workbook-engine.js (window.WBE). */
(function () {
    "use strict";
    var E = window.WBE, WB = window.WB = {};
    var gridEl = document.getElementById("grid"), wrap = document.getElementById("sheetWrap"), scroll = document.getElementById("scroll");
    var bar = document.getElementById("formulaBar"), nameBox = document.getElementById("nameBox");
    var COLW = 96, ROWH = 24, HEADW = 46;
    WB.COLW = COLW; WB.ROWH = ROWH;

    // ------------------------------------------------------------ the workbook
    var data = {};
    try { data = JSON.parse(document.getElementById("docData").textContent || "{}"); } catch (e) { }
    function norm(s) {
        s = s || {};
        var page = s.page || {};
        return {
            name: s.name || "Sheet1", rows: Math.max(100, s.rows || 0), cols: Math.max(26, s.cols || 0), cells: s.cells || {},
            colW: s.colW || {}, rowH: s.rowH || {}, hiddenRows: s.hiddenRows || [], hiddenCols: s.hiddenCols || [], merges: s.merges || [],
            freezeRows: s.freezeRows || 0, freezeCols: s.freezeCols || 0, tabColor: s.tabColor || null,
            gridlines: s.gridlines !== false, headings: s.headings !== false, protected: !!s.protected,
            comments: s.comments || {}, tables: s.tables || [], charts: s.charts || [], images: s.images || [], rules: s.rules || [], validations: s.validations || [],
            filter: s.filter || null, filterOut: s.filterOut || {}, ink: s.ink || null,
            page: { orientation: page.orientation || "portrait", size: page.size || "A4", margins: page.margins || "normal", printArea: page.printArea || null,
                    printGridlines: !!page.printGridlines, printHeadings: !!page.printHeadings, repeatHeader: !!page.repeatHeader, fit: page.fit || "none", scale: page.scale || 100, breaks: page.breaks || [], lastCustom: page.lastCustom || null }
        };
    }
    // keys added by newer modules (pivots, shapes, slicers, scenarios, page extras...) are kept as they are
    var norm0 = norm;
    norm = function (s) { var o = norm0(s); if (s) Object.keys(s).forEach(function (k) { if (!(k in o)) o[k] = s[k]; }); if (s && s.page) Object.keys(s.page).forEach(function (k) { if (!(k in o.page)) o.page[k] = s.page[k]; }); return o; };
    WB.norm = norm;
    var book = WB.book = { sheets: (data.sheets || []).map(norm), names: data.names || {}, versions: data.versions || [], meta: data.meta || {} };
    WB.rawData = data;
    if (!book.sheets.length) book.sheets.push(norm({ name: "Sheet1" }));
    WB.si = 0;
    function sh() { return book.sheets[WB.si]; }
    WB.sh = sh;
    WB.cell = function (a, create) { var c = sh().cells[a]; if (!c && create) c = sh().cells[a] = blank(a); return c; };
    /** Is a's column one that was unlocked as a whole? openCols holds [first, last] pairs. */
    function openCol(s, a) { var p = s.openCols && s.openCols.length ? E.parseAddr(a) : null; return !!p && s.openCols.some(function (x) { return p.c >= x[0] && p.c <= x[1]; }); }
    /** A new empty cell. In a column that was unlocked as a whole it starts unlocked, like the rest of the column. */
    function blank(a) { return openCol(sh(), a) ? { input: "", unlocked: true } : { input: "" }; }
    /** True when sheet protection keeps cell a from being changed. */
    WB.isLocked = function (a, s) { s = s || sh(); if (!s.protected) return false; var c = s.cells[a]; if (c) return !c.unlocked; return !openCol(s, a); };
    /** True when every cell of range g may be changed; says why when not. */
    WB.openFor = function (g, quiet) {
        if (!sh().protected) return true;
        var ok = (g.c2 - g.c1 + 1) * (g.r2 - g.r1 + 1) <= 1000000;
        for (var r = g.r1; ok && r <= g.r2; r++) for (var c = g.c1; ok && c <= g.c2; c++) if (WB.isLocked(E.addr(c, r))) ok = false;
        if (!ok && !quiet) lockedToast();
        return ok;
    };
    function lockedToast() { VK.toast("These cells are locked because the sheet is protected. To change them, use Unprotect sheet on the Review tab.", "info"); }
    WB.lockedToast = lockedToast;
    /** Puts cell x (or nothing) at address a, keeping an unlocked cell of a protected sheet unlocked. */
    function put(a, x) { var was = sh().cells[a]; if (sh().protected && (was ? was.unlocked : blank(a).unlocked)) { x = x || { input: "" }; x.unlocked = true; } if (x) sh().cells[a] = x; else delete sh().cells[a]; }
    WB.isEmptyCell = function (c) { return !c || (!c.input && !c.bold && !c.italic && !c.underline && !c.strike && !c.font && !c.size && !c.fill && !c.color && !c.align && !c.valign && !c.wrap && !c.indent && !c.rot && !c.format && c.decimals == null && !c.border && !c.link && !c.unlocked); };
    WB.tidy = function (a) { if (WB.isEmptyCell(sh().cells[a])) delete sh().cells[a]; };

    E.host = {
        cell: function (si, a) { var s = book.sheets[si]; return s && s.cells[a]; },
        sheetIndex: function (n) { n = String(n).toLowerCase(); for (var i = 0; i < book.sheets.length; i++) if (book.sheets[i].name.toLowerCase() === n) return i; return -1; },
        name: function (n) { var k = Object.keys(book.names).filter(function (x) { return x.toLowerCase() === String(n).toLowerCase(); })[0]; return k ? book.names[k] : null; }
    };
    WB.val = function (a, si) { return E.value(si == null ? WB.si : si, a); };

    // ------------------------------------------------------------ showing values
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    var WDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    WB.MON = MON; WB.MONTH = MONTH; WB.WDAY = WDAY;
    function pad(n) { return ("0" + n).slice(-2); }
    function inr(v, d) { return v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); }
    function fraction(v) {
        var whole = Math.trunc(v), f = Math.abs(v - whole), best = [0, 1], err = 1;
        for (var den = 1; den <= 16; den++) { var n = Math.round(f * den), e = Math.abs(f - n / den); if (e < err - 1e-9) { err = e; best = [n, den]; } }
        if (best[0] === 0) return String(whole);
        if (best[0] === best[1]) return String(whole + (v < 0 ? -1 : 1));
        return (whole ? whole + " " : (v < 0 ? "-" : "")) + best[0] + "/" + best[1];
    }
    WB.kindOf = function (cell) { if (!cell) return null; if (cell.format) return cell.format; var i = cell.input; return i && i[0] !== "=" ? E.literal(i).kind || null : null; };
    /** The text a value shows in its cell. */
    WB.show = function (v, cell) {
        if (E.isErr(v)) return v.e;
        if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
        if (v && v.spark) return "";
        if (typeof v !== "number") return v == null ? "" : String(v);
        var f = WB.kindOf(cell), d = cell && cell.decimals != null ? cell.decimals : null;
        switch (f) {
            case "number": return inr(v, d == null ? 2 : d);
            case "comma": return inr(v, d == null ? 2 : d);
            case "currency": return (v < 0 ? "-₹" : "₹") + inr(Math.abs(v), d == null ? 0 : d);
            case "accounting": return v === 0 ? "₹ -" : v < 0 ? "₹ (" + inr(-v, d == null ? 2 : d) + ")" : "₹ " + inr(v, d == null ? 2 : d);
            case "percent": return (v * 100).toFixed(d == null ? 1 : d) + "%";
            case "scientific": return v.toExponential(d == null ? 2 : d).toUpperCase();
            case "fraction": return fraction(v);
            case "date": { var x = E.fromSerial(v); return pad(x.d) + "/" + pad(x.m) + "/" + x.y; }
            case "longdate": { var y = E.fromSerial(v); return WDAY[y.wd] + ", " + y.d + " " + MONTH[y.m - 1] + " " + y.y; }
            case "time": { var s = Math.round((v % 1) * 86400), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h % 12 || 12) + ":" + pad(m) + (h < 12 ? " AM" : " PM"); }
            case "datetime": { var z = E.fromSerial(v), t = Math.round((v % 1) * 86400); return pad(z.d) + "/" + pad(z.m) + "/" + z.y + " " + pad(Math.floor(t / 3600)) + ":" + pad(Math.floor(t / 60) % 60); }
            default:
                if (d != null) return v.toFixed(d);
                if (Number.isInteger(v)) return Math.abs(v) < 1e15 ? String(v) : v.toExponential(4).toUpperCase();
                var r = Math.round(v * 1e9) / 1e9; return Math.abs(r) >= 1e11 || (Math.abs(r) < 1e-6 && r !== 0) ? v.toExponential(4).toUpperCase() : String(r);
        }
    };

    // ------------------------------------------------------------ merges, hidden rows, filters
    WB.merges = function () { return sh().merges.map(function (m) { return E.parseRange(m); }).filter(Boolean); };
    WB.mergeAt = function (c, r) { var ms = WB.merges(); for (var i = 0; i < ms.length; i++) if (E.inRange(ms[i], c, r)) return ms[i]; return null; };
    function filtered() {
        var s = sh(), out = {}, g = s.filter && E.parseRange(s.filter);
        if (!g) return out;
        Object.keys(s.filterOut).forEach(function (k) {
            var hide = s.filterOut[k]; if (!hide || !hide.length) return;
            for (var r = g.r1 + 1; r <= g.r2; r++) if (hide.indexOf(WB.show(WB.val(E.addr(+k, r)), s.cells[E.addr(+k, r)])) >= 0) out[r] = true;
        });
        return out;
    }
    WB.rowHidden = function (r) { return sh().hiddenRows.indexOf(r) >= 0 || !!WB._filtered[r]; };
    WB.colHidden = function (c) { return sh().hiddenCols.indexOf(c) >= 0; };
    WB._filtered = {};
    WB.colWidth = function (c) { return WB.colHidden(c) ? 0 : (sh().colW[c] || COLW); };

    // ------------------------------------------------------------ building the grid
    // The sheet can be as big as Excel's (1,048,576 rows × 16,384 columns), so only the rows and columns in view (plus a
    // margin) are real table cells. Spacer cells stand in for the rest, sized from the geometry below, so the scroll bars,
    // frozen panes, pictures and charts all stay where they belong.
    var MAXR = WB.MAXR = 1048576, MAXC = WB.MAXC = 16384;
    var tdMap = {}, tdPos = {}, thByCol = {}, trByRow = {}, colEls = {}, win = null, meas = {}, geoDirty = true;
    var G = { cl: null, rt: null, headH: 25, defH: 25 };
    WB.td = function (a) { return tdMap[a]; };
    /** The cell element showing (c, r): itself, or the merged cell that covers it. Only cells in view have one. */
    WB.tdAt = function (c, r) { var m = WB.mergeAt(c, r); return tdMap[m ? E.addr(m.c1, m.r1) : E.addr(c, r)]; };
    function measure() {
        var s = sh(), hid = {}, c, r;
        s.hiddenRows.forEach(function (x) { hid[x] = 1; }); for (var k in WB._filtered) hid[k] = 1;
        // the row numbers column widens for long row numbers, as in Excel
        HEADW = Math.max(46, Math.ceil(16 + String(s.rows).length * 7.2));
        var cl = new Float64Array(s.cols + 1), x = HEADW;
        for (c = 0; c < s.cols; c++) { cl[c] = x; x += WB.colWidth(c); } cl[s.cols] = x;
        var rt = new Float64Array(s.rows + 2), y = G.headH, rh = s.rowH;
        for (r = 1; r <= s.rows; r++) { rt[r] = y; y += hid[r] ? 0 : (meas[r] || rh[r] || G.defH); } rt[s.rows + 1] = y;
        G.cl = cl; G.rt = rt; geoDirty = false;
    }
    function geo() { var s = sh(); if (geoDirty || !G.rt || G.rt.length !== s.rows + 2 || G.cl.length !== s.cols + 1) measure(); return G; }
    WB.rowTop = function (r) { geo(); return G.rt[Math.max(1, Math.min(sh().rows + 1, r))]; };
    WB.rowHeight = function (r) { geo(); r = Math.max(1, Math.min(sh().rows, r)); return G.rt[r + 1] - G.rt[r]; };
    WB.colLeft = function (c) { geo(); return G.cl[Math.max(0, Math.min(sh().cols, c))]; };
    function rowAt(y) { var lo = 1, hi = sh().rows; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (G.rt[m] <= y) lo = m; else hi = m - 1; } return lo; }
    function colAt(x) { var lo = 0, hi = sh().cols - 1; while (lo < hi) { var m = (lo + hi + 1) >> 1; if (G.cl[m] <= x) lo = m; else hi = m - 1; } return lo; }
    /** Rows and columns in view, plus a margin. */
    function visible(mr, mc) {
        geo();
        var s = sh(), z = VK.zoom / 100 || 1, fr = Math.min(s.freezeRows, s.rows), fc = Math.min(s.freezeCols, s.cols);
        var top = scroll.scrollTop / z, left = scroll.scrollLeft / z, h = scroll.clientHeight / z || 800, w = scroll.clientWidth / z || 1400;
        var v = { r0: Math.max(fr + 1, rowAt(top) - mr), r1: Math.min(s.rows, rowAt(top + h) + mr), c0: Math.max(fc, colAt(left) - mc), c1: Math.min(s.cols - 1, colAt(left + w) + mc) };
        // keep merged cells whole
        var ms = WB.merges(), grew = true, n = 0;
        while (grew && n++ < 20) {
            grew = false;
            ms.forEach(function (m) {
                if (m.r2 < v.r0 || m.r1 > v.r1 || m.c2 < v.c0 || m.c1 > v.c1) return;
                if (m.r1 < v.r0 && m.r1 > fr) { v.r0 = m.r1; grew = true; } if (m.r2 > v.r1) { v.r1 = Math.min(s.rows, m.r2); grew = true; }
                if (m.c1 < v.c0 && m.c1 >= fc) { v.c0 = m.c1; grew = true; } if (m.c2 > v.c1) { v.c1 = Math.min(s.cols - 1, m.c2); grew = true; }
            });
        }
        return v;
    }
    function render(w) {
        var s = sh(), fr = Math.min(s.freezeRows, s.rows), fc = Math.min(s.freezeCols, s.cols);
        geo();
        var cols = [], rows = [], c, r, i;
        for (c = 0; c < fc; c++) cols.push(c);
        var spL = w.c0 > fc ? G.cl[w.c0] - G.cl[fc] : 0;
        for (c = w.c0; c <= w.c1; c++) cols.push(c);
        var spR = G.cl[s.cols] - G.cl[Math.min(s.cols, w.c1 + 1)];
        for (r = 1; r <= fr; r++) rows.push(r);
        var spT = w.r0 > fr + 1 ? G.rt[w.r0] - G.rt[fr + 1] : 0;
        for (r = w.r0; r <= w.r1; r++) rows.push(r);
        var spB = G.rt[s.rows + 1] - G.rt[Math.min(s.rows + 1, w.r1 + 1)];
        var segC = function (x) { return x < fc && spL ? 0 : 1; }, segR = function (y) { return y <= fr && spT ? 0 : 1; };
        var colPos = {}, rowPos = {}; cols.forEach(function (x, k) { colPos[x] = k; }); rows.forEach(function (y, k) { rowPos[y] = k; });
        // merged cells, cut at the edge of what is drawn
        var covered = {}, span = {};
        WB.merges().forEach(function (m) {
            if (colPos[m.c1] == null || rowPos[m.r1] == null) return;
            var c2 = m.c1, r2 = m.r1;
            while (c2 + 1 <= m.c2 && colPos[c2 + 1] === colPos[c2] + 1 && segC(c2 + 1) === segC(c2)) c2++;
            while (r2 + 1 <= m.r2 && rowPos[r2 + 1] === rowPos[r2] + 1 && segR(r2 + 1) === segR(r2)) r2++;
            if (c2 === m.c1 && r2 === m.r1) return;
            span[E.addr(m.c1, m.r1)] = { cs: c2 - m.c1 + 1, rs: r2 - m.r1 + 1 };
            for (var y = m.r1; y <= r2; y++) for (var x = m.c1; x <= c2; x++) if (x !== m.c1 || y !== m.r1) covered[E.addr(x, y)] = true;
        });
        var ncell = cols.length + 1 + (spL ? 1 : 0) + (spR ? 1 : 0);
        var h = ["<colgroup><col style='width:" + HEADW + "px'>"];
        var colHtml = function (x) { return "<col data-c='" + x + "' style='width:" + WB.colWidth(x) + "px'>"; };
        for (i = 0; i < fc; i++) h.push(colHtml(i));
        if (spL) h.push("<col style='width:" + spL + "px'>");
        for (c = w.c0; c <= w.c1; c++) h.push(colHtml(c));
        if (spR) h.push("<col style='width:" + spR + "px'>");
        h.push("</colgroup><thead><tr><th class='vk-grid-corner' title='Click to select everything (Ctrl+A). Double-click to fit all columns and rows to their contents.'></th>");
        var headTh = function (x) { return "<th data-col='" + x + "'" + (WB.colHidden(x) ? " class='hc'" : "") + ">" + E.colName(x) + "<span class='wb-rsz-c'></span></th>"; };
        for (i = 0; i < fc; i++) h.push(headTh(i));
        if (spL) h.push("<th class='wb-sp'></th>");
        for (c = w.c0; c <= w.c1; c++) h.push(headTh(c));
        if (spR) h.push("<th class='wb-sp'></th>");
        h.push("</tr></thead><tbody>");
        var rowHtml = function (y) {
            var hid = WB.rowHidden(y), rh = s.rowH[y];
            h.push("<tr data-r='" + y + "'" + (hid ? " class='hr'" : "") + (rh ? " style='height:" + rh + "px'" : "") + "><th data-row='" + y + "'>" + y + "<span class='wb-rsz-r'></span></th>");
            var cell = function (x) {
                var a = E.addr(x, y); if (covered[a]) return;
                var g = span[a], attrs = g ? " colspan='" + g.cs + "' rowspan='" + g.rs + "'" : "";
                h.push("<td data-addr='" + a + "'" + attrs + (WB.colHidden(x) ? " class='hc'" : "") + "></td>");
            };
            for (var x = 0; x < fc; x++) cell(x);
            if (spL) h.push("<th class='wb-sp'></th>");
            for (x = w.c0; x <= w.c1; x++) cell(x);
            if (spR) h.push("<th class='wb-sp'></th>");
            h.push("</tr>");
        };
        for (r = 1; r <= fr; r++) rowHtml(r);
        if (spT) h.push("<tr class='wb-spr'><th class='wb-sp wb-spt' colspan='" + ncell + "' style='height:" + spT + "px'></th></tr>");
        for (r = w.r0; r <= w.r1; r++) rowHtml(r);
        if (spB) h.push("<tr class='wb-spr'><th class='wb-sp wb-spb' colspan='" + ncell + "' style='height:" + spB + "px'></th></tr>");
        h.push("</tbody>");
        gridEl.innerHTML = h.join("");
        gridEl.style.width = G.cl[s.cols] + "px";
        gridEl.classList.toggle("nogrid", !s.gridlines);
        gridEl.classList.toggle("nohead", !s.headings);
        tdMap = {}; tdPos = {}; thByCol = {}; trByRow = {}; colEls = {};
        gridEl.querySelectorAll("td[data-addr]").forEach(function (el) { var a = el.getAttribute("data-addr"); tdMap[a] = el; tdPos[a] = E.parseAddr(a); });
        gridEl.querySelectorAll("thead th[data-col]").forEach(function (el) { thByCol[el.getAttribute("data-col")] = el; });
        gridEl.querySelectorAll("tbody tr[data-r]").forEach(function (el) { trByRow[el.getAttribute("data-r")] = el; });
        gridEl.querySelectorAll("col[data-c]").forEach(function (el) { colEls[el.getAttribute("data-c")] = el; });
        win = w;
        var fg = s.filter && E.parseRange(s.filter);
        if (fg) for (c = fg.c1; c <= fg.c2; c++) { var hd = tdMap[E.addr(c, fg.r1)]; if (hd) hd.classList.add("wb-fhead"); }
        WB.paint(true);
        freeze();
        // wrapped text and big fonts make rows taller than the default: learn their real height
        var fix = false, hh = gridEl.tHead.rows[0].offsetHeight;
        if (hh && Math.abs(hh - G.headH) > .5) { G.headH = hh; fix = true; }
        rows.forEach(function (y) {
            var tr = trByRow[y]; if (!tr || tr.classList.contains("hr")) return;
            var real = tr.offsetHeight, want = G.rt[y + 1] - G.rt[y];
            if (!real || Math.abs(real - want) < .5) return;
            if (!s.rowH[y] && !meas[y] && !tr.querySelector("td.wrap,td[rowspan],td[style*='font-size'],.wb-rot") && real < 40 && Math.abs(real - G.defH) > .5) { G.defH = real; fix = true; return; }
            meas[y] = real; fix = true;
        });
        if (fix) {
            measure();
            var t = gridEl.querySelector(".wb-spt"), b = gridEl.querySelector(".wb-spb");
            if (t) t.style.height = (G.rt[w.r0] - G.rt[fr + 1]) + "px";
            if (b) b.style.height = (G.rt[s.rows + 1] - G.rt[Math.min(s.rows + 1, w.r1 + 1)]) + "px";
            freeze();
        }
        if (WB.onWindow) WB.onWindow();
    }
    /** Draws more of the sheet when the view has moved past what is drawn. Returns true when it drew. */
    function ensureWindow(force) {
        geo();
        var v = visible(4, 1);
        if (!force && win && v.r0 >= win.r0 && v.r1 <= win.r1 && v.c0 >= win.c0 && v.c1 <= win.c1) return false;
        render(visible(60, 8));
        return true;
    }
    WB.ensureWindow = ensureWindow;
    /** The rows and columns drawn now ({ r0, r1, c0, c1 }), for the large-file mode. */
    WB.drawnWindow = function () { return win; };
    /** Makes the sheet at least big enough to hold column c and row r (up to Excel's size). */
    WB.grow = function (c, r) {
        var s = sh(), nc = Math.min(MAXC, Math.max(s.cols, c + 1)), nr = Math.min(MAXR, Math.max(s.rows, r));
        if (nc === s.cols && nr === s.rows) return false;
        s.cols = nc; s.rows = nr; geoDirty = true; return true;
    };
    // more rows and columns appear as you scroll towards the end, the way Excel does
    var scrollPending = 0;
    scroll.addEventListener("scroll", function () {
        if (scrollPending) return;
        scrollPending = requestAnimationFrame(function () {
            scrollPending = 0;
            var s = sh(), z = VK.zoom / 100 || 1, grew = false; geo();
            if (scroll.scrollTop + scroll.clientHeight * 2 > G.rt[s.rows + 1] * z && s.rows < MAXR) grew = WB.grow(0, s.rows + 500) || grew;
            if (scroll.scrollLeft + scroll.clientWidth * 2 > G.cl[s.cols] * z && s.cols < MAXC) grew = WB.grow(s.cols + 25, 1) || grew;
            if (ensureWindow(grew)) decorate();
        });
    }, { passive: true });
    WB.build = function () {
        WB._filtered = filtered();
        meas = {}; geoDirty = true; win = null;
        render(visible(60, 8));
        drawTabs();
        if (WB.onBuild) WB.onBuild();
        WB.select(cur.c, cur.r, true, true);
    };

    // ------------------------------------------------------------ painting values and looks
    var TS = { green: ["#115C45", "#E7F4EE"], blue: ["#1F56B8", "#E6EEFB"], gold: ["#B7791F", "#FFF4DC"], rose: ["#B0306E", "#FBE7F1"], grey: ["#4B5563", "#F1F2F4"], plain: ["", ""] };
    var CF = { red: ["#FDE2E1", "#9B1C1C"], gold: ["#FEF3C7", "#92400E"], green: ["#DCFCE7", "#166534"], blue: ["#DBEAFE", "#1E40AF"] };
    WB.TS = TS;
    function ruleInfo(rule) {
        var g = E.parseRange(rule.range); if (!g) return null;
        var vals = [], seen = {};
        for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) {
            var v = WB.val(E.addr(c, r));
            if (typeof v === "number") vals.push(v);
            if (v !== "") { var k = String(v).toLowerCase(); seen[k] = (seen[k] || 0) + 1; }
        }
        var sorted = vals.slice().sort(function (a, b) { return a - b; }), n = Math.max(1, parseInt(rule.value, 10) || 10);
        return {
            g: g, rule: rule, seen: seen, min: sorted[0], max: sorted[sorted.length - 1],
            avg: vals.length ? vals.reduce(function (s, v) { return s + v; }, 0) / vals.length : 0,
            top: sorted.length ? sorted[Math.max(0, sorted.length - n)] : null, bottom: sorted.length ? sorted[Math.min(sorted.length - 1, n - 1)] : null
        };
    }
    function ruleHit(info, v) {
        var rule = info.rule, x = parseFloat(rule.value), y = parseFloat(rule.value2);
        switch (rule.kind) {
            case "gt": return typeof v === "number" && v > x;
            case "lt": return typeof v === "number" && v < x;
            case "between": return typeof v === "number" && v >= Math.min(x, y) && v <= Math.max(x, y);
            case "eq": return isNaN(x) ? String(v).toLowerCase() === String(rule.value || "").toLowerCase() : v === x;
            case "text": return v !== "" && String(v).toLowerCase().indexOf(String(rule.value || "").toLowerCase()) >= 0;
            case "dup": return v !== "" && info.seen[String(v).toLowerCase()] > 1;
            case "blank": return v === "";
            case "top": return typeof v === "number" && v >= info.top;
            case "bottom": return typeof v === "number" && v <= info.bottom;
            case "above": return typeof v === "number" && v > info.avg;
            case "below": return typeof v === "number" && v < info.avg;
        }
        return false;
    }
    function lum(h) {
        h = h.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&");
        var n = parseInt(h, 16); return isNaN(n) ? .5 : (.299 * (n >> 16 & 255) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255;
    }
    function mix(a, b, t) {
        var p = function (h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; };
        var x = p(a), y = p(b); return "rgb(" + x.map(function (v, i) { return Math.round(v + (y[i] - v) * t); }).join(",") + ")";
    }
    function sparkSvg(sp) {
        var l = sp.spark; if (!l.length) return "";
        var W = 100, H = 20, mn = Math.min.apply(null, l.concat(sp.type === "bar" ? [0] : [])), mx = Math.max.apply(null, l), rng = mx - mn || 1;
        var svg = "<svg class='wb-spark' viewBox='0 0 " + W + " " + H + "' preserveAspectRatio='none'>";
        if (sp.type === "winloss") {
            var ww = W / l.length;
            l.forEach(function (v, i) { if (!v) return; svg += "<rect x='" + (i * ww + ww * .15) + "' y='" + (v > 0 ? 2 : H / 2 + 1) + "' width='" + ww * .7 + "' height='" + (H / 2 - 3) + "' fill='" + (v > 0 ? "#2E9E5B" : "#C8322A") + "'/>"; });
        } else if (sp.type === "bar") {
            var bw = W / l.length;
            l.forEach(function (v, i) { var hh = Math.max(1, (v - mn) / rng * (H - 2)); svg += "<rect x='" + (i * bw + bw * .15) + "' y='" + (H - hh) + "' width='" + bw * .7 + "' height='" + hh + "' fill='" + (v === mx ? "#E8B04B" : "#2E9E5B") + "'/>"; });
        } else {
            var pts = l.map(function (v, i) { return (l.length === 1 ? W / 2 : i * W / (l.length - 1)).toFixed(1) + "," + (H - 2 - (v - mn) / rng * (H - 4)).toFixed(1); });
            svg += "<polyline points='" + pts.join(" ") + "' fill='none' stroke='#115C45' stroke-width='1.6' vector-effect='non-scaling-stroke'/>";
        }
        return svg + "</svg>";
    }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    WB.esc = esc;
    /** Two cells side by side that both have a border on the edge they share draw it once (no double lines). */
    function sharedEdges(b, s, p) {
        if (!b || !p) return b;
        var left = p.c > 0 ? s.cells[E.addr(p.c - 1, p.r)] : null, up = p.r > 1 ? s.cells[E.addr(p.c, p.r - 1)] : null;
        if (/[Ll]/.test(b) && left && /[Rr]/.test(left.border || "")) b = b.replace(/[Ll]/g, "");
        if (/[Tt]/.test(b) && up && /[Bb]/.test(up.border || "")) b = b.replace(/[Tt]/g, "");
        return b;
    }
    function borderShadow(b) {
        if (!b) return "";
        var out = [], ink = "var(--wb-border, #1F2238)";
        if (/T/.test(b)) out.push("inset 0 2px 0 " + ink); else if (/t/.test(b)) out.push("inset 0 1px 0 " + ink);
        if (/B/.test(b)) out.push("inset 0 -2px 0 " + ink); else if (/b/.test(b)) out.push("inset 0 -1px 0 " + ink);
        if (/L/.test(b)) out.push("inset 2px 0 0 " + ink); else if (/l/.test(b)) out.push("inset 1px 0 0 " + ink);
        if (/R/.test(b)) out.push("inset -2px 0 0 " + ink); else if (/r/.test(b)) out.push("inset -1px 0 0 " + ink);
        return out.join(",");
    }
    WB.showFormulas = false;
    WB.lookHooks = [];
    WB.mixColor = function (a, b, t) { return mix(a, b, t); };
    /** What the look of every cell depends on: highlight rules, tables and list checks. */
    function lookCtx() {
        var s = sh(), validCells = {};
        s.validations.forEach(function (v) { var g = E.parseRange(v.range); if (g && v.kind === "list") for (var r = g.r1; r <= Math.min(g.r2, g.r1 + 200000); r++) for (var c = g.c1; c <= g.c2; c++) validCells[E.addr(c, r)] = true; });
        return { s: s, infos: s.rules.map(ruleInfo).filter(Boolean), tables: s.tables.map(function (t) { return { t: t, g: E.parseRange(t.range) }; }).filter(function (x) { return x.g; }), validCells: validCells };
    }
    WB.lookCtx = lookCtx;
    /** How one cell looks: its text (or html), classes and style. Used to draw the grid and to print. */
    function look(a, ctx, merged) {
        var s = ctx.s, cell = s.cells[a], v = WB.val(a), p = E.parseAddr(a);
        var text = WB.showFormulas && cell && String(cell.input)[0] === "=" ? cell.input : WB.show(v, cell);
        var html = null;
        if (v && v.spark) html = sparkSvg(v);
        else if (cell && cell.format === "check") html = "<span class='wb-check" + (v === true ? " on" : "") + "'><i class='fa fa-" + (v === true ? "check-square" : "square-o") + "'></i></span>";
        else if (cell && cell.link) html = "<span class='wb-link'>" + esc(text) + "</span>";
        if (cell && cell.rot && text !== "") html = "<span class='wb-rot r" + (cell.rot === 255 ? "v" : cell.rot > 0 ? "u" + (cell.rot >= 90 ? "90" : "") : "d" + (cell.rot <= -90 ? "90" : "")) + "'" + (Math.abs(cell.rot) < 90 ? " style='transform:rotate(" + (-cell.rot) + "deg)'" : "") + ">" + (html != null ? html : esc(text)) + "</span>";
        var isNum = typeof v === "number" && !(cell && cell.format === "text");
        var cls = (isNum && !WB.showFormulas ? "num" : "") + (E.isErr(v) ? " err" : "") + (typeof v === "boolean" ? " bool" : "") +
            (cell && cell.wrap ? " wrap" : "") + (cell && cell.rot && text !== "" ? " rot" + (cell.rot < 0 && cell.rot > -90 ? " rot-d" : "") : "") + (s.comments[a] ? " has-cmt" : "") + (ctx.validCells[a] ? " has-list" : "") + (merged ? " merged" : "");
        var fill = cell && cell.fill || "", color = cell && cell.color || "", weight = cell && cell.bold ? "700" : "", shadow = borderShadow(sharedEdges(cell && cell.border, s, p));
        for (var i = 0; i < ctx.tables.length; i++) {
            var tg = ctx.tables[i].g, t = ctx.tables[i].t, pal = TS[t.style] || (t.style && t.style.charAt(0) === "#" ? [t.style, mix(t.style, "#FFFFFF", .86)] : TS.green);
            if (!E.inRange(tg, p.c, p.r)) continue;
            var tl = WB.tableLook && t.style && t.style.charAt(1) === ":" ? WB.tableLook(t, p.c - tg.c1, p.r - tg.r1, tg) : null;
            if (tl) { if (tl.fill && !fill) fill = tl.fill; if (tl.color && !color) color = tl.color; if (tl.bold) weight = "700"; if (tl.shadow) shadow = (shadow ? shadow + "," : "") + tl.shadow; continue; }
            if (p.r === tg.r1) { if (pal[0]) { if (!fill) fill = pal[0]; if (!color) color = "#fff"; } weight = "700"; if (!pal[0]) shadow = (shadow ? shadow + "," : "") + "inset 0 -2px 0 #1F2238"; }
            else if (t.totalRow && p.r === tg.r2) { weight = "700"; shadow = (shadow ? shadow + "," : "") + "inset 0 2px 0 " + (pal[0] || "#1F2238"); }
            else if (t.banded !== false && (p.r - tg.r1) % 2 === 0 && pal[1] && !fill) fill = document.documentElement.getAttribute("data-theme") === "dark" ? mix(pal[0], "#1B1E2E", .72) : pal[1];
        }
        var bg = "";
        ctx.infos.forEach(function (info) {
            if (!E.inRange(info.g, p.c, p.r)) return;
            var k = info.rule.kind;
            if (k === "bars") { if (typeof v === "number" && info.max > 0) { var pct = Math.max(0, Math.min(100, v / info.max * 100)); bg = "linear-gradient(90deg, rgba(46,158,91,.45) " + pct + "%, transparent " + pct + "%)"; } return; }
            if (k === "scale") { if (typeof v === "number" && info.max !== info.min) { var tt = (v - info.min) / (info.max - info.min); fill = tt < .5 ? mix("#F8696B", "#FFEB84", tt * 2) : mix("#FFEB84", "#63BE7B", (tt - .5) * 2); } return; }
            if (!ruleHit(info, v)) return;
            if (info.rule.style === "bold") { weight = "700"; return; }
            var c2 = CF[info.rule.style] || CF.red; fill = c2[0]; color = c2[1];
        });
        if (WB.lookHooks.length) { var hk = { a: a, v: v, cell: cell, p: p, fill: fill, color: color, weight: weight, bg: bg, html: html, text: text, cls: cls, shadow: shadow }; WB.lookHooks.forEach(function (fn) { fn(hk, ctx); }); fill = hk.fill; color = hk.color; weight = hk.weight; bg = hk.bg; html = hk.html; text = hk.text; cls = hk.cls; shadow = hk.shadow; }
        // keep text readable: dark text on light fills, and no near-black text on the dark sheet
        if (fill && !color && fill.charAt(0) === "#") color = lum(fill) > .55 ? "#1F2238" : "#fff";
        else if (!fill && color && color.charAt(0) === "#" && document.documentElement.getAttribute("data-theme") === "dark" && lum(color) < .3) color = "";
        return {
            text: text, html: html, cls: cls,
            css: {
                background: bg ? bg + (fill ? ", " + fill : "") : fill, color: color, fontWeight: weight,
                fontStyle: cell && cell.italic ? "italic" : "",
                textDecoration: [cell && cell.underline ? "underline" : "", cell && cell.strike ? "line-through" : ""].join(" ").trim(),
                fontFamily: cell && cell.font ? "'" + cell.font + "', Inter, sans-serif" : "",
                fontSize: cell && cell.size ? cell.size * 4 / 3 + "px" : "",
                textAlign: cell && cell.align || "", verticalAlign: cell && cell.valign || "",
                paddingLeft: cell && cell.indent ? 6 + cell.indent * 14 + "px" : "", boxShadow: shadow
            }
        };
    }
    WB.look = look;
    /** The look as a style attribute (for printing). */
    WB.lookStyle = function (lk) { return Object.keys(lk.css).filter(function (k) { return lk.css[k]; }).map(function (k) { return k.replace(/[A-Z]/g, function (x) { return "-" + x.toLowerCase(); }) + ":" + lk.css[k]; }).join(";"); };
    /** Draws the values and looks of the cells in view. keep = the formulas did not change (only the view moved). */
    WB.paint = function (keep) {
        if (keep !== true) E.clear();
        var ctx = lookCtx(), s = ctx.s;
        Object.keys(tdMap).forEach(function (a) {
            var el = tdMap[a], lk = look(a, ctx, el.hasAttribute("colspan"));
            if (lk.html != null) el.innerHTML = lk.html; else el.textContent = lk.text;
            el.className = ((el.className.match(/\b(hc|wb-fhead|frz|frz-r|frz-c|frz-rl|frz-cl)\b/g) || []).join(" ")) + " " + lk.cls;
            Object.assign(el.style, lk.css);
        });
        // long text runs into empty cells on its right, as in other spreadsheets
        Object.keys(tdMap).forEach(function (a) {
            var el = tdMap[a], cell = s.cells[a];
            if (!el.textContent || el.classList.contains("num") || el.classList.contains("wrap") || el.classList.contains("merged") || (cell && cell.align && cell.align !== "left")) return;
            var p = tdPos[a], next = tdMap[E.addr(p.c + 1, p.r)];
            if (next && !next.textContent && !next.innerHTML && el.scrollWidth > el.clientWidth + 1) el.classList.add("spill");
        });
        if (WB.onPaint) WB.onPaint();
    };

    // ------------------------------------------------------------ freeze panes
    function freeze() {
        var s = sh(), fr = s.freezeRows, fc = s.freezeCols;
        gridEl.querySelectorAll(".frz").forEach(function (el) { el.classList.remove("frz", "frz-r", "frz-c", "frz-rl", "frz-cl"); el.style.top = el.style.left = ""; });
        if (!fr && !fc) return;
        var lefts = {};
        for (var c = 0; c < fc; c++) if (thByCol[c]) lefts[c] = thByCol[c].offsetLeft;
        for (var r = 1; r <= fr; r++) {
            var tr = trByRow[r]; if (!tr) continue;
            var top = tr.offsetTop, th = tr.cells[0];
            th.classList.add("frz", "frz-r"); th.style.top = top + "px"; if (r === fr) th.classList.add("frz-rl");
        }
        Object.keys(tdMap).forEach(function (a) {
            var p = tdPos[a], inRow = p.r <= fr, inCol = p.c < fc, td = tdMap[a];
            if (!inRow && !inCol) return;
            td.classList.add("frz");
            if (inRow) { td.classList.add("frz-r"); td.style.top = trByRow[p.r].offsetTop + "px"; if (p.r === fr) td.classList.add("frz-rl"); }
            if (inCol) { td.classList.add("frz-c"); td.style.left = lefts[p.c] + "px"; if (p.c === fc - 1) td.classList.add("frz-cl"); }
        });
        for (c = 0; c < fc; c++) { var hd = thByCol[c]; if (!hd) continue; hd.classList.add("frz", "frz-c"); hd.style.left = lefts[c] + "px"; if (c === fc - 1) hd.classList.add("frz-cl"); }
    }
    WB.freeze = freeze;

    // ------------------------------------------------------------ selection
    var cur = { c: 0, r: 1 }, anchor = { c: 0, r: 1 };
    WB.cur = function () { return { c: cur.c, r: cur.r }; };
    WB.curAddr = function () { return E.addr(cur.c, cur.r); };
    /** The selected range, grown to cover any merged cells it touches. */
    WB.range = function () {
        var g = { c1: Math.min(cur.c, anchor.c), c2: Math.max(cur.c, anchor.c), r1: Math.min(cur.r, anchor.r), r2: Math.max(cur.r, anchor.r) };
        // a whole column or row picked from its heading stays that column or row, like Excel; merged cells it cuts are not added
        var ms = headPick ? [] : WB.merges(), grew = true;
        while (grew) {
            grew = false;
            ms.forEach(function (m) {
                if (m.c2 < g.c1 || m.c1 > g.c2 || m.r2 < g.r1 || m.r1 > g.r2) return;
                if (m.c1 < g.c1) { g.c1 = m.c1; grew = true; } if (m.c2 > g.c2) { g.c2 = m.c2; grew = true; }
                if (m.r1 < g.r1) { g.r1 = m.r1; grew = true; } if (m.r2 > g.r2) { g.r2 = m.r2; grew = true; }
            });
        }
        return g;
    };
    /** Runs fn on every cell of the selection. A whole-sheet selection only walks the part that holds anything. */
    WB.eachSel = function (fn, g) {
        g = g || WB.range();
        if ((g.c2 - g.c1 + 1) * (g.r2 - g.r1 + 1) > 1000000) {
            var mc = -1, mr = 0;
            Object.keys(sh().cells).forEach(function (a) { var p = E.parseAddr(a); if (p) { if (p.c > mc) mc = p.c; if (p.r > mr) mr = p.r; } });
            g = { c1: g.c1, r1: g.r1, c2: Math.min(g.c2, mc), r2: Math.min(g.r2, mr) };
        }
        for (var r = g.r1; r <= g.r2; r++) for (var c = g.c1; c <= g.c2; c++) fn(E.addr(c, r), c, r);
    };
    WB.setRange = function (g) { anchor = { c: g.c1, r: g.r1 }; cur = { c: g.c2, r: g.r2 }; WB.select(cur.c, cur.r, true); cur = { c: g.c1, r: g.r1 }; anchor = { c: g.c2, r: g.r2 }; WB.select(g.c1, g.r1, true); };
    var selBox = document.createElement("div"); selBox.className = "wb-selbox"; wrap.appendChild(selBox);
    var handle = document.createElement("div"); handle.className = "wb-handle"; handle.title = "Drag to fill"; wrap.appendChild(handle);
    var copyBox = document.createElement("div"); copyBox.className = "wb-copybox"; copyBox.hidden = true; wrap.appendChild(copyBox);
    /** Where a range sits on the sheet (from the geometry, so it works for cells that are not drawn). */
    function boxOf(g) {
        geo();
        var s = sh(); if (!g || g.c1 >= s.cols || g.r1 > s.rows) return null;
        var c2 = Math.min(g.c2, s.cols - 1), r2 = Math.min(g.r2, s.rows);
        var x1 = G.cl[g.c1], y1 = G.rt[g.r1], x2 = G.cl[c2 + 1], y2 = G.rt[r2 + 1];
        return { x: x1, y: y1, w: Math.max(2, x2 - x1), h: Math.max(2, y2 - y1) };
    }
    WB.boxOf = boxOf;
    /** Where a frame around these cells shows now. Frozen rows and columns stay put while the rest slides under them,
        so a frame on frozen cells moves with the view, and any other frame is cut where the frozen part (or the headings) begins. */
    WB.frameBox = function (g) {
        var b = boxOf(g); if (!b) return null;
        var s = sh(), z = VK.zoom / 100 || 1, fr = Math.min(s.freezeRows, s.rows), fc = Math.min(s.freezeCols, s.cols), sx = scroll.scrollLeft / z, sy = scroll.scrollTop / z;
        var top = sy + (fr ? G.rt[fr + 1] : G.headH), left = sx + (fc ? G.cl[fc] : HEADW), x2 = b.x + b.w, y2 = b.y + b.h, f = { x: b.x, y: b.y, top: top, left: left };
        if (g.r1 <= fr) { f.y = b.y + sy; f.top = 0; y2 = g.r2 <= fr ? y2 + sy : Math.max(y2, top); }
        if (g.c1 < fc) { f.x = b.x + sx; f.left = 0; x2 = g.c2 < fc ? x2 + sx : Math.max(x2, left); }
        f.w = x2 - f.x; f.h = y2 - f.y;
        return f;
    };
    /** Puts an element at x, y and cuts off what would lie over the frozen part. */
    WB.pinAt = function (el, x, y, f) {
        el.style.left = x + "px"; el.style.top = y + "px";
        var t = f.top - 1 - y, l = f.left - 1 - x;
        el.style.clipPath = t > 0 || l > 0 ? "inset(" + (t > 0 ? t + "px" : "-40px") + " -40px -40px " + (l > 0 ? l + "px" : "-40px") + ")" : "";
    };
    /** Frames sit on the lines around the cells: a cell draws only its right and bottom line, so the other two belong to its neighbours. */
    function place(el, g) { el._g = g; var b = WB.frameBox(g); if (!b) { el.hidden = true; return; } el.hidden = false; WB.pinAt(el, b.x - 1, b.y - 1, b); el.style.width = (b.w + 1) + "px"; el.style.height = (b.h + 1) + "px"; }
    WB.place = place;
    function placeHandle(g) { var b = WB.frameBox(g); if (b) WB.pinAt(handle, b.x + b.w - 5, b.y + b.h - 5, b); }
    var framed = [0, 0];
    /** After a scroll: frames near frozen cells or headings are placed again. */
    function reframe() {
        framed = [scroll.scrollLeft, scroll.scrollTop];
        [selBox, copyBox, fillBox].forEach(function (el) { if (!el.hidden && el._g) place(el, el._g); });
        if (selBox._g) placeHandle(selBox._g);
        if (editing) sizeEditor();
        if (WB.onReframe) WB.onReframe();
    }
    scroll.addEventListener("scroll", function () { if (framed[0] !== scroll.scrollLeft || framed[1] !== scroll.scrollTop) reframe(); });
    var headPick = null;   // "c" / "r" / "a" while a whole column, row or sheet is picked from the headings
    WB.select = function (c, r, extend, quiet) {
        if (!quiet) headPick = null;
        c = Math.max(0, Math.min(MAXC - 1, c)); r = Math.max(1, Math.min(MAXR, r));
        var grew = WB.grow(c + (c + 1 >= sh().cols ? 10 : 0), r + (r >= sh().rows ? 50 : 0));
        cur = { c: c, r: r };
        if (!extend) { var m = WB.mergeAt(cur.c, cur.r); if (m) cur = { c: m.c1, r: m.r1 }; anchor = { c: cur.c, r: cur.r }; }
        if (grew) ensureWindow(true);   // the bigger sheet first, so the scroll bars can reach the cell
        if (!quiet) keepInView();
        ensureWindow(false);
        decorate();
    };
    function decorate() {
        var s = sh();
        gridEl.querySelectorAll("td.sel,td.wb-cur").forEach(function (el) { el.classList.remove("sel", "wb-cur"); });
        gridEl.querySelectorAll("th.hl").forEach(function (el) { el.classList.remove("hl"); });
        if (headPick === "c" && cur.r < s.rows && anchor.r <= 1) cur.r = s.rows;
        if (headPick === "r" && cur.c < s.cols - 1 && anchor.c <= 0) cur.c = s.cols - 1;
        var g = WB.range(), many = g.c1 !== g.c2 || g.r1 !== g.r2;
        if (many) Object.keys(tdMap).forEach(function (a) { var p = tdPos[a]; if ((p.c !== cur.c || p.r !== cur.r) && E.inRange(g, p.c, p.r)) tdMap[a].classList.add("sel"); });
        Object.keys(thByCol).forEach(function (x) { if (+x >= g.c1 && +x <= g.c2) thByCol[x].classList.add("hl"); });
        Object.keys(trByRow).forEach(function (y) { if (+y >= g.r1 && +y <= g.r2) trByRow[y].cells[0].classList.add("hl"); });
        // a whole column or a whole row is shaded strongly, so it stands out like a picked stripe
        var fullC = headPick === "a" || (headPick === "c" && g.r1 <= 1 && g.r2 >= s.rows), fullR = headPick === "a" || (headPick === "r" && g.c1 <= 0 && g.c2 >= s.cols - 1);
        gridEl.classList.toggle("wb-fullcol", fullC && !fullR); gridEl.classList.toggle("wb-fullrow", fullR && !fullC); gridEl.classList.toggle("wb-fullall", fullR && fullC);
        if (fullC || fullR) { var cc = tdMap[E.addr(cur.c, cur.r)]; if (cc) cc.classList.add("wb-cur"); }
        place(selBox, g);
        selBox.classList.toggle("many", many);
        placeHandle(g);
        if (clip && clip.live !== false && !copyBox.hidden && clip.si === WB.si) place(copyBox, clip.g);
        var a = E.addr(cur.c, cur.r);
        nameBox.value = many ? E.rangeStr(g) : a;
        if (!editing) bar.value = (s.cells[a] || {}).input || "";
        else sizeEditor();
        status();
        WB.toggles();
        if (WB.onSelect) WB.onSelect(a, g);
    }
    WB.decorate = decorate;
    function keepInView() {
        var s = sh(), fr = Math.min(s.freezeRows, s.rows), fc = Math.min(s.freezeCols, s.cols), z = VK.zoom / 100;
        var b = boxOf({ c1: cur.c, r1: cur.r, c2: cur.c, r2: cur.r }); if (!b) return;
        var top = b.y * z, left = b.x * z, h = b.h * z, w = b.w * z;
        var padTop = (fr ? G.rt[fr + 1] : G.headH) * z, padLeft = (fc ? G.cl[fc] : HEADW) * z;
        if (cur.r > fr) { if (top - padTop < scroll.scrollTop) scroll.scrollTop = Math.max(0, top - padTop); else if (top + h > scroll.scrollTop + scroll.clientHeight) scroll.scrollTop = top + h - scroll.clientHeight + 4; }
        if (cur.c >= fc) { if (left - padLeft < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, left - padLeft); else if (left + w > scroll.scrollLeft + scroll.clientWidth) scroll.scrollLeft = left + w - scroll.clientWidth + 4; }
    }
    function sumW(from, to) { geo(); return G.cl[to] - G.cl[from]; }
    function status() {
        var g = WB.range(), n = 0, sum = 0, cnt = 0, mn = Infinity, mx = -Infinity, cells = (g.c2 - g.c1 + 1) * (g.r2 - g.r1 + 1);
        var el = document.getElementById("statSel");
        if (cells < 2 || cells > 50000) { el.textContent = ""; return; }
        WB.eachSel(function (a) { var v = WB.val(a); if (v !== "") cnt++; if (typeof v === "number") { n++; sum += v; if (v < mn) mn = v; if (v > mx) mx = v; } }, g);
        var fmt = function (v) { return WB.show(v, sh().cells[E.addr(cur.c, cur.r)]); };
        el.innerHTML = n ? "Average: <b>" + esc(fmt(sum / n)) + "</b> &nbsp; Count: <b>" + cnt + "</b> &nbsp; Min: <b>" + esc(fmt(mn)) + "</b> &nbsp; Max: <b>" + esc(fmt(mx)) + "</b> &nbsp; Sum: <b>" + esc(fmt(sum)) + "</b>" : (cnt ? "Count: <b>" + cnt + "</b>" : "");
    }
    WB.status = status;
    function mode(text, icon) { document.getElementById("statMode").innerHTML = "<i class='fa fa-" + (icon || "check-circle") + "'></i> " + text; }
    WB.mode = mode;

    // ------------------------------------------------------------ undo and saving
    // An undo step is either the whole workbook as text (most commands), or, for typing and pasting, only the cells that changed:
    // { si, cells: { addr: cell as text, or null for an empty cell } }. Typing in a big sheet then costs nothing to remember.
    var undo = [], redo = [], light = null, UNDO_CHARS = 60000000;
    function snap() { return JSON.stringify({ sheets: book.sheets, names: book.names, meta: book.meta, si: WB.si }); }
    function push(list, step) {
        list.push(step);
        var total = 0;
        for (var i = list.length - 1; i >= 0; i--) { total += typeof list[i] === "string" ? list[i].length : list[i] && list[i].snap ? list[i].snap.length : 200; if ((total > UNDO_CHARS && i < list.length - 1) || list.length - i > 80) { list.splice(0, i + 1); break; } }
    }
    /** Call before every change. Returns false (and says why) when the sheet is protected. */
    WB.mark = function (force) {
        if (sh().protected && !force && !WB.granted && (WB.selObj && WB.selObj() || !WB.openFor(WB.range(), true))) { lockedToast(); return false; }
        light = null; push(undo, snap()); redo = [];
        return true;
    };
    /** Like WB.mark, for changes made only through WB.setInput: remembers each cell the first time it changes. */
    WB.markCells = function () {
        if (sh().protected && !WB.openFor(WB.range(), true)) { lockedToast(); return false; }
        light = { si: WB.si, cells: {} }; push(undo, light); redo = [];
        return true;
    };
    function remember(a) { if (light && light.si === WB.si && !(a in light.cells)) { var c = sh().cells[a]; light.cells[a] = c ? JSON.stringify(c) : null; } }
    function restore(json) {
        var o = JSON.parse(json);
        book.sheets = o.sheets; book.names = o.names; if (o.meta) book.meta = o.meta; WB.si = Math.min(o.si || 0, book.sheets.length - 1);
        E.clear(); WB.build(); changed();
    }
    /** Puts an undo step back and returns the step that reverses it. */
    function apply(step) {
        light = null;
        // typeof check first: every string has a .big (the old String.prototype.big), so a plain snapshot looked like a server step
        if (step && typeof step === "object" && step.big) {   // work done on the server in a large workbook: the settings come from the snapshot, the cells from the server
            var back2 = { big: step.big, redo: !step.redo, snap: snap() };
            if (step.snap) { restore(step.snap); filled = countAll(); }
            if (WB.bigStep) WB.bigStep(step.big, !!step.redo);
            return back2;
        }
        if (typeof step === "string") { var back = snap(); restore(step); filled = countAll(); return back; }
        var s = book.sheets[step.si], rev = { si: step.si, cells: {} };
        if (!s) return rev;
        Object.keys(step.cells).forEach(function (a) {
            rev.cells[a] = s.cells[a] ? JSON.stringify(s.cells[a]) : null;
            if (step.cells[a] == null) delete s.cells[a]; else s.cells[a] = JSON.parse(step.cells[a]);
        });
        if (WB.si !== step.si) WB.si = step.si;
        E.dirty(Object.keys(step.cells).map(function (x) { return { si: step.si, a: x }; })); WB.build(); filled = countAll(); changed();
        return rev;
    }
    /** Forgets undo and redo (after work done on the server that the browser can't take back). */
    /** A snapshot of the whole book, and a step put on the undo list by hand (large workbooks: work done on the server). */
    WB.snapNow = function () { return snap(); };
    WB.pushStep = function (step) { light = null; push(undo, step); redo = []; };
    WB.clearUndo = function () { undo = []; redo = []; light = null; };
    WB.undo = function () { if (!undo.length) { VK.toast("Nothing to undo."); return; } push(redo, apply(undo.pop())); };
    WB.redo = function () { if (!redo.length) { VK.toast("Nothing to redo."); return; } push(undo, apply(redo.pop())); };
    /** After a change: draw again (build = rebuild the grid for size, merge, hide or filter changes) and autosave. */
    WB.commit = function (rebuild) {
        var was = filled; typed = []; light = null; grew = 0; filled = countAll();
        if (overCap(was)) return;
        E.clear(); if (rebuild) WB.build(); else { render(visible(60, 8)); WB.select(cur.c, cur.r, true, true); } changed();
    };
    /** After changes made only through WB.setInput (typing, pasting text): works out again only the formulas that use those cells. */
    WB.commitTyped = function () {
        var list = typed, was = filled; typed = []; filled += grew; grew = 0; light = null;
        if (overCap(was)) return;
        E.dirty(list); render(visible(60, 8)); WB.select(cur.c, cur.r, true, true); changed();
    };
    var typed = [], grew = 0;

    // ------------------------------------------------------------ long jobs: a progress bar, steps, and a helper thread
    /** WB.busy(label, fraction) shows the progress bar (label null keeps the text); WB.busy(false) hides it. */
    WB.busy = function (label, f) {
        var box = document.getElementById("wbBusy");
        if (label === false) { if (box) box.hidden = true; document.body.classList.remove("wb-busy-on"); return; }
        if (!box) {
            box = document.createElement("div"); box.id = "wbBusy"; box.className = "wb-busy"; box.setAttribute("role", "progressbar"); box.setAttribute("aria-valuemin", "0"); box.setAttribute("aria-valuemax", "100");
            box.innerHTML = "<div class='wb-busy-card'><i class='fa fa-cog fa-spin'></i><div class='wb-busy-txt'><b></b><span class='wb-busy-bar'><i></i></span><small></small></div></div>";
            document.body.appendChild(box);
        }
        box.hidden = false; document.body.classList.add("wb-busy-on");
        if (label != null) box.querySelector("b").textContent = label + "…";
        var pct = Math.max(0, Math.min(100, Math.round((f || 0) * 100)));
        box.querySelector(".wb-busy-bar i").style.width = pct + "%"; box.querySelector("small").textContent = pct + "%"; box.setAttribute("aria-valuenow", pct);
    };
    /** Runs fn(i) for i = 0 … n-1, a batch at a time, letting the page breathe between batches. Returns a promise. */
    WB.steps = function (n, batch, fn, progress) {
        return new Promise(function (ok, bad) {
            var i = 0;
            (function next() {
                try { var end = Math.min(n, i + batch); for (; i < end; i++) fn(i); } catch (x) { bad(x); return; }
                if (progress) progress(n ? i / n : 1);
                if (i < n) setTimeout(next, 0); else ok();
            })();
        });
    };
    // the helper thread: reads CSV text into rows, and sorts packed keys ([rank, value] per key, rank 0 number, 1 text, 2 other, 3 empty)
    function helper() {
        function csv(text) {
            var head = text.slice(0, text.indexOf("\n") < 0 ? text.length : text.indexOf("\n"));
            var delim = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ";" : /\t/.test(head) ? "\t" : ",";
            var rows = [], row = [], f = "", q = false, n = text.length, tick = Math.max(1, Math.floor(n / 50));
            for (var i = 0; i < n; i++) {
                if (i % tick === 0) postMessage({ progress: i / n });
                var ch = text[i];
                if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; continue; }
                if (ch === '"') q = true; else if (ch === delim) { row.push(f); f = ""; } else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; } else f += ch;
            }
            if (f !== "" || row.length) { row.push(f); rows.push(row); }
            return rows;
        }
        function sort(d) {
            var keys = d.keys, dirs = d.dirs, idx = new Array(keys.length);
            for (var i = 0; i < idx.length; i++) idx[i] = i;
            var coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
            idx.sort(function (a, b) {
                var ka = keys[a], kb = keys[b];
                for (var j = 0; j < dirs.length; j++) {
                    var x = ka[j], y = kb[j], dd;
                    if (x[0] === 3 || y[0] === 3) { dd = x[0] - y[0]; if (dd) return dd; continue; }   // empty cells always go last
                    dd = x[0] - y[0] || (x[0] === 1 ? coll.compare(x[1], y[1]) : (x[1] > y[1] ? 1 : x[1] < y[1] ? -1 : 0));
                    if (dd) return dd * dirs[j];
                }
                return a - b;
            });
            return idx;
        }
        onmessage = function (e) {
            try { postMessage({ done: e.data.job === "csv" ? csv(e.data.data) : sort(e.data.data) }); }
            catch (x) { postMessage({ error: String(x && x.message || x) }); }
        };
    }
    var helperUrl = null;
    /** Runs a job ("csv" or "sort") on a helper thread. Returns a promise of its answer. */
    WB.work = function (job, data, progress) {
        return new Promise(function (ok, bad) {
            if (!helperUrl) helperUrl = URL.createObjectURL(new Blob(["(" + helper.toString() + ")()"], { type: "text/javascript" }));
            var w = new Worker(helperUrl);
            w.onmessage = function (e) {
                if (e.data.progress != null) { if (progress) progress(e.data.progress); return; }
                w.terminate();
                if (e.data.error) bad(new Error(e.data.error)); else { if (progress) progress(1); ok(e.data.done); }
            };
            w.onerror = function (e) { w.terminate(); bad(new Error(e.message || "helper failed")); };
            w.postMessage({ job: job, data: data });
        });
    };
    // A workbook holds up to 5 million filled cells (a cell with a value or a look), like Google Sheets' 10 million but kept
    // lower so a browser on an ordinary laptop stays quick. A change that would go over is taken back, with a message.
    WB.CAP = 5000000;
    function countAll() { var n = 0; book.sheets.forEach(function (x) { for (var k in x.cells) n++; }); return n; }
    var filled = countAll();
    WB.filled = function () { return filled; };
    function overCap(was) {
        if (filled <= WB.CAP || filled <= was) return false;   // under the limit, or the change made the workbook smaller
        var over = filled;
        if (undo.length) apply(undo.pop());
        if (!VK.docId || !WB.confirm) {
            VK.toast("That change would make this workbook hold " + over.toLocaleString("en-IN") + " filled cells. A workbook can hold up to " +
                WB.CAP.toLocaleString("en-IN") + ", so the change was taken back. Put some of the data on a new workbook, or clear rows you no longer need.", "error");
            return true;
        }
        // offer large-file mode: the cells move to the server in pieces, and the workbook can keep growing
        setTimeout(function () {
            WB.confirm("Switch to large-file mode?", "That change would make this workbook hold " + over.toLocaleString("en-IN") + " filled cells, more than the " + WB.CAP.toLocaleString("en-IN") +
                " a workbook can keep in the browser, so it was taken back.\n\nIn large-file mode the cells are kept on the server in pieces and only the part you look at comes to the browser, so the workbook can grow to many millions of cells. The workbook opens again in that mode; then make the change again.",
                "Switch to large-file mode", WB.toBig);
        }, 50);
        return true;
    }
    if (filled > WB.CAP) setTimeout(function () { VK.toast("This workbook holds " + filled.toLocaleString("en-IN") + " filled cells, over the " + WB.CAP.toLocaleString("en-IN") + " limit. It may be slow; you can't add more until some are cleared.", "info"); }, 800);
    var lastSnap = 0;
    function content() { var o = { sheets: book.sheets, names: book.names, versions: book.versions, meta: book.meta }; return WB.contentHook ? WB.contentHook(o) : JSON.stringify(o); }
    WB.content = content;
    /** Saves, then has the server move the cells into tiles (large-file mode), and opens the workbook again. */
    WB.toBig = function () {
        WB.busy("Switching to large-file mode", 0.2);
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        Promise.resolve(VK.save(content())).then(function (r) {
            if (r && r.ok === false) throw new Error(r.error || "The workbook couldn't be saved first.");
            WB.busy(null, 0.5);
            return fetch("/workbook/editor/tobig?id=" + encodeURIComponent(VK.docId), { method: "POST", headers: { "RequestVerificationToken": t ? t.value : "" }, credentials: "same-origin" }).then(function (x) { return x.json(); });
        }).then(function (r) {
            if (!r.ok) throw new Error(r.error || "The switch didn't work.");
            WB.busy(null, 1); location.href = r.url;
        }).catch(function (e) { WB.busy(false); VK.toast(e.message || "The switch didn't work.", "error"); });
    };
    WB.snapshot = function (force) {
        var now = Date.now();
        if (!force && now - lastSnap < 600000) return;
        lastSnap = now;
        var json = JSON.stringify(book.sheets);
        if (book.versions[0] && book.versions[0].sheets === json) return;
        // versions travel inside the saved file, so a big workbook keeps fewer of them (up to about 12 million characters in all)
        book.versions.unshift({ at: new Date().toISOString(), by: VK.me || "", sheets: json });
        var total = 0;
        book.versions = book.versions.slice(0, 15).filter(function (v, i) { total += (v.sheets || "").length; return i === 0 ? json.length <= 6000000 : total <= 12000000; });
    };
    function changed() { if (WB.onChange) WB.onChange(); if (!lastSnap) lastSnap = Date.now(); WB.snapshot(false); VK.changed(content); }
    WB.changed = changed;
    VK.getContent = content;
    document.getElementById("docTitle").addEventListener("change", function () { VK.save(content()); });

    // ------------------------------------------------------------ editing a cell
    var editing = null, editMode = "enter", ed = document.createElement("textarea");
    ed.className = "wb-editor"; ed.rows = 1; ed.spellcheck = false; ed.hidden = true; wrap.appendChild(ed);
    WB.editing = function () { return !!editing; };
    function sizeEditor() {
        var m = WB.mergeAt(cur.c, cur.r), b = WB.frameBox(m || { c1: cur.c, r1: cur.r, c2: cur.c, r2: cur.r }), el = WB.tdAt(cur.c, cur.r); if (!b) return;
        WB.pinAt(ed, b.x - 1, b.y - 1, b);
        // one line tall like the cell; it only grows when the text has more lines (Alt+Enter)
        var lh = parseFloat(getComputedStyle(ed).lineHeight) || 20, lines = ed.value.split("\n").length;
        ed.style.minWidth = (b.w + 1) + "px";
        ed.style.height = (lines > 1 ? Math.max(b.h + 1, lines * lh + 6) : b.h + 1) + "px";
        ed.style.width = Math.min(560, Math.max(b.w + 1, ed.value.split("\n").reduce(function (mx, l) { return Math.max(mx, l.length); }, 0) * 7.6 + 18)) + "px";
        if (!el) return;
        var cs = el.style; ed.style.fontWeight = cs.fontWeight; ed.style.fontStyle = cs.fontStyle; ed.style.fontFamily = cs.fontFamily; ed.style.fontSize = cs.fontSize; ed.style.textAlign = cs.textAlign;
    }
    WB.startEdit = function (initial, how) {
        var a = E.addr(cur.c, cur.r);
        if (WB.isLocked(a)) { lockedToast(); if (how === "bar") bar.blur(); return; }
        editing = a; editMode = how || (initial != null ? "enter" : "edit");
        ed.value = initial != null ? initial : ((sh().cells[a] || {}).input || "");
        ed.hidden = false; sizeEditor();
        if (how !== "bar") { ed.focus(); ed.setSelectionRange(ed.value.length, ed.value.length); }
        bar.value = ed.value;
        mode(editMode === "enter" ? "Enter" : "Edit", "pencil");
        hint();
    };
    WB.commitEdit = function (dc, dr, fillAll) {
        if (!editing) return;
        var value = ed.value, a = editing;
        stopEdit();
        if (WB.validate && !WB.validate(a, value)) { WB.select(cur.c, cur.r); return; }
        if (!WB.markCells()) return;
        if (fillAll) {
            var g = WB.range();
            WB.eachSel(function (b, c, r) { setInput(b, E.shift(value, c - g.c1, r - g.r1)); }, g);
        } else setInput(a, value);
        WB.commitTyped();
        if (dc || dr) move(dc, dr); else WB.select(cur.c, cur.r, fillAll);
    };
    function stopEdit() { editing = null; ed.hidden = true; ed.blur(); mode("Ready"); hideHint(); pointRef = null; }
    WB.cancelEdit = function () { if (!editing) return; stopEdit(); WB.select(cur.c, cur.r); };
    function setInput(a, value) {
        remember(a);
        var c = sh().cells[a];
        if (!c) { c = sh().cells[a] = blank(a); grew++; }
        value = String(value);
        typed.push({ si: WB.si, a: a });
        if (value[0] === "=" ) value = autoClose(value);
        c.input = value;
        // a typed date, percent or rupee amount gives the cell that format, the way other spreadsheets do
        if (!c.format && value[0] !== "=") { var k = E.literal(value).kind; if (k) { c.format = k; if ((k === "comma" || k === "currency") && c.decimals == null) c.decimals = ((/\.(\d+)/.exec(value) || [, ""])[1]).length; } }
        if (WB.isEmptyCell(c)) { delete sh().cells[a]; grew--; }
    }
    WB.setInput = setInput;
    function autoClose(f) { var open = 0, q = false; for (var i = 0; i < f.length; i++) { if (f[i] === '"') q = !q; else if (!q && f[i] === "(") open++; else if (!q && f[i] === ")") open--; } return f + (open > 0 ? new Array(open + 1).join(")") : ""); }
    function move(dc, dr) {
        var s = sh(), c = cur.c, r = cur.r, m = WB.mergeAt(c, r);
        if (m) { if (dc > 0) c = m.c2; if (dr > 0) r = m.r2; }
        do { c += dc; r += dr; } while ((dc && WB.colHidden(c) && c > 0 && c < s.cols - 1) || (dr && WB.rowHidden(r) && r > 1 && r < s.rows));
        WB.select(c, r);
    }
    WB.move = move;
    ed.addEventListener("input", function () { bar.value = ed.value; sizeEditor(); hint(); pointRef = null; });
    bar.addEventListener("focus", function () { if (!editing) WB.startEdit(null, "bar"); });
    bar.addEventListener("input", function () { if (!editing) WB.startEdit(null, "bar"); ed.value = bar.value; sizeEditor(); hint(); });
    bar.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && !e.altKey) { e.preventDefault(); WB.commitEdit(0, 1); }
        else if (e.key === "Escape") { e.preventDefault(); WB.cancelEdit(); }
        else if (e.key === "Tab") { e.preventDefault(); WB.commitEdit(1, 0); }
    });
    VK.on("editOk", function () { if (editing) WB.commitEdit(0, 0); });
    VK.on("editCancel", function () { WB.cancelEdit(); });

    // pointing at cells while typing a formula
    var pointRef = null;
    function pointable() {
        var v = ed.value; if (v[0] !== "=") return false;
        var before = v.slice(0, ed.selectionStart).replace(/\s+$/, "");
        return pointRef !== null || /[=(,+\-*\/^&<>:;]$/.test(before);
    }
    function insertRef(text) {
        var start = pointRef ? pointRef.start : ed.selectionStart, end = pointRef ? pointRef.end : ed.selectionEnd;
        ed.value = ed.value.slice(0, start) + text + ed.value.slice(end);
        pointRef = { start: start, end: start + text.length };
        ed.setSelectionRange(pointRef.end, pointRef.end);
        bar.value = ed.value; sizeEditor(); hint();
        mode("Point", "crosshairs");
    }
    // F4: A1 → $A$1 → A$1 → $A1 → A1
    function cycleAbs() {
        var pos = ed.selectionStart, before = ed.value.slice(0, pos), m = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)$/.exec(before);
        if (!m) return;
        var next = !m[1] && !m[3] ? "$" + m[2] + "$" + m[4] : m[1] && m[3] ? m[2] + "$" + m[4] : !m[1] && m[3] ? "$" + m[2] + m[4] : m[2] + m[4];
        ed.value = before.slice(0, before.length - m[0].length) + next + ed.value.slice(pos);
        var p = pos - m[0].length + next.length; ed.setSelectionRange(p, p); bar.value = ed.value;
    }

    // function hints and suggestions while typing a formula
    var hintEl = document.getElementById("fnHint"), pop = document.getElementById("cellPop"), suggest = [];
    function hideHint() { hintEl.hidden = true; if (pop.dataset.kind === "suggest") { pop.hidden = true; pop.dataset.kind = ""; } suggest = []; }
    function hint() {
        var v = ed.value; if (v[0] !== "=") { hideHint(); return; }
        var before = v.slice(0, ed.selectionStart), depth = 0, name = null;
        for (var i = before.length - 1; i >= 0; i--) {
            var ch = before[i];
            if (ch === ")") depth++;
            else if (ch === "(") { if (depth === 0) { var m = /([A-Za-z][A-Za-z0-9.]*)$/.exec(before.slice(0, i)); name = m && m[1].toUpperCase(); break; } depth--; }
        }
        var f = name && E.fns[name];
        if (f) { hintEl.hidden = false; hintEl.innerHTML = "<b>" + esc(f.sig) + "</b> " + esc(f.desc); } else hintEl.hidden = true;
        var w = /(?:^=|[=(,+\-*\/^&<>;\s])([A-Za-z]{2,})$/.exec(before);
        suggest = w ? Object.keys(E.fns).filter(function (k) { return k.indexOf(w[1].toUpperCase()) === 0; }).slice(0, 8) : [];
        if (!suggest.length) { if (pop.dataset.kind === "suggest") pop.hidden = true; return; }
        pop.dataset.kind = "suggest";
        pop.innerHTML = suggest.map(function (k, i) { return "<button type='button' class='vk-rmi" + (i ? "" : " on") + "' data-fn='" + k + "'><b>" + k + "</b><small>" + esc(E.fns[k].desc) + "</small></button>"; }).join("");
        var b = boxOf({ c1: cur.c, r1: cur.r, c2: cur.c, r2: cur.r }), z = VK.zoom / 100, wr = wrap.getBoundingClientRect(), wk = document.getElementById("work").getBoundingClientRect();
        pop.style.left = (wr.left - wk.left + b.x * z) + "px"; pop.style.top = (wr.top - wk.top + (b.y + b.h) * z + 2) + "px";
        pop.hidden = false;
    }
    function takeSuggestion(name) {
        var pos = ed.selectionStart, before = ed.value.slice(0, pos), m = /([A-Za-z]{2,})$/.exec(before);
        ed.value = before.slice(0, before.length - m[1].length) + name + "(" + ed.value.slice(pos);
        var p = pos - m[1].length + name.length + 1; ed.focus(); ed.setSelectionRange(p, p); bar.value = ed.value; hint();
    }
    pop.addEventListener("mousedown", function (e) { var b = e.target.closest("[data-fn]"); if (b) { e.preventDefault(); takeSuggestion(b.getAttribute("data-fn")); } });

    ed.addEventListener("keydown", function (e) {
        if (e.key === "Tab" && suggest.length) { e.preventDefault(); takeSuggestion(suggest[0]); return; }
        if (e.key === "Enter" && e.altKey) { e.preventDefault(); var p = ed.selectionStart; ed.value = ed.value.slice(0, p) + "\n" + ed.value.slice(ed.selectionEnd); ed.setSelectionRange(p + 1, p + 1); bar.value = ed.value; sizeEditor(); return; }
        if (e.key === "Enter") { e.preventDefault(); WB.commitEdit(0, e.ctrlKey ? 0 : (e.shiftKey ? -1 : 1), e.ctrlKey); return; }
        if (e.key === "Tab") { e.preventDefault(); WB.commitEdit(e.shiftKey ? -1 : 1, 0); return; }
        if (e.key === "Escape") { e.preventDefault(); WB.cancelEdit(); return; }
        if (e.key === "F4") { e.preventDefault(); cycleAbs(); return; }
        if (editMode === "enter" && /^Arrow/.test(e.key) && !pointable()) {
            e.preventDefault();
            var d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
            WB.commitEdit(d[0], d[1]);
        }
    });

    // ------------------------------------------------------------ mouse on the grid
    var drag = null;
    gridEl.addEventListener("mousedown", function (e) {
        if (e.button === 2) return;
        if (headDouble(e)) return;
        var rc = e.target.closest(".wb-rsz-c, .wb-rsz-r");
        if (rc) { startResize(e, rc); return; }
        var th = e.target.closest("th"), td = e.target.closest("td");
        if (editing && td && pointable()) {
            e.preventDefault();
            var p0 = E.parseAddr(td.getAttribute("data-addr"));
            drag = { point: true, c: p0.c, r: p0.r };
            insertRef(td.getAttribute("data-addr"));
            return;
        }
        if (editing) WB.commitEdit(0, 0);
        if (e.target.closest(".wb-fbtn-f")) return;
        if (th && th.classList.contains("vk-grid-corner")) { WB.setRange({ c1: 0, r1: 1, c2: sh().cols - 1, r2: sh().rows }); headPick = "a"; decorate(); e.preventDefault(); return; }
        if (th && th.hasAttribute("data-col")) { headPick = "c"; var c = +th.getAttribute("data-col"); if (e.shiftKey) { anchor = { c: anchor.c, r: 1 }; cur = { c: c, r: sh().rows }; WB.select(c, sh().rows, true, true); } else { anchor = { c: c, r: 1 }; cur = { c: c, r: sh().rows }; WB.select(c, sh().rows, true, true); } drag = { col: true }; e.preventDefault(); return; }
        if (th && th.hasAttribute("data-row")) { headPick = "r"; var r = +th.getAttribute("data-row"); if (!e.shiftKey) anchor = { c: 0, r: r }; cur = { c: sh().cols - 1, r: r }; WB.select(sh().cols - 1, r, true, true); drag = { row: true }; e.preventDefault(); return; }
        if (!td) return;
        e.preventDefault();
        var p = E.parseAddr(td.getAttribute("data-addr")), cell = sh().cells[td.getAttribute("data-addr")];
        if (cell && cell.format === "check" && !e.shiftKey && e.target.closest(".wb-check")) { WB.select(p.c, p.r); if (WB.mark()) { cell.input = WB.val(td.getAttribute("data-addr")) === true ? "FALSE" : "TRUE"; WB.commit(); } return; }
        if (cell && cell.link && (e.ctrlKey || e.metaKey) && WB.openLink) { WB.openLink(cell.link); return; }
        WB.select(p.c, p.r, e.shiftKey);
        drag = { cells: true };
        if (WB.afterClick) WB.afterClick(td.getAttribute("data-addr"));
    });
    gridEl.addEventListener("mouseover", function (e) {
        if (!drag) return;
        if (drag.point) {
            var t = e.target.closest("td"); if (!t) return;
            var q = E.parseAddr(t.getAttribute("data-addr"));
            insertRef(E.rangeStr({ c1: Math.min(q.c, drag.c), r1: Math.min(q.r, drag.r), c2: Math.max(q.c, drag.c), r2: Math.max(q.r, drag.r) }));
            return;
        }
        if (drag.col) { var th = e.target.closest("th[data-col]"); if (th) WB.select(+th.getAttribute("data-col"), sh().rows, true, true); return; }
        if (drag.row) { var tr = e.target.closest("th[data-row]"); if (tr) WB.select(sh().cols - 1, +tr.getAttribute("data-row"), true, true); return; }
        if (drag.fill) return;
        var td = e.target.closest("td"); if (!td) return;
        var p = E.parseAddr(td.getAttribute("data-addr")); WB.select(p.c, p.r, true, true);
    });
    document.addEventListener("mouseup", function () {
        if (drag && drag.fill) endFill();
        if (drag && drag.point) { ed.focus(); }
        if (drag && (drag.cells || drag.col || drag.row) && WB.onCellsUp) WB.onCellsUp();
        drag = null;
    });
    // Excel-style fitting. The grid redraws on mousedown, so the browser never sends dblclick to a heading:
    // spot the second press on the same heading here. The corner fits every column and row; a column or
    // row heading (or its edge) fits it, and every other whole column or row selected with it.
    var lastHead = null;
    function headDouble(e) {
        var th = e.target.closest("th"); if (!th) { lastHead = null; return false; }
        var key = th.classList.contains("vk-grid-corner") ? "a" : th.hasAttribute("data-col") ? "c" + th.getAttribute("data-col") : th.hasAttribute("data-row") ? "r" + th.getAttribute("data-row") : null;
        if (!key) { lastHead = null; return false; }
        var now = Date.now(), again = lastHead && lastHead.key === key && now - lastHead.t < 450 && Math.abs(e.clientX - lastHead.x) < 6 && Math.abs(e.clientY - lastHead.y) < 6;
        lastHead = again ? null : { key: key, t: now, x: e.clientX, y: e.clientY };
        if (!again) return false;
        e.preventDefault();
        if (editing) WB.commitEdit(0, 0);
        if (key === "a") { if (WB.autoFitAll) WB.autoFitAll(); return true; }
        var isCol = key[0] === "c", idx = +key.slice(1), g = WB.range(), l = [], i;
        var many = isCol ? (g.c1 <= idx && idx <= g.c2 && g.r1 === 1 && g.r2 === sh().rows) : (g.r1 <= idx && idx <= g.r2 && g.c1 === 0 && g.c2 === sh().cols - 1);
        if (many) { for (i = isCol ? g.c1 : g.r1; i <= (isCol ? g.c2 : g.r2); i++) l.push(i); } else l.push(idx);
        if (isCol) { if (WB.autoFitCol) WB.autoFitCol(l); } else if (WB.autoFitRow) WB.autoFitRow(l);
        return true;
    }
    gridEl.addEventListener("dblclick", function (e) {
        var td = e.target.closest("td"); if (!td) return;
        var cell = sh().cells[td.getAttribute("data-addr")];
        if (cell && cell.format === "check") return;
        WB.startEdit(null, "edit");
    });

    // resizing columns and rows by dragging the edge of a heading
    function startResize(e, grip) {
        e.preventDefault(); e.stopPropagation();
        var th = grip.closest("th"), isCol = grip.classList.contains("wb-rsz-c");
        var idx = isCol ? +th.getAttribute("data-col") : +th.getAttribute("data-row"), start = isCol ? e.clientX : e.clientY;
        var size = isCol ? WB.colWidth(idx) : (sh().rowH[idx] || th.parentNode.offsetHeight), z = VK.zoom / 100;
        var col = isCol ? colEls[idx] : null, tr = isCol ? null : th.parentNode, now = size;
        var tip = document.getElementById("cellTip");
        function mv(ev) {
            now = Math.max(isCol ? 18 : 14, Math.round(size + ((isCol ? ev.clientX : ev.clientY) - start) / z));
            if (isCol) col.style.width = now + "px"; else tr.style.height = now + "px";
            tip.hidden = false; tip.textContent = (isCol ? "Width: " : "Height: ") + now + " px"; tip.style.left = (ev.clientX - document.getElementById("work").getBoundingClientRect().left + 12) + "px"; tip.style.top = (ev.clientY - document.getElementById("work").getBoundingClientRect().top + 12) + "px";
        }
        function up() {
            document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); tip.hidden = true;
            if (now === size || !WB.may(isCol ? "formatColumns" : "formatRows") || !WB.mark(sh().protected)) { WB.build(); return; }
            var g = WB.range(), many = isCol ? (g.c1 <= idx && idx <= g.c2 && g.r1 === 1 && g.r2 === sh().rows) : (g.r1 <= idx && idx <= g.r2 && g.c1 === 0 && g.c2 === sh().cols - 1);
            var list = []; if (many) { for (var i = isCol ? g.c1 : g.r1; i <= (isCol ? g.c2 : g.r2); i++) list.push(i); } else list.push(idx);
            list.forEach(function (i) { if (isCol) sh().colW[i] = now; else sh().rowH[i] = now; });
            WB.commit(true);
        }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }

    // ------------------------------------------------------------ the fill handle
    var fillBox = document.createElement("div"); fillBox.className = "wb-fillbox"; fillBox.hidden = true; wrap.appendChild(fillBox);
    handle.addEventListener("mousedown", function (e) {
        e.preventDefault(); e.stopPropagation();
        if (editing) WB.commitEdit(0, 0);
        drag = { fill: true, from: WB.range(), to: null };
        document.addEventListener("mousemove", fillMove);
    });
    function fillMove(e) {
        if (!drag || !drag.fill) { document.removeEventListener("mousemove", fillMove); return; }
        var el = document.elementFromPoint(e.clientX, e.clientY), td = el && el.closest && el.closest("td");
        if (!td) return;
        var p = E.parseAddr(td.getAttribute("data-addr")), g = drag.from, t;
        var down = p.r - g.r2, up = g.r1 - p.r, right = p.c - g.c2, left = g.c1 - p.c, best = Math.max(down, up, right, left);
        if (best <= 0) { fillBox.hidden = true; drag.to = null; return; }
        if (best === down) t = { c1: g.c1, c2: g.c2, r1: g.r1, r2: p.r, dir: "down" };
        else if (best === up) t = { c1: g.c1, c2: g.c2, r1: p.r, r2: g.r2, dir: "up" };
        else if (best === right) t = { c1: g.c1, c2: p.c, r1: g.r1, r2: g.r2, dir: "right" };
        else t = { c1: p.c, c2: g.c2, r1: g.r1, r2: g.r2, dir: "left" };
        drag.to = t; place(fillBox, t);
    }
    function endFill() {
        document.removeEventListener("mousemove", fillMove);
        fillBox.hidden = true;
        var t = drag.to, g = drag.from; if (!t || !WB.openFor(t)) return;
        if (!WB.mark()) return;
        WB.fillSeries(g, t, t.dir);
        WB.commit();
        WB.setRange(t);
    }
    /** Fills target t from source g in direction dir: numbers and dates count on, "Jan"/"Monday"/"Item 1" continue, the rest repeats (formulas move along). */
    WB.fillSeries = function (g, t, dir) {
        var vertical = dir === "down" || dir === "up";
        var lines = vertical ? range(g.c1, g.c2) : range(g.r1, g.r2);
        lines.forEach(function (line) {
            var src = (vertical ? range(g.r1, g.r2) : range(g.c1, g.c2)).map(function (i) { return vertical ? E.addr(line, i) : E.addr(i, line); });
            var cells = src.map(function (a) { return sh().cells[a] ? JSON.parse(JSON.stringify(sh().cells[a])) : null; });
            var pattern = seriesOf(cells);
            var targets = vertical ? (dir === "down" ? range(g.r2 + 1, t.r2) : range(t.r1, g.r1 - 1).reverse()) : (dir === "right" ? range(g.c2 + 1, t.c2) : range(t.c1, g.c1 - 1).reverse());
            targets.forEach(function (idx, k) {
                var a = vertical ? E.addr(line, idx) : E.addr(idx, line), si2 = k % cells.length, base = cells[dir === "down" || dir === "right" ? si2 : cells.length - 1 - si2];
                var srcIdx = dir === "down" || dir === "right" ? (vertical ? g.r1 : g.c1) + si2 : (vertical ? g.r2 : g.c2) - si2;
                if (!base) { put(a, null); return; }
                var c = JSON.parse(JSON.stringify(base));
                if (String(c.input)[0] === "=") c.input = E.shift(c.input, vertical ? 0 : idx - srcIdx, vertical ? idx - srcIdx : 0);
                else if (pattern) c.input = pattern(dir === "down" || dir === "right" ? k + 1 : -(k + 1));
                put(a, c);
            });
        });
    };
    function range(a, b) { var out = []; for (var i = a; i <= b; i++) out.push(i); return out; }
    function seriesOf(cells) {
        var inputs = cells.map(function (c) { return c ? String(c.input) : ""; });
        if (!inputs.length || inputs.some(function (s) { return s === "" || s[0] === "="; })) return null;
        var lits = inputs.map(function (s) { return E.literal(s); });
        if (lits.every(function (l) { return typeof l.v === "number"; })) {
            var n = lits.length, last = lits[n - 1].v, step = n > 1 ? (lits[n - 1].v - lits[0].v) / (n - 1) : (lits[0].kind === "date" ? 1 : (inputs.length === 1 ? 1 : 0));
            var kind = lits[0].kind;
            if (n === 1 && !kind) step = 1;
            return function (k) {
                var v = k > 0 ? last + step * k : lits[0].v + step * k;
                if (kind === "date") { var d = E.fromSerial(v); return d.y + "-" + pad(d.m) + "-" + pad(d.d); }
                if (kind === "percent") return Math.round(v * 1e8) / 1e6 + "%";
                return String(Math.round(v * 1e9) / 1e9);
            };
        }
        var lists = [MON, MONTH, WDAY, WDAY.map(function (d) { return d.slice(0, 3); })];
        for (var i = 0; i < lists.length; i++) {
            var L = lists[i].map(function (x) { return x.toLowerCase(); }), idx = L.indexOf(inputs[inputs.length - 1].toLowerCase());
            if (idx >= 0 && inputs.every(function (s) { return L.indexOf(s.toLowerCase()) >= 0; })) {
                var up = inputs[0] === inputs[0].toUpperCase(), first = L.indexOf(inputs[0].toLowerCase());
                return function (k) { var j = k > 0 ? idx + k : first + k; var w = lists[i][((j % L.length) + L.length) % L.length]; return up ? w.toUpperCase() : w; };
            }
        }
        var m = /^(.*?)(\d+)$/.exec(inputs[inputs.length - 1]), m0 = /^(.*?)(\d+)$/.exec(inputs[0]);
        if (m && m0 && m[1] === m0[1]) { var st = inputs.length > 1 ? (+m[2] - +m0[2]) / (inputs.length - 1) || 1 : 1; return function (k) { return m[1] + (k > 0 ? +m[2] + st * k : +m0[2] + st * k); }; }
        return null;
    }

    // ------------------------------------------------------------ keyboard
    function edge(c, r, dc, dr) {
        // Ctrl+arrow: to the end of the block of filled cells, or to the next filled cell, or to the edge of the sheet (as in Excel)
        var s = sh(), vert = !!dr, d = dr || dc, at = vert ? r : c, lo = vert ? 1 : 0, hi = vert ? MAXR : MAXC - 1;
        var filled = {}, list = [];
        Object.keys(s.cells).forEach(function (a) {
            var p = E.parseAddr(a); if (!p || (vert ? p.c !== c : p.r !== r)) return;
            if (WB.val(a) === "") return;
            var k = vert ? p.r : p.c; filled[k] = 1; list.push(k);
        });
        var nx = at + d; if (nx < lo || nx > hi) return { c: c, r: r };
        var to;
        if (filled[at] && filled[nx]) { to = nx; while (filled[to + d]) to += d; }
        else {
            list.sort(function (a, b) { return a - b; });
            to = d > 0 ? hi : lo;
            for (var i = 0; i < list.length; i++) { var k = d > 0 ? list[i] : list[list.length - 1 - i]; if (d > 0 ? k > at : k < at) { to = k; break; } }
        }
        return vert ? { c: c, r: to } : { c: to, r: r };
    }
    document.addEventListener("keydown", function (e) {
        var t = e.target;
        if (t === ed || t === bar || t === nameBox || (t.closest && (t.closest("dialog") || t.closest(".vk-appbar") || t.closest(".vk-rmenu-pop"))) || t.isContentEditable) return;
        if (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA") return;
        if (document.querySelector("dialog[open]")) return;
        if (WB.penOn && WB.penOn()) return;
        var k = e.key, ctrl = e.ctrlKey || e.metaKey, h = VK.handlers;
        if (WB.objectKey && WB.objectKey(e)) return;
        if (ctrl && !e.altKey) {
            var lk = k.toLowerCase();
            var map = { s: "fileSaveQuiet", z: "undo", y: "redo", b: "bold", i: "italic", u: "underline", "5": "strike", f: "find", h: "replace", g: "goTo", k: "link", d: "fillDown", r: "fillRight", t: "tableStyleDefault", p: "print", "`": "showFormulas" };
            if (lk === "a") { e.preventDefault(); WB.setRange({ c1: 0, r1: 1, c2: sh().cols - 1, r2: sh().rows }); return; }
            if (lk === ";" ) { e.preventDefault(); h.insertDate(e.shiftKey ? "time" : "date"); return; }
            if (lk === "l" && e.shiftKey) { e.preventDefault(); h.filter(); return; }
            if (k === "%" || (lk === "5" && e.shiftKey)) { e.preventDefault(); h.format("percent"); return; }
            if (k === "PageDown" || k === "PageUp") { e.preventDefault(); h.sheetNav(k === "PageDown" ? 1 : -1); return; }
            if (k === "Home") { e.preventDefault(); WB.select(0, 1, e.shiftKey); return; }
            if (k === "End") { e.preventDefault(); var u = WB.used(); WB.select(u.c2, u.r2, e.shiftKey); return; }
            if (/^Arrow/.test(k)) { e.preventDefault(); var d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k], p = edge(cur.c, cur.r, d[0], d[1]); WB.select(p.c, p.r, e.shiftKey); return; }
            if (k === "Enter") { e.preventDefault(); return; }
            if (map[lk] && h[map[lk]]) { e.preventDefault(); h[map[lk]](lk === "t" ? "green" : undefined); return; }
            return;
        }
        if (e.altKey && (k === "=" )) { e.preventDefault(); h.autoSum("SUM"); return; }
        if (e.altKey) return;
        var moves = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
        if (moves[k]) { e.preventDefault(); if (e.shiftKey) WB.select(cur.c + moves[k][0], cur.r + moves[k][1], true); else move(moves[k][0], moves[k][1]); return; }
        if (k === "Enter" || k === "Tab") {
            e.preventDefault();
            var dc = k === "Tab" ? (e.shiftKey ? -1 : 1) : 0, dr = k === "Enter" ? (e.shiftKey ? -1 : 1) : 0;
            move(dc, dr); return;
        }
        if (k === "Home") { e.preventDefault(); WB.select(0, cur.r, e.shiftKey); return; }
        if (k === "PageDown" || k === "PageUp") { e.preventDefault(); var rows = Math.max(5, Math.floor(scroll.clientHeight / ROWH) - 2); WB.select(cur.c, cur.r + (k === "PageDown" ? rows : -rows), e.shiftKey); return; }
        if (k === "F2") { e.preventDefault(); WB.startEdit(null, "edit"); return; }
        if (k === "F9") { e.preventDefault(); h.calcNow(); return; }
        if (k === "F7") { e.preventDefault(); h.spelling(); return; }
        if (k === "F11" && e.shiftKey) { e.preventDefault(); h.addSheet(); return; }
        if (k === "F3" && e.shiftKey) { e.preventDefault(); h.fnDialog(); return; }
        if (k === "Delete" || k === "Backspace") { e.preventDefault(); h.clear(); return; }
        if (k === "Escape") { copyBox.hidden = true; clip && (clip.live = false); return; }
        if (k === " " && (sh().cells[E.addr(cur.c, cur.r)] || {}).format === "check") { e.preventDefault(); var cc = sh().cells[E.addr(cur.c, cur.r)]; if (WB.mark()) { cc.input = WB.val(E.addr(cur.c, cur.r)) === true ? "FALSE" : "TRUE"; WB.commit(); } return; }
        if (k.length === 1) { e.preventDefault(); WB.startEdit(k, "enter"); }
    });

    nameBox.addEventListener("keydown", function (e) {
        if (e.key === "Escape") { nameBox.value = WB.curAddr(); gridEl.focus(); return; }
        if (e.key !== "Enter") return;
        e.preventDefault();
        var t = nameBox.value.trim(), def = E.host.name(t), g;
        if (def) { var m = /^(?:(?:'([^']+)'|([^!]+))!)?(.+)$/.exec(def), sIdx = m[1] || m[2] ? E.host.sheetIndex(m[1] || m[2]) : WB.si; if (sIdx >= 0 && sIdx !== WB.si) { WB.goSheet(sIdx); if (WB.si !== sIdx) return; } g = E.parseRange(m[3]); }
        else g = E.parseRange(t.toUpperCase());
        if (g) { WB.setRange(g); nameBox.blur(); return; }
        if (/^[A-Za-z_][A-Za-z0-9_.]*$/.test(t) && !E.parseAddr(t)) {
            if (!WB.mark()) return;
            book.names[t] = "'" + sh().name.replace(/'/g, "''") + "'!" + E.rangeStr(WB.range()).replace(/([A-Z]+)(\d+)/g, "$$$1$$$2");
            changed(); VK.toast("Named the selection " + t + ". You can use " + t + " in formulas.", "success"); nameBox.blur(); return;
        }
        VK.toast("Type a cell like C5, a range like A1:D9, or a name.", "info");
    });

    // ------------------------------------------------------------ copy, cut and paste
    var clip = null;
    WB.clip = function () { return clip; };
    function tsv(g) {
        var rows = [];
        for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var a = E.addr(c, r); row.push(WB.show(WB.val(a), sh().cells[a]).replace(/[\t\n]/g, " ")); } rows.push(row.join("\t")); }
        return rows.join("\n");
    }
    WB.copy = function (cut) {
        var g = WB.range(), cells = [];
        for (var r = g.r1; r <= g.r2; r++) { var row = []; for (var c = g.c1; c <= g.c2; c++) { var x = sh().cells[E.addr(c, r)]; row.push(x ? JSON.parse(JSON.stringify(x)) : null); } cells.push(row); }
        clip = { g: g, si: WB.si, cells: cells, cut: !!cut, tsv: tsv(g), live: true };
        place(copyBox, g); copyBox.hidden = false;
        return clip.tsv;
    };
    /** Pastes the copied cells at the selection. how: all | values | formats | formulas | transpose */
    WB.pasteClip = function (how) {
        if (!clip) return false;
        if (sh().protected) {
            var tg = WB.range(), one = clip.cells.length === 1 && clip.cells[0].length === 1, th = how === "transpose" ? clip.cells[0].length : clip.cells.length, tw = how === "transpose" ? clip.cells.length : clip.cells[0].length;
            if (!WB.openFor(one ? tg : { c1: tg.c1, r1: tg.r1, c2: Math.min(MAXC - 1, tg.c1 + tw - 1), r2: Math.min(MAXR, tg.r1 + th - 1) })) return true;
        }
        var home = book.sheets[clip.si];
        if (clip.cut && home && home.protected) for (var rk = clip.g.r1; rk <= clip.g.r2; rk++) for (var ck = clip.g.c1; ck <= clip.g.c2; ck++) if (WB.isLocked(E.addr(ck, rk), home)) { lockedToast(); return true; }
        if (!WB.mark()) return true;
        var g = WB.range(), rows = clip.cells, h = rows.length, w = rows[0].length;
        if (how === "transpose") { var t = []; for (var c = 0; c < w; c++) { t.push([]); for (var r = 0; r < h; r++) t[c].push(rows[r][c]); } rows = t; h = rows.length; w = rows[0].length; }
        // a single copied cell fills the whole selection; otherwise paste once at the top-left
        var reps = (h === 1 && w === 1) ? { r: g.r2 - g.r1 + 1, c: g.c2 - g.c1 + 1 } : { r: h, c: w };
        var src = clip.si === WB.si ? null : book.sheets[clip.si];
        if (clip.cut) for (var r0 = clip.g.r1; r0 <= clip.g.r2; r0++) for (var c0 = clip.g.c1; c0 <= clip.g.c2; c0++) { var ka = E.addr(c0, r0), kc = home.cells[ka]; if (home.protected && kc && kc.unlocked) home.cells[ka] = { input: "", unlocked: true }; else delete home.cells[ka]; }
        for (var r1 = 0; r1 < reps.r; r1++) for (var c1 = 0; c1 < reps.c; c1++) {
            var from = rows[r1 % h][c1 % w], a = E.addr(g.c1 + c1, g.r1 + r1);
            if (g.c1 + c1 >= MAXC || g.r1 + r1 > MAXR) continue;
            var dest = sh().cells[a], fromIdx = how === "transpose" ? { r: clip.g.r1 + (c1 % w), c: clip.g.c1 + (r1 % h) } : { r: clip.g.r1 + (r1 % h), c: clip.g.c1 + (c1 % w) };
            var dc = g.c1 + c1 - fromIdx.c, dr = g.r1 + r1 - fromIdx.r;
            if (!from) { if (how === "all" || how === "transpose") put(a, null); else if (how === "formats" && dest) { var keep = dest.input; put(a, { input: keep }); WB.tidy(a); } continue; }
            var input = String(from.input || "");
            if (input[0] === "=" && !clip.cut) input = E.shift(input, dc, dr);
            if (how === "values") {
                var v = input[0] === "=" ? (src ? E.value(clip.si, E.addr(fromIdx.c, fromIdx.r)) : E.value(clip.si, E.addr(fromIdx.c, fromIdx.r))) : null;
                var x = dest || (sh().cells[a] = blank(a));
                x.input = v === null ? input : (E.isErr(v) ? v.e : typeof v === "boolean" ? (v ? "TRUE" : "FALSE") : String(v));
            } else if (how === "formats") { var y = JSON.parse(JSON.stringify(from)); y.input = dest ? dest.input : ""; put(a, y); WB.tidy(a); }
            else if (how === "formulas") { var z = dest || (sh().cells[a] = blank(a)); z.input = input; }
            else { var n = JSON.parse(JSON.stringify(from)); n.input = input; put(a, n); }
        }
        if (clip.cut) { clip.cut = false; clip.live = false; copyBox.hidden = true; }
        WB.commit();
        WB.grow(Math.min(MAXC - 1, g.c1 + reps.c - 1), Math.min(MAXR, g.r1 + reps.r - 1));
        WB.setRange({ c1: g.c1, r1: g.r1, c2: Math.min(MAXC - 1, g.c1 + reps.c - 1), r2: Math.min(MAXR, g.r1 + reps.r - 1) });
        return true;
    };
    /** Pastes plain text from another app: tab-separated rows (what Excel, Sheets and web tables copy). */
    WB.pasteText = function (text) {
        text = String(text || "").replace(/\r\n?/g, "\n").replace(/\n$/, "");
        if (!text) return;
        var rows = text.split("\n").map(function (l) { return l.split("\t"); }), g = WB.range();
        if (sh().protected && !WB.openFor({ c1: g.c1, r1: g.r1, c2: Math.min(MAXC - 1, Math.max(g.c1 + Math.max.apply(null, rows.map(function (r) { return r.length; })) - 1, rows.length === 1 && rows[0].length === 1 ? g.c2 : 0)), r2: Math.min(MAXR, Math.max(g.r1 + rows.length - 1, rows.length === 1 && rows[0].length === 1 ? g.r2 : 0)) })) return;
        if (!WB.markCells()) return;
        if (rows.length === 1 && rows[0].length === 1 && (g.c1 !== g.c2 || g.r1 !== g.r2)) { WB.eachSel(function (a) { setInput(a, rows[0][0]); }, g); WB.commitTyped(); return; }
        rows.forEach(function (row, i) { row.forEach(function (v, j) { if (g.c1 + j < MAXC && g.r1 + i <= MAXR) setInput(E.addr(g.c1 + j, g.r1 + i), v.trim()); }); });
        WB.commitTyped();
        var pc2 = Math.min(MAXC - 1, g.c1 + Math.max.apply(null, rows.map(function (r) { return r.length; })) - 1), pr2 = Math.min(MAXR, g.r1 + rows.length - 1);
        WB.grow(pc2, pr2);
        WB.setRange({ c1: g.c1, r1: g.r1, c2: pc2, r2: pr2 });
    };
    function gridActive(e) { var t = e.target; return !editing && !(t.closest && (t.closest("dialog") || t.closest("input,textarea,select,[contenteditable=true]"))) && !document.querySelector("dialog[open]"); }
    document.addEventListener("copy", function (e) { if (!gridActive(e) || (WB.objectCopy && WB.objectCopy(e))) return; e.preventDefault(); e.clipboardData.setData("text/plain", WB.copy(false)); });
    document.addEventListener("cut", function (e) { if (!gridActive(e)) return; e.preventDefault(); e.clipboardData.setData("text/plain", WB.copy(true)); });
    document.addEventListener("paste", function (e) {
        if (!gridActive(e)) return;
        e.preventDefault();
        var text = e.clipboardData.getData("text/plain");
        if (clip && clip.live !== false && clip.tsv === text.replace(/\r\n?/g, "\n").replace(/\n$/, "")) WB.pasteClip(WB._pasteMode || "all");
        else if (clip && !text) WB.pasteClip("all");
        else WB.pasteText(text);
        WB._pasteMode = null;
    });

    // ------------------------------------------------------------ sheets
    var tabsEl = document.getElementById("sheetTabs"), tabMenu = document.getElementById("tabMenu");
    function drawTabs() {
        tabsEl.innerHTML = book.sheets.map(function (s, i) {
            return "<button type='button' data-sheet='" + i + "' class='" + (i === WB.si ? "on" : "") + "'" + (s.tabColor ? " style='--tab:" + s.tabColor + "'" : "") + ">" +
                (s.protected ? "<i class='fa fa-lock'></i> " : "") + esc(s.name) + "</button>";
        }).join("");
        var on = tabsEl.querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest", inline: "nearest" });
        document.getElementById("statLock").hidden = !sh().protected;
    }
    WB.drawTabs = drawTabs;
    WB.goSheet = function (i) {
        if (editing) WB.commitEdit(0, 0);
        WB.si = Math.max(0, Math.min(book.sheets.length - 1, i));
        cur = { c: 0, r: 1 }; anchor = { c: 0, r: 1 }; copyBox.hidden = true;
        scroll.scrollTop = 0; scroll.scrollLeft = 0;
        WB.build();
    };
    tabsEl.addEventListener("click", function (e) { var b = e.target.closest("[data-sheet]"); if (!b) return; var i = +b.getAttribute("data-sheet"); if (i !== WB.si) WB.goSheet(i); });
    tabsEl.addEventListener("dblclick", function (e) { if (e.target.closest("[data-sheet]")) VK.handlers.renameSheet(); });
    tabsEl.addEventListener("contextmenu", function (e) {
        var b = e.target.closest("[data-sheet]"); if (!b) return;
        e.preventDefault();
        var i = +b.getAttribute("data-sheet"); if (i !== WB.si) WB.goSheet(i);
        tabMenu.hidden = false;
        tabMenu.style.left = Math.min(e.clientX, innerWidth - tabMenu.offsetWidth - 8) + "px";
        tabMenu.style.top = Math.max(8, e.clientY - tabMenu.offsetHeight - 6) + "px";
    });
    document.addEventListener("mousedown", function (e) { if (!tabMenu.hidden && !e.target.closest("#tabMenu")) tabMenu.hidden = true; });
    tabMenu.addEventListener("click", function (e) { if (e.target.closest("[data-cmd]")) tabMenu.hidden = true; });
    WB.uniqueName = function (base) { var n = base, i = 2; while (E.host.sheetIndex(n) >= 0) n = base + " " + i++; return n; };

    /** The used part of the sheet: up to the last filled row and column. */
    WB.used = function (s) {
        s = s || sh(); var c2 = 0, r2 = 1, any = false;
        Object.keys(s.cells).forEach(function (a) { var c = s.cells[a]; if (!c || c.input === "") return; var p = E.parseAddr(a); if (!p) return; any = true; if (p.c > c2) c2 = p.c; if (p.r > r2) r2 = p.r; });
        return { c1: 0, r1: 1, c2: c2, r2: r2, any: any };
    };

    // ------------------------------------------------------------ ribbon state
    function setOn(cmd, arg, on) {
        document.querySelectorAll('.vk-rb-toggle[data-cmd="' + cmd + '"]' + (arg != null ? '[data-arg="' + arg + '"]' : "")).forEach(function (b) { b.classList.toggle("on", !!on); });
    }
    WB.setOn = setOn;
    WB.toggles = function () {
        var cell = sh().cells[E.addr(cur.c, cur.r)] || {};
        setOn("bold", null, cell.bold); setOn("italic", null, cell.italic); setOn("underline", null, cell.underline); setOn("strike", null, cell.strike); setOn("wrap", null, cell.wrap);
        ["left", "center", "right"].forEach(function (x) { setOn("align", x, cell.align === x); });
        ["top", "middle", "bottom"].forEach(function (x) { setOn("valign", x, (cell.valign || "") === x); });
        var f = document.querySelector('select[data-cmd="format"]'); if (f) f.value = ["general", "number", "currency", "accounting", "date", "longdate", "time", "percent", "fraction", "scientific", "text"].indexOf(WB.kindOf(cell) || "general") >= 0 ? (WB.kindOf(cell) || "general") : "general";
        var fn = document.querySelector('select[data-cmd="font"]'); if (fn) fn.value = cell.font || "Inter";
        var fs = document.querySelector('select[data-cmd="fontSize"]'); if (fs) { var sz = String(cell.size || 11); if (![].some.call(fs.options, function (o) { return o.value === sz; })) { var o = document.createElement("option"); o.value = o.textContent = sz; fs.appendChild(o); } fs.value = sz; }
        var s = sh();
        setOn("gridlines", null, s.gridlines); setOn("headings", null, s.headings); setOn("protect", null, s.protected);
        setOn("filter", null, !!s.filter); setOn("showFormulas", null, WB.showFormulas);
        setOn("repeatHeader", null, s.page.repeatHeader); setOn("printGrid", null, s.page.printGridlines); setOn("printHead", null, s.page.printHeadings);
        ["none", "width", "page"].forEach(function (x) { setOn("pageFit", x, s.page.fit === x); });
        if (WB.moreToggles) WB.moreToggles();
    };

    // zoom: the whole sheet scales
    VK.onZoom = function (z) {
        wrap.style.zoom = z;
        ensureWindow(true);
        var zs = document.querySelector('select[data-cmd="zoomTo"]'); if (zs) zs.value = String(Math.round(z * 100));
        WB.select(cur.c, cur.r, true, true);
    };

    WB.init = function () { WB.build(); WB.select(0, 1); };
})();

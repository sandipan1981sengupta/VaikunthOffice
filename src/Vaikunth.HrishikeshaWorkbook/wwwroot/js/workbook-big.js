/* Hrishikesha Workbook · opening Excel files, and the large-file mode.
   "Open Excel file" sends an .xlsx / .csv file to the server, which reads it a row at a time. Small files become ordinary workbooks.
   Big ones keep their cells on the server in tiles of 200 rows × 50 columns; this file fetches only the tiles on screen (and the
   ones the formulas on screen read), sends edits back tile by tile, drops tiles that are far away, and asks the server to do work
   that covers the whole sheet: totals of a big selection, sorting, find and replace, clearing, inserting and deleting rows. */
(function () {
    "use strict";
    var WB = window.WB, E = window.WBE; if (!WB || !E) return;
    var on = VK.on;
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function post(url, body) {
        return fetch(url, { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify(body), credentials: "same-origin" })
            .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    }

    // ------------------------------------------------------------ Open Excel file (any size up to the server's limit)
    on("openExcel", function () {
        var inp = document.createElement("input"); inp.type = "file"; inp.accept = ".xlsx,.xlsm,.csv,.txt,.tsv";
        inp.addEventListener("change", function () { if (inp.files && inp.files[0]) upload(inp.files[0]); });
        inp.click();
    });
    function upload(file) {
        var fd = document.getElementById("wbFileDialog"); if (fd && fd.open) fd.close();
        var mb = file.size / 1048576;
        WB.busy("Uploading " + file.name + " (" + (mb >= 1 ? mb.toFixed(mb >= 100 ? 0 : 1) + " MB" : Math.max(1, Math.round(file.size / 1024)) + " KB") + ")", 0);
        var xhr = new XMLHttpRequest();
        xhr.open("POST", "/workbook/editor/import?name=" + encodeURIComponent(file.name));
        xhr.setRequestHeader("RequestVerificationToken", token());
        xhr.setRequestHeader("Content-Type", "application/octet-stream");
        xhr.upload.onprogress = function (e) { if (e.lengthComputable) WB.busy(null, e.loaded / e.total * 0.5); };
        xhr.onerror = function () { WB.busy(false); VK.toast("The upload stopped. Check the connection and try again.", "error"); };
        xhr.onload = function () {
            var res = null; try { res = JSON.parse(xhr.responseText); } catch (x) { }
            if (!res || !res.ok) { WB.busy(false); VK.toast((res && res.error) || "The file couldn't be sent (" + xhr.status + ").", "error"); return; }
            WB.busy("Reading the workbook", 0.5);
            poll(res.job);
        };
        xhr.send(file);
    }
    function poll(job) {
        fetch("/workbook/editor/importstatus?job=" + encodeURIComponent(job), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (s) {
            if (!s.ok || s.state === "failed") { WB.busy(false); VK.toast((s && s.error) || "The file couldn't be opened.", "error"); return; }
            if (s.state === "done") {
                WB.busy(s.big ? "Opening in large-file mode" : "Opening", 1);
                VK.toast((s.cells || 0).toLocaleString("en-IN") + " cells read." + (s.big ? " This workbook opens in large-file mode: only what you see is brought in." : ""), "success");
                setTimeout(function () { window.open(s.url, "_blank") || (location.href = s.url); WB.busy(false); }, 400);
                return;
            }
            WB.busy(s.state === "saving" ? "Saving the workbook" : "Reading the workbook", 0.5 + (s.progress || 0) / 200);
            setTimeout(function () { poll(job); }, 700);
        }).catch(function () { setTimeout(function () { poll(job); }, 2000); });
    }

    // ------------------------------------------------------------ large-file mode
    var raw = WB.rawData || {};
    if (!raw.big) return;
    var BIG = WB.big = { doc: raw.big.doc || VK.docId, TR: raw.big.tileRows || 200, TC: raw.big.tileCols || 50 };
    var TR = BIG.TR, TC = BIG.TC, MAX_TILES = 260, REF_TILES = 300, SEL_TILES = 130, PAR = 6;
    WB.CAP = 1e12;                           // the cap on filled cells is for ordinary workbooks; tiles have their own limits
    WB.snapshot = function () { };            // versions inside the file would copy the loaded cells: not for large workbooks
    document.body.classList.add("wb-bigmode");

    function newId() { return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    function sheets() { return WB.book.sheets; }
    function ensureIds() { sheets().forEach(function (s) { if (!s.bigId) s.bigId = newId(); }); }
    ensureIds();
    // per sheet id: tiles { "R_C": { loaded, ref, used, base: { addr: cell JSON as the server has it } } }
    var state = {};
    function st(s) { return state[s.bigId] || (state[s.bigId] = { tiles: {} }); }
    function tkey(R, C) { return R + "_" + C; }
    function tileOf(c, r) { return { R: Math.floor((r - 1) / TR), C: Math.floor(c / TC) }; }
    function inTile(p, R, C) { return p.r > R * TR && p.r <= (R + 1) * TR && p.c >= C * TC && p.c < (C + 1) * TC; }
    function countLoaded() { var n = 0; for (var k in state) for (var t in state[k].tiles) if (state[k].tiles[t].loaded) n++; return n; }

    // the file keeps sheet settings only; cells live in tiles
    var hook0 = WB.contentHook;
    WB.contentHook = function (o) {
        ensureIds();
        var copy = {};
        Object.keys(o).forEach(function (k) { copy[k] = o[k]; });
        copy.sheets = o.sheets.map(function (s) { var x = {}; Object.keys(s).forEach(function (k) { x[k] = k === "cells" ? {} : s[k]; }); return x; });
        copy.versions = [];
        copy.big = { v: 1, tileRows: TR, tileCols: TC, doc: BIG.doc };
        return hook0 ? hook0(copy) : JSON.stringify(copy);
    };

    // ------------------------------------------------------------ fetching tiles
    var queue = [], running = 0, waiting = {}, repaintSoon = 0;
    function need(s, R, C, why) {
        if (R < 0 || C < 0 || (R * TR) >= s.rows || (C * TC) >= s.cols) return false;
        var S = st(s), k = tkey(R, C), t = S.tiles[k];
        if (t && t.loaded) { t.used = Date.now(); return false; }
        var wk = s.bigId + "|" + k;
        if (waiting[wk]) return 2;
        waiting[wk] = 1;
        queue.push({ s: s, R: R, C: C, ref: why === "ref" });
        pump();
        return 1;
    }
    function pump() {
        while (running < PAR && queue.length) {
            var job = queue.shift(); running++;
            fetchTile(job).then(done, function () { done(); VK.toast("Some cells couldn't be fetched from the server. Scroll again to retry.", "error"); });
        }
        BIG.busy = running + queue.length > 0;
        document.body.classList.toggle("wb-bigloading", BIG.busy);
    }
    function done() { running--; pump(); if (!repaintSoon) repaintSoon = requestAnimationFrame(afterLoad); }
    function fetchTile(job) {
        var s = job.s, url = "/workbook/editor/tile?id=" + encodeURIComponent(BIG.doc) + "&s=" + encodeURIComponent(s.bigId) + "&r=" + job.R + "&c=" + job.C;
        return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (cells) {
            var S = st(s), k = tkey(job.R, job.C), t = S.tiles[k] || (S.tiles[k] = { base: {} });
            delete waiting[s.bigId + "|" + k];
            t.loaded = true; t.used = Date.now(); t.ref = job.ref && !t.win;
            for (var a in cells) {
                var j = JSON.stringify(cells[a]);
                if (!(a in s.cells)) s.cells[a] = cells[a];   // a cell typed here before the tile arrived wins
                t.base[a] = j;
            }
        });
    }
    function afterLoad() {
        repaintSoon = 0;
        if (running + queue.length > 0 && running < PAR) { /* more on the way: paint what we have */ }
        E.clear(); WB.paint(); if (WB.status) WB.status();
        evict();
    }
    BIG.need = need;

    // bring the cells of drop-down lists early, so the first click on one shows its choices
    setTimeout(function () {
        sheets().forEach(function (s, si) { if (si === WB.si) s.validations.slice(0, 40).forEach(function (v) { if (v.kind === "list" && String(v.value)[0] === "=" && WB.choices) WB.choices(v, String(v.range).split(":")[0]); }); });
    }, 1200);

    /** Every tile that a window of the current sheet needs (with one tile row of margin, and the frozen rows and columns). */
    function wantWindow() {
        var s = WB.sh(), w = WB.drawnWindow(); if (!w || !s.bigId) return;
        var r0 = Math.max(1, w.r0 - 40), r1 = Math.min(s.rows, w.r1 + 60), c0 = Math.max(0, w.c0 - 4), c1 = Math.min(s.cols - 1, w.c1 + 4);
        var a = tileOf(c0, r0), b = tileOf(c1, r1), S = st(s), now = Date.now();
        for (var k in S.tiles) S.tiles[k].win = false;
        var list = [];
        for (var R = a.R; R <= b.R; R++) for (var C = a.C; C <= b.C; C++) list.push([R, C]);
        if (s.freezeRows) for (var C2 = a.C; C2 <= b.C; C2++) list.push([0, C2]);
        if (s.freezeCols) for (var R2 = a.R; R2 <= b.R; R2++) list.push([R2, 0]);
        list.forEach(function (x) { var t = S.tiles[tkey(x[0], x[1])]; if (t) { t.win = true; t.used = now; } need(s, x[0], x[1], "win"); });
    }
    var win0 = WB.onWindow;
    WB.onWindow = function () { if (win0) win0(); wantWindow(); };

    // formulas that read a cell whose tile hasn't come yet: fetch it, and show the file's answer meanwhile
    var refAsked = 0, cell0 = E.host.cell;
    E.host.cell = function (si, a) {
        var c = cell0(si, a); if (c) return c;
        var s = sheets()[si]; if (!s || !s.bigId) return c;
        var p = E.parseAddr(a); if (!p || p.r > s.rows || p.c >= s.cols) return c;
        var tt = tileOf(p.c, p.r), t = st(s).tiles[tkey(tt.R, tt.C)];
        if (t && t.loaded) return c;
        var wk = s.bigId + "|" + tkey(tt.R, tt.C);
        if (waiting[wk]) { E.bigMiss++; return c; }          // already on its way
        if (refAsked >= REF_TILES) { E.bigTooBig++; return c; }
        if (need(s, tt.R, tt.C, "ref") === 1) { refAsked++; E.bigMiss++; }
        return c;
    };
    setInterval(function () { refAsked = Math.max(0, refAsked - 40); }, 4000);

    /** Drops tiles far from view when too many are in the browser (after sending any changes in them). */
    function evict() {
        var n = countLoaded(); if (n <= MAX_TILES) return;
        flush(true);
        var all = [];
        sheets().forEach(function (s) { var S = st(s); for (var k in S.tiles) { var t = S.tiles[k]; if (t.loaded && !t.win && !t.sending) all.push({ s: s, k: k, t: t }); } });
        all.sort(function (x, y) { return (x.t.ref - y.t.ref) || (x.t.used - y.t.used); });
        var drop = all.slice(0, n - Math.round(MAX_TILES * 0.8));
        drop.forEach(function (d) {
            var rc = d.k.split("_"), R = +rc[0], C = +rc[1];
            Object.keys(d.s.cells).forEach(function (a) { var p = E.parseAddr(a); if (p && inTile(p, R, C)) delete d.s.cells[a]; });
            delete st(d.s).tiles[d.k];
        });
        if (drop.length) E.clear();
    }

    // ------------------------------------------------------------ sending edits
    // After a change, the tiles under the selection and on screen are compared with what the server has; undo compares every tile.
    var dirty = {}, flushTimer = 0, sending = 0;
    function markTiles(s, g) {
        if (!s || !s.bigId) return;
        var a = tileOf(g.c1, g.r1), b = tileOf(g.c2, g.r2), set = dirty[s.bigId] || (dirty[s.bigId] = {});
        if ((b.R - a.R + 1) * (b.C - a.C + 1) > 4000) { set.all = true; return; }
        for (var R = a.R; R <= b.R; R++) for (var C = a.C; C <= b.C; C++) set[tkey(R, C)] = 1;
    }
    function markAll() { sheets().forEach(function (s) { if (s.bigId) (dirty[s.bigId] || (dirty[s.bigId] = {})).all = true; }); }
    var change0 = WB.onChange;
    WB.onChange = function () {
        if (change0) change0();
        var s = WB.sh(), w = WB.drawnWindow();
        markTiles(s, WB.range());
        if (w) markTiles(s, { c1: w.c0, r1: Math.max(1, w.r0), c2: w.c1, r2: w.r1 });
        clearTimeout(flushTimer); flushTimer = setTimeout(function () { flush(false); }, 600);
    };
    ["undo", "redo"].forEach(function (k) { var f = WB[k]; WB[k] = function () { f.apply(WB, arguments); markAll(); clearTimeout(flushTimer); flushTimer = setTimeout(function () { flush(false); }, 300); }; });

    /** Works out what changed in the marked tiles and sends it. sync = also wait-free (used before dropping tiles). */
    function flush() {
        clearTimeout(flushTimer); flushTimer = 0;
        var jobs = [];
        sheets().forEach(function (s) {
            var set = dirty[s.bigId]; if (!set) return;
            var S = st(s), buckets = {}, changes = {}, n = 0;
            Object.keys(s.cells).forEach(function (a) {
                var p = E.parseAddr(a); if (!p) return;
                var k = tkey(Math.floor((p.r - 1) / TR), Math.floor(p.c / TC));
                if (!set.all && !set[k]) return;
                (buckets[k] || (buckets[k] = [])).push(a);
            });
            var keys = set.all ? Object.keys(buckets).concat(Object.keys(S.tiles)) : Object.keys(set);
            var seen = {};
            keys.forEach(function (k) {
                if (seen[k]) return; seen[k] = 1;
                var t = S.tiles[k] || (S.tiles[k] = { base: {}, loaded: false });
                (buckets[k] || []).forEach(function (a) {
                    var c = s.cells[a], j = JSON.stringify(c);
                    if (WB.isEmptyCell(c)) { if (a in t.base) { changes[a] = null; delete t.base[a]; n++; } return; }
                    if (t.base[a] !== j) { changes[a] = c; t.base[a] = j; n++; }
                });
                if (t.loaded) Object.keys(t.base).forEach(function (a) { if (!(a in s.cells)) { changes[a] = null; delete t.base[a]; n++; } });
            });
            delete dirty[s.bigId];
            if (n) jobs.push({ s: s, cells: changes, n: n });
        });
        jobs.forEach(function (j) {
            var keys = Object.keys(j.cells), size = 20000;
            for (var i = 0; i < keys.length; i += size) {
                var part = {}; keys.slice(i, i + size).forEach(function (a) { part[a] = j.cells[a]; });
                sending++; document.body.classList.add("wb-bigsending");
                post("/workbook/editor/big", { id: BIG.doc, op: "edit", s: j.s.bigId, cells: part })
                    .then(function (r) { if (!r.ok) VK.toast(r.error || "A change couldn't be saved.", "error"); })
                    .catch(function () { VK.toast("Changes couldn't reach the server. They'll be sent again with your next change.", "error"); markAll(); })
                    .then(function () { sending--; if (!sending) document.body.classList.remove("wb-bigsending"); });
            }
        });
    }
    BIG.flush = flush;
    window.addEventListener("pagehide", function () { flush(); });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });

    /** After the server changed a whole sheet: forget every loaded tile of it and fetch again. */
    function reloadSheets(list) {
        (list || sheets()).forEach(function (s) { s.cells = {}; delete state[s.bigId]; });
        Object.keys(waiting).forEach(function (k) { delete waiting[k]; });
        (list || sheets()).forEach(function (s) { delete dirty[s.bigId]; });
        queue.length = 0;
        E.clear(); WB.build(); wantWindow();
    }
    function sheetRefs() { return sheets().map(function (s) { return { id: s.bigId, name: s.name }; }); }
    function server(op, extra, label) {
        flush();
        var body = { id: BIG.doc, op: op, s: WB.sh().bigId, sheets: sheetRefs() };
        Object.keys(extra || {}).forEach(function (k) { body[k] = extra[k]; });
        if (label) WB.busy(label, 0.3);
        // wait for edits still on their way, so the server works on the latest cells
        return new Promise(function (ok) { (function wait() { if (sending) setTimeout(wait, 80); else ok(); })(); })
            .then(function () { return post("/workbook/editor/big", body); })
            .then(function (r) { if (label) WB.busy(false); if (!r.ok) throw new Error(r.error || "The server couldn't do that."); return r; })
            .catch(function (e) { if (label) WB.busy(false); VK.toast(e.message || "The server couldn't do that.", "error"); throw e; });
    }
    BIG.server = server;

    /** Tiles of the selection that aren't in the browser yet. */
    function missingIn(g, s) {
        s = s || WB.sh(); var out = [];
        var r2 = Math.min(g.r2, s.rows), c2 = Math.min(g.c2, s.cols - 1);
        if (r2 < g.r1 || c2 < g.c1) return out;
        var a = tileOf(g.c1, g.r1), b = tileOf(c2, r2), S = st(s);
        if ((b.R - a.R + 1) * (b.C - a.C + 1) > 5000) return { length: 1e9 };
        for (var R = a.R; R <= b.R; R++) for (var C = a.C; C <= b.C; C++) { var t = S.tiles[tkey(R, C)]; if (!t || !t.loaded) out.push([R, C]); }
        return out;
    }
    /** Brings the selection's tiles in, then runs fn. Too big: says so. */
    function withSel(fn, label) {
        var s = WB.sh(), miss = BIG.locked ? [] : missingIn(WB.range(), s);
        if (!miss.length) { fn(); return; }
        if (miss.length > SEL_TILES) { VK.toast("That selection is too big for this command in a large workbook. Select up to about " + (SEL_TILES * TR * TC / 1e6).toFixed(1) + " million cells, or use Sort, Clear, Find and the totals in the status bar, which work on the whole sheet.", "info"); return; }
        WB.busy(label || "Bringing in the cells", 0);
        var total = miss.length;
        miss.forEach(function (x) { need(s, x[0], x[1], "win"); });
        (function wait() {
            var left = missingIn(WB.range(), s).length;
            WB.busy(null, 1 - left / total);
            if (left) { setTimeout(wait, 60); return; }
            WB.busy(false); E.clear(); fn();
        })();
    }
    BIG.withSel = withSel;

    // commands that work on the selection: make sure its cells are here first
    var SKIP = ("undo redo fileMenu fileSave fileSaveQuiet fileExport zoomTo zoomSel darkMode focusMode viewMode gridlines headings formulaBar freeze shortcuts about addSheet sheetNav " +
        "renameSheet moveSheet tabColor hideSheet unhideSheet unhideAllSheets print copyLink emailLink commentsPane find replace findGo replaceOne replaceAll goTo wbNewGallery wbNewCreate " +
        "wbNewUseHere calcNow calcFull calcMode showFormulas deleteSheet duplicateSheet insertRows insertCols deleteRows deleteCols clear clearAll clearFormat sortAsc sortDesc openExcel " +
        "importCsv makeCopy rename deleteFile exportCsv exportHtml share rowHeight colWidth hideRows hideCols unhideAll protect protectPw stats").split(" ");
    Object.keys(VK.handlers).forEach(function (k) {
        if (SKIP.indexOf(k) >= 0) return;
        var f = VK.handlers[k];
        VK.handlers[k] = function () { var args = arguments, self = this; withSel(function () { f.apply(self, args); }); };
    });

    // ------------------------------------------------------------ whole-sheet work on the server
    function wrap(cmd, fn) { var f0 = VK.handlers[cmd]; if (f0) VK.handlers[cmd] = function (arg) { fn(f0, arg); }; }
    /** After work on the server: one undo step that brings back the settings (snapshot) and the server's tiles (step id). */
    function canUndo(before, r) { if (r && r.step) WB.pushStep({ big: r.step, redo: false, snap: before }); else WB.clearUndo(); }
    WB.bigStep = function (id, redo) {
        // the cells in the browser are from before the step: drop them all, so nothing old is sent back, then ask the server
        sheets().forEach(function (s) { s.cells = {}; delete state[s.bigId]; delete dirty[s.bigId]; });
        server(redo ? "redo" : "undo", { text: id }, redo ? "Doing it again" : "Taking it back")
            .then(function () { reloadSheets(); VK.changed(WB.content); }, function () { reloadSheets(); });
    };
    function rect() { var g = WB.range(), s = WB.sh(); return { c1: g.c1, r1: g.r1, c2: Math.min(g.c2, s.cols - 1), r2: Math.min(g.r2, s.rows) }; }

    // inserting and deleting rows and columns moves every cell below or right of them: the server does it, for all tiles
    [["insertRows", true, 1], ["deleteRows", true, -1], ["insertCols", false, 1], ["deleteCols", false, -1]].forEach(function (x) {
        wrap(x[0], function (f0) {
            var g = WB.range(), rows = x[1], n = rows ? g.r2 - g.r1 + 1 : g.c2 - g.c1 + 1, at = rows ? g.r1 : g.c1, before = WB.snapNow();
            server("shift", { rows: rows, at: at, delta: x[2] * n }, (x[2] > 0 ? "Inserting " : "Deleting ") + n.toLocaleString("en-IN") + (rows ? " rows" : " columns")).then(function (r) {
                f0();                      // settings that move with the rows (merges, heights, rules...) and the loaded cells
                reloadSheets();             // the server's cells are the true ones now
                canUndo(before, r);
                VK.changed(WB.content);
            });
        });
    });
    on("insertCellsDown", function () { VK.toast("In a large workbook, insert whole rows instead (Home › Insert › Rows).", "info"); });
    on("deleteCellsUp", function () { VK.toast("In a large workbook, delete whole rows instead (Home › Delete › Rows).", "info"); });

    // clearing a big selection
    [["clear", "contents"], ["clearAll", "all"], ["clearFormat", "formats"]].forEach(function (x) {
        wrap(x[0], function (f0, arg) {
            var miss = missingIn(WB.range());
            if (!miss.length) { f0(arg); return; }
            var g = rect(), before = WB.snapNow();
            server("clear", { c1: g.c1, r1: g.r1, c2: g.c2, r2: g.r2, what: x[1] }, "Clearing").then(function (r) {
                // the cells here in the browser go too
                var s = WB.sh();
                Object.keys(s.cells).forEach(function (a) { var p = E.parseAddr(a); if (p && p.c >= g.c1 && p.c <= g.c2 && p.r >= g.r1 && p.r <= g.r2) delete s.cells[a]; });
                reloadSheets([s]); canUndo(before, r); VK.toast("Cleared " + (r.n || 0).toLocaleString("en-IN") + " cells.", "success");
            });
        });
    });

    // sorting a whole list
    function bigSort(desc) {
        var s = WB.sh(), g = WB.range(), col = WB.cur().c;
        var fg = s.filter ? E.parseRange(s.filter) : null;
        if (g.r1 === g.r2 && g.c1 === g.c2 && fg && g.r1 >= fg.r1 && g.r1 <= fg.r2 && col >= fg.c1 && col <= fg.c2) { WB.bigSort(fg, col, desc); return true; }   // inside the filtered list: its rows, below the heading
        if (g.r1 === g.r2 && g.c1 === g.c2) {   // one cell: the whole sheet's used rows and columns
            if (s.protected) { VK.toast("Select the rows to sort.", "info"); return true; }
            g = { c1: 0, r1: 1, c2: s.cols - 1, r2: s.rows };
        }
        var miss = missingIn(g);
        if (!miss.length && g.r2 - g.r1 < 20000) return false;
        var header = WB.looksLikeHeader ? WB.looksLikeHeader({ c1: g.c1, r1: g.r1, c2: Math.min(g.c2, g.c1 + 40), r2: g.r1 + 1 }) : false;
        var before = WB.snapNow();
        server("sort", { c1: g.c1, r1: g.r1, c2: g.c2, r2: g.r2, by: col, desc: desc, header: header }, "Sorting").then(function (r) {
            reloadSheets([s]); canUndo(before, r); VK.toast("Sorted " + (r.n || 0).toLocaleString("en-IN") + " rows by column " + E.colName(col) + (header ? " (heading row kept on top)" : "") + ". Ctrl+Z takes it back.", "success");
        });
        return true;
    }
    /** Sorts list g (its first row is the heading) by column col on the server. */
    WB.bigSort = function (g, col, desc) {
        var s = WB.sh(), before = WB.snapNow();
        server("sort", { c1: g.c1, r1: g.r1, c2: g.c2, r2: g.r2, by: col, desc: desc, header: true }, "Sorting").then(function (r) {
            reloadSheets([s]); canUndo(before, r); VK.toast("Sorted " + (r.n || 0).toLocaleString("en-IN") + " rows by column " + E.colName(col) + ". Ctrl+Z takes it back.", "success");
        });
    };
    wrap("sortAsc", function (f0) { if (!bigSort(false)) f0(); });
    wrap("sortDesc", function (f0) { if (!bigSort(true)) f0(); });

    // find and replace across the whole workbook
    var hits = [], hitAt = -1;
    function fval(id) { var el = document.getElementById(id); return el ? (el.type === "checkbox" ? el.checked : el.value) : ""; }
    function findAll() {
        var t = fval("findText"); if (!t) return Promise.resolve([]);
        return server("find", { text: t, matchCase: fval("findCase"), whole: fval("findWhole"), formulas: fval("findFormulas") }).then(function (r) {
            hits = (r.hits || []).filter(function (h) { return !sheets().some(function (s) { return s.bigId === h.sheet && s.hiddenSheet; }); }); hitAt = -1;
            var el = document.getElementById("findCount");
            if (el) el.textContent = hits.length ? hits.length + (r.more ? "+" : "") + (hits.length === 1 ? " cell matches" : " cells match") : "No matches";
            return hits;
        });
    }
    wrap("findGo", function (f0, dir) {
        var go = function () {
            if (!hits.length) return;
            hitAt = (hitAt + (+dir < 0 ? -1 : 1) + hits.length) % hits.length;
            var h = hits[hitAt], si = sheets().map(function (s) { return s.bigId; }).indexOf(h.sheet);
            if (si >= 0 && si !== WB.si) WB.goSheet(si);
            var p = E.parseAddr(h.a); WB.select(p.c, p.r);
            var el = document.getElementById("findCount"); if (el) el.textContent = (hitAt + 1) + " of " + hits.length;
        };
        if (hitAt < 0 || !hits.length) findAll().then(go); else go();
    });
    ["findText", "findCase", "findWhole", "findFormulas"].forEach(function (id) { var el = document.getElementById(id); if (el) el.addEventListener("input", function () { hits = []; hitAt = -1; }); });
    wrap("replaceAll", function () {
        var t = fval("findText"); if (!t) return;
        var before = WB.snapNow();
        server("replace", { text: t, "with": fval("replaceText"), matchCase: fval("findCase") }, "Replacing").then(function (r) {
            reloadSheets([WB.sh()]); canUndo(before, r);
            var el = document.getElementById("findCount"); if (el) el.textContent = "Replaced " + (r.n || 0).toLocaleString("en-IN");
        });
    });

    // sheets: copies, renames and deletions also happen to the tiles
    wrap("duplicateSheet", function (f0) {
        var from = WB.sh().bigId, before = WB.snapNow(); flush(); f0();
        var copy = WB.sh(); if (copy.bigId !== from) return;
        copy.bigId = newId(); copy.cells = {};
        server("copySheet", { s: from, to: copy.bigId }, "Copying the sheet").then(function (r) { reloadSheets([copy]); canUndo(before, r); VK.changed(WB.content); });
    });
    wrap("renameSheet", function (f0) {
        var s = WB.sh(), old = s.name, before = WB.snapNow();
        f0();
        // the rename finishes when the person presses OK; watch for the name to change
        var tries = 0;
        (function watch() {
            if (s.name !== old) {
                server("rename", { oldName: old, newName: s.name }).then(function (r) { reloadSheets(); canUndo(before, r); VK.changed(WB.content); });
                return;
            }
            if (tries++ < 600) setTimeout(watch, 200);
        })();
    });

    // totals of a selection bigger than what's in the browser: the server adds them up
    var status0 = WB.status, statTimer = 0, lastStat = "";
    WB.status = function () {
        var g = WB.range(), s = WB.sh(), cells = (g.c2 - g.c1 + 1) * (g.r2 - g.r1 + 1);
        if (cells <= 50000 && !missingIn(g, s).length) { status0(); return; }
        var el = document.getElementById("statSel"); if (!el) return;
        var key = s.bigId + E.rangeStr(g);
        if (key === lastStat) return;
        lastStat = key; el.innerHTML = "<i class='fa fa-circle-o-notch fa-spin'></i> Adding up…";
        clearTimeout(statTimer);
        statTimer = setTimeout(function () {
            var r = rect();
            server("stats", { c1: r.c1, r1: r.r1, c2: r.c2, r2: r.r2 }).then(function (x) {
                if (lastStat !== key) return;
                var f = function (v) { return Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 }); };
                el.innerHTML = x.nums ? "Average: <b>" + f(x.avg) + "</b> &nbsp; Count: <b>" + f(x.count) + "</b> &nbsp; Min: <b>" + f(x.min) + "</b> &nbsp; Max: <b>" + f(x.max) + "</b> &nbsp; Sum: <b>" + f(x.sum) + "</b>"
                    : (x.count ? "Count: <b>" + f(x.count) + "</b>" : "");
            }).catch(function () { el.textContent = ""; });
        }, 250);
    };

    // things that need the whole workbook in the browser
    // a password for a large workbook: the server seals every tile, and asks for the password before giving any out
    function pwField(id, label, ph) { return "<label class='vk-field'>" + label + "<input type='password' id='" + id + "' autocomplete='new-password' placeholder='" + (ph || "") + "'/></label>"; }
    on("protectPw", function () {
        server("lockState", {}).then(function (st0) {
            if (st0.protectedBook) {
                WB.panel("Take the password off", "unlock", "<p class='vk-muted'>Type the password once more. Every piece of the workbook is opened and kept without a password again.</p>" + pwField("bigPw0", "Password"), "Take it off", function () {
                    var pw = WB.fval("bigPw0"); if (!pw) { VK.toast("Type the password.", "info"); return false; }
                    server("unprotect", { password: pw }, "Taking the password off").then(function () { WB.close("wbxDialog"); WB.clearUndo(); VK.toast("The password is off.", "success"); }, function () { });
                    return false;
                }, "460px");
                return;
            }
            WB.panel("Protect with a password", "lock", "<p class='vk-muted'>The server locks every piece of this large workbook with a key made from the password. Anyone who opens it, you too, types the password once per session. <b>If the password is lost, the cells can't be got back.</b> Big changes made before now can't be undone after this.</p>" +
                pwField("bigPw1", "Password", "At least 4 characters") + pwField("bigPw2", "Type it again") + "<label class='vk-field'>Hint (optional, everyone can see it)<input id='bigPwHint' autocomplete='off'/></label>", "Protect", function () {
                var a = WB.fval("bigPw1"), b = WB.fval("bigPw2");
                if (!a || a.length < 4) { VK.toast("Use a password of at least 4 characters.", "info"); return false; }
                if (a !== b) { VK.toast("The two passwords don't match.", "info"); return false; }
                flush();
                server("protect", { password: a, hint: WB.fval("bigPwHint") }, "Locking the workbook").then(function () { WB.close("wbxDialog"); WB.clearUndo(); VK.toast("Protected. The password is asked when the workbook is opened.", "success"); }, function () { });
                return false;
            }, "480px");
        });
    });
    function unlockThen(go) {
        server("lockState", {}).then(function (st0) {
            if (!st0.locked) { go(); return; }
            BIG.locked = true;
            WB.panel("This workbook has a password", "lock", "<p class='vk-muted'>Type it to open the cells." + (st0.hint ? " Hint: <b>" + WB.esc(st0.hint) + "</b>" : "") + "</p>" + pwField("bigPwIn", "Password"), "Open", function () {
                var pw = WB.fval("bigPwIn"); if (!pw) return false;
                server("unlock", { password: pw }).then(function () { BIG.locked = false; WB.close("wbxDialog"); go(); }, function () { var i = document.getElementById("bigPwIn"); if (i) { i.value = ""; i.focus(); } });
                return false;
            }, "440px");
            setTimeout(function () { var i = document.getElementById("bigPwIn"); if (i) i.focus(); }, 120);
        }, function () { go(); });
    }

    // a note in the status bar, and the first tiles
    var mode = document.getElementById("statMode");
    if (mode) mode.insertAdjacentHTML("afterend", "<span class='wb-bigtag' title='This workbook is large. Only the part you look at is brought into the browser; edits are saved piece by piece.'><i class='fa fa-database'></i> Large-file mode</span>");
    setTimeout(function () { unlockThen(function () { reloadSheets(); }); }, 0);
})();

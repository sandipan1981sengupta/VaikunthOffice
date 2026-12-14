/* Hrishikesha Workbook: Page layout view and the Freeze menu with descriptions (View tab).
   Page layout shows the sheet as printed pages on a desk, with rulers, live cells you can type in,
   and header and footer areas you click to write in. Own design and wording. */
(function () {
    "use strict";
    var WB = window.WB, VK = window.VK, E = window.WBE;
    if (!WB || !VK || !E) return;
    var on = VK.on, sh = WB.sh, CM = 37.8, RUL = 20, GAP = 30, PAD = 26, MAXPR = 400, MAXPC = 60;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

    // ------------------------------------------------------------ Freeze menu: titles, description lines and the live hint
    function colSpan(n) { return n === 1 ? "column A" : "columns A to " + E.colName(n - 1); }
    function rowSpan(n) { return n === 1 ? "row 1" : "rows 1 to " + n; }
    function freezeInfo() {
        var s = sh(), c = WB.cur(), fr = c.r - 1, fc = c.c, what;
        if (fr && fc) what = rowSpan(fr) + " and " + colSpan(fc);
        else if (fr) what = rowSpan(fr);
        else if (fc) what = colSpan(fc);
        var now = s.freezeRows || s.freezeCols ? "Now held: " + [s.freezeRows ? rowSpan(s.freezeRows) : "", s.freezeCols ? colSpan(s.freezeCols) : ""].filter(Boolean).join(" and ") + "." : "Nothing is held in place right now.";
        return { sel: what ? "From " + E.addr(c.c, c.r) + ": " + what + " stay on screen while the rest scrolls." : "Pick a cell below or right of what should stay put, such as B2.", now: now, frozen: !!(s.freezeRows || s.freezeCols), fr: s.freezeRows, fc: s.freezeCols };
    }
    function freezeMenuSync() {
        var pop = document.getElementById("wbFrzMenu"); if (!pop) return;
        var f = freezeInfo(), sel = pop.querySelector("[data-arg='sel'] small"), st = pop.querySelector(".wb-frz-now");
        if (sel) sel.textContent = f.sel;
        if (st) st.textContent = f.now;
        pop.querySelectorAll(".vk-rmi").forEach(function (b) {
            var a = b.getAttribute("data-arg"), cur = a === "none" ? !f.frozen : a === "row" ? f.fr === 1 && !f.fc : a === "col" ? f.fc === 1 && !f.fr : f.frozen && !(f.fr === 1 && !f.fc) && !(f.fc === 1 && !f.fr);
            b.classList.toggle("wb-frz-on", a !== "none" && cur);
            if (a === "none") b.classList.toggle("wb-frz-off", !f.frozen);
        });
    }
    document.addEventListener("mousedown", function (e) { var b = e.target.closest && e.target.closest("[data-rmenu]"); if (b && b.parentNode && b.parentNode.querySelector("#wbFrzMenu")) freezeMenuSync(); }, true);
    var frz0 = VK.handlers.freeze;
    if (frz0) on("freeze", function (how) {
        if (how === "none" && !(sh().freezeRows || sh().freezeCols)) { VK.toast("Nothing is frozen on this sheet.", "info"); return; }
        if (layoutOn) { VK.toast("Freezing works in Normal view. Switching back to it.", "info"); setLayout(false); }
        frz0.apply(this, arguments);
        var s = sh();
        if (how !== "none" && (s.freezeRows || s.freezeCols)) VK.toast([s.freezeRows ? rowSpan(s.freezeRows) : "", s.freezeCols ? colSpan(s.freezeCols) : ""].filter(Boolean).join(" and ") + " now stay on screen.", "success");
        else if (how === "none") VK.toast("Every row and column scrolls again.", "success");
    });

    // ------------------------------------------------------------ Page layout view
    var layoutOn = false, box = null, desk = null, plan = null, filled = {}, timer = 0, editor = null, io = null, drag = false, mouseSel = false;

    function work() { return document.getElementById("work"); }
    function scrollEl() { return document.getElementById("scroll"); }

    function margins() {
        var p = sh().page || {}, pr = WB.printable(), m = pr.m;
        return { pw: pr.pw * CM, ph: pr.ph * CM, t: m.t * CM, b: m.b * CM, l: m.l * CM, r: m.r * CM, pr: pr, p: p };
    }
    /** Splits [start..] into page blocks that fit cap; keeps going past the used end until the page is full. */
    function split(start, usedEnd, size, cap, breaks, limit, max) {
        var out = [], i = start;
        while ((i <= usedEnd || !out.length) && out.length < limit) {
            var b = i, acc = 0;
            while (i <= max) {
                if (i > b && breaks && breaks.indexOf(i) >= 0) break;
                var w = size(i); if (acc + w > cap && i > b) break;
                acc += w; i++;
            }
            out.push([b, i - 1]);
        }
        var more = i <= usedEnd;
        // one more block past the used part: an empty page you can click to fill
        if (i <= max) { var g = i, a2 = 0; while (i <= max) { var w2 = size(i); if (a2 + w2 > cap && i > g) break; a2 += w2; i++; } out.push([g, i - 1, true]); }
        return { list: out, more: more };
    }
    function makePlan() {
        var s = sh(), M = margins(), p = M.p, cw = M.pw - M.l - M.r, chh = M.ph - M.t - M.b;
        var u = (p.printArea && E.parseRange(p.printArea)) || WB.used(), tw = 0, th = 0, c, r, z = 1;
        if (p.fit === "width" || p.fit === "page") {
            for (c = u.c1; c <= u.c2; c++) tw += WB.colWidth(c);
            for (r = u.r1; r <= u.r2; r++) th += WB.rowHidden(r) ? 0 : WB.rowHeight(r);
            z = Math.min(1, cw / Math.max(1, tw)); if (p.fit === "page") z = Math.min(z, chh / Math.max(1, th));
        } else if (p.scale && p.scale !== 100) z = p.scale / 100;
        var rowSize = function (rr) { return WB.rowHidden(rr) ? 0 : (rr <= s.rows ? WB.rowHeight(rr) : (WB.ROWH || 24)); };
        var colSize = function (cc) { return cc < s.cols ? WB.colWidth(cc) : (WB.COLW || 96); };
        var cs = split(u.c1, u.c2, colSize, cw / z, null, MAXPC, 16383), rs = split(u.r1, u.r2, rowSize, chh / z, p.breaks || [], MAXPR, 1048576);
        var real = (cs.list.length - 1) * (rs.list.length - 1);
        return { M: M, z: z, cw: cw, ch: chh, cols: cs.list, rows: rs.list, cut: cs.more || rs.more, total: real, colSize: colSize, rowSize: rowSize };
    }
    function pageNo(i, j) { return j * (plan.rows.length - 1) + i + 1; }   // down, then across
    function pagePos(i, j) { return { x: PAD + RUL + j * (plan.M.pw + GAP), y: PAD + RUL + i * (plan.M.ph + GAP) }; }

    function ruler(len, a, b, vert) {
        var h = "<svg xmlns='http://www.w3.org/2000/svg' width='" + (vert ? RUL : len) + "' height='" + (vert ? len : RUL) + "' class='wb-lay-rsvg'>";
        h += vert ? "<rect x='0' y='0' width='" + RUL + "' height='" + len + "' class='m'/><rect x='0' y='" + a + "' width='" + RUL + "' height='" + (len - a - b) + "' class='c'/>"
            : "<rect x='0' y='0' width='" + len + "' height='" + RUL + "' class='m'/><rect x='" + a + "' y='0' width='" + (len - a - b) + "' height='" + RUL + "' class='c'/>";
        for (var q = 0, n = 0; a + q <= len - 1 || a - q >= 0; q += CM / 4, n++) {
            [a + q, a - q].forEach(function (pos, k) {
                if (pos < 0 || pos > len || (k && !q)) return;
                var big = n % 4 === 0, mid = n % 2 === 0, t = big ? 7 : mid ? 5 : 3;
                h += vert ? "<line x1='" + (RUL - t) + "' x2='" + RUL + "' y1='" + pos.toFixed(1) + "' y2='" + pos.toFixed(1) + "'/>" : "<line y1='" + (RUL - t) + "' y2='" + RUL + "' x1='" + pos.toFixed(1) + "' x2='" + pos.toFixed(1) + "'/>";
                if (big && q) { var lbl = n / 4; h += vert ? "<text x='" + (RUL / 2 - 1) + "' y='" + (pos + 3).toFixed(1) + "' text-anchor='middle'>" + lbl + "</text>" : "<text x='" + pos.toFixed(1) + "' y='10' text-anchor='middle'>" + lbl + "</text>"; }
            });
        }
        return h + "</svg>";
    }

    function hfText(t, n, total) {
        return esc(t || "").replace(/&amp;\[Page\]/g, n).replace(/&amp;\[Pages\]/g, total).replace(/&amp;\[Date\]/g, new Date().toLocaleDateString())
            .replace(/&amp;\[File\]/g, esc((document.getElementById("docTitle") || {}).value || "")).replace(/&amp;\[Sheet\]/g, esc(sh().name));
    }
    function hfZone(kind, i, j, ghost) {
        var p = plan.M.p, o = ghost ? {} : p[kind] || {}, empty = !o.l && !o.c && !o.r, n = pageNo(i, j), first = i === 0 && j === 0;
        var h = "<div class='wb-lay-hf wb-lay-" + kind + (empty ? " empty" : "") + (first ? " first" : "") + "' style='" + (kind === "header" ? "top:0;height:" + plan.M.t : "bottom:0;height:" + plan.M.b) + "px;left:" + plan.M.l + "px;right:" + plan.M.r + "px'>";
        ["l", "c", "r"].forEach(function (k) {
            h += "<div class='wb-lay-sec " + k + "' data-hf='" + kind + "' data-k='" + k + "' title='" + (kind === "header" ? "Header" : "Footer") + ", " + { l: "left", c: "centre", r: "right" }[k] + ": click to write'>" +
                (o[k] ? "<span>" + hfText(o[k], n, plan.total) + "</span>" : k === "c" && empty && !ghost ? "<em>" + (kind === "header" ? "Click to write a page heading" : "Click to write a page footnote") + "</em>" : "") + "</div>";
        });
        return h + "</div>";
    }

    function pageShell(i, j) {
        var pos = pagePos(i, j), ghost = !!(plan.rows[i][2] || plan.cols[j][2]), M = plan.M;
        return "<div class='wb-lay-page" + (ghost ? " ghost" : "") + "' data-pi='" + i + "' data-pj='" + j + "' style='left:" + pos.x + "px;top:" + pos.y + "px;width:" + M.pw + "px;height:" + M.ph + "px'>" +
            hfZone("header", i, j, ghost) + "<div class='wb-lay-body' style='left:" + M.l + "px;top:" + M.t + "px;width:" + plan.cw + "px;height:" + plan.ch + "px'></div>" + hfZone("footer", i, j, ghost) +
            (ghost ? "<div class='wb-lay-ghost'><i class='fa fa-plus-circle'></i><span>Click to fill this page</span></div>" : "<i class='wb-lay-no'>" + pageNo(i, j) + "</i>") + "</div>";
    }

    function fillPage(el) {
        var i = +el.getAttribute("data-pi"), j = +el.getAttribute("data-pj"), key = i + "_" + j; if (filled[key]) return;
        filled[key] = 1;
        var s = sh(), R = plan.rows[i], C = plan.cols[j], ctx = WB.lookCtx(), ms = WB.merges(), span = {}, covered = {}, c, r;
        ms.forEach(function (m) { if (m.r2 < R[0] || m.r1 > R[1] || m.c2 < C[0] || m.c1 > C[1]) return; var r1 = Math.max(m.r1, R[0]), c1 = Math.max(m.c1, C[0]); span[E.addr(c1, r1)] = { c: Math.min(m.c2, C[1]) - c1 + 1, r: Math.min(m.r2, R[1]) - r1 + 1, m: m }; for (r = r1; r <= Math.min(m.r2, R[1]); r++) for (c = c1; c <= Math.min(m.c2, C[1]); c++) if (r !== r1 || c !== c1) covered[E.addr(c, r)] = 1; });
        var heads = s.headings !== false, h = "<div class='wb-lay-zoom' style='zoom:" + plan.z + "'>";
        if (heads) {
            h += "<div class='wb-lay-ch'>"; for (c = C[0]; c <= C[1]; c++) { var w = plan.colSize(c); if (w) h += "<span style='width:" + w + "px'>" + E.colName(c) + "</span>"; } h += "</div><div class='wb-lay-rh'>";
            for (r = R[0]; r <= R[1]; r++) { var rh = plan.rowSize(r); if (rh) h += "<span style='height:" + rh + "px'>" + r + "</span>"; } h += "</div>";
        }
        h += "<table class='wb-lay-t" + (s.gridlines !== false ? " grid" : "") + "'><colgroup>";
        for (c = C[0]; c <= C[1]; c++) if (plan.colSize(c)) h += "<col style='width:" + plan.colSize(c) + "px'>";
        h += "</colgroup>";
        for (r = R[0]; r <= R[1]; r++) {
            var hh = plan.rowSize(r); if (!hh) continue;
            h += "<tr style='height:" + hh + "px'>";
            for (c = C[0]; c <= C[1]; c++) {
                if (!plan.colSize(c)) continue;
                var a = E.addr(c, r); if (covered[a]) continue;
                var sp = span[a], lk = (s.cells[a] || ctx.tables.length || ctx.infos.length) ? WB.look(a, ctx, !!sp) : null;
                h += "<td data-c='" + c + "' data-r='" + r + "'" + (sp ? " colspan='" + sp.c + "' rowspan='" + sp.r + "'" : "") +
                    (lk ? " class='" + esc(lk.cls) + "' style=\"" + WB.lookStyle(lk).replace(/"/g, "'") + "\">" + (lk.html != null ? lk.html : esc(lk.text)) : ">") + "</td>";
            }
            h += "</tr>";
        }
        h += "</table>";
        // charts and pictures whose top-left corner sits on this page
        var ox = WB.colLeft(C[0]), oy = WB.rowTop(R[0]), ex = WB.colLeft(C[1] + 1), ey = WB.rowTop(R[1] + 1);
        (s.charts || []).forEach(function (ch) { if (ch.hide || ch.x < ox || ch.x >= ex || ch.y < oy || ch.y >= ey) return; var sv = ""; try { sv = WB.svgChart(ch, WB.si, ch.w - 16, ch.h - 30); } catch (x) { } h += "<div class='wb-lay-obj chart' style='left:" + (ch.x - ox) + "px;top:" + (ch.y - oy) + "px;width:" + ch.w + "px;height:" + ch.h + "px'><b>" + esc(ch.title || "") + "</b>" + sv + "</div>"; });
        (s.images || []).forEach(function (im) { if (im.hide || im.x < ox || im.x >= ex || im.y < oy || im.y >= ey) return; h += "<img class='wb-lay-obj' alt='' src='" + esc(im.src) + "' style='left:" + (im.x - ox) + "px;top:" + (im.y - oy) + "px;width:" + im.w + "px;height:" + im.h + "px'/>"; });
        el.querySelector(".wb-lay-body").innerHTML = h + "</div>";
        mark(el);
    }

    function visibleFill() {
        if (!box || !plan) return;
        var z = (VK.zoom || 100) / 100, x0 = box.scrollLeft / z - 600, y0 = box.scrollTop / z - 600, x1 = (box.scrollLeft + box.clientWidth) / z + 600, y1 = (box.scrollTop + box.clientHeight) / z + 600;
        desk.querySelectorAll(".wb-lay-page").forEach(function (el) {
            var i = +el.getAttribute("data-pi"), j = +el.getAttribute("data-pj"), p = pagePos(i, j);
            if (p.x + plan.M.pw >= x0 && p.x <= x1 && p.y + plan.M.ph >= y0 && p.y <= y1) fillPage(el);
        });
    }

    function render() {
        if (!layoutOn) return;
        if (!box) {
            box = document.createElement("div"); box.id = "wbLayout"; box.className = "wb-lay"; box.tabIndex = -1;
            work().appendChild(box);
            box.addEventListener("scroll", function () { if (!box._t) box._t = requestAnimationFrame(function () { box._t = 0; visibleFill(); }); });
            box.addEventListener("mousedown", down);
            box.addEventListener("mouseover", function (e) { if (!drag) return; var td = e.target.closest && e.target.closest("td[data-c]"); if (td) { mouseSel = true; WB.select(+td.getAttribute("data-c"), +td.getAttribute("data-r"), true, true); mouseSel = false; } });
            document.addEventListener("mouseup", function () { drag = false; });
            box.addEventListener("dblclick", function (e) { var td = e.target.closest("td[data-c]"); if (td) startEdit(null); });
        }
        fitBox();
        var keepX = box.scrollLeft, keepY = box.scrollTop;
        closeEditor(false);
        plan = makePlan(); filled = {};
        var nR = plan.rows.length, nC = plan.cols.length, M = plan.M, W = PAD * 2 + RUL + nC * (M.pw + GAP), H = PAD * 2 + RUL + nR * (M.ph + GAP), h = "", i, j;
        h += "<div class='wb-lay-rt' style='width:" + W + "px'><i class='wb-lay-corner'></i>";
        for (j = 0; j < nC; j++) h += "<div class='wb-lay-seg' style='left:" + pagePos(0, j).x + "px'>" + ruler(M.pw, M.l, M.r, false) + "</div>";
        h += "</div><div class='wb-lay-rl' style='height:" + (H - RUL) + "px'>";
        for (i = 0; i < nR; i++) h += "<div class='wb-lay-seg' style='top:" + (pagePos(i, 0).y - RUL) + "px'>" + ruler(M.ph, M.t, M.b, true) + "</div>";
        h += "</div>";
        for (i = 0; i < nR; i++) for (j = 0; j < nC; j++) h += pageShell(i, j);
        if (plan.cut) h += "<div class='wb-lay-cut' style='left:" + (PAD + RUL) + "px;top:" + (H - PAD + 4) + "px'>Only the first " + MAXPR + " page rows and " + MAXPC + " page columns are shown here. Print preview has them all.</div>";
        box.innerHTML = "<div class='wb-lay-desk' style='width:" + W + "px;height:" + H + "px;zoom:" + (VK.zoom || 100) / 100 + "'>" + h + "</div>";
        desk = box.firstChild;
        box.scrollLeft = keepX; box.scrollTop = keepY;
        visibleFill();
    }
    function fitBox() {
        var sc = scrollEl(), w = work(); if (!sc || !box) return;
        box.style.left = sc.offsetLeft + "px"; box.style.top = sc.offsetTop + "px"; box.style.width = sc.offsetWidth + "px"; box.style.height = sc.offsetHeight + "px";
    }
    function soon() { if (!layoutOn) return; clearTimeout(timer); timer = setTimeout(render, 60); }

    // ---- selection shown on the pages
    function mark(only) {
        if (!desk) return;
        var g = WB.range(), cur = WB.cur();
        (only ? [only] : desk.querySelectorAll(".wb-lay-page")).forEach(function (pg) {
            pg.querySelectorAll("td.ls, td.lc").forEach(function (td) { td.classList.remove("ls", "lc"); });
            var i = +pg.getAttribute("data-pi"), j = +pg.getAttribute("data-pj"), R = plan.rows[i], C = plan.cols[j];
            if (!R || !C || g.r2 < R[0] || g.r1 > R[1] || g.c2 < C[0] || g.c1 > C[1]) return;
            pg.querySelectorAll("td[data-c]").forEach(function (td) {
                var c = +td.getAttribute("data-c"), r = +td.getAttribute("data-r");
                if (c === cur.c && r === cur.r) td.classList.add("lc"); else if (E.inRange(g, c, r)) td.classList.add("ls");
            });
        });
    }
    function pageOf(c, r) {
        if (!plan) return null;
        for (var i = 0; i < plan.rows.length; i++) if (r >= plan.rows[i][0] && r <= plan.rows[i][1])
            for (var j = 0; j < plan.cols.length; j++) if (c >= plan.cols[j][0] && c <= plan.cols[j][1]) return desk.querySelector(".wb-lay-page[data-pi='" + i + "'][data-pj='" + j + "']");
        return null;
    }
    function tdOf(c, r) { var pg = pageOf(c, r); if (!pg) return null; fillPage(pg); return pg.querySelector("td[data-c='" + c + "'][data-r='" + r + "']"); }
    function reveal() {
        var cur = WB.cur(), td = tdOf(cur.c, cur.r);
        if (!td) { var last = plan && plan.rows[plan.rows.length - 1]; if (last && (cur.r > last[1] || cur.c > plan.cols[plan.cols.length - 1][1])) soon(); return; }
        var b = td.getBoundingClientRect(), v = box.getBoundingClientRect();
        if (b.top < v.top + RUL + 4) box.scrollTop -= v.top + RUL + 30 - b.top; else if (b.bottom > v.bottom - 4) box.scrollTop += b.bottom - v.bottom + 30;
        if (b.left < v.left + RUL + 4) box.scrollLeft -= v.left + RUL + 30 - b.left; else if (b.right > v.right - 4) box.scrollLeft += b.right - v.right + 30;
    }

    // ---- mouse and keys
    function down(e) {
        if (e.button !== 0) return;
        var sec = e.target.closest(".wb-lay-sec");
        if (sec) { e.preventDefault(); editHf(sec); return; }
        if (e.target.closest(".wb-lay-hfed")) return;
        if (editor && e.target === editor.inp) return;
        var td = e.target.closest("td[data-c]");
        if (!td) return;
        e.preventDefault();
        if (editor) closeEditor(true);
        if (WB.editing && WB.editing()) WB.commitEdit(0, 0);
        box.focus({ preventScroll: true });
        drag = true; mouseSel = true;
        WB.select(+td.getAttribute("data-c"), +td.getAttribute("data-r"), e.shiftKey, true);
        mouseSel = false;
    }
    document.addEventListener("keydown", function (e) {
        if (!layoutOn || e.defaultPrevented) return;
        var t = e.target;
        if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable || (t.closest && (t.closest("dialog") || t.closest(".vk-appbar") || t.closest(".vk-rmenu-pop"))))) return;
        if (document.querySelector("dialog[open]")) return;
        var k = e.key;
        if (k === "F2" || (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !(k === " " && (sh().cells[E.addr(WB.cur().c, WB.cur().r)] || {}).format === "check"))) {
            e.preventDefault(); e.stopImmediatePropagation(); startEdit(k === "F2" ? null : k);
        }
    }, true);

    function startEdit(first) {
        var cur = WB.cur(), td = tdOf(cur.c, cur.r); if (!td) return;
        if (sh().protected) { VK.toast("This sheet is protected. Turn off Protect sheet on the Review tab to change it.", "info"); return; }
        closeEditor(true);
        var a = E.addr(cur.c, cur.r), cell = sh().cells[a], wrap = td.closest(".wb-lay-zoom"), inp = document.createElement("input");
        inp.className = "wb-lay-ed"; inp.spellcheck = false; inp.autocomplete = "off";
        inp.value = first != null ? first : cell && cell.input != null ? String(cell.input) : "";
        var tb = td.closest("table"); inp.style.left = td.offsetLeft + tb.offsetLeft + "px"; inp.style.top = td.offsetTop + tb.offsetTop + "px";
        inp.style.minWidth = td.offsetWidth + "px"; inp.style.height = td.offsetHeight + "px";
        wrap.appendChild(inp);
        editor = { inp: inp, a: a, c: cur.c, r: cur.r };
        var bar = document.getElementById("formulaBar"); if (bar) bar.value = inp.value;
        inp.addEventListener("input", function () { if (bar) bar.value = inp.value; inp.style.width = Math.max(td.offsetWidth, inp.value.length * 8 + 16) + "px"; });
        inp.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); var dc = e.key === "Tab" ? (e.shiftKey ? -1 : 1) : 0, dr = e.key === "Enter" ? (e.shiftKey ? -1 : 1) : 0; closeEditor(true, dc, dr); }
            else if (e.key === "Escape") { e.preventDefault(); closeEditor(false); box.focus({ preventScroll: true }); WB.select(editor ? editor.c : cur.c, cur.r, false, true); }
        });
        inp.addEventListener("blur", function () { setTimeout(function () { if (editor && editor.inp === inp) closeEditor(true); }, 0); });
        inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    }
    function closeEditor(save, dc, dr) {
        if (!editor) return;
        var ed = editor; editor = null;
        var v = ed.inp.value, old = sh().cells[ed.a], was = old && old.input != null ? String(old.input) : "";
        if (ed.inp.parentNode) ed.inp.parentNode.removeChild(ed.inp);
        box && box.focus({ preventScroll: true });
        if (!save) return;
        if (v !== was) {
            if (WB.validate && !WB.validate(ed.a, v)) return;
            if (!WB.markCells()) return;
            WB.setInput(ed.a, v); WB.commitTyped();
        }
        if (dc || dr) WB.select(Math.max(0, ed.c + (dc || 0)), Math.max(1, ed.r + (dr || 0)));
    }

    // ---- header and footer, written straight on the page
    var CODES = [["&[Page]", "Page number", "hashtag"], ["&[Pages]", "Number of pages", "files-o"], ["&[Date]", "Today's date", "calendar"], ["&[File]", "File name", "file-o"], ["&[Sheet]", "Sheet name", "table"]];
    function editHf(sec) {
        closeEditor(true);
        var kind = sec.getAttribute("data-hf"), k = sec.getAttribute("data-k"), p = sh().page, o = p[kind] || {};
        var old = desk.querySelector(".wb-lay-hfed"); if (old) old.parentNode.removeChild(old);
        var ed = document.createElement("div"); ed.className = "wb-lay-hfed " + kind;
        ed.innerHTML = "<input class='wb-lay-hfin' value='" + esc(o[k] || "") + "' placeholder='" + (kind === "header" ? "Page heading" : "Page footnote") + " (" + { l: "left", c: "centre", r: "right" }[k] + ")'/>" +
            "<div class='wb-lay-codes'>" + CODES.map(function (c) { return "<button type='button' data-code='" + c[0] + "' title='Adds " + c[0] + "'><i class='fa fa-" + c[2] + "'></i> " + c[1] + "</button>"; }).join("") + "</div>";
        sec.appendChild(ed);
        var inp = ed.querySelector("input"), done = false;
        function finish(save) {
            if (done) return; done = true;
            var v = inp.value; if (ed.parentNode) ed.parentNode.removeChild(ed);
            if (!save || v === (o[k] || "")) return;
            if (!WB.mark()) return;
            var pg = sh().page; pg[kind] = Object.assign({ l: "", c: "", r: "" }, pg[kind] || {}); pg[kind][k] = v; WB.commit();
            VK.toast((kind === "header" ? "Page heading" : "Page footnote") + " saved. It prints on every page.", "success");
        }
        ed.addEventListener("mousedown", function (e) { var b = e.target.closest("[data-code]"); if (b) { e.preventDefault(); var s0 = inp.selectionStart, s1 = inp.selectionEnd, c = b.getAttribute("data-code"); inp.value = inp.value.slice(0, s0) + c + inp.value.slice(s1); inp.setSelectionRange(s0 + c.length, s0 + c.length); } e.stopPropagation(); });
        inp.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); } e.stopPropagation(); });
        inp.addEventListener("blur", function () { setTimeout(function () { finish(true); }, 0); });
        inp.focus(); inp.select();
    }

    // ---- switching views
    function setLayout(onOff) {
        layoutOn = onOff;
        document.body.classList.toggle("wb-layout-on", onOff);
        if (onOff) { render(); if (box) { box.hidden = false; box.focus({ preventScroll: true }); setTimeout(reveal, 30); } }
        else { closeEditor(true); if (box) { box.hidden = true; box.innerHTML = ""; desk = null; plan = null; } }
        WB.toggles();
    }
    var view0 = VK.handlers.viewMode;
    on("viewMode", function (m) {
        if (m === "layout") {
            if (WB.big) { VK.toast("Page layout isn't offered for very large workbooks. Page breaks shows where pages end.", "info"); return; }
            if (view0) view0("normal");
            setLayout(true);
            VK.toast("Page layout: type in cells as usual, and click above or below a page to write a heading or footnote.", "info");
            return;
        }
        if (layoutOn) setLayout(false);
        if (view0) view0(m);
    });
    var tog0 = WB.moreToggles;
    WB.moreToggles = function () {
        if (tog0) tog0();
        WB.setOn("viewMode", "layout", layoutOn);
        if (layoutOn) { WB.setOn("viewMode", "normal", false); WB.setOn("viewMode", "pages", false); }
        var pb = document.querySelector('.vk-rb-toggle[data-cmd="viewMode"][data-arg="pages"].on'), mode = layoutOn ? "layout" : pb ? "pages" : "normal";
        document.querySelectorAll('.vk-view-btn[data-cmd="viewMode"]').forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-arg") === mode); });
    };

    // keep the pages in step with the sheet
    ["commit", "commitTyped", "build", "changed"].forEach(function (n) { var f = WB[n]; if (f) WB[n] = function () { var r = f.apply(this, arguments); soon(); return r; }; });
    var sel0 = WB.select;
    WB.select = function (c, r, extend, quiet) { var res = sel0.apply(this, arguments); if (layoutOn && desk) { mark(); if (!mouseSel) reveal(); } return res; };
    var zoom0 = VK.onZoom;
    VK.onZoom = function (z) { if (zoom0) zoom0(z); if (layoutOn && desk) { desk.style.zoom = z; visibleFill(); } };
    window.addEventListener("resize", function () { if (layoutOn) { fitBox(); visibleFill(); } });
    on("commentsPane", (function (f) { return function () { if (f) f.apply(this, arguments); if (layoutOn) setTimeout(fitBox, 0); }; })(VK.handlers.commentsPane));

    WB.layoutView = { on: function () { return layoutOn; }, render: render, plan: function () { return plan; } };
})();

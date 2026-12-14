/* Akshara Pages · page flow. The document stays one editable article, but on screen it reads as separate sheets of paper:
   - "Vertical" (the default): pages one under another with a gap. A paragraph, list item or table that would cross the
     bottom margin moves to the top of the next page. The moves are CSS rules in <style id="pgFlow"> (screen only), keyed by
     position, so the saved document never changes.
   - "Side to side": pages next to each other, like an open book. The browser's columns flow the text across the pages.
   Each sheet gets its own header, footer, page number, border and watermark. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.page) return;
    var page = PG.page, sheet = PG.sheet, scroller = PG.scroller, CM = PG.CM;
    var GAP = 28;
    var css = document.createElement("style"); css.id = "pgFlow"; document.head.appendChild(css);
    var deck = document.createElement("div"); deck.className = "pg-deck"; deck.setAttribute("aria-hidden", "true");
    sheet.insertBefore(deck, sheet.firstChild);
    var multi = false;
    try { multi = localStorage.getItem("vk-pages-move") === "side"; } catch (e) { }
    PG.multi = multi;

    function geo() {
        var p = PG.paper(), m = PG.MARGINS[PG.doc.margins] || PG.MARGINS.normal;
        return { W: p[0] * CM, H: p[1] * CM, mt: m[0] * CM, mr: m[1] * CM, mb: m[2] * CM, ml: m[3] * CM };
    }
    function mode() {
        if (PG.view !== "print" || PG.doc.columns > 1) return "flat";
        return multi ? "side" : "pages";
    }
    function sel(el) {
        var path = [];
        while (el && el !== page) { var i = 1, s = el; while ((s = s.previousElementSibling)) i++; path.unshift(":nth-child(" + i + ")"); el = el.parentElement; }
        return "#page>" + path.join(">");
    }
    function blocks() {
        var out = [];
        Array.prototype.forEach.call(page.children, function (c) {
            if ((c.tagName === "UL" || c.tagName === "OL") && c.children.length) Array.prototype.forEach.call(c.children, function (li) { out.push(li); });
            else out.push(c);
        });
        return out;
    }
    function esc(s) { return PG.esc ? PG.esc(s) : String(s).replace(/[&<>"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }

    /** Vertical pages: push blocks over page edges. Returns the number of pages.
        Fast for long documents: every block is measured once (one layout), the moves are worked out with sums, and the
        rules are written once. (Measuring again after each move made a 1,000-page document take minutes.) */
    function flowPages(g) {
        var step = g.H + GAP, contentH = g.H - g.mt - g.mb, rules = [];
        var sr = sheet.getBoundingClientRect(), s = sr.width / g.W || 1, top0 = sr.top;
        var y = function (v) { return (v - top0) / s; };
        // one read pass: positions, the gap above each block, and its selector
        var list = [];
        Array.prototype.forEach.call(page.children, function (c, ci) {
            var cs = "#page>:nth-child(" + (ci + 1) + ")";
            if ((c.tagName === "UL" || c.tagName === "OL") && c.children.length) Array.prototype.forEach.call(c.children, function (li, li_i) { list.push({ el: li, sel: cs + ">:nth-child(" + (li_i + 1) + ")" }); });
            else list.push({ el: c, sel: cs });
        });
        list.forEach(function (it) {
            var rs = it.el.getClientRects(); if (!rs.length) { it.skip = true; return; }
            var r = it.el.getBoundingClientRect(); it.top = y(r.top); it.bot = y(r.bottom);
        });
        list.forEach(function (it, i) {
            if (it.skip) return;
            var prev = it.el.previousElementSibling, pi = prev ? list[i - 1] : null;
            if (pi && pi.el === prev && !pi.skip) it.gap = it.top - pi.bot;
            else it.gap = parseFloat(getComputedStyle(it.el).marginTop) || 0;
        });
        var shift = 0, forcePage = -1, lastBot = g.mt;
        list.forEach(function (it) {
            if (it.skip) return;
            var top = it.top + shift, bot = it.bot + shift, h = bot - top;
            var k = Math.max(0, Math.floor(top / step)), cTop = k * step + g.mt, cBot = k * step + g.H - g.mb;
            var target = -1;
            if (forcePage > k) target = forcePage * step + g.mt;
            else if (top > cBot - 2) target = (k + 1) * step + g.mt;                       // starts in the bottom margin or the gap
            else if (bot > cBot + 0.5 && top > cTop + 1 && h <= contentH) target = (k + 1) * step + g.mt;   // would cross the edge
            if (target > top + 0.5) {
                var add = target - top, mt = Math.max(0, it.gap + add);
                rules.push(it.sel + "{margin-top:" + mt.toFixed(1) + "px!important}");
                shift += add; top += add; bot += add; k = Math.max(0, Math.floor(top / step));
            }
            if (it.el.tagName === "HR" && it.el.classList.contains("pg-pagebreak")) forcePage = k + 1;
            lastBot = Math.max(lastBot, bot);
        });
        css.textContent = rules.length ? "@media screen{" + rules.join("") + "}" : "";
        var n = Math.max(1, forcePage, Math.floor((lastBot - 1) / step) + 1);
        sheet.style.minHeight = (n * step - GAP) + "px";
        return n;
    }

    /** Side to side: columns, one per page. */
    function flowSide(g) {
        var cw = g.W - g.ml - g.mr, ch = g.H - g.mt - g.mb, cg = g.mr + g.ml + GAP;
        page.style.height = ch + "px";
        page.style.columnWidth = cw + "px";
        page.style.columnGap = cg + "px";
        page.style.width = cw + "px";
        sheet.style.width = g.W + "px";
        var n = Math.max(1, Math.round((page.scrollWidth + cg) / (cw + cg)));
        var last = page.lastElementChild;
        if (last) { var pr = page.getBoundingClientRect(), lr = last.getBoundingClientRect(), s = pr.width / cw || 1; n = Math.max(1, Math.floor(((lr.right - pr.left) / s - 1) / (cw + cg)) + 1); }
        page.style.width = (n * (cw + cg) - cg) + "px";
        sheet.style.width = (n * (g.W + GAP) - GAP) + "px";
        sheet.style.minHeight = g.H + "px";
        PG.header.style.width = PG.footer.style.width = cw + "px";
        return n;
    }

    function hfHtml(el) { return el.innerHTML || ""; }
    function paint(n, g, m) {
        var d = PG.doc, html = "", bcls = d.pageBorder && d.pageBorder !== "none" ? " pg-border-" + d.pageBorder : "";
        var head = d.showHeader ? hfHtml(PG.header) : "", foot = d.showHeader ? hfHtml(PG.footer) : "";
        for (var k = 0; k < n; k++) {
            var pos = m === "side" ? "left:" + (k * (g.W + GAP)) + "px;top:0;" : "left:0;top:" + (k * (g.H + GAP)) + "px;";
            html += '<div class="pg-leaf' + bcls + '" style="' + pos + "width:" + g.W + "px;height:" + g.H + "px;" + (d.pageColor ? "background-color:" + esc(d.pageColor) + ";" : "") + '">';
            if (d.watermark) html += '<div class="pg-leaf-wm">' + esc(d.watermark) + "</div>";
            if (k > 0 && head) html += '<div class="pg-leaf-hf top" style="left:' + g.ml + "px;right:" + g.mr + "px;height:" + g.mt + 'px">' + head + "</div>";
            if (k < n - 1 && foot) html += '<div class="pg-leaf-hf bottom" style="left:' + g.ml + "px;right:" + g.mr + "px;height:" + g.mb + 'px">' + foot + "</div>";
            if (d.pageNumbers && d.pageNumbers !== "none") html += '<div class="pg-pnum pg-pnum-' + d.pageNumbers + '">' + (d.pageNumbers === "bottom-ofn" ? "Page " + (k + 1) + " of " + n : (k + 1)) + "</div>";
            html += '<span class="pg-leaf-no">' + (k + 1) + "</span></div>";
        }
        deck.innerHTML = html;
    }

    var busy = false;
    /** Lays the pages out; returns the page count, or 0 when the view has no separate pages (web, reading, columns). */
    PG.flow = function () {
        if (busy) return +document.getElementById("pageCount").textContent || 1;
        busy = true;
        var m = mode(), g = geo(), n = 0;
        css.textContent = "";
        document.body.classList.toggle("pg-paged", m !== "flat");
        document.body.classList.toggle("pg-side", m === "side");
        page.style.height = page.style.columnWidth = page.style.columnGap = page.style.width = "";
        PG.header.style.width = PG.footer.style.width = "";
        if (m !== "side") sheet.style.width = g.W + "px";
        if (m === "flat") { deck.innerHTML = ""; sheet.style.minHeight = g.H + "px"; busy = false; return 0; }
        n = m === "side" ? flowSide(g) : flowPages(g);
        paint(n, g, m);
        PG.pageStep = m === "side" ? 0 : (g.H + GAP);
        busy = false;
        return n;
    };

    var t = 0;
    function soon() { clearTimeout(t); t = setTimeout(function () { PG.counts(); }, page.children.length > 2000 ? 350 : 90); }   // long documents: wait for a pause in typing
    PG.flowSoon = soon;
    page.addEventListener("input", soon);
    [PG.header, PG.footer].forEach(function (h) { h.addEventListener("input", soon); });
    window.addEventListener("resize", soon);
    page.addEventListener("load", soon, true);   // pictures that arrive later change heights

    // View › Page movement
    function setMove(v) {
        multi = PG.multi = v === "side";
        try { localStorage.setItem("vk-pages-move", multi ? "side" : "vertical"); } catch (e) { }
        if (PG.view !== "print") { PG.viewModeSet ? PG.viewModeSet("print") : VK.handlers.viewMode("print"); }
        PG.counts();
        if (multi) {
            var g = geo(), fit = Math.floor((scroller.clientWidth - 60) / (3 * g.W + 2 * GAP) * 100);
            VK.setZoom(Math.max(30, Math.min(100, fit)));
            scroller.scrollLeft = 0; scroller.scrollTop = 0;
        } else VK.setZoom(100);
        PG.refresh();
    }
    VK.on("pageMove", setMove);
    // the status bar's page number follows the scroll (down or across)
    scroller.addEventListener("scroll", function () {
        var m = mode(); if (m === "flat") return;
        var z = VK.zoom / 100, g = geo(), n = +document.getElementById("pageCount").textContent || 1, no;
        if (m === "side") no = Math.floor((scroller.scrollLeft + scroller.clientWidth / 3 - sheet.offsetLeft * z) / ((g.W + GAP) * z)) + 1;
        else no = Math.floor((scroller.scrollTop + scroller.clientHeight / 3 - sheet.offsetTop * z) / ((g.H + GAP) * z)) + 1;
        document.getElementById("pageNo").textContent = Math.max(1, Math.min(n, no));
    }, { passive: true });
    window.addEventListener("load", function () { setTimeout(function () { PG.counts(); if (multi) setMove("side"); }, 50); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(soon);
})();

/* Save as PDF in Shashwat Reader: each sheet of paper becomes a PDF page (drawn at 100% zoom, then the zoom comes back). */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.sheet || !window.VK) return;
    function crop(big, x, y, w, h) {
        var c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h);
        var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(big, Math.round(x), Math.round(y), c.width, c.height, 0, 0, c.width, c.height);
        return c;
    }
    VK.pdfPages = function () {
        var old = VK.zoom, sheet = PG.sheet;
        try { window.getSelection().removeAllRanges(); } catch (e) { }
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        if (old !== 100) VK.setZoom(100);
        var back = function () { if (old !== 100) VK.setZoom(old); };
        return new Promise(function (ok) { setTimeout(ok, 450); }).then(function () {
            if (PG.flow) PG.flow();
            var p = PG.paper(), W = p[0] * PG.CM, H = p[1] * PG.CM;
            var leaves = Array.prototype.slice.call(sheet.querySelectorAll(".pg-deck .pg-leaf"));
            return VK.html2canvas(sheet, { width: sheet.scrollWidth, height: sheet.scrollHeight, windowWidth: document.documentElement.scrollWidth }).then(function (big) {
                var k = big.width / sheet.scrollWidth, list;
                if (leaves.length) list = leaves.map(function (l) { return crop(big, l.offsetLeft * k, l.offsetTop * k, W * k, H * k); });
                else { list = []; for (var y = 0; y < big.height - 4; y += H * k) list.push(crop(big, 0, y, Math.min(big.width, W * k), H * k)); }
                return list.map(function (c) { return { canvas: c, w: W * 0.75, h: H * 0.75 }; });
            });
        }).then(function (r) { back(); return r; }, function (e) { back(); throw e; });
    };
})();

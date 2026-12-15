/* Akshara Pages · v53: tab stops (Tab key, ruler stops, Tabs window, leaders), the vertical ruler, uneven columns
   (one narrow + one wide, text flows from the first into the second), more fields (Field window, field codes with
   Alt+F9, F9 to update) and the accessibility checker's Pages rules. Own design and wording. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.page) return;
    var page = PG.page, doc = PG.doc, CM = PG.CM, esc = PG.esc, on = VK.on;
    var HOSTS = [page, PG.header, PG.footer];
    function zoom() { var z = parseFloat(PG.sheet.style.zoom); return z > 0 ? z : 1; }
    function margins() { return (PG.MARGINS[doc.margins] || PG.MARGINS.normal).slice(); }
    function hostOf(n) { for (var i = 0; i < HOSTS.length; i++) if (HOSTS[i] && HOSTS[i].contains(n)) return HOSTS[i]; return null; }
    function caretBlock() {
        var s = window.getSelection(); if (!s.rangeCount) return null;
        var n = s.getRangeAt(0).startContainer, el = n.nodeType === 1 ? n : n.parentElement, b = el && el.closest && el.closest(PG.BLOCKS);
        return b && hostOf(b) ? b : null;
    }

    // ================================================================== tab stops
    var LEAD = { ".": "dot", "-": "dash", "_": "line" };
    var KIND = { l: "Left", c: "Centre", r: "Right", d: "Decimal" };
    function parseTabs(b) {
        return String(b.getAttribute("data-tabs") || "").split(",").map(function (t) {
            var m = /^([lcrd])(\d+(?:\.\d+)?)([._-]?)$/.exec(t.trim()); return m ? { k: m[1], p: +m[2], l: m[3] || "" } : null;
        }).filter(Boolean).sort(function (a, b) { return a.p - b.p; });
    }
    function writeTabs(b, list) {
        list.sort(function (a, c) { return a.p - c.p; });
        if (!list.length) b.removeAttribute("data-tabs");
        else b.setAttribute("data-tabs", list.map(function (t) { return t.k + (Math.round(t.p * 100) / 100) + (t.l || ""); }).join(","));
    }
    PG.parseTabs = parseTabs;
    function decimalEnd(r) {
        var w = document.createTreeWalker(r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentNode, NodeFilter.SHOW_TEXT), n;
        while ((n = w.nextNode())) {
            if (!r.intersectsNode(n)) continue;
            var a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.data.length, i = n.data.slice(a, b).search(/[.,](?=\d)|[.,]$/);
            if (i >= 0) { var q = r.cloneRange(); q.setEnd(n, a + i); return q; }
        }
        return r;
    }
    /** Works out each tab's width in one paragraph: the text after it lines up on the next stop. */
    function relay(block) {
        var host = hostOf(block); if (!host) return;
        var spans = [].filter.call(block.querySelectorAll(".pg-tab"), function (s) { return s.closest(PG.BLOCKS) === block; });
        if (!spans.length) return;
        var z = zoom(), ox = host.getBoundingClientRect().left, stops = parseTabs(block), D = (+doc.tabDefault || 1.27) * CM;
        spans.forEach(function (s) { s.style.width = "0px"; s.className = "pg-tab"; });
        spans.forEach(function (s, i) {
            var x = (s.getBoundingClientRect().left - ox) / z, st = null, j;
            for (j = 0; j < stops.length; j++) if (stops[j].p * CM > x + 1) { st = stops[j]; break; }
            var P = st ? st.p * CM : Math.ceil((x + 1) / D) * D, k = st ? st.k : "l", w = P - x;
            if (k !== "l") {
                var r = document.createRange(); r.setStartAfter(s);
                if (spans[i + 1]) r.setEndBefore(spans[i + 1]); else r.setEnd(block, block.childNodes.length);
                if (k === "d") r = decimalEnd(r);
                var seg = r.getBoundingClientRect().width / z;
                w = k === "c" ? P - x - seg / 2 : P - x - seg;
            }
            s.style.width = Math.max(0, Math.round(w * 10) / 10) + "px";
            if (st && st.l && LEAD[st.l]) s.classList.add("pg-tab-" + LEAD[st.l]);
        });
    }
    PG.relayTabs = relay;
    function relayAll() { HOSTS.forEach(function (h) { if (!h) return; var seen = []; [].forEach.call(h.querySelectorAll(".pg-tab"), function (s) { var b = s.closest(PG.BLOCKS); if (b && seen.indexOf(b) < 0) { seen.push(b); relay(b); } }); }); }
    PG.relayTabsAll = relayAll;
    var rt = 0; function relaySoon(b) { cancelAnimationFrame(rt); rt = requestAnimationFrame(function () { if (b) relay(b); else relayAll(); }); }
    HOSTS.forEach(function (h) {
        if (!h) return;
        h.addEventListener("input", function () { var b = caretBlock(); if (b && (b.querySelector(".pg-tab") || b.hasAttribute("data-tabs"))) relaySoon(b); });
        h.addEventListener("keydown", function (e) {
            if (e.key !== "Tab" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
            var s = window.getSelection(); if (!s.rangeCount) return;
            var r = s.getRangeAt(0), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
            if (!el || el.closest("td,th,li") || !hostOf(el)) return;
            e.preventDefault();
            if (e.shiftKey || PG.locked()) return;
            r.deleteContents();
            var sp = document.createElement("span"); sp.className = "pg-tab"; sp.contentEditable = "false"; sp.setAttribute("data-tab", "1");
            r.insertNode(sp);
            var after = sp.nextSibling; if (!after || after.nodeType !== 3) { after = document.createTextNode(""); sp.parentNode.insertBefore(after, sp.nextSibling); }
            var nr = document.createRange(); nr.setStart(after, 0); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
            relay(sp.closest(PG.BLOCKS) || sp.parentNode); PG.changed();
        });
    });
    ["layout", "flow"].forEach(function (k) { var f = PG[k]; if (typeof f === "function") PG[k] = function () { var r = f.apply(this, arguments); relaySoon(); return r; }; });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { relaySoon(); });
    setTimeout(relayAll, 300);

    function targetBlocks() { PG.restore(); return PG.blocks().filter(function (b) { return hostOf(b); }); }
    function setStops(fn) { var bl = targetBlocks(); bl.forEach(function (b) { var l = parseTabs(b); l = fn(l, b) || l; writeTabs(b, l); relay(b); }); PG.changed(); drawRulerTabs(); }
    PG.setTabStops = setStops;

    // tab stops on the ruler: a picker at the left end, click the ruler to set a stop, drag one off to remove it
    var tabKind = "l";
    try { tabKind = localStorage.getItem("vk-pg-tabkind") || "l"; } catch (e) { }
    var ruler = document.getElementById("ruler"), rbox = ruler && ruler.querySelector(".pgr-box"), tlayer = null, tsel = null;
    function rg() { var z = zoom(), gl = parseFloat(rbox.style.getPropertyValue("--gl")) || margins()[3] * CM * z; return { z: z, gl: gl, br: rbox.getBoundingClientRect() }; }
    function drawRulerTabs() {
        if (!tlayer || !rbox) return;
        var b = caretBlock(); if (!b || !b.closest("#page,#pgHeader,#pgFooter")) { tlayer.innerHTML = ""; return; }
        var g = rg();
        tlayer.innerHTML = parseTabs(b).map(function (t, i) { return "<i class='pgr-tab pgr-tab-" + t.k + "' data-tabi='" + i + "' style='left:" + (g.gl + t.p * CM * g.z).toFixed(1) + "px' title='" + KIND[t.k] + " tab at " + t.p + " cm · drag it off the ruler to remove it · double-click for Tabs'></i>"; }).join("");
    }
    if (ruler && rbox) {
        tlayer = document.createElement("div"); tlayer.className = "pgr-tabs"; rbox.appendChild(tlayer);
        tsel = document.createElement("button"); tsel.type = "button"; tsel.className = "pgr-tabsel"; ruler.appendChild(tsel);
        var paintSel = function () { tsel.className = "pgr-tabsel k-" + tabKind; tsel.title = KIND[tabKind] + " tab · click to change, then click the ruler to set one"; tsel.innerHTML = "<i class='pgr-tab pgr-tab-" + tabKind + "'></i>"; };
        paintSel();
        tsel.addEventListener("mousedown", function (e) { e.preventDefault(); });
        tsel.addEventListener("click", function () { var o = ["l", "c", "r", "d"]; tabKind = o[(o.indexOf(tabKind) + 1) % 4]; try { localStorage.setItem("vk-pg-tabkind", tabKind); } catch (e) { } paintSel(); });
        var op = PG.rulerPlace; PG.rulerPlace = function () { if (op) op.apply(this, arguments); requestAnimationFrame(drawRulerTabs); };
        document.addEventListener("selectionchange", function () { requestAnimationFrame(drawRulerTabs); });
        rbox.addEventListener("mousedown", function (e) {
            var mk = e.target.closest(".pgr-tab[data-tabi]");
            if (!mk && e.target !== rbox) return;
            e.preventDefault(); e.stopPropagation();
            var g = rg(), snap = CM * g.z / 4, b = caretBlock();
            if (!mk) {
                var x = e.clientX - g.br.left - g.gl; if (x < 2 || e.clientX > g.br.right - (parseFloat(rbox.style.getPropertyValue("--gr")) || 0)) return;
                var p = Math.round(Math.round(x / snap) * snap / (CM * g.z) * 100) / 100;
                setStops(function (l) { l = l.filter(function (t) { return Math.abs(t.p - p) > .05; }); l.push({ k: tabKind, p: p, l: "" }); return l; });
                return;
            }
            var i = +mk.getAttribute("data-tabi"), x0 = e.clientX, y0 = e.clientY, start = parseFloat(mk.style.left), dx = 0, off = false;
            var guide = document.querySelector(".pgr-guide"), srr = PG.scroller.getBoundingClientRect();
            function mv(ev) {
                dx = ev.clientX - x0; if (!ev.altKey) dx = Math.round(dx / snap) * snap; off = Math.abs(ev.clientY - y0) > 22;
                mk.style.left = (start + dx) + "px"; mk.style.opacity = off ? ".35" : "";
                if (guide) { guide.hidden = off; guide.style.top = srr.top + "px"; guide.style.height = srr.height + "px"; guide.style.left = (g.br.left + start + dx) + "px"; }
            }
            function up() {
                document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); if (guide) guide.hidden = true;
                if (!b) return;
                var old = parseTabs(b)[i]; if (!old) return;
                var np = Math.round((old.p + dx / (CM * g.z)) * 100) / 100;
                setStops(function (l) { l = l.filter(function (t) { return Math.abs(t.p - old.p) > .01; }); if (!off && np > 0) l.push({ k: old.k, p: np, l: old.l }); return l; });
            }
            document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
        });
        rbox.addEventListener("dblclick", function (e) { if (e.target.closest(".pgr-tab")) { e.stopImmediatePropagation(); VK.handlers.pgTabs(); } }, true);
    }

    // the Tabs window
    on("pgTabs", function () {
        PG.keep();
        var b = targetBlocks()[0]; if (!b) { VK.toast("Click in a paragraph first.", "info"); return; }
        var list = parseTabs(b);
        var body = PG.panel("Tabs", "indent",
            "<div class='pgt-dlg'><div><label class='vk-field'>Tab stop position (cm)<input type='number' id='pgtPos' min='0' max='60' step='0.25' value='" + (list[0] ? list[0].p : 2.5) + "'/></label>" +
            "<div class='pgt-list' id='pgtList' role='listbox'></div>" +
            "<div class='pgt-btns'><button type='button' class='vk-btn vk-btn-light' id='pgtSet'><i class='fa fa-plus'></i> Set</button><button type='button' class='vk-btn vk-btn-light' id='pgtClr'><i class='fa fa-times'></i> Clear</button><button type='button' class='vk-btn vk-btn-light' id='pgtAll'><i class='fa fa-eraser'></i> Clear all</button></div></div>" +
            "<div><b class='pgt-h'>Alignment</b>" + ["l", "c", "r", "d"].map(function (k) { return "<label class='pgt-r'><input type='radio' name='pgtK' value='" + k + "'" + (k === tabKind ? " checked" : "") + "/> <i class='pgr-tab pgr-tab-" + k + "'></i> " + KIND[k] + "</label>"; }).join("") +
            "<b class='pgt-h'>Leader</b>" + [["", "None"], [".", "Dots ........"], ["-", "Dashes - - - -"], ["_", "Line ______"]].map(function (x, i) { return "<label class='pgt-r'><input type='radio' name='pgtL' value='" + x[0] + "'" + (i ? "" : " checked") + "/> " + x[1] + "</label>"; }).join("") +
            "<label class='vk-field'>Default stops every (cm)<input type='number' id='pgtDef' min='0.25' max='10' step='0.25' value='" + (+doc.tabDefault || 1.27) + "'/></label></div></div>" +
            "<p class='pg-bs-muted'>Press Tab in a paragraph to jump to the next stop. Stops belong to the selected paragraphs; new paragraphs keep them.</p>", "OK", function () {
                var d = Math.max(.25, Math.min(10, +PG.fval("pgtDef") || 1.27)); if (d !== (+doc.tabDefault || 1.27)) { doc.tabDefault = d; }
                var bl = targetBlocks(); bl.forEach(function (x) { writeTabs(x, list.slice()); relay(x); }); PG.changed(); relayAll(); drawRulerTabs();
            }, "560px");
        if (!body) return;
        function radio(n) { var r = body.querySelector("input[name='" + n + "']:checked"); return r ? r.value : ""; }
        function draw(sel) {
            document.getElementById("pgtList").innerHTML = list.length ? list.map(function (t, i) { return "<button type='button' data-ti='" + i + "' class='" + (i === sel ? "on" : "") + "'><i class='pgr-tab pgr-tab-" + t.k + "'></i> " + t.p + " cm <small>" + KIND[t.k] + (t.l ? " · " + LEAD[t.l] : "") + "</small></button>"; }).join("") : "<p class='pg-bs-muted'>No stops yet: Tab uses the default stops.</p>";
        }
        draw(0);
        body.querySelector("#pgtList").addEventListener("click", function (e) {
            var x = e.target.closest("[data-ti]"); if (!x) return; var t = list[+x.getAttribute("data-ti")];
            document.getElementById("pgtPos").value = t.p;
            [].forEach.call(body.querySelectorAll("input[name=pgtK]"), function (r) { r.checked = r.value === t.k; });
            [].forEach.call(body.querySelectorAll("input[name=pgtL]"), function (r) { r.checked = r.value === t.l; });
            draw(+x.getAttribute("data-ti"));
        });
        body.querySelector("#pgtSet").addEventListener("click", function () {
            var p = Math.round((+PG.fval("pgtPos") || 0) * 100) / 100; if (!(p > 0)) return;
            list = list.filter(function (t) { return Math.abs(t.p - p) > .01; }); list.push({ k: radio("pgtK") || "l", p: p, l: radio("pgtL") }); list.sort(function (a, c) { return a.p - c.p; });
            draw(list.findIndex(function (t) { return t.p === p; }));
        });
        body.querySelector("#pgtClr").addEventListener("click", function () { var p = +PG.fval("pgtPos"); list = list.filter(function (t) { return Math.abs(t.p - p) > .01; }); draw(-1); });
        body.querySelector("#pgtAll").addEventListener("click", function () { list = []; draw(-1); });
    });
    on("pgTabsClear", function () { setStops(function () { return []; }); VK.toast("Tab stops cleared from the selected paragraphs.", "info"); });

    // ================================================================== the vertical ruler
    var vr = document.createElement("div"); vr.className = "pgvr vk-no-pdf"; vr.hidden = true; vr.setAttribute("aria-hidden", "true");
    vr.innerHTML = "<div class='pgvr-box'><b class='pgvr-gt'></b><b class='pgvr-gb'></b><div class='pgvr-ticks'></div><span class='pgvr-mh pgvr-mht' data-m='t' title='Top margin: drag to change it'></span><span class='pgvr-mh pgvr-mhb' data-m='b' title='Bottom margin: drag to change it'></span></div>";
    document.body.appendChild(vr);
    var vbox = vr.firstChild, vticks = vr.querySelector(".pgvr-ticks"), vkey = "", vleafTop = 0;
    function vgeo() {
        var z = zoom(), m = margins(), H = PG.paper()[1] * CM, sr = PG.scroller.getBoundingClientRect(), hr = ruler && !ruler.hidden && ruler.offsetParent ? ruler.getBoundingClientRect() : null;
        return { z: z, m: m, H: H, sr: sr, top: hr ? hr.bottom : sr.top };
    }
    function vplace() {
        var show = ruler && !ruler.hidden && !!ruler.offsetParent && PG.view === "print" && !document.body.classList.contains("pg-side") && !document.body.classList.contains("pg-focus");
        vr.hidden = !show; if (!show) return;
        var g = vgeo(), leaves = PG.sheet.querySelectorAll(".pg-deck .pg-leaf"), rect = null, b = caretBlock(), y = b && page.contains(b) ? b.getBoundingClientRect().top : g.top + 60, i, r;
        for (i = 0; i < leaves.length; i++) { r = leaves[i].getBoundingClientRect(); if (y >= r.top - 14) rect = r; }
        if (!rect) rect = leaves.length ? leaves[0].getBoundingClientRect() : PG.sheet.getBoundingClientRect();
        vr.style.left = g.sr.left + "px"; vr.style.top = g.top + "px"; vr.style.height = Math.max(0, g.sr.bottom - g.top - (PG.scroller.offsetHeight - PG.scroller.clientHeight)) + "px";
        vleafTop = rect.top - g.top;
        var hh = g.H * g.z;
        vbox.style.top = vleafTop + "px"; vbox.style.height = hh + "px";
        vbox.style.setProperty("--gt", (g.m[0] * CM * g.z) + "px"); vbox.style.setProperty("--gb", (g.m[2] * CM * g.z) + "px");
        var key = [hh, g.m.join(), g.z].join("|");
        if (key !== vkey) {
            vkey = key; var h = "", step = CM * g.z / 4, origin = g.m[0] * CM * g.z, k, yy, n;
            for (k = -Math.floor(origin / step); k * step + origin <= hh + .5; k++) {
                yy = origin + k * step; if (yy < 0) continue;
                if (k % 4 === 0) { n = Math.abs(k / 4); if (n) h += "<em style='top:" + yy.toFixed(1) + "px'>" + n + "</em>"; }
                else h += "<s class='" + (k % 2 === 0 ? "h" : "q") + "' style='top:" + yy.toFixed(1) + "px'></s>";
            }
            vticks.innerHTML = h;
        }
    }
    var vraf = 0; function vsoon() { if (vraf) return; vraf = requestAnimationFrame(function () { vraf = 0; vplace(); }); }
    PG.vRulerPlace = vsoon;
    PG.scroller.addEventListener("scroll", vsoon, { passive: true });
    window.addEventListener("resize", vsoon);
    document.addEventListener("selectionchange", vsoon);
    var opl = PG.rulerPlace; PG.rulerPlace = function () { if (opl) opl.apply(this, arguments); vsoon(); };
    ["layout", "flow"].forEach(function (k) { var f = PG[k]; if (typeof f === "function") PG[k] = function () { var r = f.apply(this, arguments); vsoon(); return r; }; });
    var ozv = VK.onZoom; VK.onZoom = function () { if (ozv) ozv.apply(this, arguments); vkey = ""; vsoon(); };
    var osr = VK.handlers.showRuler; if (osr) on("showRuler", function () { osr.apply(this, arguments); setTimeout(vplace, 40); });
    if (window.MutationObserver) new MutationObserver(vsoon).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    setTimeout(vplace, 260);
    vbox.addEventListener("mousedown", function (e) {
        var which = e.target.getAttribute("data-m"); if (!which) return;
        e.preventDefault();
        var g = vgeo(), y0 = e.clientY, el = e.target, dy = 0, snap = CM * g.z / 4;
        var guide = document.querySelector(".pgr-guide"), badge = document.querySelector(".pgr-badge");
        function mv(ev) {
            dy = ev.clientY - y0; if (!ev.altKey) dy = Math.round(dy / snap) * snap;
            el.style.transform = "translateY(" + dy + "px)";
            var v = which === "t" ? g.m[0] + dy / g.z / CM : g.m[2] - dy / g.z / CM;
            if (badge) { badge.hidden = false; badge.textContent = (which === "t" ? "Top margin " : "Bottom margin ") + (Math.round(v * 100) / 100) + " cm"; badge.style.left = (ev.clientX + 14) + "px"; badge.style.top = (ev.clientY + 8) + "px"; }
            if (guide) { guide.hidden = true; }
        }
        function up() {
            document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up);
            el.style.transform = ""; if (badge) badge.hidden = true;
            var d = dy / g.z / CM; if (!d) return;
            var m = margins(), i = which === "t" ? 0 : 2;
            m[i] = Math.max(.3, Math.min(g.H / CM / 2 - 2, Math.round((m[i] + (which === "t" ? d : -d)) * 100) / 100));
            PG.MARGINS.custom = m; doc.marginsCustom = m; PG.setDoc("margins", "custom"); vkey = ""; setTimeout(vplace, 60);
        }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    });

    // ================================================================== uneven columns (a narrow and a wide column)
    function ucolOf(n) { var el = n && (n.nodeType === 1 ? n : n.parentElement); return el && el.closest ? el.closest(".pg-ucols") : null; }
    function topChild(n) { while (n && n.parentNode !== page) n = n.parentNode; return n; }
    function saveSel() { var s = window.getSelection(); if (!s.rangeCount) return null; var r = s.getRangeAt(0); return [r.startContainer, r.startOffset, r.endContainer, r.endOffset]; }
    function loadSel(x) { if (!x) return; try { var s = window.getSelection(); s.setBaseAndExtent(x[0], x[1], x[2], x[3]); } catch (e) { } }
    function ensureFilled(col) { if (!col.firstElementChild) { var p = document.createElement("p"); p.innerHTML = "<br>"; col.appendChild(p); } }
    /** Text flows from the first column into the second, so the two end about level. */
    function balance(u) {
        var cols = u.querySelectorAll(":scope > .pg-ucol"); if (cols.length !== 2) return;
        var a = cols[0], b = cols[1], items = [].slice.call(a.children).concat([].slice.call(b.children));
        if (items.length < 2) { ensureFilled(a); ensureFilled(b); return; }
        var sel = saveSel(), h1 = [], h2 = [];
        function heights(col, out) { items.forEach(function (it) { col.appendChild(it); }); var top = col.getBoundingClientRect().top; items.forEach(function (it, i) { var r = it.getBoundingClientRect(), nx = items[i + 1]; out.push((nx ? nx.getBoundingClientRect().top : r.bottom) - (i ? items[i - 1]._b : top)); it._b = nx ? nx.getBoundingClientRect().top : r.bottom; }); }
        heights(b, h2); heights(a, h1);
        var best = items.length, bestH = Infinity, k, s1, s2, i;
        for (k = 1; k < items.length; k++) {
            s1 = 0; s2 = 0; for (i = 0; i < k; i++) s1 += h1[i]; for (i = k; i < items.length; i++) s2 += h2[i];
            var h = Math.max(s1, s2); if (h < bestH - .5) { bestH = h; best = k; }
        }
        for (i = best; i < items.length; i++) b.appendChild(items[i]);
        items.forEach(function (it) { delete it._b; });
        ensureFilled(a); ensureFilled(b); loadSel(sel);
    }
    PG.balanceCols = function () { [].forEach.call(page.querySelectorAll(".pg-ucols"), balance); };
    function setUneven(kind) {
        PG.restore();
        var r = PG.range(), u = ucolOf(r.startContainer);
        if (u) {
            if (kind === "none") { var sel = saveSel(), frag = document.createDocumentFragment(); [].forEach.call(u.querySelectorAll(":scope > .pg-ucol"), function (c) { while (c.firstChild) frag.appendChild(c.firstChild); }); u.replaceWith(frag); loadSel(sel); PG.changed(); PG.flowSoon && PG.flowSoon(); return; }
            u.className = "pg-ucols pg-ucols-" + kind + (u.classList.contains("pg-ucols-rule") ? " pg-ucols-rule" : ""); balance(u); PG.changed(); return;
        }
        if (kind === "none") { VK.toast("Put the cursor in uneven columns to take them away.", "info"); return; }
        if (doc.columns > 1) { doc.colRule = false; PG.setDoc("columns", 1); }
        var first = topChild(r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode), last = topChild(r.endContainer.nodeType === 1 ? r.endContainer : r.endContainer.parentNode);
        if (!first || first === page) { VK.toast("Click in the text first.", "info"); return; }
        if (r.collapsed || first === last) {   // nothing selected: the columns take this paragraph and everything after it
            last = page.lastElementChild;
        }
        var s = saveSel(), box = document.createElement("div"); box.className = "pg-ucols pg-ucols-" + kind; box.setAttribute("data-ucols", kind);
        var c1 = document.createElement("div"), c2 = document.createElement("div"); c1.className = c2.className = "pg-ucol"; box.appendChild(c1); box.appendChild(c2);
        page.insertBefore(box, first);
        var n = first, nx;
        while (n) { nx = n.nextSibling; c1.appendChild(n); if (n === last) break; n = nx; }
        if (!box.nextSibling) { var p = document.createElement("p"); p.innerHTML = "<br>"; page.appendChild(p); }
        balance(box); loadSel(s); PG.changed(); PG.flowSoon && PG.flowSoon();
        VK.toast(kind === "left" ? "Narrow column on the left, wide on the right. Text flows from the first column into the second." : "Wide column on the left, narrow on the right. Text flows from the first column into the second.", "success");
    }
    on("pgColsUneven", setUneven);
    on("pgColsUnevenRule", function () { PG.restore(); var u = ucolOf(PG.range().startContainer); if (!u) { VK.toast("Put the cursor in uneven columns first.", "info"); return; } u.classList.toggle("pg-ucols-rule"); PG.changed(); });
    var bt = 0;
    page.addEventListener("input", function () { var b = caretBlock(), u = b && ucolOf(b); if (!u) return; clearTimeout(bt); bt = setTimeout(function () { balance(u); }, 650); });
    setTimeout(PG.balanceCols, 400);
    // add Left / Right to the Columns picture menu
    var omo = VK.onMenuOpen;
    VK.onMenuOpen = function (wrap) {
        if (omo) omo.apply(this, arguments);
        var host = wrap && wrap.querySelector && wrap.querySelector("[data-pg-ps='columns']"); if (!host || host.querySelector("[data-uneven]")) return;
        var u = ucolOf((PG.range() || {}).startContainer), cur = u ? (u.classList.contains("pg-ucols-left") ? "left" : "right") : "";
        function svg(k) {
            var n = k === "left" ? [7, 13] : [21, 27], w = k === "left" ? [15, 27] : [7, 19], g = "<rect x='4' y='3' width='26' height='36' fill='#fff' stroke='currentColor' stroke-opacity='.45'/>", y;
            for (y = 7; y <= 34; y += 3.4) g += "<rect x='" + n[0] + "' y='" + y + "' width='" + (n[1] - n[0]) + "' height='1.4' fill='currentColor' opacity='.55'/><rect x='" + w[0] + "' y='" + y + "' width='" + (w[1] - w[0]) + "' height='1.4' fill='currentColor' opacity='.55'/>";
            return "<svg viewBox='0 0 34 42' width='34' height='42'>" + g + "</svg>";
        }
        function tile(arg, pic, t, sub, on) { return "<button type='button' class='vk-rmi pg-psi" + (on ? " on" : "") + "' data-cmd='pgColsUneven' data-arg='" + arg + "' data-uneven='1'><span class='pg-psi-ic'>" + pic + "</span><span class='pg-psi-t'><b>" + t + "</b><small>" + sub + "</small></span></button>"; }
        var tiles = tile("left", svg("left"), "Left", "Narrow column, then a wide one", cur === "left") + tile("right", svg("right"), "Right", "Wide column, then a narrow one", cur === "right") +
            (u ? tile("none", "<i class='fa fa-times' style='font-size:18px'></i>", "Back to one column", "Undo the uneven columns here", false) : "");
        var wrapEl = document.createElement("div"); wrapEl.style.display = "contents"; wrapEl.innerHTML = tiles;
        var hr = host.querySelector("hr");
        if (hr) host.insertBefore(wrapEl, hr); else host.appendChild(wrapEl);
    };

    // ================================================================== fields
    var DATEF = ["d MMMM yyyy", "dddd, d MMMM yyyy", "dd/MM/yyyy", "d MMM yyyy", "yyyy-MM-dd", "MMMM yyyy", "MMMM d, yyyy", "h:mm a", "HH:mm", "HH:mm:ss"];
    function fmtDate(d, f) {
        var M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], W = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
        function two(n) { return (n < 10 ? "0" : "") + n; }
        var h12 = d.getHours() % 12 || 12;
        return String(f || DATEF[0]).replace(/dddd|ddd|dd|d|MMMM|MMM|MM|M|yyyy|yy|HH|H|hh|h|mm|ss|a/g, function (t) {
            return ({ dddd: W[d.getDay()], ddd: W[d.getDay()].slice(0, 3), dd: two(d.getDate()), d: d.getDate(), MMMM: M[d.getMonth()], MMM: M[d.getMonth()].slice(0, 3), MM: two(d.getMonth() + 1), M: d.getMonth() + 1, yyyy: d.getFullYear(), yy: String(d.getFullYear()).slice(2), HH: two(d.getHours()), H: d.getHours(), hh: two(h12), h: h12, mm: two(d.getMinutes()), ss: two(d.getSeconds()), a: d.getHours() < 12 ? "AM" : "PM" })[t];
        });
    }
    function roman(n) { var v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1], s = ["m", "cm", "d", "cd", "c", "xc", "l", "xl", "x", "ix", "v", "iv", "i"], o = ""; for (var i = 0; i < v.length; i++) while (n >= v[i]) { o += s[i]; n -= v[i]; } return o; }
    function alpha(n) { var s = ""; while (n > 0) { n--; s = String.fromCharCode(97 + n % 26) + s; n = Math.floor(n / 26); } return s; }
    function fmtNum(n, f) { return f === "i" ? roman(n) : f === "I" ? roman(n).toUpperCase() : f === "a" ? alpha(n) : f === "A" ? alpha(n).toUpperCase() : f === "01" ? (n < 10 ? "0" : "") + n : String(n); }
    function fmtText(t, f) { return f === "upper" ? t.toUpperCase() : f === "lower" ? t.toLowerCase() : f === "title" ? t.toLowerCase().replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }) : t; }
    function leaves() { return [].slice.call(PG.sheet.querySelectorAll(".pg-deck .pg-leaf")); }
    function pageOfEl(el, rects) {
        rects = rects || leaves().map(function (l) { return l.getBoundingClientRect(); });
        if (!rects.length || !page.contains(el)) return 1;
        var y = el.getBoundingClientRect().top, k = 0; rects.forEach(function (r, i) { if (y >= r.top - 4) k = i; }); return k + 1;
    }
    function props() { return doc.props || {}; }
    function initials(n) { return String(n || "").split(/[\s.@]+/).filter(Boolean).slice(0, 3).map(function (w) { return w.charAt(0).toUpperCase(); }).join(""); }
    var raw = PG.rawData || {};
    function created() { var v = raw.createdUtc || raw.CreatedUtc || raw.created || raw.Created || props().created; var d = v ? new Date(v) : null; return d && !isNaN(d) ? d : new Date(); }
    function savedAt() { var v = raw.updatedUtc || raw.UpdatedUtc || raw.modifiedUtc || raw.ModifiedUtc || raw.updated; var d = v ? new Date(v) : null; return d && !isNaN(d) ? d : new Date(); }
    // id: [name, group, code, description, kind of format]
    var FIELDS = {
        pageno: ["Page", "Numbering", "PAGE", "The number of the page the field is on.", "num"],
        pageof: ["Page X of Y", "Numbering", "PAGE of NUMPAGES", "“Page 3 of 12”.", "num"],
        pages: ["Number of pages", "Document information", "NUMPAGES", "How many pages the document has.", "num"],
        seq: ["Sequence", "Numbering", "SEQ", "Counts Figure 1, Figure 2 … through the document. Name the series.", "num", "Figure"],
        listnum: ["List number", "Numbering", "LISTNUM", "1, 2, 3 … each one adds one, in document order.", "num"],
        date: ["Date", "Date and time", "DATE", "Today's date, when the fields are updated.", "date"],
        time: ["Time", "Date and time", "TIME", "The time now, when the fields are updated.", "date"],
        createdate: ["Date created", "Date and time", "CREATEDATE", "When this document was made.", "date"],
        savedate: ["Date saved", "Date and time", "SAVEDATE", "When this document was last saved.", "date"],
        title: ["Title", "Document information", "TITLE", "The document's name.", "text"],
        author: ["Author", "Document information", "AUTHOR", "Who wrote it (File › Info).", "text"],
        subject: ["Subject", "Document information", "SUBJECT", "The subject in File › Info.", "text"],
        keywords: ["Keywords", "Document information", "KEYWORDS", "The tags in File › Info.", "text"],
        company: ["Company", "Document information", "DOCPROPERTY Company", "The company in File › Info.", "text"],
        filename: ["File name", "Document information", "FILENAME", "The name the document downloads with.", "text"],
        words: ["Number of words", "Document information", "NUMWORDS", "How many words the document has.", "num"],
        chars: ["Number of characters", "Document information", "NUMCHARS", "How many letters and spaces it has.", "num"],
        username: ["Your name", "User information", "USERNAME", "The name of the person signed in.", "text"],
        userinitials: ["Your initials", "User information", "USERINITIALS", "Initials of the person signed in.", "text"],
        styleref: ["Chapter heading", "Links and references", "STYLEREF", "The nearest heading above the field (good in running text).", "text", "1"],
        ref: ["Reference", "Links and references", "REF", "The words of a heading, caption or bookmark.", "text"],
        pageref: ["Page of a reference", "Links and references", "PAGEREF", "The page a heading, caption or bookmark is on.", "num"]
    };
    PG.FIELDS = FIELDS;
    function targets() {
        var t = [];
        page.querySelectorAll("h1,h2,h3,h4").forEach(function (h) { if (!h.closest(".pg-tof,.pg-index,.pg-toc") && h.textContent.trim()) t.push(["Heading", h]); });
        page.querySelectorAll(".pg-caption").forEach(function (c) { t.push([c.getAttribute("data-kind") || "Caption", c]); });
        page.querySelectorAll(".pg-bm[id]").forEach(function (b) { t.push(["Bookmark", b]); });
        return t;
    }
    function targetText(el) { return ((el.getAttribute("data-bm") || el.innerText || "").replace(/\s+/g, " ").trim()).slice(0, 120); }
    /** The value a field shows now. */
    function value(s, ctx) {
        var id = s.getAttribute("data-fieldv"), f = s.getAttribute("data-fmt") || "", a = s.getAttribute("data-arg") || "", st = ctx.stats;
        switch (id) {
            case "pageno": return fmtNum(pageOfEl(s, ctx.rects) + (+doc.pnStart || 1) - 1, f);
            case "pageof": return "Page " + fmtNum(pageOfEl(s, ctx.rects), f) + " of " + fmtNum(ctx.pages, f);
            case "pages": return fmtNum(ctx.pages, f);
            case "seq": var k = (ctx.seq[a] = (ctx.seq[a] || 0) + 1); return fmtNum(k, f);
            case "listnum": ctx.ln++; return fmtNum(ctx.ln, f) + (f === "a" || f === "A" ? ")" : ".");
            case "date": case "time": return fmtDate(new Date(), f || (id === "time" ? "h:mm a" : DATEF[0]));
            case "createdate": return fmtDate(created(), f || DATEF[0]);
            case "savedate": return fmtDate(savedAt(), f || DATEF[0]);
            case "title": return fmtText(PG.val("docTitle") || "Untitled", f);
            case "author": return fmtText(props().author || VK.me || "", f);
            case "subject": return fmtText(props().subject || "", f);
            case "keywords": return fmtText(props().keywords || "", f);
            case "company": return fmtText(props().company || "", f);
            case "filename": return fmtText((PG.val("docTitle") || "Untitled") + ".docx", f);
            case "words": return fmtNum(st.words || (page.innerText.match(/\S+/g) || []).length, f);
            case "chars": return fmtNum(st.chars || page.innerText.length, f);
            case "username": return fmtText(VK.me || "", f);
            case "userinitials": return initials(VK.me);
            case "styleref":
                var lv = "h" + (+a || 1), hs = page.querySelectorAll(lv), best = null;
                for (var i = 0; i < hs.length; i++) { if (hs[i].compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING) best = hs[i]; else break; }
                if (!best && !page.contains(s) && hs.length) best = hs[0];
                return fmtText(best ? targetText(best) : "", f);
            case "ref": case "pageref":
                var el = a && document.getElementById(a); if (!el) return "Error! Reference source not found.";
                return id === "ref" ? fmtText(targetText(el), f) : fmtNum(pageOfEl(el, ctx.rects), f);
        }
        return null;
    }
    var codesOn = false;
    function updateFields(all) {
        if (codesOn) return 0;
        var st = PG.stats ? PG.stats() : {}, rects = leaves().map(function (l) { return l.getBoundingClientRect(); });
        var ctx = { stats: st, rects: rects, pages: rects.length || +(document.getElementById("pageCount") || {}).textContent || 1, seq: {}, ln: 0 }, n = 0;
        HOSTS.forEach(function (h) {
            if (!h) return;
            [].forEach.call(h.querySelectorAll("[data-fieldv]"), function (s) {
                var id = s.getAttribute("data-fieldv"); if (!FIELDS[id]) return;
                if (!all && /^(date|time)$/.test(id)) return;
                var v = value(s, ctx); if (v == null) return; n++;
                if (s.textContent !== v) s.textContent = v;
            });
        });
        // cross-references that show a page number follow their target
        page.querySelectorAll("a.pg-xref[data-xref]").forEach(function (x) {
            var k = x.getAttribute("data-xref"), el = document.getElementById((x.getAttribute("href") || "").slice(1)); if (!el || k === "text") return;
            var t = k === "page" ? String(pageOfEl(el, rects)) : targetText(el) + " on page " + pageOfEl(el, rects); if (x.textContent !== t) x.textContent = t;
        });
        return n;
    }
    PG.updateFields = updateFields;
    var fu = VK.handlers.pgFieldsUpdate;
    on("pgFieldsUpdate", function () { if (codesOn) toggleCodes(false); if (fu) fu.apply(this, arguments); updateFields(true); relayAll(); });
    var oc = PG.counts, ft = 0;
    if (typeof oc === "function") PG.counts = function () { var r = oc.apply(this, arguments); clearTimeout(ft); ft = setTimeout(function () { updateFields(false); }, 250); return r; };
    function codeOf(s) {
        var id = s.getAttribute("data-fieldv"), F = FIELDS[id], a = s.getAttribute("data-arg") || "", f = s.getAttribute("data-fmt") || "";
        if (!F) return id === "pggdate" ? "DATE" : String(id || "").toUpperCase();
        var c = F[2] + (id === "seq" || id === "styleref" ? " " + (a || F[5]) : (id === "ref" || id === "pageref") ? " " + a : "");
        if (f) c += F[4] === "date" ? " \\@ \"" + f + "\"" : F[4] === "num" ? " \\* " + ({ i: "roman", I: "ROMAN", a: "alphabetic", A: "ALPHABETIC", "01": "Arabic" }[f] || "Arabic") : " \\* " + ({ upper: "Upper", lower: "Lower", title: "Caps" }[f] || "MERGEFORMAT");
        return c;
    }
    function toggleCodes(onOff) {
        codesOn = onOff == null ? !codesOn : !!onOff;
        HOSTS.forEach(function (h) {
            if (!h) return;
            [].forEach.call(h.querySelectorAll("[data-fieldv]"), function (s) {
                if (codesOn) { s.setAttribute("data-val", s.textContent); s.textContent = "{ " + codeOf(s) + " }"; s.classList.add("pg-fcode"); }
                else { s.classList.remove("pg-fcode"); if (s.hasAttribute("data-val")) { s.textContent = s.getAttribute("data-val"); s.removeAttribute("data-val"); } }
            });
        });
        if (!codesOn) updateFields(false);
        relayAll(); VK.setActive && VK.setActive("pgFieldCodes", codesOn);
    }
    on("pgFieldCodes", function () { toggleCodes(); });
    document.addEventListener("keydown", function (e) {
        if (e.key !== "F9" || e.ctrlKey || e.metaKey) return;
        if (!PG.inDoc(document.activeElement) && document.activeElement !== document.body) return;
        e.preventDefault();
        if (e.altKey) toggleCodes(); else VK.handlers.pgFieldsUpdate();
    });
    // Ctrl+click a reference field to go to what it points at
    page.addEventListener("click", function (e) {
        var s = e.target.closest && e.target.closest("[data-fieldv='ref'],[data-fieldv='pageref']"); if (!s || !(e.ctrlKey || e.metaKey)) return;
        var el = document.getElementById(s.getAttribute("data-arg")); if (el) { e.preventDefault(); PG.goto(el); }
    });
    // the Field window
    on("pgFieldDlg", function () {
        PG.keep();
        var groups = {}; Object.keys(FIELDS).forEach(function (k) { (groups[FIELDS[k][1]] = groups[FIELDS[k][1]] || []).push(k); });
        var tg = targets();
        var body = PG.panel("Field", "code", "<div class='pgf-dlg'><div class='pgf-left'><label class='vk-field'>Category<select id='pgfCat'><option value=''>(All)</option>" + Object.keys(groups).map(function (g) { return "<option>" + esc(g) + "</option>"; }).join("") + "</select></label><div class='pgf-list' id='pgfList' role='listbox'></div></div>" +
            "<div class='pgf-right'><b id='pgfName'></b><p class='pg-bs-muted' id='pgfDesc'></p><div id='pgfOpts'></div><div class='pgf-code'><small>Field code</small><code id='pgfCode'></code></div><div class='pgf-prev'><small>Shows</small><span id='pgfPrev'></span></div></div></div>" +
            "<p class='pg-bs-muted'>F9 updates every field. Alt+F9 shows the field codes. Ctrl+click a reference to jump to it.</p>", "Insert", function () {
                var s = make(); if (!s) return false;
                PG.close("pgxDialog"); PG.restore();
                var r = PG.range(); r.deleteContents(); r.insertNode(s); var sp = document.createTextNode("\u00A0"); s.parentNode.insertBefore(sp, s.nextSibling);
                var sl = window.getSelection(), nr = document.createRange(); nr.setStart(sp, 1); nr.collapse(true); sl.removeAllRanges(); sl.addRange(nr); PG.keep(); PG.changed();
                setTimeout(function () { updateFields(true); }, 30);
            }, "640px");
        if (!body) return;
        var cur = "pageno";
        function opts(id) {
            var F = FIELDS[id], h = "";
            if (F[4] === "num") h += "<label class='vk-field'>Number format<select id='pgfFmt'><option value=''>1, 2, 3</option><option value='01'>01, 02, 03</option><option value='i'>i, ii, iii</option><option value='I'>I, II, III</option><option value='a'>a, b, c</option><option value='A'>A, B, C</option></select></label>";
            if (F[4] === "date") h += "<label class='vk-field'>Date format<select id='pgfFmt'>" + DATEF.map(function (f) { return "<option value='" + f + "'" + ((id === "time" ? "h:mm a" : DATEF[0]) === f ? " selected" : "") + ">" + esc(fmtDate(new Date(), f)) + "</option>"; }).join("") + "</select></label>";
            if (F[4] === "text" && id !== "ref" && id !== "styleref") h += "<label class='vk-field'>Letters<select id='pgfFmt'><option value=''>As typed</option><option value='upper'>UPPER CASE</option><option value='lower'>lower case</option><option value='title'>Title Case</option></select></label>";
            if (id === "seq") h += "<label class='vk-field'>Series name<input id='pgfArg' value='Figure' list='pgfSeqs'/></label><datalist id='pgfSeqs'><option>Figure</option><option>Table</option><option>Equation</option><option>Chart</option></datalist>";
            if (id === "styleref") h += "<label class='vk-field'>Heading level<select id='pgfArg'><option value='1'>Heading 1</option><option value='2'>Heading 2</option><option value='3'>Heading 3</option></select></label>";
            if (id === "ref" || id === "pageref") h += tg.length ? "<label class='vk-field'>Points to<select id='pgfArg' size='6' class='vk-rsel'>" + tg.map(function (t, i) { if (!t[1].id) t[1].id = "ref-" + PG.uid(""); return "<option value='" + esc(t[1].id) + "'" + (i ? "" : " selected") + ">" + esc(t[0] + ": " + targetText(t[1]).slice(0, 60)) + "</option>"; }).join("") + "</select></label>" : "<p class='pg-bs-muted'>Add headings, captions or bookmarks first.</p>";
            return h;
        }
        function make() {
            var F = FIELDS[cur], s = document.createElement("span"); s.className = "pg-fieldv"; s.contentEditable = "false"; s.setAttribute("data-fieldv", cur);
            var f = PG.fval("pgfFmt"), a = PG.fval("pgfArg"); if (f) s.setAttribute("data-fmt", f); if (a) s.setAttribute("data-arg", a);
            if ((cur === "ref" || cur === "pageref") && !a) return null;
            s.title = F[0];
            return s;
        }
        function preview() {
            var s = make(); document.getElementById("pgfCode").textContent = s ? "{ " + codeOf(s) + " }" : "";
            if (!s) { document.getElementById("pgfPrev").textContent = ""; return; }
            var st = PG.stats ? PG.stats() : {}, v = value(s, { stats: st, rects: [], pages: +(document.getElementById("pageCount") || {}).textContent || 1, seq: {}, ln: 0 });
            if (cur === "pageno" || cur === "pageof") v = cur === "pageno" ? fmtNum(1, s.getAttribute("data-fmt")) : "Page 1 of " + fmtNum(+(document.getElementById("pageCount") || {}).textContent || 1, s.getAttribute("data-fmt"));
            document.getElementById("pgfPrev").textContent = v || "(empty)";
        }
        function pick(id) {
            cur = id; var F = FIELDS[id];
            document.getElementById("pgfName").textContent = F[0]; document.getElementById("pgfDesc").textContent = F[3];
            document.getElementById("pgfOpts").innerHTML = opts(id);
            [].forEach.call(body.querySelectorAll("#pgfList [data-f]"), function (b) { b.classList.toggle("on", b.getAttribute("data-f") === id); });
            preview();
        }
        function list() {
            var c = PG.fval("pgfCat");
            document.getElementById("pgfList").innerHTML = Object.keys(FIELDS).filter(function (k) { return !c || FIELDS[k][1] === c; }).map(function (k) { return "<button type='button' data-f='" + k + "'><b>" + esc(FIELDS[k][0]) + "</b><small>" + esc(FIELDS[k][2].split(" ")[0]) + "</small></button>"; }).join("");
            pick(FIELDS[cur] && (!c || FIELDS[cur][1] === c) ? cur : body.querySelector("#pgfList [data-f]").getAttribute("data-f"));
        }
        body.querySelector("#pgfCat").addEventListener("change", list);
        body.querySelector("#pgfList").addEventListener("click", function (e) { var b = e.target.closest("[data-f]"); if (b) pick(b.getAttribute("data-f")); });
        body.querySelector("#pgfList").addEventListener("dblclick", function (e) { if (e.target.closest("[data-f]")) VK.handlers.pgxOk(); });
        body.querySelector("#pgfOpts").addEventListener("change", preview);
        body.querySelector("#pgfOpts").addEventListener("input", preview);
        list();
    });
    setTimeout(function () { updateFields(false); }, 700);

    // ================================================================== accessibility: the Pages rules
    if (window.VKA11y) VKA11y.register(function () {
        var out = [], A = VKA11y;
        page.querySelectorAll("img").forEach(function (img) {
            var alt = (img.getAttribute("alt") || "").trim(), deco = img.getAttribute("data-deco") === "1" || img.getAttribute("role") === "presentation";
            if (deco) return;
            if (!alt) out.push({ level: "error", rule: "alt", title: "Missing alt text", text: "A picture has no description, so screen-reader users miss it.", el: img, fix: "alt" });
            else if (/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(alt) || /^(image|picture|img|photo|drawing|screenshot)\s*\d*$/i.test(alt)) out.push({ level: "warn", rule: "altname", title: "Alt text looks like a file name", text: "“" + alt.slice(0, 40) + "” doesn't say what the picture shows.", el: img, fix: "alt" });
        });
        page.querySelectorAll(".pg-chart,.pg-shape,.pg-obj svg").forEach(function (o) { var host = o.closest(".pg-chart,.pg-shape,.pg-obj") || o; if (host._a11y) return; host._a11y = 1; if (!(host.getAttribute("aria-label") || host.getAttribute("alt") || "").trim() && !host.textContent.trim()) out.push({ level: "error", rule: "alt", title: "Missing alt text", text: "A chart or drawing has no description.", el: host, fix: "alt" }); });
        page.querySelectorAll(".pg-chart,.pg-shape,.pg-obj").forEach(function (o) { delete o._a11y; });
        page.querySelectorAll("table").forEach(function (t) {
            if (!t.querySelector("th") && !t.querySelector("thead")) out.push({ level: "warn", rule: "thead", title: "Table has no header row", text: "Screen readers use the first row to name each column.", el: t, fix: "thead" });
            if (t.querySelector("[rowspan]:not([rowspan='1']),[colspan]:not([colspan='1'])")) out.push({ level: "warn", rule: "merged", title: "Merged cells", text: "Merged cells make it hard to follow a table row by row.", el: t });
        });
        var last = 0;
        page.querySelectorAll("h1,h2,h3,h4,h5,h6").forEach(function (h) {
            var lv = +h.tagName.charAt(1);
            if (!h.textContent.trim()) out.push({ level: "warn", rule: "emptyh", title: "Empty heading", text: "A heading with no words still shows up in the outline.", el: h });
            else if (last && lv > last + 1) out.push({ level: "warn", rule: "hskip", title: "Heading level skipped", text: "Heading " + lv + " comes straight after heading " + last + ".", el: h, fix: "hlevel", arg: last + 1 });
            last = lv;
        });
        var words = (page.innerText.match(/\S+/g) || []).length;
        if (!page.querySelector("h1,h2,h3") && words > 500) out.push({ level: "tip", rule: "noh", title: "No headings", text: "A long document is easier to move around with Heading 1 and Heading 2.", el: null });
        page.querySelectorAll("a[href]").forEach(function (a) { var t = a.textContent.trim(); if (/^(click here|here|link|read more|more|this)$/i.test(t) || /^(https?:\/\/|www\.)/i.test(t)) out.push({ level: "warn", rule: "link", title: "Unclear link text", text: "“" + t.slice(0, 40) + "” doesn't say where the link goes.", el: a, fix: "link" }); });
        var bg = doc.pageColor || "#ffffff";
        var lowN = 0;
        page.querySelectorAll("[style*='color'],font[color]").forEach(function (el) {
            if (lowN > 40 || !el.textContent.trim()) return;
            var cs = getComputedStyle(el), fg = A.hex(cs.color), b2 = A.bgOf(el, page, bg);
            if (!fg || !b2) return;
            var need = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.6 && +cs.fontWeight >= 700) ? 3 : 4.5, r = A.contrast(fg, b2);
            if (r < need) { lowN++; out.push({ level: r < 3 ? "error" : "warn", rule: "contrast", title: "Hard-to-read text colour", text: "Contrast " + r.toFixed(1) + ":1 (needs " + need + ":1). “" + el.textContent.trim().slice(0, 30) + "”", el: el, fix: "contrast" }); }
        });
        var run = 0, firstEmpty = null;
        [].forEach.call(page.children, function (c) { var empty = c.tagName === "P" && !c.textContent.trim() && !c.querySelector("img,table,svg,.pg-fieldv"); if (empty) { if (!run) firstEmpty = c; run++; } else { if (run >= 3) out.push({ level: "tip", rule: "blank", title: "Blank lines for spacing", text: run + " empty paragraphs in a row. Spacing before and after reads better for screen readers.", el: firstEmpty }); run = 0; } });
        page.querySelectorAll(".pg-obj[style*='position: absolute'],.pg-obj[style*='position:absolute']").forEach(function (o) { out.push({ level: "tip", rule: "float", title: "Object not in line with text", text: "Floating objects can be read out of order. Set wrapping to “In line with text” if it matters.", el: o }); });
        page.querySelectorAll("[style*='font-size']").forEach(function (el) { var fs = parseFloat(getComputedStyle(el).fontSize); if (fs && fs < 12 && el.textContent.trim().length > 20 && !el._smallSeen) { el._smallSeen = 1; out.push({ level: "tip", rule: "small", title: "Very small text", text: "Text under 9 pt is hard for many people to read.", el: el }); } });
        page.querySelectorAll("[style*='font-size']").forEach(function (el) { delete el._smallSeen; });
        if (!(PG.val("docTitle") || "").trim() || /^untitled/i.test(PG.val("docTitle"))) out.push({ level: "tip", rule: "title", title: "Document has no title", text: "Give it a name so people (and screen readers) know what it is.", el: null, fix: "doctitle" });
        if (out.filter(function (x) { return x.rule === "small"; }).length > 5) out = out.filter(function (x, i, l) { return x.rule !== "small" || l.indexOf(x) === l.findIndex(function (y) { return y.rule === "small"; }); });
        return out;
    }, {
        app: "Pages",
        go: function (x) { if (x.el) { PG.goto(x.el); x.el.classList.add("vk-a11y-flash"); setTimeout(function () { x.el.classList.remove("vk-a11y-flash"); }, 1600); } },
        fix: function (x, done) {
            if (x.fix === "alt") { var cur = x.el.getAttribute("alt") || x.el.getAttribute("aria-label") || ""; VKA11y.askAlt(cur, function (t, deco) { if (deco) { x.el.setAttribute("alt", ""); x.el.setAttribute("data-deco", "1"); } else if (x.el.tagName === "IMG") x.el.setAttribute("alt", t); else { x.el.setAttribute("aria-label", t); x.el.setAttribute("role", "img"); } PG.changed(); done(); }); return; }
            if (x.fix === "thead") { var row = x.el.rows[0]; if (row) [].slice.call(row.cells).forEach(function (td) { if (td.tagName === "TH") return; var th = document.createElement("th"); [].slice.call(td.attributes).forEach(function (a) { th.setAttribute(a.name, a.value); }); while (td.firstChild) th.appendChild(td.firstChild); td.replaceWith(th); }); PG.changed(); done(); return; }
            if (x.fix === "hlevel") { var h = document.createElement("h" + x.arg); [].slice.call(x.el.attributes).forEach(function (a) { h.setAttribute(a.name, a.value); }); while (x.el.firstChild) h.appendChild(x.el.firstChild); x.el.replaceWith(h); PG.changed(); done(); return; }
            if (x.fix === "link") { PG.ask("Link text", "Words that say where it goes", "", function (t) { if (t) { x.el.textContent = t; PG.changed(); done(); } }); return; }
            if (x.fix === "contrast") { var b = VKA11y.bgOf(x.el, page, doc.pageColor || "#ffffff"), dark = VKA11y.lum(b) > .4; x.el.style.color = dark ? "#1F2238" : "#FFFFFF"; x.el.removeAttribute("color"); PG.changed(); done(); return; }
            if (x.fix === "doctitle") { var t = document.getElementById("docTitle"); if (t) { t.focus(); t.select && t.select(); } done(true); return; }
            done(true);
        },
        fixLabel: { alt: "Add alt text", thead: "Make first row headers", hlevel: "Fix level", link: "Change text", contrast: "Use readable colour", doctitle: "Name it" },
        watch: function (cb) { var t = 0; page.addEventListener("input", function () { clearTimeout(t); t = setTimeout(cb, 1500); }); }
    });
})();

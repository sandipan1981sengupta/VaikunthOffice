/* Vaikunth Desk · small shared behaviour for every page: ribbon tabs, menus, dialogs, password eye,
   toast, zoom, and a save helper the three editors use. Exposed as window.VK. */
(function () {
    "use strict";
    var VK = window.VK = window.VK || {};

    // ---- password show / hide (vk-input is-password) ----
    document.addEventListener("click", function (e) {
        var eye = e.target.closest("[data-vk-eye]");
        if (!eye) return;
        var input = eye.parentElement.querySelector("input");
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        eye.querySelector("i").className = show ? "fa fa-eye-slash" : "fa fa-eye";
    });

    // ---- ribbon tabs (vk-ribbon) ----
    document.addEventListener("click", function (e) {
        var tab = e.target.closest(".vk-ribbon-tab");
        if (!tab) return;
        var ribbon = tab.closest(".vk-ribbon");
        closeRMenus(null);
        if (VK.onRibbonTab) VK.onRibbonTab(tab.getAttribute("data-tab"));
        ribbon.querySelectorAll(".vk-ribbon-tab").forEach(function (t) { t.classList.toggle("active", t === tab); });
        ribbon.querySelectorAll(".vk-ribbon-panel").forEach(function (p) { p.hidden = p.getAttribute("data-panel") !== tab.getAttribute("data-tab"); });
        placeInk(ribbon); VK.fitRibbon();
    });
    // the glowing pill that slides to the chosen tab
    function placeInk(ribbon) {
        var strip = ribbon && ribbon.querySelector(".vk-ribbon-tabs"); if (!strip) return;
        var ink = strip.querySelector(".vk-ribbon-ink");
        if (!ink) { ink = document.createElement("span"); ink.className = "vk-ribbon-ink"; ink.setAttribute("aria-hidden", "true"); strip.insertBefore(ink, strip.firstChild); }
        var tab = strip.querySelector(".vk-ribbon-tab.active:not([hidden])");
        if (!tab || !tab.offsetWidth) { ink.classList.remove("ready"); return; }
        ink.style.left = tab.offsetLeft + "px"; ink.style.top = tab.offsetTop + "px";
        ink.style.width = tab.offsetWidth + "px"; ink.style.height = tab.offsetHeight + "px";
        if (!ink.classList.contains("ready")) requestAnimationFrame(function () { ink.classList.add("ready"); });
    }
    VK.placeInk = function () { document.querySelectorAll(".vk-ribbon").forEach(placeInk); VK.fitRibbon(); };
    // a narrow window: groups on the right drop the words beside their small buttons (icons and tooltips stay), one by one, until the tab fits
    VK.fitRibbon = function () {
        document.querySelectorAll(".vk-ribbon-panel:not([hidden])").forEach(function (panel) {
            var groups = Array.prototype.slice.call(panel.querySelectorAll(".vk-ribbon-group"));
            groups.forEach(function (g) { g.classList.remove("vk-rg-tight"); });
            for (var i = groups.length - 1; i >= 0 && panel.scrollWidth > panel.clientWidth + 1; i--) groups[i].classList.add("vk-rg-tight");
        });
    };
    function watchInk() {
        document.querySelectorAll(".vk-ribbon").forEach(function (r) {
            placeInk(r);
            var strip = r.querySelector(".vk-ribbon-tabs");
            if (strip && window.MutationObserver) new MutationObserver(function (ms) { if (ms.some(function (m) { return !m.target.classList.contains("vk-ribbon-ink"); })) placeInk(r); }).observe(strip, { attributes: true, subtree: true, attributeFilter: ["hidden", "class"] });
        });
        VK.fitRibbon();
        window.addEventListener("load", function () { VK.fitRibbon(); });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchInk); else watchInk();
    window.addEventListener("resize", function () { VK.placeInk(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { VK.placeInk(); });

    // ---- ribbon drop-downs (vk-ribbon-menu): open under their button, close on a choice, outside click or Esc ----
    function closeRMenus(except) {
        document.querySelectorAll(".vk-rmenu-pop:not([hidden])").forEach(function (p) {
            if (p === except) return;
            p.hidden = true;
            var m = p.closest(".vk-rmenu"); if (m) m.classList.remove("open");
        });
    }
    VK.closeRibbonMenus = function () { closeRMenus(null); };
    /** Galleries of tiles wrap inside a menu that is wider than the tiles need, which leaves an empty strip on the
        right. Measure the right edge of the narrow pieces (tiles, buttons, fields) and pull the menu in to it. */
    VK.tightenMenu = function (pop) {
        if (!pop || pop.hasAttribute("data-no-tighten")) return;
        pop.style.width = "";
        var pr = pop.getBoundingClientRect(); if (pr.width < 280) return;
        var cs = getComputedStyle(pop), padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0, bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0;
        var sb = pop.offsetWidth - pop.clientWidth - bl - br;   // the menu's own scrollbar
        var inner = pr.right - br - sb - padR, left = pr.left + bl + padL, max = 0, tiles = 0;
        [].forEach.call(pop.querySelectorAll("button,label,input,select,textarea,img,svg,canvas,a,kbd,[class*='swatch']"), function (el) {
            var r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
            if (r.width > (inner - left) * 0.62) return;
            if (el.parentElement && el.parentElement.closest("button,label,a") && el.tagName !== "INPUT") return;
            tiles++; if (r.right > max) max = r.right;
        });
        if (tiles < 4 || !max) return;
        var slack = inner - max - Math.min(10, (max - left) * 0.02);
        if (slack < 18) return;
        var full = pr.width, h0 = pop.scrollHeight, extra = cs.boxSizing !== "border-box" ? padL + padR + bl + br : 0;
        // narrower must not re-wrap the tiles: if the menu grows taller, step back out until it doesn't
        for (var w = Math.ceil(full - slack); w < full - 6; w += 8) {
            pop.style.width = (w - extra) + "px";
            if (pop.scrollHeight <= h0 + 2) return;
        }
        pop.style.width = "";
    };
    document.addEventListener("click", function (e) {
        var opener = e.target.closest("[data-rmenu]");
        var inPop = e.target.closest(".vk-rmenu-pop");
        if (opener) {
            var wrap = opener.closest(".vk-rmenu"), pop = wrap.querySelector(".vk-rmenu-pop");
            var show = pop.hidden;
            closeRMenus(pop);
            pop.hidden = !show;
            wrap.classList.toggle("open", show);
            if (show) {
                var r = wrap.getBoundingClientRect();
                pop.style.left = "0px"; pop.style.top = (r.bottom + 4) + "px";
                var w = pop.offsetWidth, left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
                pop.style.left = left + "px";
                var h = pop.offsetHeight;
                if (r.bottom + 4 + h > window.innerHeight - 8) pop.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 14) + "px";
                if (VK.onMenuOpen) VK.onMenuOpen(wrap, pop);
                VK.tightenMenu(pop);
                // menus filled on open are wider than when placed: keep them inside the window
                var w2 = pop.offsetWidth; if (w2 !== w) pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w2 - 8)) + "px";
                var h2 = pop.offsetHeight; if (h2 !== h && r.bottom + 4 + h2 > window.innerHeight - 8) pop.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 14) + "px";
                // one scrollbar per menu: inner galleries grow, only the menu itself scrolls
                setTimeout(function () {
                    [].forEach.call(pop.querySelectorAll("*"), function (el) {
                        if (el.closest("[data-own-scroll]")) return; if (el.clientHeight > 40 && el.scrollHeight > el.clientHeight + 2) { var cs = getComputedStyle(el); if (/auto|scroll/.test(cs.overflowY)) { el.style.maxHeight = "none"; el.style.overflowY = "visible"; } }
                    });
                }, 0);
            }
            return;
        }
        if (inPop) {
            if (e.target.closest("button[data-cmd], [data-close-menu]")) setTimeout(function () { closeRMenus(null); }, 0);
            return;
        }
        closeRMenus(null);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeRMenus(null); });
    window.addEventListener("resize", function () { closeRMenus(null); });
    // the ribbon can fold to its tab names (double-click a tab, or the arrow at its end) to give the page more room
    function foldRibbon(rb, fold) {
        if (!rb) return;
        if (fold === undefined) fold = !rb.classList.contains("vk-ribbon-folded");
        rb.classList.toggle("vk-ribbon-folded", fold);
        var b = rb.querySelector("[data-ribbon-fold]");
        if (b) {
            b.setAttribute("aria-pressed", fold ? "true" : "false");
            b.title = fold ? "Show the ribbon (Ctrl+F1)" : "Hide the ribbon (Ctrl+F1)";
            b.setAttribute("aria-label", fold ? "Show the ribbon" : "Hide the ribbon");
            var t = b.querySelector("span"); if (t) t.textContent = fold ? "Show ribbon" : "Hide ribbon";
        }
        try { localStorage.setItem("vk-ribbon-folded", fold ? "1" : "0"); } catch (x) { }
        setTimeout(function () { if (VK.fitRibbon) VK.fitRibbon(); window.dispatchEvent(new Event("vk:layout")); }, 30);
    }
    VK.foldRibbon = foldRibbon;
    // the status bar's view buttons light up for the view in use, whether picked there or on the ribbon
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-cmd]"); if (!b) return;
        var cmd = b.getAttribute("data-cmd"), arg = b.getAttribute("data-arg");
        if (cmd === "present" || arg == null) return;
        var btns = document.querySelectorAll('.vk-view-btn[data-cmd="' + cmd + '"]'); if (!btns.length) return;
        btns.forEach(function (x) { x.classList.toggle("on", x.getAttribute("data-arg") === arg); });
    });

    document.addEventListener("dblclick", function (e) {
        var tab = e.target.closest(".vk-ribbon-tab");
        if (tab && Date.now() - (VK._ribbonOpened || 0) > 600) foldRibbon(tab.closest(".vk-ribbon"));
    });
    document.addEventListener("click", function (e) {
        var b = e.target.closest("[data-ribbon-fold]");
        if (b) { foldRibbon(b.closest(".vk-ribbon")); return; }
        // a folded ribbon opens again when a tab is picked
        var tab = e.target.closest(".vk-ribbon-tab"), rb = tab && tab.closest(".vk-ribbon.vk-ribbon-folded");
        if (rb && e.detail < 2) { VK._ribbonOpened = Date.now(); foldRibbon(rb, false); }
    });
    document.addEventListener("keydown", function (e) {
        if (e.key === "F1" && (e.ctrlKey || e.metaKey)) { var rb = document.querySelector(".vk-ribbon"); if (rb) { e.preventDefault(); foldRibbon(rb); } }
    });
    document.addEventListener("DOMContentLoaded", function () {
        var on = false; try { on = localStorage.getItem("vk-ribbon-folded") === "1"; } catch (x) { }
        if (on) document.querySelectorAll(".vk-ribbon").forEach(function (rb) { foldRibbon(rb, true); });
    });

    // ---- menus and dialogs ----
    document.addEventListener("click", function (e) {
        var toggle = e.target.closest("[data-toggle-menu]");
        document.querySelectorAll(".vk-menu-pop").forEach(function (m) {
            if (!toggle || m.parentElement !== toggle.parentElement) m.hidden = true;
        });
        if (toggle) { var pop = toggle.parentElement.querySelector(".vk-menu-pop"); pop.hidden = !pop.hidden; }

        var opener = e.target.closest("[data-open-dialog]");
        if (opener) { var d = document.getElementById(opener.getAttribute("data-open-dialog")); if (d) { closeMenus(); d.showModal(); } }

        // close buttons of a window: slide it down first (they post nothing)
        var closer = e.target.closest(".vk-dialog [data-close], .vk-dialog button[value='cancel']");
        if (closer) { e.preventDefault(); VK.closeDialog(closer.closest("dialog")); }
    });
    function closeMenus() { document.querySelectorAll(".vk-menu-pop").forEach(function (m) { m.hidden = true; }); }

    // ---- a window made by script that looks like every other window (the vk-dialog tag helper's vk-split layout) ----
    /** VK.splitWindow({ id, title, sub, icon, width, body, foot, tip, cls, onClose }) opens a glass window with the app's
        coloured side panel (copied from a window already on the page, so the app's own icon, name and colour show),
        a title band you can drag, Esc / × / a click outside to close, and a footer. body and foot are HTML; foot left
        out gives "Esc closes" and a Close button. Any [data-x] inside closes it. Returns the dialog; d.closeWin() closes it. */
    VK.splitWindow = function (o) {
        o = o || {};
        var esc = function (t) { var x = document.createElement("div"); x.textContent = t == null ? "" : String(t); return x.innerHTML; };
        if (o.id) { var old = document.getElementById(o.id); if (old) { if (old.open) old.close(); old.remove(); } }
        var d = document.createElement("dialog");
        if (o.id) d.id = o.id;
        d.className = "vk-dialog vk-split vk-script-win" + (o.cls ? " " + o.cls : "");
        d.style.width = "min(calc(" + (o.width || 560) + "px + 210px), calc(100vw - 32px))";
        var model = document.querySelector("dialog.vk-dialog[style*='--app']");
        if (model) { d.style.setProperty("--app", model.style.getPropertyValue("--app")); d.style.setProperty("--app-tint", model.style.getPropertyValue("--app-tint")); }
        var srcSide = document.querySelector("dialog.vk-split:not(.vk-script-win) .vk-dlg-side"), side;
        if (srcSide) side = srcSide.cloneNode(true);
        else {
            side = document.createElement("aside"); side.className = "vk-dlg-side"; side.setAttribute("aria-hidden", "true");
            side.innerHTML = "<span class='vk-dlg-side-ic'><img src='/_content/Vaikunth.UI/images/vaikunth-logo.svg' alt=''></span><small class='vk-dlg-side-eb'>Vaikunth Desk</small><b class='vk-dlg-side-name'>" + esc(o.title) + "</b><span class='vk-dlg-side-tip'></span>";
        }
        var mark = side.querySelector(".vk-dlg-side-mark");
        if (!mark) { mark = document.createElement("i"); side.insertBefore(mark, side.querySelector(".vk-dlg-side-tip")); }
        mark.className = "vk-dlg-side-mark fa fa-" + (o.icon || "window-maximize");
        var tip = side.querySelector(".vk-dlg-side-tip");
        if (tip) tip.innerHTML = o.tip ? "<i class='fa fa-lightbulb-o'></i> " + esc(o.tip) : "<i class='fa fa-keyboard-o'></i> <kbd>Esc</kbd> closes. Drag the title to move the window.";
        var tid = (o.id || "vkWin" + Date.now()) + "Title";
        d.setAttribute("aria-labelledby", tid);
        d.innerHTML = "<span class='vk-dlg-orb vk-dlg-orb1' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb2' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb3' aria-hidden='true'></span>" +
            "<form method='dialog' class='vk-dialog-inner'>" + side.outerHTML + "<div class='vk-dlg-main'>" +
            "<div class='vk-dialog-head'><span class='vk-dialog-ic'><i class='fa fa-" + (o.icon || "window-maximize") + "'></i></span><div class='vk-dialog-titles'><h3 id='" + tid + "'>" + esc(o.title) + "</h3>" + (o.sub ? "<p class='vk-dialog-sub'>" + esc(o.sub) + "</p>" : "") + "</div>" +
            "<button type='button' class='vk-dialog-x' data-x aria-label='Close' title='Close (Esc)'><i class='fa fa-times'></i></button></div>" +
            (o.bar || "") +
            "<div class='vk-dialog-body'>" + (o.body || "") + "</div>" +
            "<div class='vk-dialog-foot'>" + (o.foot != null ? o.foot : "<span class='vk-dialog-hint'><kbd>Esc</kbd> closes</span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button>") + "</div>" +
            "</div></form>";
        document.body.appendChild(d);
        d.closeWin = function () { if (VK.closeDialog) VK.closeDialog(d); else if (d.open) d.close(); };
        d.addEventListener("close", function () { if (d.parentNode) d.remove(); if (o.onClose) o.onClose(d); });
        d.addEventListener("click", function (e) { if (e.target === d || (e.target.closest && e.target.closest("[data-x]"))) { e.preventDefault(); d.closeWin(); } });
        d.addEventListener("submit", function (e) { e.preventDefault(); });   // Enter in a box never closes the window by itself
        d.showModal();
        return d;
    };

    // ---- glass windows: slide down when they close (× / Close / Esc) ----
    VK.closeDialog = function (d) {
        if (!d || !d.open || d.classList.contains("vk-closing")) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { d.close(); return; }
        d.style.animation = ""; d.classList.add("vk-closing");
        setTimeout(function () { d.classList.remove("vk-closing"); d.close(); }, 190);
    };
    document.addEventListener("cancel", function (e) {
        if (e.target.classList && e.target.classList.contains("vk-dialog")) { e.preventDefault(); VK.closeDialog(e.target); }
    }, true);

    // ---- every window can be moved by its title band; it opens centred again next time ----
    (function () {
        var drag = null;
        document.addEventListener("pointerdown", function (e) {
            if (e.button !== 0 || window.matchMedia("(max-width: 640px)").matches) return;
            var head = e.target.closest && e.target.closest(".vk-dialog .vk-dialog-head, .vk-dialog .vk-about-head");
            if (!head || e.target.closest("button, a, input, select, textarea, label, [contenteditable]")) return;
            var d = head.closest("dialog"); if (!d || !d.open) return;
            var r = d.getBoundingClientRect();
            d.style.animation = "none";        // the opening slide would fight the move
            d.classList.add("vk-moved", "vk-dragging");
            d.style.left = r.left + "px"; d.style.top = r.top + "px";
            drag = { d: d, dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width, h: r.height, id: e.pointerId };
            try { head.setPointerCapture(e.pointerId); } catch (x) { }
            e.preventDefault();
        });
        document.addEventListener("pointermove", function (e) {
            if (!drag || e.pointerId !== drag.id) return;
            var vw = window.innerWidth, vh = window.innerHeight;
            var x = Math.min(vw - 80, Math.max(80 - drag.w, e.clientX - drag.dx)), y = Math.min(vh - 60, Math.max(0, e.clientY - drag.dy));
            drag.d.style.left = x + "px"; drag.d.style.top = y + "px";
        });
        function end() { if (!drag) return; drag.d.classList.remove("vk-dragging"); drag = null; }
        document.addEventListener("pointerup", end); document.addEventListener("pointercancel", end);
        // double-click the title band: back to the middle
        document.addEventListener("dblclick", function (e) {
            var head = e.target.closest && e.target.closest(".vk-dialog .vk-dialog-head, .vk-dialog .vk-about-head");
            if (head && !e.target.closest("button, input, select, textarea")) reset(head.closest("dialog"));
        });
        function reset(d) { if (!d) return; d.classList.remove("vk-moved", "vk-dragging"); d.style.left = d.style.top = ""; d.style.animation = ""; }
        document.addEventListener("close", function (e) { if (e.target.classList && e.target.classList.contains("vk-dialog")) reset(e.target); }, true);
        // a window opens with the cursor in its first box (not on the ×), so you can type straight away
        var show = HTMLDialogElement.prototype.showModal;
        HTMLDialogElement.prototype.showModal = function () {
            show.apply(this, arguments);
            var d = this;
            if (d.classList.contains("vk-dialog") && (!document.activeElement || document.activeElement.classList.contains("vk-dialog-x") || document.activeElement === d)) {
                var f = d.querySelector(".vk-dialog-body input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=color]):not([type=file]):not([disabled]), .vk-dialog-body select:not([disabled]), .vk-dialog-body textarea:not([disabled])");
                if (f && f.offsetParent !== null) f.focus({ preventScroll: true });
                else if (document.activeElement && document.activeElement.classList.contains("vk-dialog-x")) document.activeElement.blur();
            }
        };
    })();

    // ---- profile photo: pick a picture, drag and zoom to choose the part inside the circle, saved as 256 × 256 ----
    (function () {
        var S = 260, C = 232, O = 14, OUT = 256;   // stage size, crop square and its offset (CSS px), saved size
        var st = { img: null, rot: 0, zoom: 1, cx: S / 2, cy: S / 2 }, drag = null;
        function $id(id) { return document.getElementById(id); }
        function dims() { var w = st.img.naturalWidth, h = st.img.naturalHeight; return st.rot % 180 ? { w: h, h: w } : { w: w, h: h }; }
        function scale() { var d = dims(); return C / Math.min(d.w, d.h) * st.zoom; }
        function clamp() {
            var d = dims(), k = scale(), hw = d.w * k / 2, hh = d.h * k / 2;
            st.cx = Math.min(O + hw, Math.max(O + C - hw, st.cx));
            st.cy = Math.min(O + hh, Math.max(O + C - hh, st.cy));
        }
        function paint(ctx, px, crop, keep) {   // px: canvas pixels per CSS px; crop: draw only the circle's square
            var k = scale(), w = st.img.naturalWidth, h = st.img.naturalHeight;
            ctx.setTransform(1, 0, 0, 1, 0, 0); if (!keep) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.imageSmoothingQuality = "high";
            if (crop) { ctx.scale(px, px); ctx.translate(-O, -O); } else ctx.scale(px, px);
            ctx.translate(st.cx, st.cy); ctx.rotate(st.rot * Math.PI / 180);
            ctx.drawImage(st.img, -w * k / 2, -h * k / 2, w * k, h * k);
        }
        function draw() {
            if (!st.img) return;
            clamp();
            var cv = $id("photoCanvas"), dpr = Math.min(window.devicePixelRatio || 1, 3);
            if (cv.width !== S * dpr) { cv.width = S * dpr; cv.height = S * dpr; }
            paint(cv.getContext("2d"), dpr, false);
            document.querySelectorAll("#photoDialog .vk-photo-pv").forEach(function (pv) { paint(pv.getContext("2d"), pv.width / C, true); });
            var z = $id("photoZoom"); if (z && +z.value !== st.zoom) z.value = st.zoom;
        }
        function setZoom(z) { if (!st.img) return; var old = scale(); st.zoom = Math.max(1, Math.min(4, z)); var f = scale() / old, m = S / 2; st.cx = m + (st.cx - m) * f; st.cy = m + (st.cy - m) * f; draw(); }
        function showEditor(on) {
            var ed = $id("photoEd"); if (!ed) return;
            ed.classList.toggle("has-pic", on);
            $id("photoCanvas").hidden = !on; $id("photoEmpty").hidden = on; $id("photoDragHint").hidden = !on;
            var t = $id("photoChooseText"); if (t) t.textContent = on ? "Choose another picture" : "Choose a picture";
        }
        function load(file) {
            if (!file || !/^image\//.test(file.type)) { VK.toast && VK.toast("That file isn't a picture. Pick a PNG, JPEG, WebP or GIF.", "warning"); return; }
            var img = new Image();
            img.onload = function () { st = { img: img, rot: 0, zoom: 1, cx: S / 2, cy: S / 2 }; showEditor(true); draw(); var sg = $id("photoStage"); if (sg) sg.focus(); };
            img.onerror = function () { VK.toast && VK.toast("That picture couldn't be read. Try another one.", "warning"); };
            img.src = URL.createObjectURL(file);
        }
        function reset() { st = { img: null, rot: 0, zoom: 1, cx: S / 2, cy: S / 2 }; showEditor(false); var f = $id("photoFile"); if (f) f.value = ""; var z = $id("photoZoom"); if (z) z.value = 1; }

        document.addEventListener("change", function (e) { if (e.target.id === "photoFile" && e.target.files && e.target.files[0]) load(e.target.files[0]); });
        document.addEventListener("input", function (e) { if (e.target.id === "photoZoom") setZoom(+e.target.value); });
        document.addEventListener("click", function (e) {
            var b = e.target.closest && e.target.closest("#photoDialog [data-photo]"); if (!b) return;
            var a = b.getAttribute("data-photo");
            if (!st.img) { var f = $id("photoFile"); if (f) f.click(); return; }
            if (a === "in") setZoom(st.zoom + .25); else if (a === "out") setZoom(st.zoom - .25);
            else if (a === "rotate") { st.rot = (st.rot + 90) % 360; draw(); }
            else if (a === "reset") { st.zoom = 1; st.cx = S / 2; st.cy = S / 2; draw(); }
        });
        // drag to move, wheel to zoom, arrow keys and + / - on the picture
        document.addEventListener("pointerdown", function (e) {
            var sg = e.target.closest && e.target.closest("#photoStage"); if (!sg || !st.img || e.button !== 0) return;
            e.preventDefault(); drag = { x: e.clientX, y: e.clientY, cx: st.cx, cy: st.cy, id: e.pointerId }; sg.classList.add("is-dragging");
            try { sg.setPointerCapture(e.pointerId); } catch (x) { }
        });
        document.addEventListener("pointermove", function (e) { if (!drag || e.pointerId !== drag.id) return; st.cx = drag.cx + e.clientX - drag.x; st.cy = drag.cy + e.clientY - drag.y; draw(); });
        function endDrag() { if (!drag) return; drag = null; var sg = $id("photoStage"); if (sg) sg.classList.remove("is-dragging"); }
        document.addEventListener("pointerup", endDrag); document.addEventListener("pointercancel", endDrag);
        document.addEventListener("wheel", function (e) { if (!st.img || !(e.target.closest && e.target.closest("#photoStage"))) return; e.preventDefault(); setZoom(st.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
        document.addEventListener("keydown", function (e) {
            if (!st.img || document.activeElement !== $id("photoStage")) return;
            var m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
            if (m) { e.preventDefault(); st.cx += m[0]; st.cy += m[1]; draw(); }
            else if (e.key === "+" || e.key === "=") { e.preventDefault(); setZoom(st.zoom + .1); }
            else if (e.key === "-") { e.preventDefault(); setZoom(st.zoom - .1); }
        });
        // drop a picture on the window
        ["dragenter", "dragover"].forEach(function (t) { document.addEventListener(t, function (e) { var sg = e.target.closest && e.target.closest("#photoDialog .vk-photo-ed"); if (!sg) return; e.preventDefault(); sg.classList.add("is-over"); }); });
        ["dragleave", "drop"].forEach(function (t) { document.addEventListener(t, function (e) { var sg = e.target.closest && e.target.closest("#photoDialog .vk-photo-ed"); if (!sg) return; e.preventDefault(); sg.classList.remove("is-over"); if (t === "drop" && e.dataTransfer && e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); }); });
        // Save: send only the chosen circle, as a small 256 × 256 JPEG
        document.addEventListener("submit", function (e) {
            var form = e.target; if (!form.closest || !form.closest("#photoDialog")) return;
            var by = e.submitter; if (by && (by.getAttribute("formaction") || by.getAttribute("formmethod") === "dialog")) return;
            if (!st.img) { e.preventDefault(); VK.toast && VK.toast("Pick a picture first.", "warning"); return; }
            e.preventDefault();
            var c = document.createElement("canvas"); c.width = OUT; c.height = OUT;
            var ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, OUT, OUT); paint(ctx, OUT / C, true, true);
            c.toBlob(function (blob) {
                if (!blob) return;
                try { var dt = new DataTransfer(); dt.items.add(new File([blob], "photo.jpg", { type: "image/jpeg" })); $id("photoFile").files = dt.files; } catch (x) { }
                HTMLFormElement.prototype.submit.call(form);
            }, "image/jpeg", 0.9);
        }, true);
        document.addEventListener("close", function (e) { if (e.target && e.target.id === "photoDialog") reset(); }, true);
    })();
    // ---- tooltips: our own glass tip instead of the browser's plain yellow box ----
    // Any element with a title (or data-tip) gets it. "Name: what it does" shows the name in bold, and a shortcut in
    // brackets at the end, e.g. "Bold (Ctrl+B)", shows as keys. The tip lives in the top layer, so it shows over windows too.
    (function () {
        var tip, timer, cur, lastHide = 0, canPop = typeof HTMLElement !== "undefined" && "showPopover" in HTMLElement.prototype;
        function el() {
            if (tip) return tip;
            tip = document.createElement("div"); tip.className = "vk-tip"; tip.setAttribute("role", "tooltip"); tip.id = "vkTip";
            if (canPop) tip.setAttribute("popover", "manual");
            document.body.appendChild(tip); return tip;
        }
        function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
        function html(text) {
            var keys = "", m = /\s*\(((?:Ctrl|Alt|Shift|Cmd|Esc|F\d+|Enter|Tab|Del)[^)]*)\)\s*$/i.exec(text);
            if (m) { text = text.slice(0, m.index); keys = '<span class="vk-tip-keys">' + m[1].split("+").map(function (k) { return "<kbd>" + esc(k.trim()) + "</kbd>"; }).join('<i>+</i>') + "</span>"; }
            var i = text.indexOf(": "), n = 2, j = text.indexOf(" | ");
            if (j > 0 && j < 60) { i = j; n = 3; }   // "Name | what it does" reads the same as "Name: what it does"
            var body = i > 0 && i < 60 ? "<b>" + esc(text.slice(0, i)) + "</b><span>" + esc(text.slice(i + n)) + "</span>" : "<b>" + esc(text) + "</b>";
            return '<div class="vk-tip-row"><div class="vk-tip-text">' + body + "</div>" + keys + "</div>";
        }
        function place(target) {
            var t = el(), r = target.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight, gap = 9;
            var below = r.top - h - gap < 6;
            var top = below ? r.bottom + gap : r.top - h - gap;
            var left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
            t.style.top = Math.round(top) + "px"; t.style.left = Math.round(left) + "px";
            t.style.setProperty("--ax", Math.round(Math.max(12, Math.min(w - 12, r.left + r.width / 2 - left))) + "px");
            t.classList.toggle("below", below);
        }
        function show(target) {
            var text = target.getAttribute("data-tip"); if (!text || !target.isConnected) return;
            var t = el(); t.innerHTML = html(text); t.classList.remove("on");
            // inside an open window without popover support, the tip has to live in that window to show above it
            if (!canPop) { var dlg = target.closest("dialog[open]"); (dlg || document.body).appendChild(t); }
            else { try { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); } catch (x) { } }
            t.style.display = "block"; place(target);
            requestAnimationFrame(function () { t.classList.add("on"); });
            target.setAttribute("aria-describedby", "vkTip");
        }
        function hide() {
            clearTimeout(timer); if (!tip || !cur) { cur = null; return; }
            tip.classList.remove("on"); tip.style.display = "none";
            if (canPop) try { tip.hidePopover(); } catch (x) { }
            if (cur) cur.removeAttribute("aria-describedby");
            cur = null; lastHide = Date.now();
        }
        document.addEventListener("mouseover", function (e) {
            var target = e.target.closest && e.target.closest("[title], [data-tip]");
            if (target && target.closest("[data-no-tip], svg title")) target = null;
            if (target && target.hasAttribute("title")) {
                var t = target.getAttribute("title");
                target.removeAttribute("title");
                if (t && t.trim()) { target.setAttribute("data-tip", t.trim()); if (!target.hasAttribute("aria-label") && !target.textContent.trim()) target.setAttribute("aria-label", t.trim()); }
            }
            if (target === cur) return;
            hide();
            if (!target || !target.getAttribute("data-tip")) return;
            cur = target;
            timer = setTimeout(function () { show(target); }, Date.now() - lastHide < 350 ? 40 : 380);
        });
        document.addEventListener("mouseout", function (e) { if (cur && (!e.relatedTarget || !cur.contains(e.relatedTarget))) hide(); });
        ["mousedown", "keydown", "wheel"].forEach(function (ev) { document.addEventListener(ev, hide, true); });
        window.addEventListener("scroll", hide, true); window.addEventListener("blur", hide);
        // a title set later by a script (e.g. "Show the ribbon") is picked up the next time the mouse comes over it
        VK.tip = { hide: hide };
    })();

    // a window with a message to show (e.g. "That file isn't a picture") opens by itself after the page loads
    document.addEventListener("DOMContentLoaded", function () {
        document.querySelectorAll("[data-open-on-load]").forEach(function (el) { var d = el.closest("dialog"); if (d && !d.open) d.showModal(); });
    });

    // ---- toast ----
    var toastTimer;
    // VK.toast(text, kind, options): ShankhNaad's toast in the top-right corner (toast.js), sliding in, closing by itself
    // (hover pauses it, x closes it). kind: success | info | warning | error. Without toast.js the old bottom pill is used.
    VK.toast = function (text, kind, options) {
        if (typeof window.ShowToast === "function") {
            kind = kind || (/^(couldn't|can't|not |no |that didn't|error)/i.test(text || "") ? "error" : "info");
            options = options || {};
            if (!options.duration) options.duration = kind === "error" ? 9000 : Math.max(3500, Math.min(8000, (text || "").length * 60));
            if (!options.title) options.title = { success: "Done", info: "Vaikunth Desk", warning: "Please check", error: "Not done" }[kind];
            window.ShowToast(text, kind, options);
            return;
        }
        var t = document.getElementById("toast");
        if (!t) return;
        t.textContent = text;
        t.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.hidden = true; }, Math.max(2600, Math.min(8000, text.length * 55)));
    };

    // ---- commands: every [data-cmd] button / select / colour goes to VK.onCommand(cmd, arg, el) ----
    VK.handlers = {};
    VK.on = function (cmd, fn) { VK.handlers[cmd] = fn; };
    // A text box in an open window must get the keys even when an editor put its saved selection back behind
    // the window (the browser then types nowhere). Move the caret back into the box before the key lands.
    document.addEventListener("keydown", function (e) {
        var t = e.target; if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || !t.closest || !t.closest("dialog[open]")) return;
        var s1 = window.getSelection(); if (!s1 || !s1.rangeCount) return;
        var a = s1.anchorNode; if (!a || a === t || t.contains(a) || a === t.parentNode) return;
        var el = a.nodeType === 1 ? a : a.parentNode; if (!el || !el.closest || !el.closest("[contenteditable]")) return;
        var st = t.selectionStart, en = t.selectionEnd; s1.removeAllRanges(); t.blur(); t.focus();
        try { if (st != null) t.setSelectionRange(st, en); } catch (x) { }
    }, true);
    function run(cmd, arg, el) {
        var fn = VK.handlers[cmd];
        if (fn) fn(arg, el);
        else if (VK.fallback) VK.fallback(cmd, arg, el);
    }
    document.addEventListener("mousedown", function (e) {
        // keep the text selection in the editor while clicking ribbon buttons
        if (e.target.closest(".vk-ribbon button, .vk-rb, .vk-rmenu-pop button")) e.preventDefault();
    });
    document.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-cmd]");
        if (!b || b.tagName !== "BUTTON") return;
        run(b.getAttribute("data-cmd"), b.getAttribute("data-arg"), b);
    });
    document.addEventListener("change", function (e) {
        var el = e.target;
        if (el.matches("select[data-cmd]")) run(el.getAttribute("data-cmd"), el.value, el);
        if (el.matches("input[data-cmd]:not([type=range]):not([type=color])")) run(el.getAttribute("data-cmd"), el.value, el);
        if (el.matches("input[type=color][data-color-for]")) {
            var wrap = el.closest(".vk-rcolor"), btn = wrap.querySelector("button[data-cmd]");
            wrap.style.setProperty("--swatch", el.value);
            btn.setAttribute("data-arg", el.value);
            run(btn.getAttribute("data-cmd"), el.value, btn);
        }
    });
    document.addEventListener("input", function (e) {
        if (e.target.matches("input[type=range][data-cmd=zoom]")) VK.setZoom(+e.target.value);
    });

    // ---- zoom (vk-status-bar) ----
    VK.zoom = 100;
    VK.setZoom = function (z) {
        VK.zoom = Math.max(50, Math.min(200, z));
        var r = document.querySelector("input[type=range][data-cmd=zoom]"); if (r) r.value = VK.zoom;
        var v = document.getElementById("zoomVal"); if (v) v.textContent = VK.zoom + "%";
        if (VK.onZoom) VK.onZoom(VK.zoom / 100);
    };
    VK.on("zoomIn", function () { VK.setZoom(VK.zoom + 10); });
    VK.on("zoomOut", function () { VK.setZoom(VK.zoom - 10); });
    VK.on("share", function () { var d = document.getElementById("shareDialog"); if (d) d.showModal(); });
    VK.on("shareSend", function () { VK.closeDialog(document.getElementById("shareDialog")); VK.toast("Shared. They'll get an email with the link."); });
    VK.on("fileMenu", function () { var d = document.getElementById("fileDialog"); if (d) d.showModal(); });
    VK.on("fileSave", function () {
        if (!VK.getContent) return;
        var p = VK.save(VK.getContent());
        if (p) p.then(function (res) {
            if (res && res.ok) { VK.closeDialog(document.getElementById("fileDialog")); VK.toast("Saved on the server at " + res.savedAt + "."); }
            else VK.toast((res && res.error) || "Not saved. Check your connection and try again.");
        });
    });
    VK.on("fileExport", function (arg, btn) { VK.exportFile(btn); });

    // ---- download a copy for Microsoft Office (.docx / .xlsx / .pptx) ----
    // An editor can set VK.exportLocal(fileName) to build the file in the browser (Slides does);
    // otherwise the server turns the current content into the Office file.
    VK.getContent = null;
    VK.exportLocal = null;
    VK.fileName = function () {
        var t = document.getElementById("docTitle"), name = ((t && t.value) || "Untitled").replace(/[\\/:*?"<>|]+/g, " ").trim() || "Untitled";
        return name + (document.body.dataset.ext || "");
    };
    VK.download = function (blob, name) {
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
    };
    VK.loadScript = function (src) {
        return new Promise(function (ok, fail) {
            if (document.querySelector('script[src="' + src + '"]')) return ok();
            var s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = fail; document.head.appendChild(s);
        });
    };
    var exporting = false;
    VK.exportFile = function (btn) {
        if (!VK.getContent || exporting) return;
        exporting = true;
        var name = VK.fileName();
        VK.toast("Preparing " + name + "…");
        var done = function () { exporting = false; VK.closeDialog(document.getElementById("fileDialog")); };
        var job = VK.exportLocal ? Promise.resolve(VK.exportLocal(name)) : (function () {
            var token = document.querySelector('input[name="__RequestVerificationToken"]');
            // an app may add export-only details (VK.exportContent, a promise of the JSON); otherwise the saved content
            return Promise.resolve(VK.exportContent ? VK.exportContent() : VK.getContent()).then(function (content) {
                return fetch("/" + (document.body.dataset.app || "pages") + "/editor/export", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "RequestVerificationToken": token ? token.value : "" },
                    body: JSON.stringify({ title: name.replace(/\.[a-z]+$/, ""), content: content, documentId: VK.docId || null })
                });
            }).then(function (r) {
                if (!r.ok) return r.text().then(function (t) { throw new Error(t || ("The server said " + r.status)); });
                return r.blob();
            }).then(function (blob) { VK.download(blob, name); });
        })();
        return job.then(function () { done(); VK.toast("Downloaded " + name + "."); })
            .catch(function (e) { done(); VK.toast("Couldn't make the file: " + (e && e.message ? e.message : e)); });
    };

    // ---- Save as PDF in Shashwat Reader (Pages, Workbook, Slides): each app gives VK.pdfPages() → [{ canvas, w, h }] (w, h in points) ----
    VK.sliceCanvas = function (big, pageWpx, pageHpx, tops) {
        var out = [];
        (tops || (function () { var t = [], y = 0; while (y < big.height - 4) { t.push(y); y += pageHpx; } return t; })()).forEach(function (top) {
            var c = document.createElement("canvas"); c.width = Math.round(pageWpx); c.height = Math.round(pageHpx);
            var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
            x.drawImage(big, 0, Math.round(top), Math.min(big.width, c.width), Math.min(c.height, big.height - top), 0, 0, Math.min(big.width, c.width), Math.min(c.height, big.height - top));
            out.push(c);
        });
        return out;
    };
    VK.html2canvas = function (el, opts) {
        return (window.html2canvas ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.UI/lib/html2canvas/html2canvas.min.js")).then(function () {
            var o = { scale: 2, backgroundColor: "#ffffff", logging: false, useCORS: true, ignoreElements: function (n) { return n.classList && (n.classList.contains("vk-no-pdf") || n.classList.contains("pg-leaf-no")); } };
            for (var k in opts || {}) o[k] = opts[k];
            return window.html2canvas(el, o);
        });
    };
    var toReaderBusy = false;
    VK.on("fileToReader", function () {
        if (!VK.pdfPages || toReaderBusy) { if (!VK.pdfPages) VK.toast("This app can't make a PDF yet."); return; }
        toReaderBusy = true;
        var name = ((document.getElementById("docTitle") || {}).value || "Untitled").trim() || "Untitled";
        VK.closeDialog(document.getElementById("fileDialog"));
        VK.toast("Making a PDF of " + name + "…");
        var tab = window.open("about:blank", "_blank");   // opened now, while the click still counts, so the browser lets it through
        Promise.all([Promise.resolve().then(function () { return VK.pdfPages(); }), window.PDFLib ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.UI/lib/pdflib/pdf-lib.min.js")]).then(function (r) {
            var pages = r[0], L = window.PDFLib;
            if (!pages || !pages.length) throw new Error("there is nothing to put in the PDF");
            return L.PDFDocument.create().then(function (doc) {
                doc.setTitle(name); doc.setCreator("Vaikunth Desk"); doc.setProducer("Vaikunth Desk");
                var chain = Promise.resolve();
                pages.forEach(function (pg) {
                    chain = chain.then(function () {
                        return doc.embedJpg(pg.canvas.toDataURL("image/jpeg", 0.92)).then(function (img) { doc.addPage([pg.w, pg.h]).drawImage(img, { x: 0, y: 0, width: pg.w, height: pg.h }); });
                    });
                });
                return chain.then(function () { return doc.save(); }).then(function (bytes) { return { bytes: bytes, pages: pages.length }; });
            });
        }).then(function (res) {
            var b = res.bytes, s = "", CH = 0x8000;
            for (var i = 0; i < b.length; i += CH) s += String.fromCharCode.apply(null, b.subarray(i, i + CH));
            var content = JSON.stringify({ fileName: name + ".pdf", pdf: btoa(s), sizeBytes: b.length, pages: res.pages, lastPage: 1, zoom: 0, bookmarks: [], notes: [], marks: [] });
            var token = document.querySelector('input[name="__RequestVerificationToken"]');
            var json = JSON.stringify({ documentId: null, title: name, content: content });
            var headers = { "Content-Type": "application/json", "RequestVerificationToken": token ? token.value : "" };
            var body = json.length > 65536 && window.CompressionStream ? new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).blob().then(function (z) { headers["Content-Encoding"] = "gzip"; return z; }) : Promise.resolve(json);
            return body.then(function (bd) { return fetch("/reader/editor/save", { method: "POST", headers: headers, body: bd }); }).then(function (r) { return r.json(); });
        }).then(function (res) {
            toReaderBusy = false;
            if (!res || !res.ok) throw new Error((res && res.error) || "the server didn't save it");
            var url = "/reader/editor?id=" + res.id;
            if (tab && !tab.closed) tab.location.href = url; else window.open(url, "_blank");
            VK.toast(name + ".pdf is in Shashwat Reader now, and in your Recent files.");
        }).catch(function (e) {
            toReaderBusy = false; if (tab && !tab.closed) tab.close();
            VK.toast("Couldn't make the PDF: " + (e && e.message ? e.message : e));
        });
    });

    // Opened from the home page's Download (…/editor?id=…&download=1): make the file as soon as the editor is ready
    if (/[?&]download=1\b/.test(location.search)) {
        window.addEventListener("load", function () {
            var tries = 0;
            (function go() {
                if (VK.getContent) {
                    try { var u = new URL(location.href); u.searchParams.delete("download"); history.replaceState(null, "", u); } catch (e) { }
                    VK.exportFile();
                } else if (tries++ < 40) setTimeout(go, 150);
            })();
        });
    }

    // ---- amounts in Indian words (Add-ins in all three editors) ----
    var ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    function two(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : ""); }
    function three(n) { return (n >= 100 ? ONES[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " : "") : "") + (n % 100 ? two(n % 100) : ""); }
    /** 1234567.5 → "Rupees Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven and Fifty Paise Only" (Indian grouping). */
    VK.inWords = function (v) {
        var neg = v < 0; v = Math.abs(v);
        var rupees = Math.floor(v), paise = Math.round((v - rupees) * 100); if (paise === 100) { rupees++; paise = 0; }
        var parts = [], crore = Math.floor(rupees / 10000000), rest = rupees % 10000000;
        if (crore) parts.push((crore > 999 ? VK.inWords(crore).replace(/^Rupees |\s*Only$/g, "") : three(crore)) + " Crore");
        var lakh = Math.floor(rest / 100000); rest %= 100000; if (lakh) parts.push(two(lakh) + " Lakh");
        var th = Math.floor(rest / 1000); rest %= 1000; if (th) parts.push(two(th) + " Thousand");
        if (rest) parts.push(three(rest));
        var w = (neg ? "Minus " : "") + "Rupees " + (parts.length ? parts.join(" ") : "Zero");
        if (paise) w += " and " + two(paise) + " Paise";
        return w + " Only";
    };

    // signing out takes the diagrams that were kept for offline use off this computer (work that still waits to be sent stays, for its owner only)
    document.addEventListener("submit", function (e) {
        var f = e.target; if (!f || !/\/account\/logout$/i.test(f.getAttribute("action") || "") || !window.caches || f._clean) return;
        e.preventDefault(); f._clean = true; var go = function () { if (!f._gone) { f._gone = true; f.submit(); } }; setTimeout(go, 900);
        Promise.all([caches.delete("vk-canvas-1"), new Promise(function (ok) { var r = window.indexedDB ? indexedDB.open("vk-canvas", 1) : null; if (!r) { ok(); return; } r.onupgradeneeded = function () { r.transaction.abort(); }; r.onerror = function (x) { x.preventDefault(); ok(); }; r.onsuccess = function () { var t = r.result.transaction("copy", "readwrite"); t.objectStore("copy").clear(); t.oncomplete = t.onerror = function () { r.result.close(); ok(); }; }; })]).then(go, go);
    });

    // ---- saving (the three editors call VK.save(getContent)) ----
    VK.docId = null;
    VK.saving = false;
    VK.save = function (content) {
        var state = document.getElementById("saveState"), title = document.getElementById("docTitle");
        if (state) state.innerHTML = '<i class="fa fa-refresh fa-spin"></i> Saving…';
        var token = document.querySelector('input[name="__RequestVerificationToken"]');
        var json = JSON.stringify({ documentId: VK.docId, title: title ? title.value : "Untitled", content: content });
        var headers = { "Content-Type": "application/json", "RequestVerificationToken": token ? token.value : "" };
        // a big file goes compressed (a sheet of numbers shrinks to about a tenth), so saving stays quick on a slow line
        var body = Promise.resolve(json);
        if (json.length > 65536 && window.CompressionStream && window.Response) {
            body = new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("gzip"))).blob()
                .then(function (b) { headers["Content-Encoding"] = "gzip"; return b; }, function () { return json; });
        }
        VK.saving = true;
        return body.then(function (b) {
            return fetch("/" + (document.body.dataset.app || "pages") + "/editor/save", { method: "POST", headers: headers, body: b });
        }).then(function (r) { return r.json(); }).then(function (res) {
            VK.saving = false;
            if (state) state.innerHTML = res.ok ? '<i class="fa fa-cloud"></i> Saved at ' + res.savedAt : '<i class="fa fa-exclamation-triangle"></i> Not saved';
            if (res.ok) VK.docId = res.id;
            return res;
        }).catch(function () { VK.saving = false; if (state) state.innerHTML = '<i class="fa fa-exclamation-triangle"></i> Offline'; });
    };
    // Autosave a little after the last change (never two saves at once: a new one waits for the one on its way).
    var dirtyTimer;
    VK.changed = function (getContent) {
        var state = document.getElementById("saveState");
        if (state) state.innerHTML = '<i class="fa fa-pencil"></i> Editing';
        clearTimeout(dirtyTimer);
        dirtyTimer = setTimeout(function go() {
            if (VK.saving) { dirtyTimer = setTimeout(go, 700); return; }
            VK.save(getContent());
        }, 1500);
    };
})();

/* ---- "Tell me what you want to do" (Alt+Q): finds any ribbon command by its words and runs it ---- */
(function () {
    "use strict";
    var box = document.getElementById("vkTellMe"), pop = document.getElementById("vkTellPop");
    if (!box || !pop) return;
    var index = null, hits = [], on = 0;
    document.addEventListener("vk-lang", function () { index = null; });
    function words(s) { return String(s || "").replace(/\s+/g, " ").replace(/[…▾]/g, "").trim(); }
    function build() {
        index = []; var seen = {};
        document.querySelectorAll(".vk-ribbon-panel").forEach(function (panel) {
            var key = panel.getAttribute("data-panel"), tabBtn = document.querySelector('.vk-ribbon-tab[data-tab="' + key + '"]');
            var tab = tabBtn ? words(tabBtn.textContent) : "";
            panel.querySelectorAll("button[data-cmd], select[data-cmd], .vk-rmi[data-cmd]").forEach(function (el) {
                var cmd = el.getAttribute("data-cmd"); if (!cmd || cmd === "fileMenu") return;
                var label = el.tagName === "SELECT" ? (el.getAttribute("title") || el.getAttribute("aria-label") || cmd) : words((el.querySelector("span") || el).textContent) || el.getAttribute("title") || el.getAttribute("aria-label") || "";
                label = words(label); if (!label || label.charAt(0) === "#" || label.length > 60) return;
                var tip = words(el.getAttribute("title") || el.getAttribute("aria-label") || "");
                var grp = el.closest(".vk-ribbon-group"), group = grp ? words((grp.querySelector(".vk-ribbon-group-label") || {}).textContent) : "";
                var menu = el.closest(".vk-rmenu"), menuName = "";
                if (menu && el.closest(".vk-rmenu-pop")) { var mb = menu.querySelector(".vk-rb"); menuName = mb ? words(mb.textContent) || words(mb.getAttribute("title")) : ""; }
                var k = (label + "|" + cmd + "|" + el.getAttribute("data-arg")).toLowerCase(); if (seen[k]) return; seen[k] = 1;
                var ic = el.querySelector("i[class*='fa-']");
                index.push({ el: el, label: label, tip: tip === label ? "" : tip, path: [tab, group, menuName].filter(Boolean).join(" › "), tab: key,
                    icon: ic ? ic.className.replace(/\bvk-rb-caret\b/, "") : "fa fa-bolt", hay: (label + " " + tip + " " + menuName + " " + group + " " + tab + " " + cmd + (window.VK && VK.enWords ? " " + VK.enWords(el) : "")).toLowerCase() });
            });
        });
    }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function find(q) {
        if (!index) build();
        var ws = q.toLowerCase().split(/\s+/).filter(Boolean); if (!ws.length) return [];
        return index.map(function (x) {
            if (!ws.every(function (w) { return x.hay.indexOf(w) >= 0; })) return null;
            var l = x.label.toLowerCase(), sc = 0;
            if (l === q.toLowerCase()) sc += 100; if (l.indexOf(ws[0]) === 0) sc += 40; if (l.indexOf(q.toLowerCase()) >= 0) sc += 25;
            ws.forEach(function (w) { if (l.indexOf(w) >= 0) sc += 10; if (new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(l)) sc += 5; });
            return { x: x, sc: sc - l.length / 40 };
        }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc; }).slice(0, 9).map(function (h) { return h.x; });
    }
    function draw() {
        var q = box.value.trim();
        hits = find(q); on = 0;
        if (!q) { pop.hidden = true; return; }
        pop.innerHTML = hits.length ? "<div class='vk-tellme-head'>Actions</div>" + hits.map(function (h, i) {
            return "<button type='button' role='option' class='vk-tellme-item" + (i === on ? " on" : "") + "' data-i='" + i + "'><i class='" + esc(h.icon) + "'></i><span><b>" + esc(h.label) + "</b><small>" + esc(h.path || h.tip) + "</small></span><kbd>↵</kbd></button>";
        }).join("") : "<div class='vk-tellme-none'><i class='fa fa-search'></i> Nothing found for “" + esc(q) + "”. Try a word like border, sort, chart or colour.</div>";
        pop.hidden = false;
    }
    function mark() { pop.querySelectorAll(".vk-tellme-item").forEach(function (b, i) { b.classList.toggle("on", i === on); if (i === on) b.scrollIntoView({ block: "nearest" }); }); }
    function run(h) {
        if (!h) return;
        pop.hidden = true; box.value = ""; box.blur();
        var tab = document.querySelector('.vk-ribbon-tab[data-tab="' + h.tab + '"]');
        if (tab && !tab.classList.contains("active") && !tab.hidden) tab.click();
        var rb = tab && tab.closest(".vk-ribbon"); if (rb) rb.classList.remove("vk-ribbon-folded");
        setTimeout(function () {
            if (h.el.tagName === "SELECT") { h.el.focus(); return; }
            h.el.classList.add("vk-tellme-flash"); setTimeout(function () { h.el.classList.remove("vk-tellme-flash"); }, 1200);
            h.el.click();
        }, 60);
    }
    box.addEventListener("input", draw);
    box.addEventListener("focus", function () { index = null; if (box.value.trim()) draw(); });
    box.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); on = Math.min(hits.length - 1, on + 1); mark(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); on = Math.max(0, on - 1); mark(); }
        else if (e.key === "Enter") { e.preventDefault(); run(hits[on]); }
        else if (e.key === "Escape") { e.preventDefault(); box.value = ""; pop.hidden = true; box.blur(); }
        e.stopPropagation();
    });
    pop.addEventListener("mousedown", function (e) { var b = e.target.closest("[data-i]"); if (b) { e.preventDefault(); run(hits[+b.getAttribute("data-i")]); } });
    box.addEventListener("blur", function () { setTimeout(function () { pop.hidden = true; }, 120); });
    document.addEventListener("keydown", function (e) { if (e.altKey && (e.key === "q" || e.key === "Q")) { e.preventDefault(); box.focus(); box.select(); } });
})();

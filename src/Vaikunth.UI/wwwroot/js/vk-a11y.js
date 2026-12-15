/* Vaikunth Desk · accessibility checker, shared by Pages, Workbook and Slides (v53).
   Each app registers its own rules with VKA11y.register(scan, opts); this file draws the side pane (errors, warnings,
   tips, Go to, one-click fixes), the alt-text window and the "keep checking while I work" status-bar badge.
   Own design and wording. ES5 only. */
(function () {
    "use strict";
    if (!window.VK) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function hex(c) {
        if (!c) return null; c = String(c).trim();
        var m = /^#([0-9a-f]{3})$/i.exec(c); if (m) return "#" + m[1].split("").map(function (x) { return x + x; }).join("");
        if (/^#[0-9a-f]{6}$/i.test(c)) return c;
        m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?/i.exec(c);
        if (m) { if (m[4] != null && +m[4] < .5) return null; return "#" + [m[1], m[2], m[3]].map(function (v) { return ("0" + (+v).toString(16)).slice(-2); }).join(""); }
        return null;
    }
    function lum(h) { h = hex(h); if (!h) return null; var n = parseInt(h.slice(1), 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]; }
    function contrast(a, b) { var x = lum(a), y = lum(b); if (x == null || y == null) return 21; return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    /** The colour behind an element: the nearest ancestor with a solid background, else the page colour. */
    function bgOf(el, stop, fallback) {
        while (el && el !== stop && el.nodeType === 1) { var b = hex(getComputedStyle(el).backgroundColor); if (b) return b; el = el.parentElement; }
        return hex(fallback) || "#ffffff";
    }
    var A = window.VKA11y = { hex: hex, lum: lum, contrast: contrast, bgOf: bgOf, esc: esc };
    var scanFn = null, opts = {}, items = [], filter = "all", pane = null, live = false, stat = null, ignored = {};
    try { live = localStorage.getItem("vk-a11y-live") === "1"; ignored = JSON.parse(sessionStorage.getItem("vk-a11y-ignore") || "{}"); } catch (e) { }
    var LV = { error: ["Errors", "times-circle", 0], warn: ["Warnings", "exclamation-triangle", 1], tip: ["Tips", "lightbulb-o", 2] };
    var WHY = {
        alt: "Alt text is read aloud to people who can't see the picture. Say what it shows and why it's there, in a sentence.",
        altname: "A file name tells a listener nothing. Describe what the picture shows.",
        thead: "A header row lets screen readers announce “Name, Priya” instead of just “Priya”.",
        merged: "Screen readers move cell by cell; merged cells make them lose their place.",
        hskip: "Headings are a map of the document. Skipping a level (1 → 3) makes the map look broken.",
        emptyh: "Empty headings show up as blank stops in the outline.",
        noh: "Headings let people jump straight to the part they need.",
        link: "Link text is often read on its own. “Read the 2026 price list” says more than “click here”.",
        contrast: "About one person in twelve has some trouble telling colours apart. Aim for 4.5:1, or 3:1 for big text.",
        blank: "Screen readers say “blank” for every empty line.",
        float: "Objects that float are read where they sit in the file, which may not match where they appear.",
        small: "Small text is hard to read on screen and on paper.",
        title: "The title is the first thing a screen reader says.",
        sheetname: "“Sheet3” tells nobody what's inside. Short clear names help everyone.",
        slidetitle: "Slide titles are how people find their way around a deck, by ear or by sight.",
        dupetitle: "Two slides with the same title sound the same in a list of slides.",
        order: "Screen readers read boxes in the order they were added, not the order you see.",
        blankcells: "A table with empty cells can sound like missing data.",
        hidden: "Hidden content can surprise people who use a screen reader."
    };
    A.why = function (rule, text) { WHY[rule] = text; };

    function rescan() {
        if (!scanFn) return [];
        var all = []; try { all = scanFn() || []; } catch (e) { if (window.console) console.warn("accessibility check", e); }
        items = all.filter(function (x) { return !ignored[x.rule + "|" + x.title + "|" + (x.key || x.text)]; });
        items.sort(function (a, b) { return LV[a.level][2] - LV[b.level][2]; });
        paintStat();
        return items;
    }
    function paintStat() {
        if (!stat) return;
        stat.hidden = !live;
        var e = items.filter(function (x) { return x.level === "error"; }).length, w = items.filter(function (x) { return x.level === "warn"; }).length;
        stat.className = "vka-stat " + (e ? "bad" : w ? "warn" : "good");
        stat.innerHTML = "<i class='fa fa-universal-access'></i> " + (e || w ? "Accessibility: " + (e + w) + " to look at" : "Accessibility: good to go");
    }
    function ensurePane() {
        if (pane) return pane;
        pane = document.createElement("aside"); pane.className = "vka-pane vk-no-pdf"; pane.hidden = true; pane.setAttribute("aria-label", "Accessibility");
        pane.innerHTML = "<div class='vka-head'><span class='vka-ic'><i class='fa fa-universal-access'></i></span><b>Accessibility</b><button type='button' class='vka-x' data-vka='close' title='Close'><i class='fa fa-times'></i></button></div>" +
            "<div class='vka-sum'></div><div class='vka-list' role='list'></div>" +
            "<div class='vka-foot'><label><input type='checkbox' class='vka-live'" + (live ? " checked" : "") + "/> Keep checking while I work</label><button type='button' class='vka-again' data-vka='again'><i class='fa fa-refresh'></i> Check again</button></div>";
        document.body.appendChild(pane);
        pane.addEventListener("click", function (e) {
            var b = e.target.closest("[data-vka]"); if (!b) return;
            var k = b.getAttribute("data-vka"), x = items[+b.getAttribute("data-i")];
            if (k === "close") { pane.hidden = true; document.body.classList.remove("vka-open"); return; }
            if (k === "again") { draw(); return; }
            if (k === "filter") { filter = b.getAttribute("data-f"); draw(true); return; }
            if (k === "open") { var row = b.closest(".vka-item"); row.classList.toggle("open"); return; }
            if (!x) return;
            if (k === "go" && opts.go) opts.go(x);
            if (k === "ignore") { ignored[x.rule + "|" + x.title + "|" + (x.key || x.text)] = 1; try { sessionStorage.setItem("vk-a11y-ignore", JSON.stringify(ignored)); } catch (er) { } draw(); }
            if (k === "fix" && opts.fix) { if (opts.go) opts.go(x); opts.fix(x, function (keepOpen) { setTimeout(function () { draw(); if (!keepOpen) VK.toast("Fixed.", "success"); }, 60); }); }
        });
        pane.querySelector(".vka-live").addEventListener("change", function (e) { live = e.target.checked; try { localStorage.setItem("vk-a11y-live", live ? "1" : "0"); } catch (er) { } ensureStat(); rescan(); });
        return pane;
    }
    function draw(noScan) {
        ensurePane(); if (!noScan) rescan();
        var n = { error: 0, warn: 0, tip: 0 }; items.forEach(function (x) { n[x.level]++; });
        pane.querySelector(".vka-sum").innerHTML = "<button type='button' data-vka='filter' data-f='all' class='" + (filter === "all" ? "on" : "") + "'>All <b>" + items.length + "</b></button>" + Object.keys(LV).map(function (k) { return "<button type='button' data-vka='filter' data-f='" + k + "' class='lv-" + k + (filter === k ? " on" : "") + "'><i class='fa fa-" + LV[k][1] + "'></i> " + LV[k][0] + " <b>" + n[k] + "</b></button>"; }).join("");
        var shown = items.map(function (x, i) { return [x, i]; }).filter(function (p) { return filter === "all" || p[0].level === filter; });
        var list = pane.querySelector(".vka-list");
        if (!items.length) { list.innerHTML = "<div class='vka-ok'><span><i class='fa fa-check'></i></span><b>Good to go</b><p>We didn't find anything that would get in the way of people with disabilities. Pictures have descriptions, headings are in order and colours are readable.</p></div>"; return; }
        if (!shown.length) { list.innerHTML = "<p class='vka-none'>Nothing in this group.</p>"; return; }
        var groups = [], seen = {};
        shown.forEach(function (p) { var g = p[0].level + "|" + p[0].title; if (!seen[g]) { seen[g] = { x: p[0], list: [] }; groups.push(seen[g]); } seen[g].list.push(p); });
        list.innerHTML = groups.map(function (g) {
            var lv = LV[g.x.level];
            return "<div class='vka-grp lv-" + g.x.level + "'><div class='vka-gh'><i class='fa fa-" + lv[1] + "'></i><b>" + esc(g.x.title) + "</b><span class='vka-n'>" + g.list.length + "</span></div>" +
                (WHY[g.x.rule] ? "<p class='vka-why'>" + esc(WHY[g.x.rule]) + "</p>" : "") +
                g.list.map(function (p) {
                    var x = p[0], i = p[1], fl = x.fix && opts.fixLabel && opts.fixLabel[x.fix];
                    return "<div class='vka-item' role='listitem'><span class='vka-t'>" + esc(x.text) + (x.where ? "<small>" + esc(x.where) + "</small>" : "") + "</span><span class='vka-b'>" +
                        (x.el || x.loc ? "<button type='button' data-vka='go' data-i='" + i + "' title='Show me'><i class='fa fa-crosshairs'></i></button>" : "") +
                        (fl ? "<button type='button' class='fix' data-vka='fix' data-i='" + i + "'>" + esc(fl) + "</button>" : "") +
                        "<button type='button' data-vka='ignore' data-i='" + i + "' title='Ignore this one'><i class='fa fa-eye-slash'></i></button></span></div>";
                }).join("") + "</div>";
        }).join("");
    }
    function open() { ensurePane(); var rb = document.querySelector(".vk-ribbon:not([hidden])"), rr = rb && rb.getBoundingClientRect(); pane.style.top = (rr && rr.bottom > 60 && rr.bottom < innerHeight / 2 ? rr.bottom + 10 : 120) + "px"; pane.hidden = false; document.body.classList.add("vka-open"); filter = "all"; draw(); }
    A.open = open; A.refresh = function () { if (pane && !pane.hidden) draw(); else rescan(); };
    function ensureStat() {
        if (stat) { paintStat(); return; }
        var host = document.querySelector(".vk-status .vk-status-left") || document.querySelector(".vk-status"); if (!host) return;
        stat = document.createElement("button"); stat.type = "button"; stat.className = "vka-stat"; stat.title = "Accessibility: click to see what to fix";
        stat.addEventListener("click", open); host.appendChild(stat); paintStat();
    }
    /** An app hands over its rules. */
    A.register = function (scan, o) {
        scanFn = scan; opts = o || {};
        VK.on("a11y", open);
        VK.on("a11yPane", open);
        var wt = 0;
        if (opts.watch) opts.watch(function () { if (!live && (!pane || pane.hidden)) return; clearTimeout(wt); wt = setTimeout(function () { if (pane && !pane.hidden) draw(); else rescan(); }, 50); });
        setTimeout(function () { ensureStat(); if (live) rescan(); }, 1500);
    };
    /** Asks for alt text (or "decorative"); cb(text, decorative). */
    A.askAlt = function (cur, cb) {
        var d = document.createElement("div"); d.className = "vka-alt-back";
        d.innerHTML = "<div class='vka-alt' role='dialog' aria-label='Alt text'><div class='vka-head'><span class='vka-ic'><i class='fa fa-picture-o'></i></span><b>Alt text</b><button type='button' class='vka-x' data-x='1' title='Close'><i class='fa fa-times'></i></button></div>" +
            "<p class='vka-why'>How would you describe this to someone who can't see it? One or two sentences: what it shows and why it matters.</p>" +
            "<textarea rows='4' maxlength='400' placeholder='e.g. Bar chart: sales grew from ₹2 lakh in April to ₹5 lakh in June'>" + esc(cur || "") + "</textarea>" +
            "<label class='vka-deco'><input type='checkbox'/> Only decoration (screen readers skip it)</label>" +
            "<div class='vka-alt-btns'><button type='button' class='vk-btn vk-btn-light' data-x='1'>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-ok='1'>Save</button></div></div>";
        document.body.appendChild(d);
        var ta = d.querySelector("textarea"), ck = d.querySelector(".vka-deco input");
        ck.addEventListener("change", function () { ta.disabled = ck.checked; });
        setTimeout(function () { ta.focus(); }, 30);
        function close() { d.remove(); }
        d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-x]")) close(); else if (e.target.closest("[data-ok]")) { var t = ta.value.trim(); if (!t && !ck.checked) { ta.focus(); return; } close(); cb(t, ck.checked); } });
        d.addEventListener("keydown", function (e) { e.stopPropagation(); if (e.key === "Escape") close(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) d.querySelector("[data-ok]").click(); });
    };
})();

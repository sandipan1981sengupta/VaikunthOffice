/* Vaikunth Desk · modern fields everywhere (v46).
   Every native <select> and date box in every app is shown as the suite's modern dropdown (with search on long
   lists) and modern date picker. The native element stays in the page, hidden, and keeps the value, so every
   existing script that reads .value or listens for "change" works unchanged. Opt out with data-native.
   No libraries; ES5. */
(function () {
    "use strict";
    if (window.VKFields) return;
    var DONE = "vkxDone", open = null;
    // the modern date pickers (and their calendar popups: month list, year box) keep their own look
    function skip(el) {
        return el.hasAttribute("data-native") || (el.tagName === "SELECT" && (el.multiple || el.size > 1)) || el.closest("[data-native],.modern-dropdown,.modern-dropdown-with-label,.vkx-dd,.flatpickr-calendar,.modern-datepicker,.modern-datepicker-with-label,.modern-month-year-picker") ||
            /(^|\s)(flatpickr-|numInput|cur-year)/.test(el.className || "");
    }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function fire(el) { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }
    var CHEV = "<svg class='vkx-arrow' width='12' height='12' viewBox='0 0 12 12' fill='none'><path d='M2.5 4.5L6 8L9.5 4.5' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>";

    // ------------------------------------------------------------------ the popup layer (on <body>, so dialogs never clip it)
    var pop = document.createElement("div"); pop.className = "vkx-pop"; pop.hidden = true; pop.setAttribute("role", "listbox");
    function mountPop() { if (!pop.parentNode && document.body) document.body.appendChild(pop); }
    function closePop() { if (open) { open.box.classList.remove("open"); open = null; } pop.hidden = true; pop.innerHTML = ""; }
    function place(anchor, minW) {
        var r = anchor.getBoundingClientRect();
        pop.style.minWidth = Math.max(minW || 0, r.width) + "px"; pop.style.left = "0px"; pop.style.top = "0px"; pop.hidden = false;
        // a dialog shown with showModal() sits in the top layer: the list has to live inside it to be seen above it
        var dlg = anchor.closest("dialog[open]"); if (dlg && pop.parentNode !== dlg) dlg.appendChild(pop); else if (!dlg && pop.parentNode !== document.body) document.body.appendChild(pop);
        var w = pop.offsetWidth, h = pop.offsetHeight, below = innerHeight - r.bottom - 8, top = r.bottom + 6;
        if (h > below && r.top > below) top = Math.max(8, r.top - h - 6);
        var left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
        pop.style.left = left + "px"; pop.style.top = top + "px";
        // inside a moved or animated window "fixed" is measured from that window: correct by what we see
        var g = pop.getBoundingClientRect();
        if (Math.abs(g.left - left) > .5 || Math.abs(g.top - top) > .5) { pop.style.left = (2 * left - g.left) + "px"; pop.style.top = (2 * top - g.top) + "px"; }
    }
    document.addEventListener("mousedown", function (e) { if (open && !pop.contains(e.target) && !open.box.contains(e.target)) closePop(); }, true);
    document.addEventListener("scroll", function (e) { if (open && !pop.contains(e.target)) closePop(); }, true);
    window.addEventListener("resize", closePop);

    // ------------------------------------------------------------------ dropdowns
    function label(sel) { var o = sel.options[sel.selectedIndex]; return o ? o.text : (sel.getAttribute("placeholder") || "Pick one"); }
    function sync(sel) { var b = sel[DONE]; if (!b) return; b.querySelector(".vkx-selected").textContent = label(sel); b.classList.toggle("vkx-disabled", sel.disabled); b.querySelector(".vkx-toggle").disabled = sel.disabled; }
    function listHtml(sel, q) {
        var h = "", n = 0, grp = null;
        [].forEach.call(sel.options, function (o, i) {
            if (o.hidden) return;
            if (q && o.text.toLowerCase().indexOf(q) < 0) return;
            var g = o.parentNode.tagName === "OPTGROUP" ? o.parentNode.label : null;
            if (g !== grp) { grp = g; if (g) h += "<div class='vkx-group'>" + esc(g) + "</div>"; }
            var st = o.getAttribute("style") || ""; var ff = /font-family/.test(st) ? " style='" + esc(st) + "'" : "";
            h += "<div class='vkx-opt" + (i === sel.selectedIndex ? " on" : "") + (o.disabled ? " off" : "") + "' data-i='" + i + "' role='option'" + ff + "><span>" + esc(o.text) + "</span>" + (i === sel.selectedIndex ? "<i class='vkx-tick'></i>" : "") + "</div>";
            n++;
        });
        return n ? h : "<div class='vkx-none'>No matches found</div>";
    }
    function openList(sel) {
        mountPop(); var box = sel[DONE];
        if (open && open.el === sel) { closePop(); return; }
        closePop(); open = { el: sel, box: box }; box.classList.add("open");
        var many = sel.options.length > 8;
        pop.className = "vkx-pop vkx-ddpop";
        pop.innerHTML = (many ? "<div class='vkx-search-wrap'><input type='text' class='vkx-search' placeholder='Search…' autocomplete='off' /></div>" : "") + "<div class='vkx-list'>" + listHtml(sel, "") + "</div>";
        place(box.querySelector(".vkx-toggle"), 160);
        var on = pop.querySelector(".vkx-opt.on"); if (on) on.scrollIntoView({ block: "nearest" });
        var s = pop.querySelector(".vkx-search");
        if (s) {
            setTimeout(function () { s.focus(); }, 0);
            s.addEventListener("input", function () { pop.querySelector(".vkx-list").innerHTML = listHtml(sel, s.value.trim().toLowerCase()); });
            s.addEventListener("keydown", keys);
        }
    }
    function choose(i) {
        if (!open || open.kind) return; var sel = open.el, o = sel.options[i]; if (!o || o.disabled) return;
        var changed = sel.selectedIndex !== i; sel.selectedIndex = i; sync(sel); closePop();
        sel[DONE].querySelector(".vkx-toggle").focus();
        if (changed) fire(sel);
    }
    function keys(e) {
        if (!open || open.kind) return;
        var opts = [].slice.call(pop.querySelectorAll(".vkx-opt:not(.off)")), cur = pop.querySelector(".vkx-opt.hot") || pop.querySelector(".vkx-opt.on"), k = opts.indexOf(cur);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); k = Math.max(0, Math.min(opts.length - 1, k + (e.key === "ArrowDown" ? 1 : -1))); opts.forEach(function (o) { o.classList.remove("hot"); }); if (opts[k]) { opts[k].classList.add("hot"); opts[k].scrollIntoView({ block: "nearest" }); } }
        else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); var t = cur || opts[0]; if (t) choose(+t.getAttribute("data-i")); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); var b = open.box; closePop(); b.querySelector("button").focus(); }
    }
    pop.addEventListener("mousedown", function (e) { if (!e.target.closest(".vkx-search")) e.preventDefault(); });
    pop.addEventListener("click", function (e) {
        var o = e.target.closest(".vkx-opt"); if (o) { choose(+o.getAttribute("data-i")); return; }
        var d = e.target.closest("[data-d]"); if (d && open && open.kind === "date") { setDate(open.el, d.getAttribute("data-d")); return; }
        var m = e.target.closest("[data-m]"); if (m && open && open.kind === "date") { open.view = shift(open.view, +m.getAttribute("data-m")); drawCal(); }
    });
    function enhanceSelect(sel) {
        if (sel[DONE] || skip(sel)) return;
        var box = document.createElement("div");
        box.className = "vkx-dd"; if (sel.className) box.className += " vkx-from-" + sel.className.split(/\s+/)[0];
        var w = sel.style.width || sel.getAttribute("width"); if (w) box.style.width = w;
        if (sel.closest(".vk-ribbon,.vk-rmenu-pop,.vk-status")) box.classList.add("vkx-compact");
        box.innerHTML = "<button type='button' class='vkx-toggle' aria-haspopup='listbox'" + (sel.id ? " aria-labelledby='" + esc(sel.id) + "'" : "") + "><span class='vkx-selected'></span>" + CHEV + "</button>";
        sel.parentNode.insertBefore(box, sel); box.appendChild(sel);
        sel.classList.add("vkx-native"); sel.tabIndex = -1; sel[DONE] = box;
        var t = box.querySelector(".vkx-toggle");
        t.addEventListener("click", function () { if (!sel.disabled) openList(sel); });
        t.addEventListener("keydown", function (e) {
            if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") { if (!open || open.el !== sel) { e.preventDefault(); openList(sel); } else keys(e); }
            else if (open && open.el === sel) keys(e);
        });
        // a <label for="id"> click opens the list, like the native one focuses
        sel.addEventListener("focus", function () { t.focus(); });
        sel.addEventListener("change", function () { sync(sel); });
        new MutationObserver(function () { sync(sel); }).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
        sync(sel);
    }

    // ------------------------------------------------------------------ date boxes: a calendar of our own
    var MONTHS = [], DAYS = [];
    (function () { for (var m = 0; m < 12; m++) MONTHS.push(new Date(2026, m, 1).toLocaleString(undefined, { month: "long" })); for (var d = 0; d < 7; d++) DAYS.push(new Date(2026, 1, 2 + d).toLocaleString(undefined, { weekday: "short" }).slice(0, 2)); })();
    function iso(d) { return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
    function parse(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
    function shift(v, n) { return new Date(v.getFullYear(), v.getMonth() + n, 1); }
    function nice(v) { var d = parse(v); return d ? d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : ""; }
    function syncDate(inp) { var b = inp[DONE]; if (!b) return; var t = nice(inp.value); var s = b.querySelector(".vkx-selected"); s.textContent = t || inp.getAttribute("placeholder") || "Pick a date"; s.classList.toggle("vkx-ph", !t); b.classList.toggle("vkx-disabled", inp.disabled); }
    function drawCal() {
        var v = open.view, sel = parse(open.el.value), today = iso(new Date()), first = new Date(v.getFullYear(), v.getMonth(), 1), off = (first.getDay() + 6) % 7, h = "";
        var min = open.el.min, max = open.el.max;
        h += "<div class='vkx-cal-head'><button type='button' data-m='-12' title='Year before'>«</button><button type='button' data-m='-1' title='Month before'>‹</button><b>" + MONTHS[v.getMonth()] + " " + v.getFullYear() + "</b><button type='button' data-m='1' title='Next month'>›</button><button type='button' data-m='12' title='Next year'>»</button></div><div class='vkx-cal-grid'>";
        DAYS.forEach(function (d) { h += "<span class='vkx-dow'>" + esc(d) + "</span>"; });
        for (var i = 0; i < 42; i++) {
            var d = new Date(v.getFullYear(), v.getMonth(), 1 - off + i), k = iso(d), out = d.getMonth() !== v.getMonth(), bad = (min && k < min) || (max && k > max);
            h += "<button type='button' class='vkx-day" + (out ? " out" : "") + (k === today ? " today" : "") + (sel && k === iso(sel) ? " on" : "") + "'" + (bad ? " disabled" : " data-d='" + k + "'") + ">" + d.getDate() + "</button>";
        }
        h += "</div><div class='vkx-cal-foot'><button type='button' data-d='" + today + "'>Today</button>" + (open.el.required ? "" : "<button type='button' data-d=''>Clear</button>") + "</div>";
        pop.innerHTML = h;
    }
    function setDate(inp, v) { var ch = inp.value !== v; setVal.call(inp, v); syncDate(inp); closePop(); if (ch) fire(inp); }
    function openCal(inp) {
        mountPop(); if (open && open.el === inp) { closePop(); return; }
        closePop(); var box = inp[DONE]; open = { el: inp, box: box, kind: "date", view: parse(inp.value) || new Date() }; open.view = new Date(open.view.getFullYear(), open.view.getMonth(), 1);
        box.classList.add("open"); pop.className = "vkx-pop vkx-calpop"; drawCal(); place(box.querySelector(".vkx-toggle"), 270);
    }
    function enhanceDate(inp) {
        if (inp[DONE] || skip(inp)) return;
        var box = document.createElement("div"); box.className = "vkx-dd vkx-date";
        if (inp.style.width) box.style.width = inp.style.width;
        box.innerHTML = "<button type='button' class='vkx-toggle'><span class='vkx-selected'></span><svg class='vkx-cal-ico' width='15' height='15' viewBox='0 0 16 16' fill='none'><rect x='1.5' y='2.5' width='13' height='12' rx='2.5' stroke='currentColor' stroke-width='1.4'/><path d='M1.5 6.5h13M5 1v3M11 1v3' stroke='currentColor' stroke-width='1.4' stroke-linecap='round'/></svg></button>";
        inp.parentNode.insertBefore(box, inp); box.appendChild(inp);
        inp.classList.add("vkx-native"); inp.tabIndex = -1; inp[DONE] = box;
        var t = box.querySelector(".vkx-toggle");
        t.addEventListener("click", function () { if (!inp.disabled) openCal(inp); });
        t.addEventListener("keydown", function (e) { if (e.key === "Escape" && open) { e.stopPropagation(); closePop(); } });
        inp.addEventListener("change", function () { syncDate(inp); });
        syncDate(inp);
    }

    // ------------------------------------------------------------------ values set by code keep the modern face in step
    var setVal = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    (function () {
        var sv = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value"), si = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "selectedIndex"), iv = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
        Object.defineProperty(HTMLSelectElement.prototype, "value", { configurable: true, enumerable: sv.enumerable, get: sv.get, set: function (v) { sv.set.call(this, v); if (this[DONE]) sync(this); } });
        Object.defineProperty(HTMLSelectElement.prototype, "selectedIndex", { configurable: true, enumerable: si.enumerable, get: si.get, set: function (v) { si.set.call(this, v); if (this[DONE]) sync(this); } });
        Object.defineProperty(HTMLInputElement.prototype, "value", { configurable: true, enumerable: iv.enumerable, get: iv.get, set: function (v) { iv.set.call(this, v); if (this[DONE]) syncDate(this); } });
    })();

    // ------------------------------------------------------------------ find them now and whenever a window or panel adds one
    function scan(root) {
        if (!root || !root.querySelectorAll) return;
        if (root.tagName === "SELECT") enhanceSelect(root); else if (root.tagName === "INPUT" && root.type === "date") enhanceDate(root);
        [].forEach.call(root.querySelectorAll("select"), enhanceSelect);
        [].forEach.call(root.querySelectorAll("input[type=date]"), enhanceDate);
    }
    var queued = [], tick = 0;
    new MutationObserver(function (ms) {
        ms.forEach(function (m) { [].forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1 && n !== pop && !pop.contains(n)) queued.push(n); }); });
        if (queued.length && !tick) tick = requestAnimationFrame(function () { tick = 0; var q = queued; queued = []; q.forEach(function (n) { if (n.isConnected) scan(n); }); });
    }).observe(document.documentElement, { childList: true, subtree: true });
    function start() { mountPop(); scan(document.body); }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
    window.VKFields = { scan: scan, sync: function (el) { if (el.tagName === "SELECT") sync(el); else syncDate(el); } };
})();

/* Vaikunth Desk · one look for every field.
   The taghelper controls (modern-dropdown-with-label, modern-datepicker-with-label) draw themselves. This file gives the
   same drop-down and the same date picker to every plain <select> and date box: the ones written with native="true" and
   the ones the scripts make. The plain field stays in the page, hidden, and keeps the value (dates as yyyy-mm-dd), so
   scripts that read .value or listen for "change" work unchanged. Opt out with data-native. ES5; dates use flatpickr. */
(function () {
    "use strict";
    if (window.VKFields) return;
    var DONE = "vkxDone", open = null;
    // the modern date pickers (and their calendar popups: month list, year box) keep their own look
    function skip(el) {
        return el.hasAttribute("data-native") || (el.tagName === "SELECT" && (el.multiple || el.size > 1)) || el.closest("[data-native],.modern-dropdown,.modern-dropdown-with-label,.vkx-dd,.flatpickr-calendar,.modern-datepicker,.modern-datepicker-with-label,.mdpwl-field,.modern-month-year-picker") ||
            /(^|\s)(flatpickr-|numInput|cur-year)/.test(el.className || "");
    }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function fire(el) { el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }
    var CHEV = "<svg class='vkx-arrow ddwl-arrow' width='12' height='12' viewBox='0 0 12 12' fill='none'><path d='M2.5 4.5L6 8L9.5 4.5' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'/></svg>";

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
    function sync(sel) { var b = sel[DONE]; if (!b) return; b.querySelector(".vkx-selected").textContent = label(sel); b.classList.toggle("vkx-empty", sel.selectedIndex < 0); b.classList.toggle("vkx-disabled", sel.disabled); b.querySelector(".vkx-toggle").disabled = sel.disabled; }
    function listHtml(sel, q) {
        var h = "", n = 0, grp = null;
        [].forEach.call(sel.options, function (o, i) {
            if (o.hidden) return;
            if (q && o.text.toLowerCase().indexOf(q) < 0) return;
            var g = o.parentNode.tagName === "OPTGROUP" ? o.parentNode.label : null;
            if (g !== grp) { grp = g; if (g) h += "<li class='vkx-group'>" + esc(g) + "</li>"; }
            var st = o.getAttribute("style") || ""; var ff = /font-family/.test(st) ? " style='" + esc(st) + "'" : "";
            h += "<li class='vkx-opt ddwl-option" + (i === sel.selectedIndex ? " on selected" : "") + (o.disabled ? " off" : "") + "' data-i='" + i + "' role='option'" + ff + ">" + (esc(o.text) || "&nbsp;") + "</li>";
            n++;
        });
        return n ? h : "<li class='ddwl-no-results'>No matches found</li>";
    }
    function openList(sel) {
        mountPop(); var box = sel[DONE];
        if (open && open.el === sel) { closePop(); return; }
        closePop(); open = { el: sel, box: box }; box.classList.add("open");
        var many = sel.options.length > 3;
        pop.className = "vkx-pop ddwl-menu";
        pop.innerHTML = (many ? "<div class='ddwl-search-wrap'><input type='text' class='vkx-search ddwl-search' placeholder='🔍 Search...' autocomplete='off' /></div>" : "") + "<ul class='vkx-list ddwl-options'>" + listHtml(sel, "") + "</ul>";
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
        if (!open) return; var sel = open.el, o = sel.options[i]; if (!o || o.disabled) return;
        var changed = sel.selectedIndex !== i; sel.selectedIndex = i; sync(sel); closePop();
        sel[DONE].querySelector(".vkx-toggle").focus();
        if (changed) fire(sel);
    }
    function keys(e) {
        if (!open) return;
        var opts = [].slice.call(pop.querySelectorAll(".vkx-opt:not(.off)")), cur = pop.querySelector(".vkx-opt.hot") || pop.querySelector(".vkx-opt.on"), k = opts.indexOf(cur);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); k = Math.max(0, Math.min(opts.length - 1, k + (e.key === "ArrowDown" ? 1 : -1))); opts.forEach(function (o) { o.classList.remove("hot"); }); if (opts[k]) { opts[k].classList.add("hot"); opts[k].scrollIntoView({ block: "nearest" }); } }
        else if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); var t = cur && opts.indexOf(cur) >= 0 ? cur : opts[0]; if (t) choose(+t.getAttribute("data-i")); }
        else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); var b = open.box; closePop(); b.querySelector("button").focus(); }
    }
    pop.addEventListener("mousedown", function (e) { if (!e.target.closest(".vkx-search")) e.preventDefault(); });
    pop.addEventListener("click", function (e) {
        var o = e.target.closest(".vkx-opt"); if (o) { choose(+o.getAttribute("data-i")); return; }
    });
    function enhanceSelect(sel) {
        if (sel[DONE] || skip(sel)) return;
        var box = document.createElement("div");
        box.className = "vkx-dd"; if (sel.className) box.className += " vkx-from-" + sel.className.split(/\s+/)[0];
        var w = sel.style.width || sel.getAttribute("width"); if (w) box.style.width = w;
        if (sel.closest(".vk-ribbon,.vk-rmenu-pop,.vk-status")) box.classList.add("vkx-compact");
        var small = box.classList.contains("vkx-compact");   // on the ribbon it stays as low as the buttons beside it
        box.innerHTML = "<button type='button' class='vkx-toggle" + (small ? "" : " ddwl-toggle") + "' aria-haspopup='listbox'" + (sel.id ? " aria-labelledby='" + esc(sel.id) + "'" : "") + "><span class='vkx-selected ddwl-selected'></span>" + CHEV + "</button>";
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

    // ------------------------------------------------------------------ date boxes: the field and calendar of modern-datepicker-with-label
    var dateNo = 0;
    function parse(v) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v || ""); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
    function iso(d) { return d.getFullYear() + "-" + (d.getMonth() < 9 ? "0" : "") + (d.getMonth() + 1) + "-" + (d.getDate() < 10 ? "0" : "") + d.getDate(); }
    function syncDate(inp) {
        var b = inp[DONE]; if (!b) return; var fp = b.fp, d = parse(inp.value);
        if (d) fp.setDate(d, false); else if (fp.input.value) fp.clear(false);
        fp.input.disabled = inp.disabled; b.classList.toggle("mdpwl-disabled", inp.disabled); fp.set("clickOpens", !inp.disabled);
        b.classList.toggle("has-value", !!d && !inp.required && !inp.disabled);
    }
    function enhanceDate(inp) {
        if (inp[DONE] || skip(inp) || !window.flatpickr) return;
        var box = document.createElement("div"), id = (inp.id || "vkxDate" + (++dateNo)) + "_shown", dlg = inp.closest("dialog"), ph = inp.getAttribute("placeholder");
        box.className = "vkx-date mdpwl-field"; if (inp.style.width) box.style.width = inp.style.width;
        box.innerHTML = "<input type='text' id='" + esc(id) + "' class='mdpwl-input' readonly placeholder='" + esc(ph || "dd-mm-yyyy") + "'" + (inp.title ? " title='" + esc(inp.title) + "'" : "") + " />" +
            "<button type='button' class='vkx-clear' tabindex='-1' title='Clear the date' aria-label='Clear the date'><svg width='14' height='14' viewBox='0 0 16 16' fill='none'><path d='M3 3L13 13M13 3L3 13' stroke='currentColor' stroke-width='1.6' stroke-linecap='round'/></svg></button>" +
            "<span class='mdpwl-icon'><i class='bi bi-calendar3'></i></span>";
        inp.parentNode.insertBefore(box, inp); box.appendChild(inp);
        inp.classList.add("vkx-native"); inp.tabIndex = -1;
        var face = box.firstChild;
        if (window.jQuery) jQuery(face).data("mdpwl-inited", true);   // the control's own start-up must not set it up a second time
        function float(a, b, fp) { if (dlg && window.mdpwlFloat) mdpwlFloat(a, b, fp); }
        var opt = {
            disableMobile: true, dateFormat: "d-m-Y", allowInput: false, clickOpens: !inp.disabled,
            onOpen: [function (a, b, fp) { fp.set("minDate", parse(inp.min) || undefined); fp.set("maxDate", parse(inp.max) || undefined); }, float],
            onMonthChange: float, onYearChange: float,
            onChange: function (ds) { var v = ds[0] ? iso(ds[0]) : ""; if (inp.value === v) return; setVal.call(inp, v); syncDate(inp); fire(inp); }
        };
        if (dlg) { opt.appendTo = dlg; opt.position = function (fp) { float([], "", fp); }; }   // a window is in the top layer: its calendar lives inside it
        box.fp = flatpickr(face, opt); inp[DONE] = box;
        box.querySelector(".mdpwl-icon").addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); if (!inp.disabled) box.fp.open(); });
        box.querySelector(".vkx-clear").addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); box.fp.clear(); });
        // <label for="id"> points at the hidden box: send the click to the one that shows
        if (inp.id) [].forEach.call(document.querySelectorAll("label[for='" + inp.id.replace(/'/g, "") + "']"), function (l) { l.htmlFor = id; });
        inp.addEventListener("focus", function () { face.focus(); });
        inp.addEventListener("change", function () { syncDate(inp); });
        new MutationObserver(function () { syncDate(inp); }).observe(inp, { attributes: true, attributeFilter: ["disabled", "required"] });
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

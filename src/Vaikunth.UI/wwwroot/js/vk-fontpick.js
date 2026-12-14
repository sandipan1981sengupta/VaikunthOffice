/* Vaikunth Desk · font picker: the ribbon's font box opens a list where every font is shown in its own look,
   theme fonts on top, then every font this computer has (from a list of common fonts, checked one by one, and on
   request the full list the browser can read). Works for any <select data-cmd="font|fontName">. ES5 only. */
(function () {
    "use strict";
    if (!window.VK) return;
    var COMMON = ("Inter,Arial,Arial Black,Arial Narrow,Bahnschrift,Book Antiqua,Bookman Old Style,Calibri,Calibri Light,Cambria,Candara,Century Gothic,Comic Sans MS,Consolas,Constantia,Corbel,Courier New," +
        "Ebrima,Franklin Gothic Medium,Gabriola,Garamond,Georgia,Gill Sans MT,Helvetica,Impact,Lucida Console,Lucida Sans Unicode,Microsoft Sans Serif,Mangal,Nirmala UI,Palatino Linotype,Rockwell," +
        "Segoe Print,Segoe Script,Segoe UI,Segoe UI Light,Segoe UI Semibold,Sitka Text,Sylfaen,Tahoma,Times New Roman,Trebuchet MS,Verdana,Lora,Montserrat,Roboto,Open Sans,Noto Sans,Noto Serif," +
        "Noto Sans Devanagari,Noto Sans Bengali,Ubuntu,DejaVu Sans,DejaVu Serif,Liberation Sans,Liberation Serif,Carlito,Caladea,Menlo,Monaco,Avenir,Futura,Optima,Baskerville,Didot,American Typewriter").split(",");
    var cv = document.createElement("canvas").getContext("2d"), base = {};
    function width(f) { cv.font = "72px " + f; return cv.measureText("mmmmmmmmmmlli WQ@#108").width; }
    ["monospace", "serif", "sans-serif"].forEach(function (b) { base[b] = width(b); });
    var okCache = {};
    function has(name) {
        if (name in okCache) return okCache[name];
        if (/^Inter$/.test(name)) return (okCache[name] = true);
        var q = "'" + name.replace(/'/g, "") + "'";
        return (okCache[name] = ["monospace", "serif", "sans-serif"].some(function (b) { return width(q + "," + b) !== base[b]; }));
    }
    var extra = [];
    try { extra = JSON.parse(localStorage.getItem("vk-local-fonts") || "[]"); } catch (e) { }
    function first(stack) { return String(stack || "").split(",")[0].replace(/['"]/g, "").trim(); }
    function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    var pop = null, sel = null;
    function close() { if (pop) { pop.remove(); pop = null; } document.removeEventListener("mousedown", outside, true); }
    function outside(e) { if (pop && !pop.contains(e.target) && e.target !== sel) close(); }
    function pick(name) {
        if (!sel) return;
        if (![].some.call(sel.options, function (o) { return o.value === name; })) { var o = document.createElement("option"); o.value = o.textContent = name; sel.appendChild(o); }
        sel.value = name; sel.dispatchEvent(new Event("change", { bubbles: true })); close();
    }
    function row(name, tag) { return "<button type='button' class='vk-fp-row' data-font='" + esc(name) + "' style=\"font-family:'" + esc(name) + "',sans-serif\"><span>" + esc(name) + "</span>" + (tag ? "<small>" + tag + "</small>" : "") + "</button>"; }
    function open(s) {
        close(); sel = s;
        var th = VK.themeFonts ? VK.themeFonts() : ["Inter", "Inter"], h = first(th[0]), b = first(th[1]);
        var seen = {}, all = [];
        [].map.call(s.options, function (o) { return o.value; }).concat(COMMON, extra).forEach(function (n) { if (!n || seen[n.toLowerCase()]) return; seen[n.toLowerCase()] = 1; if (has(n)) all.push(n); });
        all.sort(function (a, c) { return a.toLowerCase() < c.toLowerCase() ? -1 : 1; });
        pop = document.createElement("div"); pop.className = "vk-fp";
        pop.innerHTML = "<input class='vk-fp-q' placeholder='Find a font' autocomplete='off'/><div class='vk-fp-list'><div class='vk-fp-head'>Theme fonts</div>" + row(h, "Headings") + row(b, "Body") +
            "<div class='vk-fp-head'>All fonts <em>" + all.length + "</em></div>" + all.map(function (n) { return row(n, n === s.value ? "<i class='fa fa-check'></i>" : ""); }).join("") + "</div>" +
            (window.queryLocalFonts ? "<button type='button' class='vk-fp-more'><i class='fa fa-desktop'></i> Show every font on this computer</button>" : "");
        document.body.appendChild(pop);
        var r = s.getBoundingClientRect(); pop.style.left = Math.min(r.left, innerWidth - 300) + "px"; pop.style.top = (r.bottom + 4) + "px";
        pop.style.maxHeight = Math.max(240, innerHeight - r.bottom - 20) + "px";
        var q = pop.querySelector(".vk-fp-q"); q.focus();
        q.addEventListener("input", function () { var v = q.value.trim().toLowerCase(); [].forEach.call(pop.querySelectorAll(".vk-fp-row"), function (x) { x.hidden = v && x.getAttribute("data-font").toLowerCase().indexOf(v) < 0; }); });
        q.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); if (e.key === "Enter") { var f = [].filter.call(pop.querySelectorAll(".vk-fp-row"), function (x) { return !x.hidden; })[0]; pick(f ? f.getAttribute("data-font") : q.value.trim()); } });
        pop.addEventListener("click", function (e) {
            var t = e.target.closest(".vk-fp-row"); if (t) { pick(t.getAttribute("data-font")); return; }
            if (e.target.closest(".vk-fp-more")) {
                window.queryLocalFonts().then(function (list) { var names = {}; list.forEach(function (f) { names[f.family] = 1; }); extra = Object.keys(names); try { localStorage.setItem("vk-local-fonts", JSON.stringify(extra)); } catch (x) { } extra.forEach(function (n) { okCache[n] = true; }); open(s); })
                    .catch(function () { VK.toast && VK.toast("The browser didn't share the font list.", "info"); });
            }
        });
        var on = pop.querySelector(".vk-fp-row small .fa-check"); if (on) on.closest(".vk-fp-row").scrollIntoView({ block: "center" });
        setTimeout(function () { document.addEventListener("mousedown", outside, true); }, 0);
    }
    document.addEventListener("mousedown", function (e) {
        var s = e.target.closest && e.target.closest('select[data-cmd="font"],select[data-cmd="fontName"]'); if (!s) return;
        e.preventDefault(); if (pop && sel === s) close(); else open(s);
    }, true);
    document.addEventListener("keydown", function (e) { var s = e.target; if (s && s.matches && s.matches('select[data-cmd="font"],select[data-cmd="fontName"]') && (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") && e.altKey !== false) { e.preventDefault(); open(s); } }, true);
    VK.fontPicker = { open: open, close: close, has: has };
})();

/* Hrishikesha Workbook · the sheet tab bar when there are more tabs than fit: the arrows scroll the tabs left and right
   (hold one down to keep going), the mouse wheel scrolls them too, the open sheet's tab always comes into view, a list
   button shows every sheet to jump to, and the edges fade where more tabs are hidden. ES5 only. */
(function () {
    "use strict";
    var WB = window.WB, bar = document.getElementById("sheetBar"), list = document.getElementById("sheetTabs");
    if (!WB || !bar || !list || !window.VK) return;
    var nav = bar.querySelector(".wb-tabnav");
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

    function edges() {
        var max = list.scrollWidth - list.clientWidth;
        bar.classList.toggle("wb-more-left", list.scrollLeft > 2);
        bar.classList.toggle("wb-more-right", list.scrollLeft < max - 2);
        if (nav) {
            var b = nav.querySelectorAll("[data-cmd='sheetScroll']");
            if (b[0]) b[0].disabled = list.scrollLeft <= 2;
            if (b[1]) b[1].disabled = list.scrollLeft >= max - 2;
        }
    }
    function by(dir, step) { list.scrollBy({ left: dir * (step || Math.max(120, list.clientWidth * .7)), behavior: step ? "auto" : "smooth" }); }
    function showOn() {
        var on = list.querySelector("button.on"); if (!on) { edges(); return; }
        var l = on.offsetLeft - list.offsetLeft, r = l + on.offsetWidth;
        if (l < list.scrollLeft + 8) list.scrollLeft = Math.max(0, l - 24);
        else if (r > list.scrollLeft + list.clientWidth - 8) list.scrollLeft = r - list.clientWidth + 24;
        edges();
    }
    VK.on("sheetScroll", function (d) { by(+d || 1); });
    // hold an arrow down to keep scrolling
    var hold = null;
    if (nav) nav.addEventListener("pointerdown", function (e) {
        var b = e.target.closest("[data-cmd='sheetScroll']"); if (!b || b.disabled) return;
        var d = +b.getAttribute("data-arg") || 1;
        clearInterval(hold);
        hold = setTimeout(function () { hold = setInterval(function () { by(d, 40); }, 30); }, 350);
    });
    document.addEventListener("pointerup", function () { clearTimeout(hold); clearInterval(hold); hold = null; });
    list.addEventListener("wheel", function (e) {
        var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!d || list.scrollWidth <= list.clientWidth) return;
        e.preventDefault(); list.scrollLeft += d;
    }, { passive: false });
    list.addEventListener("scroll", edges);
    window.addEventListener("resize", edges);
    if (window.MutationObserver) new MutationObserver(function () { setTimeout(showOn, 0); }).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

    // ------------------------------------------------------------------ every sheet in a list
    var pop = null;
    function closeList() { if (pop) { pop.remove(); pop = null; document.removeEventListener("pointerdown", outside, true); } }
    function outside(e) { if (pop && !pop.contains(e.target) && !e.target.closest("[data-cmd='sheetList']")) closeList(); }
    VK.on("sheetList", function () {
        if (pop) { closeList(); return; }
        var sheets = WB.book.sheets;
        pop = document.createElement("div"); pop.className = "wb-sheetlist"; pop.setAttribute("role", "listbox"); pop.setAttribute("aria-label", "All sheets");
        pop.innerHTML = "<div class='wb-sheetlist-h'>" + sheets.filter(function (s) { return !s.hiddenSheet; }).length + " sheets</div><input type='search' placeholder='Find a sheet' aria-label='Find a sheet'/><div class='wb-sheetlist-l'>" + sheets.map(function (s, i) {
            if (s.hiddenSheet) return "";
            return "<button type='button' role='option' data-go='" + i + "' class='" + (i === WB.si ? "on" : "") + "'>" + (s.link ? "<i class='fa fa-link' title='Linked'></i>" : "<i class='fa fa-table'></i>") + "<span>" + esc(s.name) + "</span></button>";
        }).join("") + "</div>";
        document.body.appendChild(pop);
        var r = bar.getBoundingClientRect();
        pop.style.left = Math.max(8, r.left + 4) + "px"; pop.style.bottom = Math.max(8, innerHeight - r.top + 6) + "px";
        var q = pop.querySelector("input"); q.focus();
        q.addEventListener("input", function () { var t = q.value.toLowerCase(); [].forEach.call(pop.querySelectorAll("[data-go]"), function (b) { b.hidden = t && b.textContent.toLowerCase().indexOf(t) < 0; }); });
        q.addEventListener("keydown", function (e) {
            if (e.key === "Escape") closeList();
            if (e.key === "Enter") { var f = pop.querySelector("[data-go]:not([hidden])"); if (f) { WB.goSheet(+f.getAttribute("data-go")); closeList(); } }
        });
        pop.addEventListener("click", function (e) { var b = e.target.closest("[data-go]"); if (b) { WB.goSheet(+b.getAttribute("data-go")); closeList(); } });
        var on = pop.querySelector(".on"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" });
        document.addEventListener("pointerdown", outside, true);
    });
    setTimeout(showOn, 300);
})();

/* Vaikunth Desk · the six editors on a phone: the short menu at the bottom, the ribbon as a sheet ("Tools"),
   and small things that make a finger as good as a mouse. The look is in vk-phone.css. ES5, no libraries. */
(function () {
    "use strict";
    var VK = window.VK, root = document.documentElement, app = document.body.getAttribute("data-app");
    var MENUS = {
        pages: [["read", "book", "Read"], ["quick", "font", "Format"], ["insertImage", "picture-o", "Picture"], ["commentNew", "commenting-o", "Comment"]],
        workbook: [["edit", "pencil", "Edit"], ["autoSum", "calculator", "Sum"], ["filter", "filter", "Filter"], ["comment", "commenting-o", "Comment"]],
        slides: [["newSlide", "plus-square-o", "New"], ["notesToggle", "sticky-note-o", "Notes"], ["comment", "commenting-o", "Comment"], ["present", "play", "Present"]],
        reader: [["toggleSide", "th-large", "Pages"], ["tool", "paint-brush", "Mark", "highlight"], ["signature", "pencil-square-o", "Sign"], ["addNote", "sticky-note-o", "Note"]],
        planner: [["view", "check-square-o", "My work", "mywork"], ["view", "columns", "Board", "board"], ["newTask", "plus-circle", "Add"], ["view", "list", "List", "list"]],
        canvas: [["shapesPanel", "plus-circle", "Add"], ["connectMode", "share-alt", "Connect"], ["autoArrange", "magic", "Arrange"], ["wordsOpen", "pencil", "Words"]]
    };
    var bar, shade, quick, made = false;
    function isPhone() { return root.classList.contains("vk-phone"); }
    function tools(on) { root.classList.toggle("vk-ph-tools", on); if (on && VK.closeRibbonMenus) VK.closeRibbonMenus(); mark(); }
    VK.phoneTools = tools;
    function run(cmd, arg) {
        var real = document.querySelector('.vk-ribbon button[data-cmd="' + cmd + '"]' + (arg ? '[data-arg="' + arg + '"]' : ""));
        if (VK.handlers[cmd]) VK.handlers[cmd](arg || (real && real.getAttribute("data-arg")), real || undefined);
        else if (VK.fallback) VK.fallback(cmd, arg, real);
    }
    function mark() {
        if (!bar) return;
        [].forEach.call(bar.querySelectorAll("button"), function (b) {
            var k = b.getAttribute("data-ph"), a = b.getAttribute("data-ph-arg"), on = false;
            if (k === "tools") on = root.classList.contains("vk-ph-tools");
            else if (k === "quick") on = quick && !quick.hidden;
            else if (k === "read") on = document.body.classList.contains("vk-ph-reading");
            else if (a) { var r = document.querySelector('.vk-ribbon [data-cmd="' + k + '"][data-arg="' + a + '"]'); on = !!(r && r.classList.contains("on")); }
            b.classList.toggle("on", !!on);
        });
    }
    function build() {
        if (made) return; made = true;
        shade = document.createElement("div"); shade.className = "vk-ph-shade"; document.body.appendChild(shade);
        shade.addEventListener("click", function () { tools(false); });
        bar = document.createElement("nav"); bar.className = "vk-ph-bar"; bar.setAttribute("aria-label", "Main tools");
        bar.innerHTML = (MENUS[app] || []).map(function (m) { return "<button type='button' data-ph='" + m[0] + "'" + (m[3] ? " data-ph-arg='" + m[3] + "'" : "") + "><i class='fa fa-" + m[1] + "' aria-hidden='true'></i><span>" + m[2] + "</span></button>"; }).join("") +
            "<button type='button' data-ph='tools' aria-haspopup='true'><i class='fa fa-sliders' aria-hidden='true'></i><span>Tools</span></button>";
        document.body.appendChild(bar);
        bar.addEventListener("mousedown", function (e) { e.preventDefault(); });   // the text selection stays
        bar.addEventListener("click", function (e) {
            var b = e.target.closest("button"); if (!b) return;
            var k = b.getAttribute("data-ph"), a = b.getAttribute("data-ph-arg");
            if (k === "tools") { tools(!root.classList.contains("vk-ph-tools")); return; }
            tools(false);
            if (k === "quick") { quick.hidden = !quick.hidden; }
            else if (k === "read") reading(!document.body.classList.contains("vk-ph-reading"));
            else if (k === "edit") { var f = document.getElementById("formulaBar"); if (f) { f.focus(); try { f.setSelectionRange(f.value.length, f.value.length); } catch (x) { } } }
            else run(k, a);
            setTimeout(mark, 120);
        });
        if (app === "pages") {
            quick = document.createElement("div"); quick.className = "vk-ph-quick"; quick.hidden = true;
            quick.innerHTML = [["undo", "undo"], ["bold", "bold"], ["italic", "italic"], ["underline", "underline"], ["bullets", "list-ul"], ["numbering", "list-ol"], ["checklist", "check-square-o"], ["growFont", "text-height"], ["justifyLeft", "align-left"], ["justifyCenter", "align-center"], ["insertLink", "link"]].map(function (q) {
                return "<button type='button' data-q='" + q[0] + "' aria-label='" + q[0] + "'><i class='fa fa-" + q[1] + "'></i></button>";
            }).join("");
            document.body.insertBefore(quick, bar);
            quick.addEventListener("mousedown", function (e) { e.preventDefault(); });
            quick.addEventListener("click", function (e) { var b = e.target.closest("[data-q]"); if (b) run(b.getAttribute("data-q")); });
        }
        // a choice in the Tools sheet does its work and gets out of the way; opening a drop-down or a tab keeps it
        document.addEventListener("click", function (e) {
            if (!isPhone() || !root.classList.contains("vk-ph-tools")) return;
            var b = e.target.closest(".vk-ribbon [data-cmd], .vk-rmenu-pop [data-cmd]"); if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return;
            if (b.closest(".vk-rmenu-pop") || b.classList.contains("vk-rb") || b.classList.contains("vk-ribbon-file")) setTimeout(function () { if (!document.querySelector(".vk-rmenu-pop:not([hidden])")) tools(false); }, 60);
        });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape" && root.classList.contains("vk-ph-tools")) tools(false); });
        // drag the sheet down to close it
        var rb = document.querySelector(".vk-ribbon"), y0 = null;
        if (rb) {
            rb.addEventListener("touchstart", function (e) { var r = rb.getBoundingClientRect(); y0 = e.touches[0].clientY - r.top < 30 ? e.touches[0].clientY : null; }, { passive: true });
            rb.addEventListener("touchend", function (e) { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) tools(false); y0 = null; });
        }
    }
    // Pages: Read turns typing off, so a finger can scroll without the keyboard jumping up
    function reading(on) {
        document.body.classList.toggle("vk-ph-reading", on);
        var p = document.getElementById("page"); if (p) p.setAttribute("contenteditable", on ? "false" : "true");
        if (on && document.activeElement && document.activeElement.blur) document.activeElement.blur();
        VK.toast(on ? "Reading. Tap Read again to type." : "You can type now.");
    }
    // a page may be shown smaller than half size on a small screen
    var setZoom0 = VK.setZoom;
    VK.setZoom = function (z) {
        if (!isPhone() || z >= 50) { setZoom0(z); return; }
        VK.zoom = Math.max(20, z);
        var v = document.getElementById("zoomVal"); if (v) v.textContent = VK.zoom + "%";
        if (VK.onZoom) VK.onZoom(VK.zoom / 100);
    };
    function apply() {
        var ph = window.matchMedia("(max-width: 760px), (max-height: 480px) and (pointer: coarse)").matches;
        if (ph !== isPhone()) { root.classList.toggle("vk-phone", ph); if (!ph) root.classList.remove("vk-ph-tools"); }
        if (ph) {
            build();
            if (app === "reader") { var s = document.getElementById("side"); if (s && !s._ph) { s._ph = 1; s.hidden = true; } if (window.RD && RD.fitWidth) setTimeout(RD.fitWidth, 60); }
            if (app === "slides") { setTimeout(function () { if (VK.onZoom) VK.onZoom(1); }, 60); }
            setTimeout(mark, 200);
        }
        if (VK.placeInk) VK.placeInk();
    }
    apply();
    var t; window.addEventListener("resize", function () { clearTimeout(t); t = setTimeout(apply, 120); });
    VK.isPhone = isPhone;
})();

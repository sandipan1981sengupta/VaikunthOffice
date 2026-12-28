/* Vaikunth Desk · the file drop zone from <vk-file>: shows the chosen file's name, takes a dropped file, and
   goes back to its title when a script clears the input (checked whenever a dialog opens). ES5, no libraries. */
(function () {
    "use strict";
    if (window.VK && window.VK.fileRefresh) return;   // the Reader and the Planner load it with their own files
    function show(zone) {
        var input = zone.querySelector("input[type=file]"), title = zone.querySelector("[data-vk-file-title]");
        if (!input || !title) return;
        var files = input.files || [], n = files.length;
        title.textContent = n === 0 ? title.getAttribute("data-empty") : n === 1 ? files[0].name : n + " files: " + files[0].name + "…";
        zone.classList.toggle("has-file", n > 0);
    }
    function zoneOf(el) { return el && el.closest ? el.closest("[data-vk-file]") : null; }
    function refresh(root) { var z = (root || document).querySelectorAll("[data-vk-file]"); for (var i = 0; i < z.length; i++) show(z[i]); }

    document.addEventListener("change", function (e) { var z = zoneOf(e.target); if (z) show(z); }, true);
    document.addEventListener("dragover", function (e) { var z = zoneOf(e.target); if (!z) return; e.preventDefault(); z.classList.add("is-over"); });
    document.addEventListener("dragleave", function (e) { var z = zoneOf(e.target); if (z && !z.contains(e.relatedTarget)) z.classList.remove("is-over"); });
    document.addEventListener("drop", function (e) {
        var z = zoneOf(e.target); if (!z) return;
        e.preventDefault(); z.classList.remove("is-over");
        var input = z.querySelector("input[type=file]"), dt = e.dataTransfer;
        if (!input || !dt || !dt.files || !dt.files.length) return;
        try { input.files = dt.files; } catch (x) { return; }
        input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    // a script that empties the input (input.value = "") fires no event, so look again when a dialog opens
    if (window.MutationObserver) {
        new MutationObserver(function (list) {
            for (var i = 0; i < list.length; i++) if (list[i].target.open) refresh(list[i].target);
        }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["open"] });
    }
    window.VK = window.VK || {};
    VK.fileRefresh = refresh;
})();

/* Akshara Pages · Home extras: character styles in the styles gallery, text effects, multilevel lists, sorting paragraphs and Add-ins. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.page) return;
    var page = PG.page;

    // ---------------------------------------------------------------- character styles (gallery): a look on the selected words
    // Kept as inline styles so they survive saving and the .docx download.
    var CHAR = {
        emphasis: { fontStyle: "italic" },
        subtleEm: { fontStyle: "italic", color: "#5F6383" },
        intenseEm: { fontStyle: "italic", color: "#3F45B5", fontWeight: "600" },
        strong: { fontWeight: "700" },
        subtleRef: { fontVariant: "small-caps", color: "#5F6383", letterSpacing: ".02em" },
        intenseRef: { fontVariant: "small-caps", fontWeight: "700", color: "#3F45B5", letterSpacing: ".03em" },
        bookTitle: { fontStyle: "italic", fontWeight: "700", letterSpacing: ".04em" }
    };
    VK.on("charStyle", function (key) {
        var st = CHAR[key]; if (!st) return;
        var r = PG.range();
        if (r.collapsed) { VK.toast("Select the words to give this style.", "info"); return; }
        PG.restore(); PG.inline(st); PG.changed();
    });

    // ---------------------------------------------------------------- text effects
    var FX = {
        shadow: { textShadow: "1px 2px 3px rgba(30,32,96,.35)" },
        glow: { textShadow: "0 0 6px rgba(232,176,75,.95), 0 0 12px rgba(232,176,75,.6)" },
        outline: { webkitTextStroke: "1px #1E2060", color: "transparent" },
        emboss: { textShadow: "0 1px 0 #fff, 0 -1px 0 rgba(0,0,0,.35)", color: "#5F6383" },
        gold: { color: "#B07A12", textShadow: "0 1px 0 rgba(255,235,170,.8)" },
        none: { textShadow: "none", webkitTextStroke: "0", color: "" }
    };
    VK.on("textEffect", function (key) {
        var st = FX[key]; if (!st) return;
        if (PG.range().collapsed) { VK.toast("Select the words first.", "info"); return; }
        PG.restore(); PG.inline(st); PG.changed();
    });

    // ---------------------------------------------------------------- multilevel lists
    function listAt() {
        var r = PG.range(), n = r.startContainer, el = n.nodeType === 1 ? n : n.parentElement;
        var l = el && el.closest("ol,ul"); if (!l || !page.contains(l)) return null;
        while (l.parentElement && l.parentElement.closest("ol,ul") && page.contains(l.parentElement.closest("ol,ul"))) l = l.parentElement.closest("ol,ul");
        return l;
    }
    VK.on("multilevel", function (kind) {
        PG.restore();
        var l = listAt();
        if (!l) { document.execCommand(kind === "bullets" ? "insertUnorderedList" : "insertOrderedList"); l = listAt(); }
        if (!l) return;
        if (kind === "bullets" && l.tagName === "OL" || kind !== "bullets" && kind !== "none" && l.tagName === "UL") {
            var nl = document.createElement(kind === "bullets" ? "ul" : "ol");
            while (l.firstChild) nl.appendChild(l.firstChild);
            l.replaceWith(nl); l = nl;
        }
        l.classList.remove("pg-ml-legal", "pg-ml-alpha", "pg-ml-bullets", "pg-ml-article");
        l.removeAttribute("data-style"); l.style.listStyleType = "";
        if (kind !== "none") l.classList.add("pg-ml-" + kind);
        if (!l.className) l.removeAttribute("class");
        PG.changed();
        VK.toast("Press Tab on a list item to move it a level down, Shift+Tab to move it back up.", "info");
    });

    // ---------------------------------------------------------------- sort paragraphs or list items A→Z / Z→A
    VK.on("sortParas", function (dir) {
        PG.restore();
        var bl = PG.blocks().filter(function (b) { return page.contains(b); });
        if (bl.length < 2) { VK.toast("Select two or more paragraphs or list items to sort.", "info"); return; }
        var parent = bl[0].parentElement;
        if (bl.some(function (b) { return b.parentElement !== parent; })) { VK.toast("Select paragraphs that sit together (not across tables or lists).", "info"); return; }
        var marker = document.createComment("sort");
        parent.insertBefore(marker, bl[0]);
        var coll = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
        bl.slice().sort(function (a, b) { return coll.compare(a.textContent.trim(), b.textContent.trim()) * (dir === "desc" ? -1 : 1); })
            .forEach(function (b) { parent.insertBefore(b, marker); });
        marker.remove();
        PG.changed();
        VK.toast("Sorted " + bl.length + " " + (bl[0].tagName === "LI" ? "list items" : "paragraphs") + (dir === "desc" ? " Z to A." : " A to Z."), "success");
    });

    // ---------------------------------------------------------------- Add-ins
    VK.on("addins", function () { PG.keep(); PG.dialog("pgAddinsDialog"); });
    function insertHtml(html) { PG.restore(); document.execCommand("insertHTML", false, html); PG.changed(); }
    function textNodes(root) { var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), out = []; while (w.nextNode()) out.push(w.currentNode); return out; }
    var FILL = [
        "Good planning begins with a clear goal. Write down what you want to achieve, who it is for and when it should be ready, then share it with the people who will help.",
        "Break the work into small steps. Each step should have an owner and a date, so everyone knows what comes next and nothing waits for long.",
        "Check progress every week. Celebrate what went well, fix what slowed you down, and keep the plan up to date as things change."
    ];
    VK.on("addinRun", function (kind) {
        var d = document.getElementById("pgAddinsDialog"); if (d && d.open) VK.closeDialog(d);
        var r = PG.range(), sel = r.collapsed ? "" : r.toString(), n = 0;
        if (kind === "words") {
            var num = parseFloat(String(sel).replace(/[₹,\s]/g, ""));
            if (!sel || isNaN(num)) { VK.toast("Select an amount, like 1,25,000 or ₹ 4999.50, first.", "info"); return; }
            PG.restore(); document.execCommand("insertText", false, sel.trim() + " (" + VK.inWords(num) + ")"); PG.changed(); return;
        }
        if (kind === "tidy") {
            textNodes(page).forEach(function (t) { var v = t.nodeValue.replace(/[  ]{2,}/g, " ").replace(/ ([,.;:!?])/g, "$1"); if (v !== t.nodeValue) { t.nodeValue = v; n++; } });
            PG.changed(); VK.toast(n ? "Tidied the spaces in " + n + " places." : "No extra spaces found.", n ? "success" : "info"); return;
        }
        if (kind === "empty") {
            page.querySelectorAll("p, h1, h2, h3, h4").forEach(function (p) { if (!p.textContent.replace(/[\s​]/g, "") && !p.querySelector("img,table,hr,iframe,video") && page.children.length > 1) { p.remove(); n++; } });
            PG.changed(); VK.toast(n ? "Removed " + n + " empty paragraph" + (n === 1 ? "." : "s.") : "No empty paragraphs found.", n ? "success" : "info"); return;
        }
        if (kind === "quotes") {
            textNodes(page).forEach(function (t) {
                var v = t.nodeValue.replace(/(^|[\s(\[{])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s(\[{])'/g, "$1‘").replace(/'/g, "’");
                if (v !== t.nodeValue) { t.nodeValue = v; n++; }
            });
            PG.changed(); VK.toast(n ? "Changed the quotes in " + n + " places to curly ones." : "No straight quotes found.", n ? "success" : "info"); return;
        }
        if (kind === "filler") { insertHtml(FILL.map(function (p) { return "<p>" + p + "</p>"; }).join("")); return; }
        if (kind === "date") { insertHtml(new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })); return; }
        if (kind === "time") { insertHtml(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })); return; }
        if (kind === "stats") {
            var text = page.innerText || "", words = (text.match(/[\p{L}\p{N}’'-]+/gu) || []), sentences = (text.match(/[^.!?।]+[.!?।]+/g) || []).length || 1;
            var syl = words.reduce(function (s, w) { return s + Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length); }, 0);
            var ease = Math.round(206.835 - 1.015 * (words.length / sentences) - 84.6 * (syl / Math.max(1, words.length)));
            var level = ease >= 70 ? "easy to read" : ease >= 50 ? "fairly easy" : ease >= 30 ? "a bit hard" : "hard to read";
            VK.toast(words.length + " words, " + sentences + " sentences, about " + Math.max(1, Math.round(words.length / 200)) + " min to read. Reading ease " + Math.max(0, Math.min(100, ease)) + " (" + level + ").", "info", { timeout: 9000 });
        }
    });
})();

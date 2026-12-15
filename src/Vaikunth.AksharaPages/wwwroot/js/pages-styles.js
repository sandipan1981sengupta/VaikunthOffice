/* Akshara Pages · the All styles menu (Home › Styles ▾). Cards show each style as it really looks in this
   document (the previews sit in a small .pg-page, so the theme, fonts and style set apply), grouped, with
   search, filter chips, the style of the paragraph at the caret marked, and shortcuts. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !window.VK) return;
    var on = VK.on, page = PG.page;
    // [key, name, kind (p|c), group, sample html, description, keys]
    var S = [
        ["title", "Title", "p", "Titles and headings", "<h1 class='pg-title'>Annual report</h1>", "The document's name, once at the top"],
        ["subtitle", "Subtitle", "p", "Titles and headings", "<p class='pg-subtitle'>A short line under the title</p>", "A line that explains the title"],
        ["h1", "Heading 1", "p", "Titles and headings", "<h1>Chapter heading</h1>", "Starts a big part; shows in the contents", "Alt+1"],
        ["h2", "Heading 2", "p", "Titles and headings", "<h2>Section heading</h2>", "A part inside a chapter", "Alt+2"],
        ["h3", "Heading 3", "p", "Titles and headings", "<h3>Smaller heading</h3>", "A point inside a section", "Alt+3"],
        ["h4", "Heading 4", "p", "Titles and headings", "<h4>Minor heading</h4>", "The smallest heading"],
        ["p", "Normal", "p", "Body text", "<p>Plain body text for most of what you write.</p>", "Everyday paragraphs", "Alt+0"],
        ["nospace", "No spacing", "p", "Body text", "<p class='pg-nospace'>Lines close together<br>for addresses and lists</p>", "No gap after the paragraph"],
        ["listpara", "List paragraph", "p", "Body text", "<p class='pg-listpara'>Indented like a list item</p>", "Lines up with list text"],
        ["caption", "Caption", "p", "Body text", "<p class='pg-caption'>Figure 1. A short caption</p>", "Under a picture or table"],
        ["quote", "Quote", "p", "Blocks", "<blockquote>Words someone said, set apart.</blockquote>", "A quotation, set apart"],
        ["iquote", "Intense quote", "p", "Blocks", "<blockquote class='pg-iquote'>A quote that stands out</blockquote>", "A quote that draws the eye"],
        ["note", "Note box", "p", "Blocks", "<p class='pg-note'>A tip or a warning in a box</p>", "A tinted box for tips"],
        ["code", "Code", "p", "Blocks", "<pre>total = price * qty</pre>", "Fixed-width text for code"],
        ["strong", "Strong", "c", "Word styles", "<p>Make <b>words stand out</b></p>", "Bold words"],
        ["emphasis", "Emphasis", "c", "Word styles", "<p>Say it <i>a little louder</i></p>", "Slanted words"],
        ["subtleEm", "Subtle emphasis", "c", "Word styles", "<p><span style='font-style:italic;color:#5F6383'>A quiet stress</span></p>", "Slanted and grey"],
        ["intenseEm", "Intense emphasis", "c", "Word styles", "<p><span style='font-style:italic;font-weight:600;color:var(--pgs-acc)'>A strong stress</span></p>", "Slanted, bold and coloured"],
        ["subtleRef", "Subtle reference", "c", "Word styles", "<p><span style='font-variant:small-caps;color:#5F6383'>See chapter two</span></p>", "Small capitals, grey"],
        ["intenseRef", "Intense reference", "c", "Word styles", "<p><span style='font-variant:small-caps;font-weight:700;color:var(--pgs-acc);letter-spacing:.03em'>See chapter two</span></p>", "Small capitals, bold"],
        ["bookTitle", "Book title", "c", "Word styles", "<p><span style='font-style:italic;font-weight:700;letter-spacing:.04em'>The Long Road Home</span></p>", "For names of books and films"]
    ];
    var FILTERS = [["all", "All"], ["Titles and headings", "Headings"], ["Body text", "Body"], ["Blocks", "Blocks"], ["Word styles", "Words"]];
    var state = { q: "", f: "all" };
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

    // the style of the paragraph at the caret
    function curKey() {
        var r = PG.range && PG.range(); if (!r) return "p";
        var el = r.startContainer; if (el && el.nodeType === 3) el = el.parentNode;
        var b = el && el.closest && el.closest("p,h1,h2,h3,h4,h5,h6,blockquote,pre,li");
        if (!b || !page.contains(b)) return "p";
        var c = b.classList;
        if (c.contains("pg-title")) return "title"; if (c.contains("pg-subtitle")) return "subtitle"; if (c.contains("pg-nospace")) return "nospace";
        if (c.contains("pg-iquote")) return "iquote"; if (c.contains("pg-listpara")) return "listpara"; if (c.contains("pg-note")) return "note"; if (c.contains("pg-caption")) return "caption";
        if (b.tagName === "BLOCKQUOTE") return "quote"; if (b.tagName === "PRE") return "code"; if (b.tagName === "P" || b.tagName === "LI") return "p";
        return b.tagName.toLowerCase();
    }
    function card(s, cur) {
        return "<button type='button' class='pgs-card k-" + s[2] + (s[0] === cur ? " on" : "") + "' data-cmd='" + (s[2] === "p" ? "blockStyle" : "charStyle") + "' data-arg='" + s[0] + "' aria-label='" + esc(s[1] + ": " + s[5]) + "'>" +
            "<span class='pgs-prev'><span class='pg-page pgs-sb'>" + s[4] + "</span></span>" +
            "<span class='pgs-meta'><b>" + esc(s[1]) + "</b>" + (s[6] ? "<kbd>" + s[6] + "</kbd>" : "") + (s[0] === cur ? "<i class='fa fa-check'></i>" : "") + "<small>" + esc(s[5]) + "</small></span></button>";
    }
    function list(cur) {
        var q = state.q.toLowerCase(), html = "", g = "", n = 0;
        S.forEach(function (s) {
            if (state.f !== "all" && s[3] !== state.f) return;
            if (q && (s[1] + " " + s[5] + " " + s[3]).toLowerCase().indexOf(q) < 0) return;
            if (s[3] !== g) { g = s[3]; html += "<div class='pgs-grp'>" + esc(g) + (g === "Word styles" ? "<span>select words first</span>" : "") + "</div>"; }
            html += card(s, cur); n++;
        });
        return n ? html : "<p class='pgs-none'>No style matches “" + esc(state.q) + "”.</p>";
    }
    function nameOf(k) { var s = S.filter(function (x) { return x[0] === k; })[0]; return s ? s[1] : "Normal"; }
    function fill(box) {
        var cur = curKey(), t = PG.doc && PG.doc.theme;
        box.style.setProperty("--pgs-acc", t && t.pal ? t.pal[0] : "#3F45B5");
        box.innerHTML =
            "<div class='pgs-top'><div class='pgs-now'><span>This paragraph</span><b>" + esc(nameOf(cur)) + "</b></div>" +
            "<label class='pgs-search'><i class='fa fa-search'></i><input type='search' placeholder='Find a style' value='" + esc(state.q) + "' data-pgs-q/></label></div>" +
            "<div class='pgs-chips'>" + FILTERS.map(function (f) { return "<button type='button' class='" + (state.f === f[0] ? "on" : "") + "' data-pgs-f='" + f[0] + "'>" + f[1] + "</button>"; }).join("") + "</div>" +
            "<div class='pgs-list' data-own-scroll>" + list(cur) + "</div>" +
            "<div class='pgs-foot'><button type='button' data-cmd='removeFormat'><i class='fa fa-eraser'></i> Clear formatting</button>" +
            "<button type='button' data-pgs-sets='1'><i class='fa fa-magic'></i> Style sets</button>" +
            "<span>Styles follow Design › Themes, Colours and Fonts</span></div>";
    }
    document.querySelectorAll("[data-pgw-styles]").forEach(function (box) {
        fill(box);
        box.addEventListener("input", function (e) {
            if (!e.target.matches("[data-pgs-q]")) return;
            state.q = e.target.value; box.querySelector(".pgs-list").innerHTML = list(curKey());
        });
        box.addEventListener("click", function (e) {
            var f = e.target.closest("[data-pgs-f]"), st = e.target.closest("[data-pgs-sets]");
            if (f) { e.stopPropagation(); state.f = f.getAttribute("data-pgs-f"); [].forEach.call(box.querySelectorAll("[data-pgs-f]"), function (x) { x.classList.toggle("on", x === f); }); box.querySelector(".pgs-list").innerHTML = list(curKey()); return; }
            if (st) {
                e.stopPropagation(); if (VK.closeRibbonMenus) VK.closeRibbonMenus();
                var tab = [].filter.call(document.querySelectorAll(".vk-ribbon-tab"), function (t) { return /^\s*Design\s*$/.test(t.textContent); })[0];
                if (tab) tab.click();
            }
        });
        box.addEventListener("keydown", function (e) { if (e.target.matches("[data-pgs-q]")) e.stopPropagation(); });
    });
    // refresh each time the menu opens, so the marked style and the previews follow the document
    var prev = VK.onMenuOpen;
    VK.onMenuOpen = function (w, p) {
        var box = p && p.querySelector("[data-pgw-styles]");
        if (box) fill(box);
        if (prev) return prev.apply(this, arguments);
    };
})();

/* Akshara Pages · v43 menus with the depth of a desktop word processor, in our own names, art and wording:
   bullet / numbering / multilevel list libraries (with Change list level, Define new list and heading numbering),
   underline styles and colour, Quick tables / Convert text to table / Draw table, named theme colour and font sets with
   Customise…, the page colour palette with Fill effects, a watermark gallery with Custom watermark, page borders with a
   full Page borders window (settings, styles, art, sides, apply to), citation styles with editions, and fly-out sub-menus.
   ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var on = VK.on, page = PG.page, doc = PG.doc, esc = PG.esc, host = PG.scroller;
    var CP = VK.colorPickers || {};
    function mix(a, b, t) { return CP.mix ? CP.mix(a, b, t) : a; }
    function changed() { PG.changed(); }
    function fillAll(sel, fn) { [].forEach.call(document.querySelectorAll(sel), fn); }

    // ------------------------------------------------------------------ fly-out sub-menus inside ribbon menus
    // <div class="pgw-fly"><button class="vk-rmi pgw-fly-t">Label</button><div class="pgw-fly-pop">…</div></div>
    function fly(label, icon, inner, cls) {
        return "<div class='pgw-fly'><button type='button' class='vk-rmi pgw-fly-t'><i class='fa fa-" + (icon || "fw") + " fa-fw'></i><span>" + label + "</span><i class='fa fa-caret-right pgw-fly-c'></i></button><div class='pgw-fly-pop" + (cls ? " " + cls : "") + "'>" + inner + "</div></div>";
    }
    // the ribbon menu is frosted glass (backdrop-filter), which traps fixed children, so a fly-out opens in its own layer on <body>
    var portal = document.createElement("div"); portal.className = "vk-rmenu-pop pgw-portal"; portal.hidden = true; portal.setAttribute("role", "menu");
    document.body.appendChild(portal);
    var curFly = null;
    function closeFly() { if (curFly) curFly.classList.remove("open"); curFly = null; portal.hidden = true; }
    function openFly(f) {
        var p = f.querySelector(".pgw-fly-pop"); if (!p) return;
        if (curFly === f && !portal.hidden) return;
        closeFly(); curFly = f; f.classList.add("open");
        portal.className = "vk-rmenu-pop pgw-portal " + p.className.replace("pgw-fly-pop", "");
        portal.innerHTML = p.innerHTML; portal.hidden = false; portal.style.maxHeight = "";
        var r = f.getBoundingClientRect(); portal.style.left = "0px"; portal.style.top = "0px";
        var w = portal.offsetWidth, h = portal.offsetHeight, L = r.right + 4; if (L + w > innerWidth - 8) L = Math.max(8, r.left - w - 4);
        portal.style.left = L + "px"; portal.style.top = Math.max(8, Math.min(r.top - 6, innerHeight - h - 8)) + "px";
        if (h > innerHeight - 16) portal.style.maxHeight = (innerHeight - 16) + "px";
    }
    document.addEventListener("mouseover", function (e) {
        var t = e.target.closest && e.target.closest(".pgw-fly-t"); if (t) { openFly(t.parentNode); return; }
        var inMenu = e.target.closest && e.target.closest(".vk-rmenu-pop");
        if (inMenu && inMenu !== portal && !e.target.closest(".pgw-fly")) closeFly();
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeFly(); });
    window.addEventListener("resize", closeFly);
    document.addEventListener("click", function (e) { var t = e.target; if (!t.closest) return; if (t.closest(".pgw-fly-t")) { openFly(t.closest(".pgw-fly")); return; } if (!portal.contains(t)) closeFly(); else if (t.closest("button[data-cmd]")) setTimeout(closeFly, 0); }, true);
    new MutationObserver(function () { var m = curFly && curFly.closest(".vk-rmenu-pop"); if (m && m.hidden) closeFly(); }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
    function refit(p) {   // the menu was placed before we filled it: keep it inside the window
        if (!p || p.hidden) return; var r = p.getBoundingClientRect();
        if (r.right > innerWidth - 8) p.style.left = Math.max(8, innerWidth - r.width - 8) + "px";
        if (r.bottom > innerHeight - 8) p.style.maxHeight = Math.max(200, innerHeight - r.top - 12) + "px";
    }
    function menuHook(sel, fn) { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { var el = p && p.querySelector(sel); if (el) { fn(el, p, w); refit(p); } if (prev) return prev.apply(this, arguments); }; }

    // ------------------------------------------------------------------ list libraries (pictures, like a word processor)
    function listOf() {
        var r = PG.range(), n = r.startContainer, el = n.nodeType === 1 ? n : n.parentElement;
        var l = el && el.closest && el.closest("ol,ul"); return l && page.contains(l) ? l : null;
    }
    function rootList() { var l = listOf(); if (!l) return null; while (l.parentElement && l.parentElement.closest("ol,ul") && page.contains(l.parentElement.closest("ol,ul"))) l = l.parentElement.closest("ol,ul"); return l; }
    function lines(labels, cls) {
        return "<span class='pgw-lt " + (cls || "") + "'>" + labels.map(function (l, i) { return "<span style='padding-left:" + (l[1] == null ? i * 9 : l[1]) + "px'><b>" + l[0] + "</b><i></i></span>"; }).join("") + "</span>";
    }
    var BUL = [["none", "None", null], ["disc", "Filled circle", "●"], ["circle", "Hollow circle", "○"], ["square", "Square", "■"], ["diamond", "Diamond", "◆"], ["fourdia", "Four diamonds", "❖"],
        ["arrowhead", "Arrowhead", "➢"], ["check", "Tick", "✓"], ["arrow", "Arrow", "➤"], ["lotus", "Star", "✦"], ["dash", "Dash", "–"], ["flower", "Flower", "✿"]];
    var BULCSS = { diamond: '"◆  "', fourdia: '"❖  "', arrowhead: '"➢  "', dash: '"–  "', flower: '"✿  "' };
    var NUM = [["none", "None", null], ["decimal", "1. 2. 3.", ["1.", "2.", "3."]], ["pgw-paren-dec", "1) 2) 3)", ["1)", "2)", "3)"]], ["upper-roman", "I. II. III.", ["I.", "II.", "III."]],
        ["upper-alpha", "A. B. C.", ["A.", "B.", "C."]], ["pgw-paren-la", "a) b) c)", ["a)", "b)", "c)"]], ["lower-alpha", "a. b. c.", ["a.", "b.", "c."]], ["lower-roman", "i. ii. iii.", ["i.", "ii.", "iii."]],
        ["decimal-leading-zero", "01. 02. 03.", ["01.", "02.", "03."]], ["devanagari", "१. २. ३.", ["१.", "२.", "३."]], ["pgw-circled", "① ② ③", ["①", "②", "③"]], ["pgw-step", "Step 1:", ["Step 1:", "Step 2:", "Step 3:"]]];
    var ML = [["none", "None"], ["paren", "1) a) i)", [["1)", 0], ["a)", 10], ["i)", 20]]], ["legal", "1. 1.1. 1.1.1.", [["1.", 0], ["1.1.", 10], ["1.1.1.", 20]]],
        ["bullets", "Bullets by level", [["➢", 0], ["■", 10], ["●", 20]]], ["alpha", "1. a. i.", [["1.", 0], ["a.", 10], ["i.", 20]]], ["outline", "I. A. 1.", [["I.", 0], ["A.", 10], ["1.", 20]]],
        ["article", "Article and section", [["Article I.", 0], ["Section 1.01", 6], ["(a)", 14]], "wide"],
        ["h-decimal", "Headings 1, 1.1, 1.1.1", [["1 Heading", 0], ["1.1 Heading", 0], ["1.1.1 Heading", 0]], "head"], ["h-outline", "Headings I., A., 1.", [["I. Heading", 0], ["A. Heading", 6], ["1. Heading", 12]], "head"],
        ["h-chapter", "Chapter headings", [["Chapter 1", 0], ["Heading 2", 0], ["Heading 3", 0]], "head"]];
    function libTiles(list, cmd, render) { return list.map(function (x) { return "<button type='button' class='pgw-tile' data-cmd='" + cmd + "' data-arg='" + x[0] + "' title='" + esc(x[1]) + "'>" + render(x) + "</button>"; }).join(""); }
    function bulletsHtml() {
        var custom = []; try { custom = JSON.parse(localStorage.getItem("vk-pg-bullets") || "[]"); } catch (e) { }
        return "<div class='vk-rmenu-head'>Bullet library</div><div class='pgw-tiles b'>" + libTiles(BUL.concat(custom.map(function (c) { return ["sym:" + c, "Bullet " + c, c]; })), "bullets", function (x) { return x[2] ? lines([[x[2], 0], [x[2], 0], [x[2], 0]], "bul") : "<span class='pgw-none'>None</span>"; }) + "</div><hr/>" +
            fly("Change list level", "indent", levelsHtml()) +
            "<button type='button' class='vk-rmi' data-cmd='pgwBulletNew'><i class='fa fa-star-o fa-fw'></i><span>Define new bullet…</span></button>";
    }
    function numbersHtml() {
        return "<div class='vk-rmenu-head'>Numbering library</div><div class='pgw-tiles'>" + libTiles(NUM, "numbering", function (x) { return x[2] ? lines(x[2].map(function (s) { return [s, 0]; }), "num") : "<span class='pgw-none'>None</span>"; }) + "</div><hr/>" +
            fly("Change list level", "indent", levelsHtml()) +
            "<button type='button' class='vk-rmi' data-cmd='pgwNumStart'><i class='fa fa-sort-numeric-asc fa-fw'></i><span>Set numbering value…</span></button>";
    }
    function levelsHtml() {
        var marks = ["1.", "a.", "i.", "1.", "a.", "i.", "1.", "a.", "i."];
        return "<div class='pgw-levels'>" + marks.map(function (m, i) { return "<button type='button' class='vk-rmi' data-cmd='pgwLevel' data-arg='" + (i + 1) + "'><span style='padding-left:" + (i * 12) + "px'><b>" + m + "</b> Level " + (i + 1) + "</span></button>"; }).join("") + "</div>";
    }
    function currentML() {
        var l = rootList(); if (!l) return null;
        var m = /pg-ml-([a-z]+)/.exec(l.className); if (m) return m[1];
        if (l.getAttribute("data-ml")) return "def:" + l.getAttribute("data-ml");
        return l.tagName === "UL" ? "bullets" : "alpha";
    }
    function mlHtml() {
        var cur = currentML(), defs = doc.mlDefs || {};
        var curTile = cur ? (ML.filter(function (x) { return x[0] === cur; })[0]) : null;
        var h = cur ? "<div class='vk-rmenu-head'>Current list</div><div class='pgw-tiles ml'>" + (curTile ? tileML(curTile, true) : "<button type='button' class='pgw-tile on' title='Your own list'>" + lines([["1", 0], ["1.1", 10], ["1.1.1", 20]]) + "</button>") + "</div>" : "";
        h += "<div class='vk-rmenu-head'>List library</div><div class='pgw-tiles ml'>" + ML.map(function (x) { return tileML(x, x[0] === cur || (x[3] === "head" && doc.headNum === x[0].slice(2))); }).join("") + "</div>";
        var ids = Object.keys(defs);
        if (ids.length) h += "<div class='vk-rmenu-head'>Lists in this document</div><div class='pgw-tiles ml'>" + ids.map(function (id) { var d = defs[id]; return "<button type='button' class='pgw-tile' data-cmd='multilevel' data-arg='def:" + id + "' title='" + esc(d.name || "Own list") + "'>" + lines(d.levels.slice(0, 3).map(function (lv, i) { return [mlLabel(d, i), i * 10]; })) + "</button>"; }).join("") + "</div>";
        return h + "<hr/>" + fly("Change list level", "indent", levelsHtml()) +
            "<button type='button' class='vk-rmi' data-cmd='pgwMlDefine'><i class='fa fa-sliders fa-fw'></i><span>Define new multilevel list…</span></button>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwHeadNum' data-arg=''><i class='fa fa-ban fa-fw'></i><span>No heading numbers</span></button>";
    }
    function tileML(x, onCur) {
        if (x[0] === "none") return "<button type='button' class='pgw-tile" + (onCur ? " on" : "") + "' data-cmd='multilevel' data-arg='none' title='No list'><span class='pgw-none'>None</span></button>";
        var cmd = x[3] === "head" ? "pgwHeadNum" : "multilevel", arg = x[3] === "head" ? x[0].slice(2) : x[0];
        return "<button type='button' class='pgw-tile" + (onCur ? " on" : "") + "' data-cmd='" + cmd + "' data-arg='" + arg + "' title='" + esc(x[1]) + "'>" + lines(x[2], x[3] || "") + "</button>";
    }
    menuHook("[data-pgw-bullets]", function (el) { el.innerHTML = bulletsHtml(); });
    menuHook("[data-pgw-numbers]", function (el) { el.innerHTML = numbersHtml(); });
    menuHook("[data-pgw-ml]", function (el) { el.innerHTML = mlHtml(); });

    var oldBul = VK.handlers.bullets;
    on("bullets", function (k, b) {
        if (k === "none") { PG.restore(); var l = listOf(); if (l) document.execCommand(l.tagName === "UL" ? "insertUnorderedList" : "insertOrderedList"); changed(); return; }
        var sym = /^sym:(.+)$/.exec(k || ""), css = sym ? '"' + sym[1].replace(/"/g, "") + '  "' : BULCSS[k];
        if (!css) { if (oldBul) oldBul(k, b); return; }
        oldBul("disc", null); var l2 = listOf(); if (l2) { l2.classList.remove("pg-b-check", "pg-b-arrow", "pg-b-star"); l2.style.listStyleType = css; if (!l2.className) l2.removeAttribute("class"); }
        changed();
    });
    var oldNum = VK.handlers.numbering;
    on("numbering", function (k, b) {
        if (k === "none") { PG.restore(); var l = listOf(); if (l && l.tagName === "OL") document.execCommand("insertOrderedList"); changed(); return; }
        if (oldNum) oldNum(k, b);
    });
    // list levels: move an item into (or out of) a list inside the item above it, as Tab and Shift+Tab do
    function liDepth(li) { var d = 0, p = li.parentElement; while (p && page.contains(p)) { if (/^(OL|UL)$/.test(p.tagName)) d++; p = p.parentElement; } return d; }
    function liIn(li) {
        var prev = li.previousElementSibling; if (!prev || prev.tagName !== "LI") return false;
        var sub = prev.lastElementChild && /^(OL|UL)$/.test(prev.lastElementChild.tagName) ? prev.lastElementChild : null;
        if (!sub) { sub = document.createElement(li.parentElement.tagName); prev.appendChild(sub); }
        sub.appendChild(li); return true;
    }
    function liOut(li) {
        var list = li.parentElement, host = list.parentElement; if (!host || host.tagName !== "LI" || !page.contains(host)) return false;
        var after = []; for (var n = li.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
        if (after.length) { var sub = document.createElement(list.tagName); after.forEach(function (x) { sub.appendChild(x); }); li.appendChild(sub); }
        host.after(li); if (!list.children.length) list.remove(); return true;
    }
    function keepCaret(li, fn) {
        var s = window.getSelection(), r = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
        fn(); if (r) { try { s.removeAllRanges(); s.addRange(r); } catch (x) { } PG.keep(); }
    }
    PG.listLevel = function (li, delta) { keepCaret(li, function () { var i; for (i = 0; i < Math.abs(delta); i++) if (!(delta > 0 ? liIn(li) : liOut(li))) break; }); changed(); };
    on("pgwLevel", function (n) {
        PG.restore(); var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement, li = el && el.closest("li");
        if (!li || !page.contains(li)) { VK.toast("Put the cursor in a list first.", "info"); return; }
        PG.listLevel(li, Math.max(1, Math.min(9, +n || 1)) - liDepth(li));
    });
    page.addEventListener("keydown", function (e) {
        if (e.key !== "Tab" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
        var s = window.getSelection(); if (!s.rangeCount) return;
        var n = s.getRangeAt(0).startContainer, el = n.nodeType === 1 ? n : n.parentElement, li = el && el.closest("li");
        if (!li || !page.contains(li) || li.closest("table")) return;
        e.preventDefault(); PG.listLevel(li, e.shiftKey ? -1 : 1);
    });
    on("pgwNumStart", function () {
        var l = listOf(); if (!l || l.tagName !== "OL") { VK.toast("Put the cursor in a numbered list first.", "info"); return; }
        PG.keep();
        PG.panel("Set numbering value", "sort-numeric-asc", "<label class='pgw-f'>Start at <input type='number' id='pgwStart' min='0' max='9999' value='" + (l.start || 1) + "' /></label><p class='pg-bs-muted'>The first item of this list gets this number; the rest follow on.</p>", "OK", function () { l.start = Math.max(0, +PG.fval("pgwStart") || 1); if (l.start === 1) l.removeAttribute("start"); changed(); }, "420px");
    });
    var SYMS = "● ○ ■ □ ◆ ◇ ❖ ➢ ➤ ► ▸ ✓ ✔ ✗ ★ ☆ ✦ ✧ ✿ ❀ ❁ ♦ ♥ ♣ ♠ ➔ ➜ → ⇒ – — • ◦ ⁃ ∎ ◉ ◎ ☐ ☑ ☒ ✎ ✉ ☎ ☀ ☘ ⚑ ♪ ॐ 🪷 🔹 🔸 ✅ 👉 ⭐ 📌".split(" ");
    on("pgwBulletNew", function () {
        PG.keep();
        var body = PG.panel("Define new bullet", "star-o", "<p class='pg-bs-muted'>Pick a symbol, or type any character or emoji.</p><div class='pgw-symgrid'>" + SYMS.map(function (s) { return "<button type='button' data-sym='" + s + "'>" + s + "</button>"; }).join("") + "</div><label class='pgw-f'>Bullet <input id='pgwSym' maxlength='4' value='◆' style='width:90px;font-size:18px;text-align:center' /></label>", "OK", function () {
            var s = PG.fval("pgwSym").trim(); if (!s) return false;
            var l = []; try { l = JSON.parse(localStorage.getItem("vk-pg-bullets") || "[]"); } catch (e) { }
            l = l.filter(function (x) { return x !== s; }); l.unshift(s); try { localStorage.setItem("vk-pg-bullets", JSON.stringify(l.slice(0, 8))); } catch (e) { }
            VK.handlers.bullets("sym:" + s);
        }, "520px");
        body.querySelector(".pgw-symgrid").addEventListener("click", function (e) { var b = e.target.closest("[data-sym]"); if (b) { document.getElementById("pgwSym").value = b.getAttribute("data-sym"); [].forEach.call(body.querySelectorAll("[data-sym]"), function (x) { x.classList.toggle("on", x === b); }); } });
    });

    // multilevel: new kinds, heading numbering and own definitions
    var oldML = VK.handlers.multilevel;
    on("multilevel", function (k, b) {
        var m = /^def:(.+)$/.exec(k || "");
        var r0 = PG.range(), n0 = r0.startContainer, li0 = (n0.nodeType === 1 ? n0 : n0.parentElement); li0 = li0 && li0.closest && li0.closest("li");
        function top(li) { var l = li && li.isConnected ? li.parentElement : null; while (l && l.parentElement && l.parentElement.closest("ol,ul") && page.contains(l.parentElement.closest("ol,ul"))) l = l.parentElement.closest("ol,ul"); return l; }
        if (m || k === "paren" || k === "outline") {
            oldML("alpha", b);
            var l = top(li0) || rootList(); if (!l) return;
            l.classList.remove("pg-ml-alpha"); if (m) { l.setAttribute("data-ml", m[1]); } else { l.removeAttribute("data-ml"); l.classList.add("pg-ml-" + k); }
            if (!l.className) l.removeAttribute("class"); changed(); return;
        }
        var l0 = top(li0) || rootList(); if (l0) { l0.removeAttribute("data-ml"); l0.classList.remove("pg-ml-paren", "pg-ml-outline"); }
        oldML(k, b);
    });
    function applyHeadNum() { ["decimal", "outline", "chapter"].forEach(function (k) { page.classList.toggle("pgw-hn-" + k, doc.headNum === k); }); }
    on("pgwHeadNum", function (k) { doc.headNum = k || ""; if (!doc.headNum) delete doc.headNum; applyHeadNum(); changed(); VK.toast(k ? "Headings are numbered now. Use Heading 1, 2 and 3 styles for the levels." : "Heading numbers removed.", "info"); });
    applyHeadNum();

    var FMT = [["decimal", "1, 2, 3"], ["lower-alpha", "a, b, c"], ["upper-alpha", "A, B, C"], ["lower-roman", "i, ii, iii"], ["upper-roman", "I, II, III"], ["decimal-leading-zero", "01, 02, 03"], ["devanagari", "१, २, ३"], ["bullet:●", "● bullet"], ["bullet:○", "○ bullet"], ["bullet:■", "■ bullet"], ["bullet:➢", "➢ bullet"], ["bullet:✓", "✓ bullet"], ["none", "(no number)"]];
    function sample(fmt, n) {
        if (/^bullet:/.test(fmt)) return fmt.slice(7); if (fmt === "none") return "";
        var R = function (x) { var v = [[10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]], o = ""; v.forEach(function (p) { while (x >= p[0]) { o += p[1]; x -= p[0]; } }); return o; };
        return { "lower-alpha": "abcdefghi".charAt(n - 1), "upper-alpha": "ABCDEFGHI".charAt(n - 1), "lower-roman": R(n), "upper-roman": R(n).toUpperCase(), "decimal-leading-zero": (n < 10 ? "0" : "") + n, devanagari: "१२३४५६७८९".charAt(n - 1) }[fmt] || String(n);
    }
    function mlLabel(d, i) {
        var lv = d.levels[i]; if (!lv) return "";
        if (lv.inc) { var parts = []; for (var j = 0; j <= i; j++) parts.push(sample(d.levels[j].fmt, 1)); return (lv.pre || "") + parts.join(".") + (lv.post || ""); }
        return (lv.pre || "") + sample(lv.fmt, 1) + (lv.post || "");
    }
    function mlCss() {
        var defs = doc.mlDefs || {}, css = "";
        Object.keys(defs).forEach(function (id) {
            var d = defs[id], sel = "#page ol[data-ml='" + id + "']";
            d.levels.forEach(function (lv, i) {
                var ol = sel + (i ? " " + new Array(i + 1).join("> li > ol ").trim() : ""), c = "pgw" + id + "_" + i;
                var cnt = function (j) { var f = d.levels[j].fmt; return /^bullet:/.test(f) ? '"' + f.slice(7) + '"' : f === "none" ? '""' : "counter(pgw" + id + "_" + j + "," + f + ")"; };
                var body = lv.inc ? (function () { var p = []; for (var j = 0; j <= i; j++) p.push(cnt(j)); return p.join(' "." '); })() : cnt(i);
                css += ol + "{list-style:none;counter-reset:" + c + ";padding-left:" + (+lv.ind || 1.1) + "cm}" + ol + " > li{counter-increment:" + c + ";position:relative}" +
                    ol + " > li::before{content:" + JSON.stringify(lv.pre || "") + " " + body + " " + JSON.stringify(lv.post || "") + ";position:absolute;right:100%;padding-right:.45em;white-space:nowrap;font-weight:600}";
            });
        });
        var st = document.getElementById("pgwMlStyle") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "pgwMlStyle" }));
        st.textContent = css;
    }
    mlCss();
    on("pgwMlDefine", function () {
        PG.keep();
        var d = { name: "My list", levels: [] }, i, lvl = 0;
        var base = [["decimal", "", ".", false], ["lower-alpha", "", ".", false], ["lower-roman", "", ".", false], ["decimal", "", ")", false], ["lower-alpha", "(", ")", false], ["lower-roman", "(", ")", false], ["decimal", "", ".", false], ["lower-alpha", "", ".", false], ["lower-roman", "", ".", false]];
        for (i = 0; i < 9; i++) d.levels.push({ fmt: base[i][0], pre: base[i][1], post: base[i][2], inc: base[i][3], ind: 1.1 });
        var html = "<div class='pgw-mld'><div class='pgw-mld-lv'>" + d.levels.map(function (x, k) { return "<button type='button' data-lv='" + k + "'" + (k ? "" : " class='on'") + ">" + (k + 1) + "</button>"; }).join("") + "</div>" +
            "<div class='pgw-mld-f'><label class='pgw-f'>Name <input id='pgwMlName' value='My list' /></label>" +
            "<label class='pgw-f'>Number style <select id='pgwMlFmt'>" + FMT.map(function (f) { return "<option value='" + f[0] + "'>" + f[1] + "</option>"; }).join("") + "</select></label>" +
            "<label class='pgw-f'>Text before <input id='pgwMlPre' maxlength='12' /></label><label class='pgw-f'>Text after <input id='pgwMlPost' maxlength='12' /></label>" +
            "<label class='pgw-f'>Indent (cm) <input id='pgwMlInd' type='number' step='0.1' min='0.3' max='4' /></label>" +
            "<label class='pgw-chk'><input type='checkbox' id='pgwMlInc' /> Show the numbers of the levels above (1.1.1)</label></div>" +
            "<div class='pgw-mld-prev' id='pgwMlPrev'></div></div>";
        var body = PG.panel("Define new multilevel list", "sliders", html, "OK", function () {
            save(); d.name = PG.fval("pgwMlName") || "My list";
            doc.mlDefs = doc.mlDefs || {}; var id = "m" + Math.random().toString(36).slice(2, 7); doc.mlDefs[id] = d; mlCss();
            VK.handlers.multilevel("def:" + id);
        }, "700px");
        function load() { var lv = d.levels[lvl]; PG.set("pgwMlFmt", lv.fmt); PG.set("pgwMlPre", lv.pre); PG.set("pgwMlPost", lv.post); PG.set("pgwMlInd", lv.ind); document.getElementById("pgwMlInc").checked = !!lv.inc; prev(); }
        function save() { var lv = d.levels[lvl]; lv.fmt = PG.fval("pgwMlFmt"); lv.pre = PG.fval("pgwMlPre"); lv.post = PG.fval("pgwMlPost"); lv.ind = +PG.fval("pgwMlInd") || 1.1; lv.inc = PG.fval("pgwMlInc"); }
        function prev() { save(); document.getElementById("pgwMlPrev").innerHTML = d.levels.map(function (x, k) { return "<div style='padding-left:" + (k * 14) + "px'" + (k === lvl ? " class='on'" : "") + "><b>" + esc(mlLabel(d, k)) + "</b><i></i></div>"; }).join(""); }
        body.addEventListener("input", prev); body.addEventListener("change", prev);
        body.querySelector(".pgw-mld-lv").addEventListener("click", function (e) { var b = e.target.closest("[data-lv]"); if (!b) return; save(); lvl = +b.getAttribute("data-lv"); [].forEach.call(body.querySelectorAll("[data-lv]"), function (x) { x.classList.toggle("on", x === b); }); load(); });
        load();
    });

    // ------------------------------------------------------------------ underline styles and colour
    var UL = [["solid", "Single", "solid", "1px"], ["double", "Double", "double", "1px"], ["thick", "Thick", "solid", "2.5px"], ["dotted", "Dotted", "dotted", "1.5px"], ["dashed", "Dashed", "dashed", "1.5px"],
        ["dashthick", "Thick dashes", "dashed", "2.5px"], ["wavy", "Wavy", "wavy", "1px"], ["wavythick", "Thick wavy", "wavy", "2px"]];
    function swatchRows(cmd) {
        var cols = CP.themeCols ? CP.themeCols() : [["#FFFFFF", "White"], ["#000000", "Black"]], h = "<div class='vk-cp-h'>Theme colours</div><div class='vk-cp-grid'>";
        cols.forEach(function (c) { h += "<button type='button' class='vk-csw' data-cmd='" + cmd + "' data-arg='" + c[0] + "' title='" + esc(c[1]) + "' style='background:" + c[0] + "'></button>"; });
        h += "</div><div class='vk-cp-grid steps'>";
        [0, 1, 2, 3, 4].forEach(function (r) { cols.forEach(function (c) { var L = CP.lum ? CP.lum(c[0]) : .5, st = L > .95 ? [[.05, "#000000"], [.15, "#000000"], [.25, "#000000"], [.35, "#000000"], [.5, "#000000"]] : L < .08 ? [[.5, "#FFFFFF"], [.35, "#FFFFFF"], [.25, "#FFFFFF"], [.15, "#FFFFFF"], [.05, "#FFFFFF"]] : [[.8, "#FFFFFF"], [.6, "#FFFFFF"], [.4, "#FFFFFF"], [.25, "#000000"], [.5, "#000000"]], s = st[r], v = mix(c[0], s[1], s[0]); h += "<button type='button' class='vk-csw' data-cmd='" + cmd + "' data-arg='" + v + "' title='" + esc(c[1]) + " " + v + "' style='background:" + v + "'></button>"; }); });
        h += "</div><div class='vk-cp-h'>Standard colours</div><div class='vk-cp-grid'>";
        ["#C00000", "#FF0000", "#FFC000", "#FFFF00", "#92D050", "#00B050", "#00B0F0", "#0070C0", "#002060", "#7030A0"].forEach(function (c) { h += "<button type='button' class='vk-csw' data-cmd='" + cmd + "' data-arg='" + c + "' title='" + c + "' style='background:" + c + "'></button>"; });
        return h + "</div>";
    }
    function ulHtml() {
        return UL.map(function (u) { return "<button type='button' class='vk-rmi pgw-ul' data-cmd='pgwUnderline' data-arg='" + u[0] + "' title='" + u[1] + " underline'><svg viewBox='0 0 150 12' width='150' height='12'><text x='0' y='8' font-size='0'></text>" + ulSvg(u) + "</svg></button>"; }).join("") +
            "<button type='button' class='vk-rmi' data-cmd='pgwUnderline' data-arg='none'><i class='fa fa-ban fa-fw'></i><span>None</span></button><hr/>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwUnderlineMore'><i class='fa fa-sliders fa-fw'></i><span>More underlines…</span></button>" +
            fly("Underline colour", "tint", swatchRows("pgwUnderlineColor") + "<button type='button' class='vk-rmi' data-cmd='pgwUnderlineColor' data-arg=''><i class='fa fa-circle fa-fw'></i><span>Automatic</span></button>", "pgw-cfly");
    }
    function ulSvg(u) {
        var y = 6, c = "currentColor";
        if (u[0] === "double") return "<line x1='0' x2='150' y1='4' y2='4' stroke='" + c + "' stroke-width='1.2'/><line x1='0' x2='150' y1='8' y2='8' stroke='" + c + "' stroke-width='1.2'/>";
        if (/wavy/.test(u[0])) { var d = "M0 " + y; for (var x = 0; x < 150; x += 8) d += " q2 -4 4 0 t4 0"; return "<path d='" + d + "' fill='none' stroke='" + c + "' stroke-width='" + (u[0] === "wavy" ? 1.2 : 2.2) + "'/>"; }
        var dash = u[2] === "dotted" ? "1.5 3" : u[2] === "dashed" ? (u[0] === "dashthick" ? "9 5" : "6 4") : "";
        return "<line x1='0' x2='150' y1='" + y + "' y2='" + y + "' stroke='" + c + "' stroke-width='" + parseFloat(u[3]) * 1.2 + "'" + (dash ? " stroke-dasharray='" + dash + "'" : "") + (u[2] === "dotted" ? " stroke-linecap='round'" : "") + "/>";
    }
    menuHook("[data-pgw-ul]", function (el) { el.innerHTML = ulHtml(); });
    function clearUnderline() {
        PG.restore(); if (document.queryCommandState("underline")) document.execCommand("underline");
        var r = PG.range(); [page, PG.header, PG.footer].forEach(function (h) { h.querySelectorAll("span[style*='text-decoration']").forEach(function (s) { if (r.intersectsNode(s)) { s.style.textDecorationLine = ""; s.style.textDecorationStyle = ""; s.style.textDecorationThickness = ""; s.style.textDecorationColor = ""; s.style.textDecoration = ""; s.style.textUnderlineOffset = ""; } }); });
    }
    on("pgwUnderline", function (k) {
        if (k === "none") { clearUnderline(); changed(); return; }
        var u = UL.filter(function (x) { return x[0] === k; })[0] || UL[0];
        clearUnderline(); PG.inline({ textDecorationLine: "underline", textDecorationStyle: u[2], textDecorationThickness: u[3], textUnderlineOffset: "2px" });
    });
    on("pgwUnderlineColor", function (c) { PG.restore(); var st = { textDecorationLine: "underline", textDecorationColor: c || "" }; PG.inline(st); });
    on("pgwUnderlineMore", function () {
        PG.keep();
        PG.panel("Underline", "underline", "<label class='pgw-f'>Style <select id='pgwUlS'>" + UL.map(function (u) { return "<option value='" + u[0] + "'>" + u[1] + "</option>"; }).join("") + "</select></label>" +
            "<label class='pgw-f'>Colour <input type='color' id='pgwUlC' value='#1F2238' /></label><label class='pgw-f'>Gap under the text (px) <input type='number' id='pgwUlO' min='0' max='12' value='2' /></label>" +
            "<label class='pgw-chk'><input type='checkbox' id='pgwUlSkip' checked /> Break the line around letters that hang down (g, p, y)</label>" +
            "<p class='pgw-ulprev' id='pgwUlPrev'>Akshara Pages underline</p>", "OK", function () {
                var u = UL.filter(function (x) { return x[0] === PG.fval("pgwUlS"); })[0] || UL[0];
                clearUnderline(); PG.inline({ textDecorationLine: "underline", textDecorationStyle: u[2], textDecorationThickness: u[3], textDecorationColor: PG.fval("pgwUlC"), textUnderlineOffset: (+PG.fval("pgwUlO") || 0) + "px", textDecorationSkipInk: PG.fval("pgwUlSkip") ? "auto" : "none" });
            }, "460px");
        var pv = function () { var u = UL.filter(function (x) { return x[0] === PG.fval("pgwUlS"); })[0] || UL[0], p = document.getElementById("pgwUlPrev"); if (!p) return; p.style.textDecoration = "underline " + u[2] + " " + PG.fval("pgwUlC"); p.style.textDecorationThickness = u[3]; p.style.textUnderlineOffset = (+PG.fval("pgwUlO") || 0) + "px"; p.style.textDecorationSkipInk = PG.fval("pgwUlSkip") ? "auto" : "none"; };
        document.getElementById("pgxBody").addEventListener("input", pv); document.getElementById("pgxBody").addEventListener("change", pv); pv();
    });

    // ------------------------------------------------------------------ tables: Quick tables, text ↔ table, Draw table
    var MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    function calendar(look) {
        var d = new Date(), y = d.getFullYear(), m = d.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate(), h = "", c, day = 1;
        h += "<table class='pg-table pgw-qt pgw-cal pgw-cal-" + look + "'><caption>" + MON[m] + (look === 2 ? "" : " " + y) + "</caption><thead><tr>" + ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(function (x) { return "<th>" + (look === 1 ? x.charAt(0) : x) + "</th>"; }).join("") + "</tr></thead><tbody>";
        for (var r = 0; r < 6 && day <= days; r++) { h += "<tr>"; for (c = 0; c < 7; c++) { if ((r === 0 && c < first) || day > days) h += "<td></td>"; else h += "<td>" + (day++) + "</td>"; } h += "</tr>"; }
        return h + "</tbody></table><p><br></p>";
    }
    function tbl(cls, cap, head, rows) { return "<table class='pg-table pgw-qt " + cls + "'>" + (cap ? "<caption>" + cap + "</caption>" : "") + "<thead><tr>" + head.map(function (x) { return "<th>" + x + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.map(function (r) { return "<tr" + (r.sub ? " class='pgw-sub'" : "") + ">" + (r.sub ? "<td colspan='" + head.length + "'>" + r.sub + "</td>" : r.map(function (x) { return "<td>" + x + "</td>"; }).join("")) + "</tr>"; }).join("") + "</tbody></table><p><br></p>"; }
    var QT = [
        ["Calendar, simple", function () { return calendar(0); }], ["Calendar, small", function () { return calendar(1); }], ["Calendar, bold month", function () { return calendar(2); }],
        ["Two-column list", function () { return tbl("pgw-qt-double", "Planets and their moons", ["Planet", "Moons", "Planet", "Moons"], [["Mercury", "0", "Jupiter", "95"], ["Venus", "0", "Saturn", "146"], ["Earth", "1", "Uranus", "28"], ["Mars", "2", "Neptune", "16"]]); }],
        ["Distance grid", function () { return tbl("pgw-qt-matrix", "Road distance (km, rounded)", ["From / to", "Mumbai", "Delhi", "Kolkata", "Chennai"], [["Mumbai", "—", "", "", ""], ["Delhi", "1,400", "—", "", ""], ["Kolkata", "1,950", "1,500", "—", ""], ["Chennai", "1,330", "2,180", "1,670", "—"]]); }],
        ["Simple list", function () { return tbl("pgw-qt-list", "", ["Item", "Needed"], [["Notebooks", "12"], ["Pens", "24"], ["Folders", "6"], ["Sticky notes", "4 packs"], ["Printer paper", "2 reams"]]); }],
        ["With section rows", function () { return tbl("pgw-qt-sub", "Library visits", ["Branch", "This year", "Last year", "Change"], [{ sub: "City branches" }, ["Central", "18,420", "16,950", "+9%"], ["Riverside", "9,310", "9,880", "−6%"], { sub: "Town branches" }, ["Hillview", "4,120", "3,760", "+10%"], ["Lakeside", "2,980", "2,640", "+13%"], ["Total", "34,830", "33,230", "+5%"]]); }],
        ["Price list", function () { return tbl("pgw-qt-price", "Price list", ["Service", "Time", "Price (₹)"], [["Design review", "1 hour", "2,500"], ["Site visit", "Half day", "6,000"], ["Workshop", "Full day", "18,000"], ["Report", "Per page", "450"]]); }],
        ["Week timetable", function () { return tbl("pgw-qt-week", "Weekly timetable", ["Time", "Mon", "Tue", "Wed", "Thu", "Fri"], [["9:00", "Maths", "Science", "Maths", "English", "Art"], ["10:00", "English", "Maths", "Hindi", "Science", "Maths"], ["11:00", "Break", "Break", "Break", "Break", "Break"], ["11:20", "History", "Games", "Science", "Maths", "Music"]]); }]
    ];
    function qtHtml() { return "<div class='vk-rmenu-head'>Quick tables</div><div class='pgw-qtgal'>" + QT.map(function (q, i) { return "<button type='button' data-cmd='pgwQuickTable' data-arg='" + i + "' title='" + q[0] + "'><span class='pgw-qtpv'>" + q[1]() + "</span><small>" + q[0] + "</small></button>"; }).join("") + "</div>"; }
    menuHook("[data-pgw-tablemore]", function (el) {
        el.innerHTML = "<button type='button' class='vk-rmi' data-cmd='pgwDrawTable'><i class='fa fa-pencil fa-fw'></i><span>Draw table</span><small>drag on the page</small></button>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwTextToTable'><i class='fa fa-th fa-fw'></i><span>Convert text to table…</span></button>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwTableToText'><i class='fa fa-align-left fa-fw'></i><span>Convert table to text…</span></button>" +
            fly("Quick tables", "th-large", qtHtml(), "pgw-qtfly");
    });
    on("pgwQuickTable", function (i) { var q = QT[+i]; if (q) PG.insertHTML(q[1]()); });
    on("pgwTextToTable", function () {
        PG.restore(); var bl = PG.blocks().filter(function (b) { return page.contains(b) && !b.closest("table"); });
        if (!bl.length || !bl.some(function (b) { return b.textContent.trim(); })) { VK.toast("Select the lines of text to turn into a table.", "info"); return; }
        PG.keep();
        PG.panel("Convert text to table", "th", "<p class='pg-bs-muted'>" + bl.length + " line" + (bl.length > 1 ? "s" : "") + " selected. Each line becomes a row.</p><div class='pgw-radio'>Split each line at" +
            ["tab|Tabs", "comma|Commas", "semi|Semicolons", "space|Spaces", "other|Other:"].map(function (o, i) { var p = o.split("|"); return "<label><input type='radio' name='pgwSep' value='" + p[0] + "'" + (i === (bl[0].textContent.indexOf("\t") >= 0 ? 0 : 1) ? " checked" : "") + " /> " + p[1] + "</label>"; }).join("") +
            "<input id='pgwSepO' maxlength='2' value='|' style='width:46px' /></div><label class='pgw-chk'><input type='checkbox' id='pgwHead' checked /> First line is the heading row</label>", "OK", function () {
                var v = (document.querySelector("input[name=pgwSep]:checked") || {}).value || "comma", sep = { tab: "\t", comma: ",", semi: ";", space: /\s+/ }[v] || PG.fval("pgwSepO") || "|";
                var rows = bl.map(function (b) { return b.innerText.replace(/\n$/, "").split(sep).map(function (c) { return c.trim(); }); }), n = Math.max.apply(null, rows.map(function (r) { return r.length; }));
                var head = PG.fval("pgwHead"), h = "<table class='pg-table'>" + rows.map(function (r, i) { var t = i === 0 && head ? "th" : "td", cells = ""; for (var c = 0; c < n; c++) cells += "<" + t + ">" + (esc(r[c] || "") || "<br>") + "</" + t + ">"; return (i === 0 && head ? "<thead>" : i === (head ? 1 : 0) ? "<tbody>" : "") + "<tr>" + cells + "</tr>" + (i === 0 && head ? "</thead>" : ""); }).join("") + "</tbody></table>";
                var t = document.createElement("template"); t.innerHTML = h; bl[0].before(t.content); bl.forEach(function (b) { b.remove(); }); changed();
            }, "520px");
    });
    on("pgwTableToText", function () {
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement, t = el && el.closest("table");
        if (!t || !page.contains(t)) { VK.toast("Put the cursor in a table first.", "info"); return; }
        PG.panel("Convert table to text", "align-left", "<div class='pgw-radio'>Put between cells" + ["tab|Tabs", "comma|Commas", "semi|Semicolons", "dash|Dashes ( – )"].map(function (o, i) { var p = o.split("|"); return "<label><input type='radio' name='pgwSep2' value='" + p[0] + "'" + (i === 0 ? " checked" : "") + " /> " + p[1] + "</label>"; }).join("") + "</div>", "OK", function () {
            var v = (document.querySelector("input[name=pgwSep2]:checked") || {}).value, sep = { tab: "\t", comma: ", ", semi: "; ", dash: " – " }[v] || "\t";
            var h = [].map.call(t.rows, function (row) { return "<p" + (sep === "\t" ? " style='white-space:pre-wrap'" : "") + ">" + [].map.call(row.cells, function (c) { return esc(c.innerText.trim()); }).join(sep) + "</p>"; }).join("");
            var tp = document.createElement("template"); tp.innerHTML = h; t.before(tp.content); t.remove(); changed();
        }, "460px");
    });
    // Draw table: drag a box on the page; rows and columns follow its size
    var drawOn = false, drawBox = document.createElement("div"); drawBox.className = "pgw-drawbox vk-no-pdf"; drawBox.hidden = true; document.body.appendChild(drawBox);
    on("pgwDrawTable", function () { drawOn = !drawOn; document.body.classList.toggle("pgw-drawing", drawOn); VK.toast(drawOn ? "Drag a box on the page to draw a table. Esc stops." : "Draw table is off.", "info"); });
    document.addEventListener("keydown", function (e) { if (drawOn && e.key === "Escape") { drawOn = false; document.body.classList.remove("pgw-drawing"); drawBox.hidden = true; } });
    page.addEventListener("mousedown", function (e) {
        if (!drawOn || e.button) return; e.preventDefault();
        var x0 = e.clientX, y0 = e.clientY, cr = null;
        if (document.caretRangeFromPoint) cr = document.caretRangeFromPoint(x0, y0);
        drawBox.hidden = false;
        function mv(ev) { var l = Math.min(x0, ev.clientX), t = Math.min(y0, ev.clientY), w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0), z = parseFloat(PG.sheet.style.zoom) || 1; drawBox.style.cssText = "left:" + l + "px;top:" + t + "px;width:" + w + "px;height:" + h + "px"; drawBox.setAttribute("data-rc", Math.max(1, Math.round(h / z / 30)) + " × " + Math.max(1, Math.round(w / z / 110))); }
        function up(ev) {
            document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up); drawBox.hidden = true;
            var z = parseFloat(PG.sheet.style.zoom) || 1, rows = Math.max(1, Math.min(40, Math.round(Math.abs(ev.clientY - y0) / z / 30))), cols = Math.max(1, Math.min(12, Math.round(Math.abs(ev.clientX - x0) / z / 110)));
            if (Math.abs(ev.clientX - x0) < 20 || Math.abs(ev.clientY - y0) < 14) return;
            if (cr && page.contains(cr.startContainer)) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(cr); PG.keep(); }
            var h = "<table class='pg-table pgw-drawn' style='width:" + Math.round(Math.abs(ev.clientX - x0) / z) + "px'><tbody>";
            for (var r = 0; r < rows; r++) { h += "<tr>"; for (var c = 0; c < cols; c++) h += "<td><br></td>"; h += "</tr>"; }
            PG.insertHTML(h + "</tbody></table><p><br></p>");
        }
        document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
    }, true);

    // ------------------------------------------------------------------ Design › Colours and Fonts (our own named sets)
    // [name, dark text, light background, accent 1 … accent 6]
    var CSETS = [
        ["Akshara", "#1E2060", "#E8E9F7", "#3F45B5", "#14A3A0", "#E8B04B", "#C24A1C", "#5B2A86", "#2E9E5B"], ["Ink and paper", "#000000", "#FFFFFF", "#595959", "#7F7F7F", "#A5A5A5", "#BFBFBF", "#D9D9D9", "#3F3F3F"],
        ["Saffron", "#3A1E06", "#FFF4E5", "#F08A24", "#C2410C", "#E8B04B", "#8E1B3A", "#5B6B2E", "#1F56B8"], ["Lagoon", "#06323A", "#E6F7F6", "#0EA5B7", "#14A3A0", "#2F7FD8", "#6D4AFF", "#34C79A", "#F08A24"],
        ["Monsoon", "#1D2733", "#EEF3F7", "#3B6E8F", "#5C8FA8", "#7FB3C8", "#2E5266", "#9DB4C0", "#C2A878"], ["Peacock", "#0A2A3D", "#E9F5F3", "#0F7C8C", "#1F56B8", "#2E9E5B", "#B0306E", "#E8B04B", "#5B2A86"],
        ["Lotus", "#3B1230", "#FDF2F8", "#E8517A", "#B0306E", "#F59EB5", "#7C3AED", "#14A3A0", "#E8B04B"], ["Sandalwood", "#3B2A1A", "#FBF6EA", "#A1662F", "#C8871B", "#7A5230", "#5E7A4A", "#B5543C", "#6B5B95"],
        ["Indigo night", "#101233", "#EEF0FF", "#3F45B5", "#6D4AFF", "#1F56B8", "#0EA5B7", "#E8517A", "#F2C14E"], ["Marigold", "#3A2A00", "#FFF8DC", "#F2A900", "#E67E22", "#C0392B", "#7D9D2B", "#2C7FB8", "#8E44AD"],
        ["Tulsi", "#10301F", "#EEF7EF", "#2E9E5B", "#127A4F", "#7CB342", "#0E7490", "#C2410C", "#A16207"], ["Ganga", "#0B2545", "#EEF4FB", "#13315C", "#1F6FB2", "#8DA9C4", "#4BA3C3", "#E07A5F", "#81B29A"],
        ["Himalaya", "#1E293B", "#F1F5F9", "#475569", "#0EA5E9", "#94A3B8", "#16A34A", "#D97706", "#6366F1"], ["Kesar", "#4A1D0A", "#FFF1E6", "#E36414", "#FB8B24", "#9A031E", "#5F0F40", "#0F4C5C", "#E9C46A"],
        ["Neem", "#1F2A14", "#F4F8EC", "#5B7F2B", "#8DB33A", "#3A5A40", "#A3B18A", "#BC6C25", "#DDA15E"], ["Jamun", "#2A0F2E", "#F7EEF8", "#6A1B9A", "#8E24AA", "#AB47BC", "#C2185B", "#00897B", "#FBC02D"],
        ["Mango", "#3D2B00", "#FFFBEA", "#FFB703", "#FB8500", "#219EBC", "#023047", "#8ECAE6", "#6A994E"], ["Coral reef", "#2B1B17", "#FFF1EE", "#F25C54", "#F7B267", "#F79D65", "#4ECDC4", "#1A535C", "#FFE66D"],
        ["Slate and gold", "#1F2238", "#F3F4F6", "#334155", "#B08D3C", "#64748B", "#0F766E", "#9F1239", "#1D4ED8"], ["Twilight", "#14142B", "#F0EFFA", "#5A4FCF", "#9B5DE5", "#F15BB5", "#00BBF9", "#00F5D4", "#FEE440"],
        ["Spring", "#1B3022", "#F2FBF3", "#57CC99", "#38A3A5", "#80ED99", "#22577A", "#F4A259", "#E76F51"], ["Earth", "#2D2016", "#F6F1EA", "#8C5E3C", "#B0794A", "#6F7D46", "#A44A3F", "#3E5C76", "#D4A373"],
        ["Rose garden", "#3A0D1F", "#FFF0F3", "#C9184A", "#FF4D6D", "#FF8FA3", "#590D22", "#2D6A4F", "#F4A261"], ["Ocean deep", "#021B2E", "#EAF4FB", "#0353A4", "#006DAA", "#061A40", "#00A6A6", "#F4B942", "#B9D6F2"]
    ];
    var oldPal = VK.themePalette;
    VK.themePalette = function () { var t = doc.theme, base = oldPal ? oldPal() : []; if (t && t.acc && t.acc.length) return [base[0], base[1], base[2]].concat(t.acc); return base; };
    function customSets() { try { return JSON.parse(localStorage.getItem("vk-pg-colorsets") || "[]"); } catch (e) { return []; } }
    function csRow(s, i, cur) { return "<button type='button' class='vk-rmi pgw-cs" + (cur ? " on" : "") + "' data-cmd='pgwColors' data-arg='" + i + "' title='" + esc(s[0]) + "'><span class='pgw-cs-sw'>" + s.slice(1, 9).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span><span>" + esc(s[0]) + "</span></button>"; }
    function colorsHtml() {
        var cur = (doc.theme || {}).name, cu = customSets();
        return (cu.length ? "<div class='vk-rmenu-head'>Your colours</div>" + cu.map(function (s, i) { return csRow(s, "c" + i, s[0] === cur); }).join("") : "") +
            "<div class='vk-rmenu-head'>Akshara colours</div><div class='pgw-cslist'>" + CSETS.map(function (s, i) { return csRow(s, i, s[0] === cur); }).join("") + "</div><hr/>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwColorsCustom'><i class='fa fa-eyedropper fa-fw'></i><span>Customise colours…</span></button>";
    }
    function setColors(s) {
        var cur = doc.theme || {};
        doc.theme = { id: "cs", name: s[0], pal: [s[3], s[4], s[2], s[1]], font: cur.font || 0, acc: s.slice(5, 9) };
        if (cur.fontPair) doc.theme.fontPair = cur.fontPair;
        PG.applyDesign(); if (CP.refresh) CP.refresh(); changed(); VK.toast("Colours: " + s[0] + ".", "success");
    }
    on("pgwColors", function (i) { var s = /^c/.test(i) ? customSets()[+i.slice(1)] : CSETS[+i]; if (s) setColors(s); });
    on("pgwColorsCustom", function () {
        var t = doc.theme, base = t && t.pal ? [t.name || "My colours", t.pal[3], t.pal[2], t.pal[0], t.pal[1]].concat(t.acc || ["#E8B04B", "#C24A1C", "#5B2A86", "#2E9E5B"]) : CSETS[0].slice();
        var names = ["Text, dark", "Background, light", "Accent 1", "Accent 2", "Accent 3", "Accent 4", "Accent 5", "Accent 6"];
        PG.panel("Customise colours", "eyedropper", "<div class='pgw-ccust'>" + names.map(function (n, i) { return "<label class='pgw-f'>" + n + " <input type='color' id='pgwCc" + i + "' value='" + base[i + 1] + "' /></label>"; }).join("") + "</div><label class='pgw-f'>Name <input id='pgwCcName' value='" + esc(base[0] === "Custom" ? "My colours" : base[0]) + "' /></label>", "Save", function () {
            var s = [PG.fval("pgwCcName") || "My colours"]; for (var i = 0; i < 8; i++) s.push(PG.fval("pgwCc" + i).toUpperCase());
            var cu = customSets().filter(function (x) { return x[0] !== s[0]; }); cu.unshift(s); try { localStorage.setItem("vk-pg-colorsets", JSON.stringify(cu.slice(0, 12))); } catch (e) { }
            setColors(s);
        }, "560px");
    });
    menuHook("[data-pgw-colors]", function (el) { el.innerHTML = colorsHtml(); });

    var F = PG.FONTS || [], BASEF = F.length;
    [["Heritage", "Georgia, serif", "'Palatino Linotype', Palatino, serif"], ["Newsroom", "Verdana, sans-serif", "Georgia, serif"], ["Studio", "'Trebuchet MS', sans-serif", "'Trebuchet MS', sans-serif"],
        ["Ledger", "Cambria, Caladea, Georgia, serif", "Cambria, Caladea, Georgia, serif"], ["Brief", "Arial, Helvetica, sans-serif", "Arial, Helvetica, sans-serif"], ["Gazette", "'Times New Roman', Times, serif", "Arial, Helvetica, sans-serif"],
        ["Plain sans", "Tahoma, Verdana, sans-serif", "Tahoma, Verdana, sans-serif"], ["Scholar", "Garamond, 'EB Garamond', Georgia, serif", "Garamond, 'EB Garamond', Georgia, serif"], ["Bold slab", "Georgia, serif", "Rockwell, 'Roboto Slab', Georgia, serif"],
        ["Soft round", "'Segoe UI', Tahoma, sans-serif", "'Arial Rounded MT Bold', 'Segoe UI', sans-serif"], ["Code notes", "Inter, 'Segoe UI', sans-serif", "Consolas, 'Courier New', monospace"], ["Devanagari", "'Noto Sans Devanagari', Mangal, 'Segoe UI', sans-serif", "'Noto Serif Devanagari', Mangal, Georgia, serif"]
    ].forEach(function (f) { if (!F.some(function (x) { return x[0] === f[0]; })) F.push(f); });
    function first(f) { return String(f).split(",")[0].replace(/'/g, "").trim(); }
    function customFonts() { try { return JSON.parse(localStorage.getItem("vk-pg-fontsets") || "[]"); } catch (e) { return []; } }
    function ensureFont(pair) { for (var i = 0; i < F.length; i++) if (F[i][0] === pair[0] && F[i][1] === pair[1] && F[i][2] === pair[2]) return i; F.push(pair); return F.length - 1; }
    if (doc.theme && doc.theme.fontPair) { doc.theme.font = ensureFont(doc.theme.fontPair); setTimeout(function () { PG.applyDesign(); }, 0); }
    customFonts().forEach(ensureFont);
    function fontsHtml() {
        var cur = doc.theme ? doc.theme.font || 0 : 0;
        return "<div class='vk-rmenu-head'>Font sets: headings and body</div><div class='pgw-fslist'>" + F.map(function (f, i) {
            return "<button type='button' class='vk-rmi pgw-fs" + (i === cur ? " on" : "") + "' data-cmd='pgwFonts' data-arg='" + i + "' title='" + esc(f[0]) + "'><span class='pgw-fs-aa' style=\"font-family:" + esc(f[2]) + "\">Aa</span><span class='pgw-fs-t'><b>" + esc(f[0]) + "</b><span style=\"font-family:" + esc(f[2]) + "\">" + esc(first(f[2])) + "</span><small style=\"font-family:" + esc(f[1]) + "\">" + esc(first(f[1])) + "</small></span></button>";
        }).join("") + "</div><hr/><button type='button' class='vk-rmi' data-cmd='pgwFontsCustom'><i class='fa fa-font fa-fw'></i><span>Customise fonts…</span></button>";
    }
    function setFont(i) { var cur = doc.theme || { pal: ["#3F45B5", "#14A3A0", "#E8E9F7", "#1E2060"] }; var t = {}; for (var k in cur) t[k] = cur[k]; t.id = t.id || "custom"; t.name = t.name || "Custom"; t.font = i; if (i >= BASEF) t.fontPair = F[i]; else delete t.fontPair; doc.theme = t; PG.applyDesign(); changed(); }
    on("pgwFonts", function (i) { i = +i; if (F[i]) setFont(i); });
    on("pgwFontsCustom", function () {
        var list = "Inter,Arial,Calibri,Cambria,Georgia,Garamond,Segoe UI,Tahoma,Times New Roman,Trebuchet MS,Verdana,Courier New,Palatino Linotype,Consolas,Noto Sans Devanagari,Noto Serif Devanagari".split(",");
        var cur = F[doc.theme ? doc.theme.font || 0 : 0] || F[0], opt = function (sel) { return list.map(function (f) { return "<option" + (f === sel ? " selected" : "") + " style=\"font-family:'" + f + "'\">" + f + "</option>"; }).join(""); };
        PG.panel("Customise fonts", "font", "<label class='pgw-f'>Heading font <select id='pgwFh'>" + opt(first(cur[2])) + "</select></label><label class='pgw-f'>Body font <select id='pgwFb'>" + opt(first(cur[1])) + "</select></label><label class='pgw-f'>Name <input id='pgwFn' value='My fonts' /></label><div class='pgw-fprev' id='pgwFprev'><b>Heading</b><p>Body text looks like this. The quick brown fox jumps over the lazy dog.</p></div>", "Save", function () {
            var pair = [PG.fval("pgwFn") || "My fonts", "'" + PG.fval("pgwFb") + "', sans-serif", "'" + PG.fval("pgwFh") + "', serif"];
            var cu = customFonts().filter(function (x) { return x[0] !== pair[0]; }); cu.unshift(pair); try { localStorage.setItem("vk-pg-fontsets", JSON.stringify(cu.slice(0, 10))); } catch (e) { }
            setFont(ensureFont(pair));
        }, "520px");
        var pv = function () { var p = document.getElementById("pgwFprev"); if (!p) return; p.querySelector("b").style.fontFamily = "'" + PG.fval("pgwFh") + "'"; p.querySelector("p").style.fontFamily = "'" + PG.fval("pgwFb") + "'"; };
        document.getElementById("pgxBody").addEventListener("change", pv); pv();
    });
    menuHook("[data-pgw-fonts]", function (el) { el.innerHTML = fontsHtml(); });

    // ------------------------------------------------------------------ page colour palette and Fill effects
    function pageColorHtml() {
        return swatchRows("pageColor") + "<hr/><button type='button' class='vk-rmi' data-cmd='pgwPageColor' data-arg=''><i class='fa fa-ban fa-fw'></i><span>No colour</span></button>" +
            "<label class='vk-rmi'><i class='fa fa-eyedropper fa-fw'></i><span>More colours…</span><input type='color' data-cmd='pgwPageColor' value='#FBF6EA' class='pg-colorin' /></label>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwFill'><i class='fa fa-paint-brush fa-fw'></i><span>Fill effects…</span><small>gradient, texture, pattern, picture</small></button>";
    }
    menuHook("[data-pgw-pagecolor]", function (el) { el.innerHTML = pageColorHtml(); });
    on("pgwPageColor", function (c) { doc.pageFill = null; delete doc.pageFill; applyDecor(); PG.setDoc("pageColor", c || ""); });
    var oldPC = VK.handlers.pageColor; on("pageColor", function (c) { if (doc.pageFill) { delete doc.pageFill; applyDecor(); } if (oldPC) oldPC(c); });
    var TEX = [["Paper", "radial-gradient(rgba(120,100,60,.08) 1px,transparent 1.2px) 0 0/6px 6px,linear-gradient(#FBF7EE,#F6EFDF)"], ["Linen", "repeating-linear-gradient(0deg,rgba(0,0,0,.035) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgba(0,0,0,.03) 0 1px,transparent 1px 3px),#F7F3EA"],
        ["Canvas", "repeating-linear-gradient(45deg,rgba(90,80,60,.06) 0 2px,transparent 2px 5px),repeating-linear-gradient(-45deg,rgba(90,80,60,.06) 0 2px,transparent 2px 5px),#F3EEE3"], ["Blueprint", "linear-gradient(rgba(255,255,255,.18) 1px,transparent 1px) 0 0/22px 22px,linear-gradient(90deg,rgba(255,255,255,.18) 1px,transparent 1px) 0 0/22px 22px,#1E4E8C"],
        ["Graph paper", "linear-gradient(rgba(63,69,181,.12) 1px,transparent 1px) 0 0/19px 19px,linear-gradient(90deg,rgba(63,69,181,.12) 1px,transparent 1px) 0 0/19px 19px,#fff"], ["Ruled", "repeating-linear-gradient(#fff 0 27px,rgba(47,127,216,.28) 27px 28px)"],
        ["Mist", "radial-gradient(circle at 20% 15%,rgba(14,165,183,.12),transparent 45%),radial-gradient(circle at 85% 80%,rgba(109,74,255,.1),transparent 50%),#fff"], ["Parchment", "radial-gradient(ellipse at center,#FBF3DC 55%,#EAD9A8)"],
        ["Slate", "repeating-linear-gradient(135deg,rgba(255,255,255,.03) 0 3px,transparent 3px 7px),#2B3140"], ["Rice paper", "radial-gradient(rgba(0,0,0,.05) .7px,transparent 1px) 0 0/4px 4px,radial-gradient(rgba(0,0,0,.035) .7px,transparent 1px) 2px 2px/5px 5px,#FDFCF8"]];
    var PAT = [["Stripes", function (a, b) { return "repeating-linear-gradient(45deg," + a + " 0 6px," + b + " 6px 12px)"; }], ["Thin stripes", function (a, b) { return "repeating-linear-gradient(90deg," + a + " 0 2px," + b + " 2px 10px)"; }],
        ["Checks", function (a, b) { return "conic-gradient(" + a + " 25%," + b + " 0 50%," + a + " 0 75%," + b + " 0) 0 0/24px 24px"; }], ["Dots", function (a, b) { return "radial-gradient(" + a + " 2px,transparent 2.5px) 0 0/14px 14px," + b; }],
        ["Grid", function (a, b) { return "linear-gradient(" + a + " 1px,transparent 1px) 0 0/16px 16px,linear-gradient(90deg," + a + " 1px,transparent 1px) 0 0/16px 16px," + b; }], ["Zigzag", function (a, b) { return "linear-gradient(135deg," + a + " 25%,transparent 25%) -8px 0/16px 16px,linear-gradient(225deg," + a + " 25%,transparent 25%) -8px 0/16px 16px,linear-gradient(315deg," + a + " 25%,transparent 25%) 0 0/16px 16px,linear-gradient(45deg," + a + " 25%," + b + " 25%) 0 0/16px 16px"; }],
        ["Waves", function (a, b) { return "radial-gradient(circle at 50% 100%,transparent 9px," + a + " 10px," + a + " 11px,transparent 12px) 0 0/24px 12px," + b; }], ["Diamonds", function (a, b) { return "linear-gradient(45deg," + a + " 25%,transparent 25%,transparent 75%," + a + " 75%) 0 0/18px 18px,linear-gradient(45deg," + a + " 25%," + b + " 25%," + b + " 75%," + a + " 75%) 9px 9px/18px 18px"; }]];
    var GRAD = [["Top to bottom", "180deg"], ["Left to right", "90deg"], ["Diagonal down", "135deg"], ["Diagonal up", "45deg"], ["From the centre", "radial"], ["From a corner", "corner"]];
    function gradCss(a, b, dir) { return dir === "radial" ? "radial-gradient(circle," + a + "," + b + ")" : dir === "corner" ? "radial-gradient(circle at 0 0," + a + "," + b + ")" : "linear-gradient(" + dir + "," + a + "," + b + ")"; }
    on("pgwFill", function () {
        var cur = doc.pageFill || {}, tab = cur.kind || "gradient", pic = cur.kind === "picture" ? cur.img : "";
        var html = "<div class='pgw-tabs'>" + ["gradient|Gradient", "texture|Texture", "pattern|Pattern", "picture|Picture"].map(function (t) { var p = t.split("|"); return "<button type='button' data-ftab='" + p[0] + "'" + (p[0] === tab ? " class='on'" : "") + ">" + p[1] + "</button>"; }).join("") + "</div>" +
            "<div class='pgw-fpane' data-fp='gradient'><label class='pgw-f'>Colour 1 <input type='color' id='pgwG1' value='" + (cur.a || "#EEF0FF") + "' /></label><label class='pgw-f'>Colour 2 <input type='color' id='pgwG2' value='" + (cur.b || "#FFFFFF") + "' /></label><div class='pgw-gdirs'>" + GRAD.map(function (g, i) { return "<button type='button' data-gdir='" + g[1] + "'" + ((cur.dir || "180deg") === g[1] ? " class='on'" : "") + " title='" + g[0] + "'><span></span><small>" + g[0] + "</small></button>"; }).join("") + "</div></div>" +
            "<div class='pgw-fpane' data-fp='texture'><div class='pgw-texgal'>" + TEX.map(function (t, i) { return "<button type='button' data-tex='" + i + "'" + (cur.tex === i ? " class='on'" : "") + " title='" + t[0] + "'><span style='background:" + t[1] + "'></span><small>" + t[0] + "</small></button>"; }).join("") + "</div></div>" +
            "<div class='pgw-fpane' data-fp='pattern'><label class='pgw-f'>Foreground <input type='color' id='pgwP1' value='" + (cur.a || "#DDE0F5") + "' /></label><label class='pgw-f'>Background <input type='color' id='pgwP2' value='" + (cur.b || "#FFFFFF") + "' /></label><div class='pgw-texgal pat'></div></div>" +
            "<div class='pgw-fpane' data-fp='picture'><label class='pgw-f'>Picture <input type='file' id='pgwPic' accept='image/*' /></label><label class='pgw-chk'><input type='checkbox' id='pgwPicTile' " + (cur.tile ? "checked" : "") + " /> Repeat it as tiles</label><label class='pgw-f'>Fade <input type='range' id='pgwPicFade' min='0' max='90' value='" + (cur.fade != null ? cur.fade : 60) + "' /></label></div>" +
            "<div class='pgw-fsample'><span>Sample</span><div id='pgwFillPrev'></div></div>";
        var st = { kind: tab, dir: cur.dir || "180deg", tex: cur.tex || 0, pat: cur.pat || 0, img: pic };
        var body = PG.panel("Fill effects", "paint-brush", html, "OK", function () { var css = build(); if (!css) { VK.toast("Pick a picture first.", "info"); return false; } doc.pageFill = { kind: st.kind, css: css, a: st.a, b: st.b, dir: st.dir, tex: st.tex, pat: st.pat, img: st.kind === "picture" ? st.img : "", tile: st.tile, fade: st.fade }; PG.setDoc("pageColor", ""); applyDecor(); changed(); }, "640px");
        function build() {
            if (st.kind === "gradient") { st.a = PG.fval("pgwG1"); st.b = PG.fval("pgwG2"); return gradCss(st.a, st.b, st.dir); }
            if (st.kind === "texture") return TEX[st.tex][1];
            if (st.kind === "pattern") { st.a = PG.fval("pgwP1"); st.b = PG.fval("pgwP2"); return PAT[st.pat][1](st.a, st.b); }
            st.tile = PG.fval("pgwPicTile"); st.fade = +PG.fval("pgwPicFade");
            if (!st.img) return ""; var f = (st.fade || 0) / 100;
            return "linear-gradient(rgba(255,255,255," + f + "),rgba(255,255,255," + f + ")),url(\"" + st.img + "\") center/" + (st.tile ? "180px auto repeat" : "cover no-repeat");
        }
        function pats() { var a = PG.fval("pgwP1"), b = PG.fval("pgwP2"); body.querySelector(".pat").innerHTML = PAT.map(function (p, i) { return "<button type='button' data-pat='" + i + "'" + (st.pat === i ? " class='on'" : "") + " title='" + p[0] + "'><span style='background:" + p[1](a, b) + "'></span><small>" + p[0] + "</small></button>"; }).join(""); }
        function show() { [].forEach.call(body.querySelectorAll("[data-fp]"), function (p) { p.hidden = p.getAttribute("data-fp") !== st.kind; }); [].forEach.call(body.querySelectorAll("[data-ftab]"), function (b) { b.classList.toggle("on", b.getAttribute("data-ftab") === st.kind); }); pats(); prev(); }
        function prev() { var c = build(); document.getElementById("pgwFillPrev").style.background = c || "#fff"; }
        body.addEventListener("click", function (e) {
            var t = e.target.closest("[data-ftab]"); if (t) { st.kind = t.getAttribute("data-ftab"); show(); return; }
            var g = e.target.closest("[data-gdir]"); if (g) { st.dir = g.getAttribute("data-gdir"); [].forEach.call(body.querySelectorAll("[data-gdir]"), function (x) { x.classList.toggle("on", x === g); }); prev(); return; }
            var x = e.target.closest("[data-tex]"); if (x) { st.tex = +x.getAttribute("data-tex"); [].forEach.call(body.querySelectorAll("[data-tex]"), function (y) { y.classList.toggle("on", y === x); }); prev(); return; }
            var p = e.target.closest("[data-pat]"); if (p) { st.pat = +p.getAttribute("data-pat"); pats(); prev(); }
        });
        body.addEventListener("input", function (e) { if (/pgwP/.test(e.target.id)) pats(); prev(); });
        body.addEventListener("change", function (e) {
            if (e.target.id !== "pgwPic" || !e.target.files[0]) { prev(); return; }
            var f = e.target.files[0]; if (f.size > 2.5 * 1024 * 1024) { VK.toast("Pick a picture under 2.5 MB.", "warning"); return; }
            var rd = new FileReader(); rd.onload = function () { st.img = rd.result; prev(); }; rd.readAsDataURL(f);
        });
        show();
    });

    // ------------------------------------------------------------------ watermark gallery and Custom watermark
    var WMG = [["Private", ["CONFIDENTIAL", "PRIVATE", "DO NOT COPY", "INTERNAL ONLY"]], ["Status", ["DRAFT", "SAMPLE", "FINAL", "FOR REVIEW"]], ["Urgent", ["URGENT", "IMPORTANT", "ASAP"]], ["Paperwork", ["APPROVED", "PAID", "COPY", "VOID"]]];
    function wmTile(text, lay) { return "<button type='button' class='pgw-wmt' data-cmd='pgwWatermark' data-arg='" + text + "|" + lay + "' title='" + text + ", " + (lay === "d" ? "slanted" : "straight") + "'><span class='pgw-wmpage'><b class='" + (lay === "d" ? "d" : "h") + "'>" + text + "</b></span><small>" + text.charAt(0) + text.slice(1).toLowerCase() + " " + (lay === "d" ? "1" : "2") + "</small></button>"; }
    menuHook("[data-pgw-wm]", function (el) {
        el.innerHTML = WMG.map(function (g) { return "<div class='vk-rmenu-head'>" + g[0] + "</div><div class='pgw-wmgal'>" + g[1].map(function (t) { return wmTile(t, "d") + wmTile(t, "h"); }).join("") + "</div>"; }).join("") +
            "<hr/><button type='button' class='vk-rmi' data-cmd='pgwWatermarkCustom'><i class='fa fa-pencil fa-fw'></i><span>Custom watermark…</span><small>your text or a picture</small></button>" +
            "<button type='button' class='vk-rmi' data-cmd='watermark' data-arg=''><i class='fa fa-ban fa-fw'></i><span>Remove watermark</span></button>";
    });
    on("pgwWatermark", function (a) { var p = String(a).split("|"); doc.wmx = { kind: "text", layout: p[1] === "h" ? "h" : "d", color: "#3F45B5", alpha: .1, font: "Inter", size: 0 }; applyDecor(); PG.setDoc("watermark", p[0]); });
    var oldWM = VK.handlers.watermark; on("watermark", function (v, b) { if (!v || v === "custom") { if (!v) { delete doc.wmx; applyDecor(); } } if (v === "custom") { VK.handlers.pgwWatermarkCustom(); return; } if (oldWM) oldWM(v, b); });
    on("pgwWatermarkCustom", function () {
        var w = doc.wmx || { kind: "text", layout: "d", color: "#3F45B5", alpha: .1, font: "Inter", size: 0 }, txt = doc.watermark && doc.watermark !== "​" ? doc.watermark : "CONFIDENTIAL";
        var fonts = ["Inter", "Arial", "Calibri", "Georgia", "Times New Roman", "Verdana", "Garamond", "Courier New", "Trebuchet MS"];
        var html = "<div class='pgw-radio'><label><input type='radio' name='pgwWk' value='none' /> No watermark</label><label><input type='radio' name='pgwWk' value='picture'" + (w.kind === "picture" ? " checked" : "") + " /> Picture watermark</label><label><input type='radio' name='pgwWk' value='text'" + (w.kind !== "picture" ? " checked" : "") + " /> Text watermark</label></div>" +
            "<fieldset class='pgw-fs1' data-wk='picture'><label class='pgw-f'>Picture <input type='file' id='pgwWmPic' accept='image/*' /></label><label class='pgw-f'>Scale <select id='pgwWmScale'>" + ["auto|Auto", "50|50%", "100|100%", "150|150%", "200|200%"].map(function (o) { var p = o.split("|"); return "<option value='" + p[0] + "'" + (String(w.scale || "auto") === p[0] ? " selected" : "") + ">" + p[1] + "</option>"; }).join("") + "</select></label><label class='pgw-chk'><input type='checkbox' id='pgwWmWash' " + (w.wash !== false ? "checked" : "") + " /> Washout (very light)</label></fieldset>" +
            "<fieldset class='pgw-fs1' data-wk='text'><label class='pgw-f'>Text <input id='pgwWmText' list='pgwWmList' maxlength='40' value='" + esc(txt) + "' /><datalist id='pgwWmList'>" + WMG.map(function (g) { return g[1].map(function (t) { return "<option value='" + t + "'>"; }).join(""); }).join("") + "</datalist></label>" +
            "<label class='pgw-f'>Font <select id='pgwWmFont'>" + fonts.map(function (f) { return "<option" + (f === w.font ? " selected" : "") + ">" + f + "</option>"; }).join("") + "</select></label>" +
            "<label class='pgw-f'>Size <select id='pgwWmSize'>" + [0, 36, 48, 60, 72, 96, 120, 144, 180].map(function (s) { return "<option value='" + s + "'" + (+w.size === s ? " selected" : "") + ">" + (s ? s + " pt" : "Auto") + "</option>"; }).join("") + "</select></label>" +
            "<label class='pgw-f'>Colour <input type='color' id='pgwWmColor' value='" + (w.color || "#3F45B5") + "' /></label><label class='pgw-chk'><input type='checkbox' id='pgwWmSemi' " + (w.alpha < .5 ? "checked" : "") + " /> See-through</label>" +
            "<div class='pgw-radio'>Layout <label><input type='radio' name='pgwWl' value='d'" + (w.layout !== "h" ? " checked" : "") + " /> Slanted</label><label><input type='radio' name='pgwWl' value='h'" + (w.layout === "h" ? " checked" : "") + " /> Straight across</label></div></fieldset>";
        var img = w.kind === "picture" ? w.img : "";
        var body = PG.panel("Custom watermark", "tint", html, "Apply", function () {
            var k = (body.querySelector("input[name=pgwWk]:checked") || {}).value;
            if (k === "none") { delete doc.wmx; applyDecor(); PG.setDoc("watermark", ""); return; }
            if (k === "picture") { if (!img) { VK.toast("Choose a picture first.", "info"); return false; } doc.wmx = { kind: "picture", img: img, scale: PG.fval("pgwWmScale"), wash: PG.fval("pgwWmWash") }; applyDecor(); PG.setDoc("watermark", "​"); return; }
            var t = PG.fval("pgwWmText").trim().slice(0, 40); if (!t) return false;
            doc.wmx = { kind: "text", layout: (body.querySelector("input[name=pgwWl]:checked") || {}).value || "d", color: PG.fval("pgwWmColor"), alpha: PG.fval("pgwWmSemi") ? .12 : .9, font: PG.fval("pgwWmFont"), size: +PG.fval("pgwWmSize") || 0 };
            applyDecor(); PG.setDoc("watermark", t);
        }, "560px");
        function sync() { var k = (body.querySelector("input[name=pgwWk]:checked") || {}).value; [].forEach.call(body.querySelectorAll("[data-wk]"), function (f) { f.disabled = f.getAttribute("data-wk") !== k; }); }
        body.addEventListener("change", function (e) { sync(); if (e.target.id === "pgwWmPic" && e.target.files[0]) { var rd = new FileReader(); rd.onload = function () { img = rd.result; }; rd.readAsDataURL(e.target.files[0]); } });
        sync();
    });

    // ------------------------------------------------------------------ page borders: picture menu + Page borders window
    var ARTS = {
        dots: "<circle cx='5' cy='5' r='2.6' fill='{c}'/>", diamonds: "<path d='M5 1 9 5 5 9 1 5Z' fill='{c}'/>", stars: "<path d='M5 .8l1.2 2.8 3 .3-2.3 2 .7 3L5 7.4 2.4 8.9l.7-3-2.3-2 3-.3Z' fill='{c}'/>",
        hearts: "<path d='M5 8.6C2 6.4 1 5 1 3.6 1 2.3 2 1.4 3.1 1.4c.8 0 1.5.4 1.9 1.1.4-.7 1.1-1.1 1.9-1.1C8 1.4 9 2.3 9 3.6 9 5 8 6.4 5 8.6Z' fill='{c}'/>",
        leaves: "<path d='M1.5 8.5C1.5 4 4 1.5 8.5 1.5 8.5 6 6 8.5 1.5 8.5Z' fill='{c}'/><path d='M2 8 7.6 2.4' stroke='#fff' stroke-width='.5'/>", lotus: "<path d='M5 2c1 1.3 1.4 2.6 1.4 3.8C6.4 7.2 5.8 8 5 8.6 4.2 8 3.6 7.2 3.6 5.8 3.6 4.6 4 3.3 5 2Z' fill='{c}'/><path d='M1 5.6c1.6-.2 3 .6 4 3-2.3 0-3.6-1.2-4-3ZM9 5.6c-1.6-.2-3 .6-4 3 2.3 0 3.6-1.2 4-3Z' fill='{c}' opacity='.75'/>",
        waves: "<path d='M0 6c1.6-2.4 3.4-2.4 5 0s3.4 2.4 5 0' fill='none' stroke='{c}' stroke-width='1.4'/>", triangles: "<path d='M5 1.5 9 8.5H1Z' fill='{c}'/>", squares: "<rect x='2' y='2' width='6' height='6' fill='none' stroke='{c}' stroke-width='1.4'/>",
        circles: "<circle cx='5' cy='5' r='3.2' fill='none' stroke='{c}' stroke-width='1.3'/>", suns: "<circle cx='5' cy='5' r='2' fill='{c}'/><path d='M5 .6v1.6M5 7.8v1.6M.6 5h1.6M7.8 5h1.6M1.9 1.9l1.1 1.1M7 7l1.1 1.1M1.9 8.1 3 7M7 3l1.1-1.1' stroke='{c}' stroke-width='.8'/>",
        rangoli: "<path d='M5 1.2 6 4 8.8 5 6 6 5 8.8 4 6 1.2 5 4 4Z' fill='{c}'/><circle cx='5' cy='5' r='1' fill='#fff'/>"
    };
    var ARTNAME = { dots: "Dots", diamonds: "Diamonds", stars: "Stars", hearts: "Hearts", leaves: "Leaves", lotus: "Lotus", waves: "Waves", triangles: "Triangles", squares: "Squares", circles: "Rings", suns: "Suns", rangoli: "Rangoli stars" };
    function artUrl(k, c) { var m = ARTS[k] || ""; var g = ""; for (var y = 0; y < 3; y++) for (var x = 0; x < 3; x++) g += "<g transform='translate(" + x * 10 + " " + y * 10 + ")'>" + m.replace(/\{c\}/g, c) + "</g>"; var s = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30' width='30' height='30'>" + g + "</svg>"; return "url(\"data:image/svg+xml," + encodeURIComponent(s).replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29") + "\")"; }
    var PBP = [["none", "None"], ["line", "Thin line"], ["double", "Double line"], ["gold", "Gold frame"], ["shadow", "Shadow box"],
        ["x:dotted", "Dotted", { set: "box", style: "dotted", w: 2.25, color: "#3B3F5C" }], ["x:dashed", "Dashed", { set: "box", style: "dashed", w: 1.5, color: "#3B3F5C" }], ["x:thick", "Thick", { set: "box", style: "solid", w: 4.5, color: "#1E2060" }],
        ["x:groove", "Carved", { set: "3d", style: "groove", w: 6, color: "#8C92C9" }], ["x:lotus", "Lotus art", { set: "box", art: "lotus", w: 12, color: "#B0306E" }], ["x:diamonds", "Diamond art", { set: "box", art: "diamonds", w: 9, color: "#3F45B5" }],
        ["x:leaves", "Leaf art", { set: "box", art: "leaves", w: 12, color: "#2E9E5B" }], ["x:stars", "Star art", { set: "box", art: "stars", w: 10, color: "#E8B04B" }], ["x:waves", "Wave art", { set: "box", art: "waves", w: 10, color: "#0EA5B7" }]];
    function pbPreviewCss(o) { if (!o) return ""; if (o.art) return "border:" + Math.max(6, o.w * .8) + "px solid transparent;border-image:" + artUrl(o.art, o.color) + " 10 round;"; return "border:" + Math.max(1, o.w * .6) + "px " + (o.style || "solid") + " " + o.color + ";" + (o.set === "shadow" ? "box-shadow:3px 3px 0 " + o.color + ";" : ""); }
    menuHook("[data-pgw-pb]", function (el) {
        el.innerHTML = "<div class='vk-rmenu-head'>Page borders</div><div class='pgw-pbgal'>" + PBP.map(function (p) { return "<button type='button' data-cmd='pgwPageBorder' data-arg='" + p[0] + "' title='" + p[1] + "'><span class='pgw-pbpage pb-" + p[0].replace(":", "-") + "'><i style='" + pbPreviewCss(p[2]) + "'></i></span><small>" + p[1] + "</small></button>"; }).join("") + "</div><hr/>" +
            "<button type='button' class='vk-rmi' data-cmd='pgwPageBorders'><i class='fa fa-sliders fa-fw'></i><span>Page borders window…</span><small>style, colour, width, art, sides</small></button>";
    });
    on("pgwPageBorder", function (k) {
        var p = PBP.filter(function (x) { return x[0] === k; })[0]; if (!p) return;
        if (!p[2]) { delete doc.pbx; applyDecor(); PG.setDoc("pageBorder", k); return; }
        var o = {}; for (var q in p[2]) o[q] = p[2][q]; o.sides = [1, 1, 1, 1]; o.apply = "all"; o.off = 24; o.style = o.style || "solid";
        doc.pbx = o; applyDecor(); PG.setDoc("pageBorder", "custom");
    });
    var STYLES = [["solid", "Solid"], ["dotted", "Dotted"], ["dashed", "Dashed"], ["double", "Double"], ["groove", "Carved in"], ["ridge", "Raised edge"], ["inset", "Sunken"], ["outset", "Lifted"]];
    var WIDTHS = [0.5, 0.75, 1, 1.5, 2.25, 3, 4.5, 6];
    on("pgwPageBorders", function () {
        var o = doc.pbx ? JSON.parse(JSON.stringify(doc.pbx)) : { set: "none", style: "solid", color: "#3B3F5C", w: 1, art: "", sides: [1, 1, 1, 1], apply: "all", off: 24 };
        var SETS = [["none", "None"], ["box", "Box"], ["shadow", "Shadow"], ["3d", "3-D"], ["custom", "Custom"]];
        var html = "<div class='pgw-pbd'><div class='pgw-pbd-set'><small>Setting</small>" + SETS.map(function (s) { return "<button type='button' data-set='" + s[0] + "'><span class='pgw-pbset s-" + s[0] + "'></span>" + s[1] + "</button>"; }).join("") + "</div>" +
            "<div class='pgw-pbd-mid'><small>Style</small><div class='pgw-pbd-styles'>" + STYLES.map(function (s) { return "<button type='button' data-st='" + s[0] + "' title='" + s[1] + "'><i style='border-top:3px " + s[0] + " currentColor;" + (s[0] === "double" ? "border-top-width:4px;" : "") + "'></i></button>"; }).join("") + "</div>" +
            "<label class='pgw-f'>Colour <input type='color' id='pgwPbC' /></label><label class='pgw-f'>Width <select id='pgwPbW'>" + WIDTHS.map(function (w) { return "<option value='" + w + "'>" + w + " pt</option>"; }).join("") + "<option value='9'>9 pt</option><option value='12'>12 pt</option></select></label>" +
            "<label class='pgw-f'>Art <select id='pgwPbA'><option value=''>(none)</option>" + Object.keys(ARTS).map(function (k) { return "<option value='" + k + "'>" + ARTNAME[k] + "</option>"; }).join("") + "</select></label></div>" +
            "<div class='pgw-pbd-prev'><small>Preview: click a side to turn it on or off</small><div class='pgw-pbd-pv'><div class='pgw-pbd-page' id='pgwPbPage'><p></p><p></p><p></p><p></p><p></p></div>" +
            "<button type='button' data-side='0' class='sd t' title='Top'></button><button type='button' data-side='1' class='sd r' title='Right'></button><button type='button' data-side='2' class='sd b' title='Bottom'></button><button type='button' data-side='3' class='sd l' title='Left'></button></div>" +
            "<label class='pgw-f'>Apply to <select id='pgwPbApply'><option value='all'>Every page</option><option value='first'>First page only</option><option value='rest'>Every page but the first</option></select></label>" +
            "<label class='pgw-f'>Gap from the page edge (pt) <input type='number' id='pgwPbOff' min='4' max='60' /></label></div></div>";
        var body = PG.panel("Page borders", "square-o", html, "OK", function () {
            read(); if (o.set === "none") { delete doc.pbx; applyDecor(); PG.setDoc("pageBorder", "none"); return; }
            doc.pbx = o; applyDecor(); PG.setDoc("pageBorder", "custom");
        }, "760px");
        PG.set("pgwPbC", o.color); PG.set("pgwPbW", String(o.w)); PG.set("pgwPbA", o.art || ""); PG.set("pgwPbApply", o.apply || "all"); PG.set("pgwPbOff", Math.round((o.off || 24) * .75));
        function read() { o.color = PG.fval("pgwPbC"); o.w = +PG.fval("pgwPbW") || 1; o.art = PG.fval("pgwPbA"); o.apply = PG.fval("pgwPbApply"); o.off = Math.round((+PG.fval("pgwPbOff") || 18) / .75); if (o.set === "none" && (o.art || o.style)) { } }
        function draw() {
            read();
            [].forEach.call(body.querySelectorAll("[data-set]"), function (b) { b.classList.toggle("on", b.getAttribute("data-set") === o.set); });
            [].forEach.call(body.querySelectorAll("[data-st]"), function (b) { b.classList.toggle("on", b.getAttribute("data-st") === o.style && !o.art); });
            [].forEach.call(body.querySelectorAll("[data-side]"), function (b) { b.classList.toggle("on", !!o.sides[+b.getAttribute("data-side")]); });
            var pg = document.getElementById("pgwPbPage"), on1 = o.set !== "none", w = Math.max(1, o.w * .9);
            pg.style.cssText = "";
            if (on1) {
                var bw = o.sides.map(function (s) { return s ? (o.art ? Math.max(6, o.w) : w) + "px" : "0"; }).join(" ");
                pg.style.borderStyle = o.art ? "solid" : (o.set === "3d" && /solid|double|dotted|dashed/.test(o.style) ? "ridge" : o.style); pg.style.borderColor = o.art ? "transparent" : o.color; pg.style.borderWidth = bw;
                if (o.art) pg.style.borderImage = artUrl(o.art, o.color) + " 10 round";
                if (o.set === "shadow") pg.style.boxShadow = "4px 4px 0 " + o.color;
            }
        }
        body.addEventListener("click", function (e) {
            var s = e.target.closest("[data-set]"); if (s) { o.set = s.getAttribute("data-set"); if (o.set === "3d" && !/groove|ridge|inset|outset/.test(o.style)) o.style = "ridge"; if (o.set !== "custom") o.sides = [1, 1, 1, 1]; draw(); return; }
            var st = e.target.closest("[data-st]"); if (st) { o.style = st.getAttribute("data-st"); PG.set("pgwPbA", ""); if (o.set === "none") o.set = "box"; draw(); return; }
            var sd = e.target.closest("[data-side]"); if (sd) { var i = +sd.getAttribute("data-side"); o.sides[i] = o.sides[i] ? 0 : 1; if (o.set === "none") o.set = "custom"; else if (o.sides.join("") !== "1111") o.set = "custom"; draw(); }
        });
        body.addEventListener("change", function () { if (o.set === "none" && (PG.fval("pgwPbA"))) o.set = "box"; draw(); });
        body.addEventListener("input", draw);
        draw();
    });

    // ------------------------------------------------------------------ page decor: fill, watermark look, custom border (CSS variables on the scroller)
    function applyDecor() {
        var f = doc.pageFill, w = doc.wmx, b = doc.pbx, s = host.style;
        host.classList.toggle("pgw-fill", !!(f && f.css)); s.setProperty("--pgw-fill", f && f.css ? f.css : "none");
        host.classList.toggle("pgw-wmx", !!w);
        if (w) {
            if (w.kind === "picture") { s.setProperty("--wm-img", "url(\"" + w.img + "\")"); s.setProperty("--wm-isize", w.scale && w.scale !== "auto" ? (+w.scale * 3) + "px auto" : "70% auto"); s.setProperty("--wm-op", w.wash !== false ? ".22" : "1"); s.setProperty("--wm-rot", "0deg"); }
            else {
                s.setProperty("--wm-img", "none"); s.setProperty("--wm-op", "1"); s.setProperty("--wm-rot", w.layout === "h" ? "0deg" : "-35deg");
                var c = w.color || "#3F45B5", a = w.alpha == null ? .1 : w.alpha, rgb = [1, 3, 5].map(function (i) { return parseInt(c.substr(i, 2), 16) || 0; });
                s.setProperty("--wm-color", "rgba(" + rgb.join(",") + "," + a + ")"); s.setProperty("--wm-font", "'" + (w.font || "Inter") + "', Inter, sans-serif"); s.setProperty("--wm-size", w.size ? Math.round(w.size * 1.333) + "px" : "96px");
            }
            host.classList.toggle("pgw-wm-pic", w.kind === "picture");
        } else host.classList.remove("pgw-wm-pic");
        host.classList.toggle("pgw-pbx", !!b);
        ["first", "rest"].forEach(function (k) { host.classList.toggle("pgw-pb-" + k, !!b && b.apply === k); });
        if (b) {
            var px = function (pt) { return Math.max(1, Math.round(pt * 1.333)) + "px"; }, wv = b.art ? px(Math.max(6, b.w)) : px(b.w);
            s.setProperty("--pb-style", b.art ? "solid" : (b.set === "3d" && !/groove|ridge|inset|outset/.test(b.style) ? "ridge" : b.style || "solid"));
            s.setProperty("--pb-color", b.art ? "transparent" : b.color); s.setProperty("--pb-wd", b.sides.map(function (x) { return x ? wv : "0px"; }).join(" "));
            s.setProperty("--pb-off", (b.off || 24) + "px"); s.setProperty("--pb-img", b.art ? artUrl(b.art, b.color) + " 10 round" : "none");
            s.setProperty("--pb-shadow", b.set === "shadow" ? "5px 5px 0 " + b.color : "none");
        }
    }
    PG.applyDecor = applyDecor;
    applyDecor();

    // ------------------------------------------------------------------ citation styles with editions
    var CITES = [["apa", "APA", "7th edition, author and year"], ["mla", "MLA", "9th edition, author and page"], ["chicago", "Chicago", "17th edition, author and year"], ["harvard", "Harvard", "author and year"],
        ["ieee", "IEEE", "numbered [1]"], ["vancouver", "Vancouver", "numbered (1), medicine"], ["iso690", "ISO 690", "2010, first element and date"], ["iso690n", "ISO 690", "2010, numbered"],
        ["turabian", "Turabian", "9th edition"], ["gbt7714", "GB/T 7714", "2015, numbered"], ["gost", "GOST R 7.0.5", "2008, name and year"]];
    PG.CITES = CITES;
    function citeLabel() { var c = CITES.filter(function (x) { return x[0] === doc.citeStyle; })[0] || CITES[0]; return c[1] + (c[0] === "iso690n" ? " (numbered)" : ""); }
    function citeBtn() { fillAll("#citeStyleMenu > .vk-rb span", function (s) { s.textContent = "Style: " + citeLabel(); }); }
    menuHook("[data-pgw-cite]", function (el) { el.innerHTML = "<div class='vk-rmenu-head'>Citation style</div>" + CITES.map(function (c) { return "<button type='button' class='vk-rmi pgw-cite" + (c[0] === doc.citeStyle ? " on" : "") + "' data-cmd='citeStyle' data-arg='" + c[0] + "'><i class='fa fa-" + (c[0] === doc.citeStyle ? "check" : "fw") + " fa-fw'></i><span><b>" + c[1] + "</b><small>" + c[2] + "</small></span></button>"; }).join(""); });
    var oldCS = VK.handlers.citeStyle; on("citeStyle", function (v) { if (oldCS) oldCS(v); citeBtn(); });
    citeBtn();
})();

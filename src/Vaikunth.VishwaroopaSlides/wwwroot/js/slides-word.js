/* Vishwaroopa Slides · menus as deep as Akshara Pages: drawn equations (vk-eq.js) with a gallery, bullet and
   numbering libraries with colour, size and own symbols, picture line spacing, and underline styles.
   Our own names, art and wording. ES5 only (NUglify). */
(function () {
    "use strict";
    var SL = window.SL; if (!SL) return;
    function on(cmd, fn) { VK.on(cmd, fn); }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function onEdit() { var cur = SL.editing(); SL.stopEdit(true); if (cur >= 0) SL.sel = [cur]; }
    function textish(b) { return b && (b.kind === "text" || b.kind === "shape"); }
    function menuHook(sel, fn) { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { var el = p && p.querySelector(sel); if (el) fn(el, p, w); if (prev) return prev.apply(this, arguments); }; }
    function cur() { var b = SL.selBoxes()[0]; if (!b && SL.editing() >= 0) b = SL.slide().boxes[SL.editing()]; return b || null; }
    var COLORS = ["", "#1F2238", "#C24A1C", "#D9822B", "#E3B505", "#2E8B57", "#127A8A", "#2F6FDB", "#6B4FBB", "#B83280", "#7A7F99"];

    // ------------------------------------------------------------------ list pictures
    function lines(labels, cls) {
        return "<span class='slw-lt " + (cls || "") + "'>" + labels.map(function (l) { return "<span style='padding-left:" + (l[1] || 0) + "px'><b>" + l[0] + "</b><i></i></span>"; }).join("") + "</span>";
    }
    var BUL = [["none", "None", null], ["disc", "Filled circle", "●"], ["circle", "Hollow circle", "○"], ["square", "Square", "■"], ["diamond", "Diamond", "◆"], ["fourdia", "Four diamonds", "❖"],
        ["arrowhead", "Arrowhead", "➢"], ["check", "Tick", "✓"], ["arrow", "Arrow", "➤"], ["star", "Star", "✦"], ["dash", "Dash", "–"], ["flower", "Flower", "✿"]];
    var BCHAR = { disc: "•", circle: "○", square: "■", diamond: "◆", fourdia: "❖", arrowhead: "➢", check: "✓", arrow: "➤", star: "✦", dash: "–", flower: "✿" };
    var NUM = [["none", "None", null], ["decimal", "1. 2. 3.", ["1.", "2.", "3."]], ["sl-paren-dec", "1) 2) 3)", ["1)", "2)", "3)"]], ["upper-roman", "I. II. III.", ["I.", "II.", "III."]],
        ["upper-alpha", "A. B. C.", ["A.", "B.", "C."]], ["sl-paren-la", "a) b) c)", ["a)", "b)", "c)"]], ["lower-alpha", "a. b. c.", ["a.", "b.", "c."]], ["lower-roman", "i. ii. iii.", ["i.", "ii.", "iii."]],
        ["decimal-leading-zero", "01. 02. 03.", ["01.", "02.", "03."]], ["devanagari", "१. २. ३.", ["१.", "२.", "३."]], ["sl-circled", "① ② ③", ["①", "②", "③"]], ["sl-step", "Step 1:", ["Step 1:", "Step 2:", "Step 3:"]]];
    var SYMS = "★ ☆ ◇ ▶ ▷ ► ▸ ➜ ➔ ➙ ✔ ✗ ✘ ☐ ☑ ♦ ♣ ♠ ♥ ❤ ✱ ✳ ❋ ✺ ◉ ◎ ⬤ ▪ ▫ ◆ ⟡ ✪ ☀ ☘ ✈ ☛ ➤ ⇨ ⦿ 🙂 👉 ✅ 📌 🔹 🔸 💡 ⭐".split(" ");
    function ownBullets() { try { return JSON.parse(localStorage.getItem("vk-sl-bullets") || "[]"); } catch (e) { return []; } }
    SL.bulletChar = function (b) { if (!b || b.numStyle) return null; if (b.bullet === "sym") return b.bulletSym || null; return BCHAR[b.bullet] || null; };
    function tile(cmd, arg, title, inner, on) { return "<button type='button' class='slw-tile" + (on ? " on" : "") + "' data-cmd='" + cmd + "' data-arg='" + esc(arg) + "' title='" + esc(title) + "'>" + inner + "</button>"; }
    function swatches(cmd, now) {
        return "<div class='slw-sw'>" + COLORS.map(function (c) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + c + "' class='" + (c ? "" : "auto") + ((now || "") === c ? " on" : "") + "' title='" + (c ? c : "Automatic (text colour)") + "' style='" + (c ? "background:" + c : "") + "'>" + (c ? "" : "A") + "</button>"; }).join("") + "</div>";
    }
    function sizes(now) { return "<div class='slw-sizes'>" + [70, 85, 100, 120, 150].map(function (z) { return "<button type='button' data-cmd='slListSize' data-arg='" + z + "' class='" + ((now || 100) === z ? "on" : "") + "'>" + z + "%</button>"; }).join("") + "</div>"; }
    function levels() { return "<button type='button' class='vk-rmi' data-cmd='indent'><i class='fa fa-indent fa-fw'></i><span>Increase list level</span><small>Tab</small></button><button type='button' class='vk-rmi' data-cmd='outdent'><i class='fa fa-outdent fa-fw'></i><span>Decrease list level</span><small>Shift+Tab</small></button>"; }
    function bulletsHtml() {
        var b = cur(), k = b && !b.numStyle && /<ul[\s>]/i.test(b.html || "") ? (b.bullet || "disc") : "none", own = ownBullets();
        var list = BUL.concat(own.map(function (c) { return ["sym:" + c, "Bullet " + c, c]; }));
        return "<div class='vk-rmenu-head'>Bullet library</div><div class='slw-tiles'>" + list.map(function (x) {
            var on = x[0] === k || (b && b.bullet === "sym" && x[0] === "sym:" + b.bulletSym);
            return tile("slBullet", x[0], x[1], x[2] ? lines([[x[2]], [x[2]], [x[2]]], "bul") : "<span class='slw-none'>None</span>", on);
        }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Your own bullet</div><div class='slw-syms'>" + SYMS.map(function (s) { return "<button type='button' data-cmd='slBullet' data-arg='sym:" + s + "' title='Use " + s + "'>" + s + "</button>"; }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Colour</div>" + swatches("slListColor", b && b.bulletColor) +
            "<div class='vk-rmenu-head'>Size of the mark</div>" + sizes(b && b.bulletSize) + "<hr/>" + levels() +
            "<button type='button' class='vk-rmi' data-cmd='slBulletOwn'><i class='fa fa-star-o fa-fw'></i><span>Type any character as a bullet…</span></button>";
    }
    function numbersHtml() {
        var b = cur(), k = b && /<ol[\s>]/i.test(b.html || "") ? (b.numStyle || "decimal") : "none";
        return "<div class='vk-rmenu-head'>Numbering library</div><div class='slw-tiles'>" + NUM.map(function (x) {
            return tile("slNumber", x[0], x[1], x[2] ? lines(x[2].map(function (s) { return [s]; }), "num") : "<span class='slw-none'>None</span>", x[0] === k);
        }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Colour</div>" + swatches("slListColor", b && b.bulletColor) +
            "<div class='vk-rmenu-head'>Size of the number</div>" + sizes(b && b.bulletSize) + "<hr/>" + levels() +
            "<button type='button' class='vk-rmi' data-cmd='slNumStart'><i class='fa fa-sort-numeric-asc fa-fw'></i><span>Start at…</span>" + (b && b.numStart > 1 ? "<small>now " + b.numStart + "</small>" : "") + "</button>";
    }
    menuHook("[data-sl-bullets]", function (el) { el.innerHTML = bulletsHtml(); });
    menuHook("[data-sl-numbers]", function (el) { el.innerHTML = numbersHtml(); });

    function plain(html) { return SL.textLines ? SL.textLines(html) : [String(html || "").replace(/<[^>]+>/g, "")]; }
    function unlist(b) { if (!/<(ul|ol)[\s>]/i.test(b.html || "")) return; b.html = plain(b.html).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join(""); delete b.bullet; delete b.numStyle; delete b.bulletSym; }
    function toList(b, tag) {
        var other = tag === "ul" ? "ol" : "ul";
        if (new RegExp("<" + other + "[\\s>]", "i").test(b.html || "")) b.html = b.html.replace(new RegExp("<(/?)" + other + "([\\s>])", "gi"), "<$1" + tag + "$2");
        if (!new RegExp("<" + tag + "[\\s>]", "i").test(b.html || "")) { var ls = plain(b.html); if (!ls.length) ls = [""]; b.html = "<" + tag + ">" + ls.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</" + tag + ">"; }
    }
    function eachText(fn) {
        onEdit();
        if (!SL.selBoxes().some(textish)) { VK.toast("Select a text box first.", "info"); return; }
        SL.each(function (b) { if (textish(b)) fn(b); });
    }
    on("slBullet", function (k) {
        VK.closeRibbonMenus();
        eachText(function (b) {
            if (k === "none") { unlist(b); return; }
            toList(b, "ul"); delete b.numStyle; delete b.numStart;
            var m = /^sym:(.+)$/.exec(k || "");
            if (m) {
                b.bullet = "sym"; b.bulletSym = m[1];
                var own = ownBullets().filter(function (x) { return x !== m[1]; }); own.unshift(m[1]); try { localStorage.setItem("vk-sl-bullets", JSON.stringify(own.slice(0, 6))); } catch (e) { }
            } else { b.bullet = k; delete b.bulletSym; }
        });
    });
    on("slBulletOwn", function () {
        SL.ask("Your own bullet", "Type one character or emoji", "", function (t) { t = (t || "").trim(); if (!t) return; var ch = Array.from ? Array.from(t)[0] : t.charAt(0); VK.handlers.slBullet("sym:" + ch); });
    });
    on("slNumber", function (k) {
        VK.closeRibbonMenus();
        eachText(function (b) { if (k === "none") { unlist(b); return; } toList(b, "ol"); b.numStyle = k; delete b.bullet; delete b.bulletSym; });
    });
    on("slNumStart", function () {
        var b = cur(); if (!b) { VK.toast("Select a numbered list first.", "info"); return; }
        SL.ask("Start numbering at", "First number of the list", String(b.numStart || 1), function (v) { var n = Math.max(1, Math.min(9999, parseInt(v, 10) || 1)); eachText(function (x) { if (/<ol[\s>]/i.test(x.html || "")) { if (n > 1) x.numStart = n; else delete x.numStart; } }); });
    });
    on("slListColor", function (c) { eachText(function (b) { if (c) b.bulletColor = c; else delete b.bulletColor; }); });
    on("slListSize", function (z) { eachText(function (b) { z = +z || 100; if (z !== 100) b.bulletSize = z; else delete b.bulletSize; }); });
    // the older menu items still work, and now keep the colour and size
    var oldBS = VK.handlers.bulletStyle; on("bulletStyle", function (k) { VK.handlers.slBullet(k); });
    var oldNS = VK.handlers.numStyle; on("numStyle", function (k) { VK.handlers.slNumber(k); });
    void oldBS; void oldNS;

    // ------------------------------------------------------------------ line spacing with pictures
    var LS = [[1, "1.0"], [1.15, "1.15"], [1.25, "1.25"], [1.5, "1.5"], [2, "2.0"], [2.5, "2.5"], [3, "3.0"]];
    var PA = [[0, "None"], [.3, "Small"], [.6, "Medium"], [1, "Large"]];
    function lsPic(v) { var gap = Math.round(3 + (v - 1) * 6); var h = ""; for (var j = 0; j < 4; j++) h += "<i style='margin-bottom:" + gap + "px;width:" + (j === 3 ? 60 : 100) + "%'></i>"; return "<span class='slw-ls'>" + h + "</span>"; }
    function paPic(v) { return "<span class='slw-ls pa'><i></i><i style='width:70%;margin-bottom:" + Math.round(2 + v * 14) + "px'></i><i></i><i style='width:60%'></i></span>"; }
    menuHook("[data-sl-lines]", function (el) {
        var b = cur(), lv = b && b.lineSpacing || 1.25, pv = b && b.paraAfter || 0;
        el.innerHTML = "<div class='vk-rmenu-head'>Line spacing</div><div class='slw-lsg'>" + LS.map(function (x) { return "<button type='button' class='slw-lsb" + (Math.abs(lv - x[0]) < .01 ? " on" : "") + "' data-cmd='lineSpacing' data-arg='" + x[0] + "'>" + lsPic(x[0]) + "<b>" + x[1] + "</b></button>"; }).join("") + "</div>" +
            "<div class='vk-rmenu-head'>Space after each paragraph</div><div class='slw-lsg'>" + PA.map(function (x) { return "<button type='button' class='slw-lsb" + (Math.abs(pv - x[0]) < .01 ? " on" : "") + "' data-cmd='slParaAfter' data-arg='" + x[0] + "'>" + paPic(x[0]) + "<b>" + x[1] + "</b></button>"; }).join("") + "</div><hr/>" +
            "<button type='button' class='vk-rmi' data-cmd='slLineExact'><i class='fa fa-sliders fa-fw'></i><span>Line spacing options…</span><small>now " + lv + "</small></button>";
    });
    on("slParaAfter", function (v) { eachText(function (b) { v = +v || 0; if (v) b.paraAfter = v; else delete b.paraAfter; }); });
    on("slLineExact", function () {
        var b = cur(); SL.ask("Line spacing", "Lines (0.8 to 4, for example 1.35)", String(b && b.lineSpacing || 1.25), function (v) { var n = parseFloat(v); if (!(n >= .8 && n <= 4)) { VK.toast("Use a number from 0.8 to 4.", "warning"); return; } VK.handlers.lineSpacing(String(n)); });
    });

    // ------------------------------------------------------------------ underline styles and colour
    var UL = [["single", "Single", "solid", "1px"], ["thick", "Thick", "solid", "2.5px"], ["double", "Double", "double", "3px"], ["dotted", "Dotted", "dotted", "2px"],
        ["dashed", "Dashed", "dashed", "1.5px"], ["wavy", "Wavy", "wavy", "1.2px"], ["heavywave", "Heavy wave", "wavy", "2.4px"]];
    function ulPic(u) {
        var y = 7, d = u[0] === "double" ? "<line x1='2' y1='5' x2='148' y2='5'/><line x1='2' y1='9' x2='148' y2='9'/>" : u[2] === "wavy" ? "<path d='M2 7 " + (function () { var p = ""; for (var x = 2; x < 148; x += 8) p += "q4 -5 8 0 "; return p; })() + "' fill='none'/>" : "<line x1='2' y1='" + y + "' x2='148' y2='" + y + "'" + (u[2] === "dotted" ? " stroke-dasharray='1 4' stroke-linecap='round'" : u[2] === "dashed" ? " stroke-dasharray='8 5'" : "") + "/>";
        return "<svg viewBox='0 0 150 14' width='150' height='14' stroke='currentColor' stroke-width='" + parseFloat(u[3]) * 1.2 + "'>" + d + "</svg>";
    }
    menuHook("[data-sl-ul]", function (el) {
        var b = cur();
        el.innerHTML = UL.map(function (u) { return "<button type='button' class='vk-rmi slw-ul" + (b && b.ul === u[0] ? " on" : "") + "' data-cmd='slUnderline' data-arg='" + u[0] + "' title='" + u[1] + " underline'>" + ulPic(u) + "</button>"; }).join("") +
            "<button type='button' class='vk-rmi' data-cmd='slUnderline' data-arg='none'><i class='fa fa-ban fa-fw'></i><span>No underline</span></button>" +
            "<div class='vk-rmenu-head'>Underline colour</div>" + swatches("slUnderlineColor", b && b.ulColor);
    });
    function ulCss(k, c) { var u = UL.filter(function (x) { return x[0] === k; })[0]; if (!u) return ""; return "text-decoration-line:underline;text-decoration-style:" + u[2] + ";text-decoration-thickness:" + u[3] + ";text-underline-offset:3px;" + (c ? "text-decoration-color:" + c + ";" : ""); }
    /** While typing with words picked, the style goes on those words only; otherwise on the whole box. */
    function onPicked(css) {
        if (SL.editing() < 0) return false;
        var s = window.getSelection(); if (!s.rangeCount || s.isCollapsed) return false;
        var r = s.getRangeAt(0), ed = SL.editEl(); if (!ed || !ed.contains(r.commonAncestorContainer)) return false;
        var span = document.createElement("span"); span.setAttribute("style", css); span.appendChild(r.extractContents());
        r.insertNode(span); s.removeAllRanges(); var nr = document.createRange(); nr.selectNodeContents(span); s.addRange(nr);
        ed.dispatchEvent(new Event("input", { bubbles: true })); return true;
    }
    on("slUnderline", function (k) {
        VK.closeRibbonMenus();
        if (k !== "none" && onPicked(ulCss(k, ""))) return;
        eachText(function (b) { if (k === "none") { delete b.ul; delete b.ulColor; } else b.ul = k; });
    });
    on("slUnderlineColor", function (c) {
        VK.closeRibbonMenus();
        if (c && onPicked("text-decoration-line:underline;text-decoration-color:" + c + ";text-underline-offset:3px;")) return;
        eachText(function (b) { if (!b.ul) b.ul = "single"; if (c) b.ulColor = c; else delete b.ulColor; });
    });

    // ------------------------------------------------------------------ how a box shows these
    SL.boxHooks = SL.boxHooks || [];
    SL.boxHooks.push(function (b, mode, o) {
        if (!textish(b)) return;
        if (b.bullet === "sym" && b.bulletSym) { o.cls += " bl-sym"; o.st += "--slw-bsym:\"" + String(b.bulletSym).replace(/["\\]/g, "") + "  \";"; }
        if (b.numStyle) { o.cls += " slw-nl"; o.st += "--slw-nl:" + b.numStyle + ";"; }
        if (b.numStart > 1) { o.cls += " slw-ns"; o.st += "--slw-ns:" + (b.numStart - 1) + ";"; }
        if (b.bulletColor) { o.cls += " slw-mc"; o.st += "--slw-mc:" + b.bulletColor + ";"; }
        if (b.bulletSize && b.bulletSize !== 100) { o.cls += " slw-mz"; o.st += "--slw-mz:" + (b.bulletSize / 100) + "em;"; }
        if (b.paraAfter) { o.cls += " slw-pa"; o.st += "--slw-pa:" + b.paraAfter + "em;"; }
        if (b.ul) { o.cls += " slw-ul"; o.st += "--slw-uls:" + ((UL.filter(function (x) { return x[0] === b.ul; })[0] || UL[0])[2]) + ";--slw-ulw:" + ((UL.filter(function (x) { return x[0] === b.ul; })[0] || UL[0])[3]) + ";" + (b.ulColor ? "--slw-ulc:" + b.ulColor + ";" : ""); }
        if (b.eq) o.cls += " slw-eqbox";
    });

    // ------------------------------------------------------------------ equations
    function eqBox(src) {
        var t = window.VKEq ? VKEq.text(src) : src, tall = /frac|sum|int|prod|binom|lim/.test(src);
        var w = Math.max(24, Math.min(90, t.length * 2.1 + 8)), h = tall ? 20 : 13;
        return { kind: "text", x: (100 - w) / 2, y: (100 - h) / 2, w: w, h: h, eq: src, html: "<span class='vk-eq'>" + VKEq.html(src) + "</span>", fontSize: 36, align: "center", valign: "middle" };
    }
    function addEq(src) { SL.addBox(eqBox(src)); }
    on("equation", function (i) {
        if (!window.VKEq) return;
        if (i == null || i === "new" || i === "") { VKEq.open("", addEq); return; }
        var q = VKEq.list[+i]; if (q) addEq(q[1]);
    });
    function pickedEq() { var b = cur(); return b && b.eq ? b : null; }
    on("slEqEdit", function () {
        var b = pickedEq(); if (!b) { VK.toast("Click an equation on the slide first.", "info"); return; }
        VKEq.open(b.eq, function (src) { SL.stopEdit(true); SL.mark(); b.eq = src; b.html = "<span class='vk-eq'>" + VKEq.html(src) + "</span>"; SL.commit(); }, true);
    });
    on("slEqDelete", function () {
        var b = pickedEq(); if (!b) { VK.toast("Click an equation on the slide first.", "info"); return; }
        SL.stopEdit(true); SL.mark(); var bx = SL.slide().boxes, at = bx.indexOf(b); if (at >= 0) bx.splice(at, 1); SL.sel = []; SL.commit();
        VK.toast("Equation removed. Ctrl+Z brings it back.", "info");
    });
    menuHook("[data-vk-eqgal]", function (el) { if (window.VKEq && !el.firstChild) el.innerHTML = VKEq.gallery("equation", false); });
    // double-click an equation: the Equation window, not typing inside the drawing
    if (SL.stage) SL.stage.addEventListener("dblclick", function (e) {
        var el = e.target.closest(".sl-box"); if (!el) return;
        var i = +el.getAttribute("data-i"), b = SL.slide().boxes[i]; if (!b || !b.eq) return;
        e.preventDefault(); e.stopPropagation(); SL.stopEdit(true); SL.select([i]); VK.handlers.slEqEdit();
    }, true);
})();

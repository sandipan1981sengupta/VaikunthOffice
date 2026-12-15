/* Akshara Pages · v45 Design and Insert galleries, in our own names, art and wording:
   style set gallery with page previews (and your own saved sets), paragraph spacing pictures + custom spacing,
   Effects for shapes and pictures, designed cover pages, header and footer galleries, page numbers (top, bottom,
   page margins, current position, number format, start at), Blank page, Screenshot (window or clipping),
   Text from file, Date and time window, Symbol menu with recent symbols and a More symbols window. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !window.VK) return;
    var on = VK.on, page = PG.page, doc = PG.doc, esc = PG.esc, host = PG.scroller;
    var CP = VK.colorPickers || {};
    function mix(a, b, t) { return CP.mix ? CP.mix(a, b, t) : a; }
    function pal() { return doc.theme && doc.theme.pal ? doc.theme.pal : ["#3F45B5", "#14A3A0", "#E8E9F7", "#1E2060"]; }
    function changed() { PG.changed(); }
    function relayout() { if (PG.layout) PG.layout(); }
    function refit(p) {
        if (!p || p.hidden) return; var r = p.getBoundingClientRect();
        if (r.right > innerWidth - 8) p.style.left = Math.max(8, innerWidth - r.width - 8) + "px";
        if (r.bottom > innerHeight - 8) p.style.maxHeight = Math.max(200, innerHeight - r.top - 12) + "px";
    }
    function menuHook(sel, fn) { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { var el = p && p.querySelector(sel); if (el) { fn(el, p, w); refit(p); } if (prev) return prev.apply(this, arguments); }; }
    function fly(label, icon, inner, cls) {
        return "<div class='pgw-fly'><button type='button' class='vk-rmi pgw-fly-t'><i class='fa fa-" + (icon || "fw") + " fa-fw'></i><span>" + label + "</span><i class='fa fa-caret-right pgw-fly-c'></i></button><div class='pgw-fly-pop" + (cls ? " " + cls : "") + "'>" + inner + "</div></div>";
    }
    function item(cmd, arg, icon, text, hint) {
        return "<button type='button' class='vk-rmi' data-cmd='" + cmd + "'" + (arg != null ? " data-arg='" + esc(String(arg)) + "'" : "") + "><i class='fa fa-" + icon + " fa-fw'></i><span>" + text + "</span>" + (hint ? "<small class='pgg-hint'>" + hint + "</small>" : "") + "</button>";
    }
    function head(t) { return "<div class='vk-rmenu-head'>" + t + "</div>"; }
    function ls(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } }
    function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
    function inDocSel() { var s = window.getSelection(); return s.rangeCount && page.contains(s.getRangeAt(0).startContainer); }
    function insert(html) { if (!inDocSel()) PG.restore(); document.execCommand("insertHTML", false, html); changed(); }

    // ================================================================== Design › style sets: every set as a page, plus your own
    var MYSETS = "vk-pg-mysets";
    function mySets() { return ls(MYSETS, []); }
    menuHook("[data-pg-sets-all]", function () {
        if (PG.fillDesignMenus) PG.fillDesignMenus();
        var el = document.querySelector("[data-pgg-mysets]"); if (!el) return;
        var l = mySets();
        el.innerHTML = l.length ? head("Your style sets") + "<div class='pgg-mysets'>" + l.map(function (s, i) {
            return "<button type='button' class='pgg-myset' data-cmd='pggSetUse' data-arg='" + i + "' title='" + esc(s.name) + " | Your saved look: theme, style set and spacing'><span class='pg-theme-bars sm'>" + ((s.theme && s.theme.pal) || pal()).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</span><b>" + esc(s.name) + "</b><i class='fa fa-times pgg-x' data-cmd='pggSetDel' data-arg='" + i + "' title='Remove this saved set'></i></button>";
        }).join("") + "</div>" : "";
    });
    on("pggSetSave", function () {
        PG.ask("Save as a new style set", "Name", "My style set", function (n) {
            if (!n) return; var l = mySets();
            l.push({ name: n, set: doc.styleSet || null, theme: doc.theme || null, paraSpace: doc.paraSpace || null, paraSpaceC: doc.paraSpaceC || null });
            lsSet(MYSETS, l.slice(-24)); VK.toast("Saved. It's under Design › All sets.", "success");
        });
    });
    on("pggSetUse", function (i) {
        var s = mySets()[+i]; if (!s) return;
        doc.styleSet = s.set; doc.theme = s.theme; doc.paraSpace = s.paraSpace; doc.paraSpaceC = s.paraSpaceC;
        PG.applyDesign(); changed(); VK.toast("Style set: " + s.name + ".", "success");
    });
    on("pggSetDel", function (i) { var l = mySets(); l.splice(+i, 1); lsSet(MYSETS, l); VK.toast("Removed from your style sets.", "info"); });

    // ================================================================== Design › paragraph spacing, with pictures
    var SP = PG.SPACE || {};
    SP.none = [1, 0, 0]; SP.tight = [1.15, 6];
    var SPACES = [["none", "No paragraph space", "Before 0 pt · After 0 pt · Line 1.0"], ["compact", "Compact", "Before 0 pt · After 4 pt · Line 1.25"], ["tight", "Tight", "Before 0 pt · After 6 pt · Line 1.15"],
        ["normal", "Normal", "Before 0 pt · After 8 pt · Line 1.6"], ["open", "Open", "Before 0 pt · After 12 pt · Line 1.8"], ["relaxed", "Relaxed", "Before 0 pt · After 14 pt · Line 2.0"], ["double", "Double", "Before 0 pt · After 18 pt · Line 2.2"]];
    function spIcon(k) {
        var s = SP[k] || [1.6, 8], lh = 2 + (s[0] - 1) * 4, gap = 1 + s[1] / 2.2, y = 4, out = "";
        for (var p = 0; p < 2; p++) { for (var l = 0; l < 3; l++) { out += "<rect x='4' y='" + y.toFixed(1) + "' width='" + (l === 2 ? 18 : 28) + "' height='1.6' rx='.8'/>"; y += 1.6 + lh; } y += gap; }
        return "<svg viewBox='0 0 36 " + Math.max(30, Math.ceil(y + 2)) + "' width='30' height='30' preserveAspectRatio='xMidYMin meet'>" + out + "</svg>";
    }
    menuHook("[data-pgg-space]", function (el) {
        var cur = doc.paraSpace || "";
        el.innerHTML = "<button type='button' class='vk-rmi pgg-sp" + (!cur ? " on" : "") + "' data-cmd='paraSpace' data-arg=''><span class='pgg-spi'>" + spIcon("normal") + "</span><span><b>As the style set</b><small>The spacing that comes with the set</small></span></button>" +
            head("Built-in") + SPACES.map(function (s) { return "<button type='button' class='vk-rmi pgg-sp" + (cur === s[0] ? " on" : "") + "' data-cmd='paraSpace' data-arg='" + s[0] + "'><span class='pgg-spi'>" + spIcon(s[0]) + "</span><span><b>" + s[1] + "</b><small>" + s[2] + "</small></span></button>"; }).join("") +
            "<hr/>" + item("pggSpaceCustom", null, "sliders", "Custom paragraph spacing…", cur === "custom" ? "in use" : "");
    });
    on("pggSpaceCustom", function () {
        var c = doc.paraSpace === "custom" && doc.paraSpaceC ? doc.paraSpaceC : (SP[doc.paraSpace] || [1.6, 8, 0]);
        PG.panel("Custom paragraph spacing", "sliders", "<p class='pg-bs-muted'>Sets the space between lines and paragraphs for the whole document.</p>" +
            "<div class='pgg-grid2'><label class='pgw-f'>Line spacing <input id='pggSpL' type='number' min='1' max='3' step='0.05' value='" + c[0] + "' /></label>" +
            "<label class='pgw-f'>Before each paragraph (pt) <input id='pggSpB' type='number' min='0' max='72' step='1' value='" + (c[2] || 0) + "' /></label>" +
            "<label class='pgw-f'>After each paragraph (pt) <input id='pggSpA' type='number' min='0' max='72' step='1' value='" + c[1] + "' /></label></div>" +
            "<div class='pgg-spprev' id='pggSpPrev'><p>The first paragraph shows how lines sit close together or far apart.</p><p>The second paragraph shows the gap between paragraphs.</p></div>", "Use", function () {
                var L = Math.min(3, Math.max(1, +PG.fval("pggSpL") || 1.6)), A = Math.max(0, +PG.fval("pggSpA") || 0), B = Math.max(0, +PG.fval("pggSpB") || 0);
                doc.paraSpace = "custom"; doc.paraSpaceC = [L, A, B]; PG.applyDesign(); changed();
            }, "460px");
        function prev() { var b = document.getElementById("pggSpPrev"); if (!b) return; [].forEach.call(b.querySelectorAll("p"), function (p) { p.style.lineHeight = PG.fval("pggSpL"); p.style.marginTop = (+PG.fval("pggSpB") || 0) + "pt"; p.style.marginBottom = (+PG.fval("pggSpA") || 0) + "pt"; }); }
        ["pggSpL", "pggSpA", "pggSpB"].forEach(function (id) { var i = document.getElementById(id); if (i) i.addEventListener("input", prev); }); prev();
    });

    // ================================================================== Design › Effects: how shapes, boxes and pictures are finished
    var FX = [["flat", "Flat", "No shadow or edge"], ["soft", "Soft shadow", "A light shadow under each shape"], ["lifted", "Lifted", "Shapes float above the page"], ["glow", "Glow", "A soft glow in the theme colour"],
        ["outline", "Outline", "A thin dark edge round each shape"], ["rounded", "Rounded", "Pictures get round corners"], ["inset", "Pressed in", "Shapes look pressed into the page"], ["photo", "Photo frame", "Pictures in a white frame with a shadow"]];
    function applyFx() {
        FX.forEach(function (f) { host.classList.remove("pgg-fx-" + f[0]); });
        if (doc.fx && doc.fx !== "flat") host.classList.add("pgg-fx-" + doc.fx);
        host.style.setProperty("--pgg-c1", pal()[0]);
    }
    menuHook("[data-pgg-fx]", function (el) {
        var cur = doc.fx || "flat";
        el.innerHTML = head("Effects for shapes and pictures") + "<div class='pgg-fxgal'>" + FX.map(function (f) {
            return "<button type='button' class='pgg-fxtile pgg-fxt-" + f[0] + (cur === f[0] ? " on" : "") + "' data-cmd='pggFx' data-arg='" + f[0] + "' title='" + f[1] + " | " + f[2] + "' style='--pgg-c1:" + pal()[0] + "'><span class='pgg-fxs'><i class='a'></i><i class='b'></i><i class='c'></i></span><small>" + f[1] + "</small></button>";
        }).join("") + "</div>";
    });
    on("pggFx", function (k) { doc.fx = k === "flat" ? null : k; applyFx(); changed(); VK.toast("Effects: " + FX.filter(function (f) { return f[0] === k; })[0][1] + ".", "success"); });

    // ================================================================== Insert › cover pages: designed layouts in the theme colours
    function today() { return new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }); }
    function T() { return esc(PG.val("docTitle") || "Document title"); }
    var CV = [
        ["column", "Column", function (c) { return dec("position:absolute;left:0;top:0;bottom:0;width:34%;background:" + c[0]) + "<div style='position:relative;margin-left:40%;padding-top:330px'>" + txt(c, 34) + "</div>"; }],
        ["frame", "Frame", function (c) { return dec("position:absolute;inset:18px;border:3px double " + c[3] + ";border-radius:4px") + "<div style='position:relative;text-align:center;padding:300px 60px 0'>" + txt(c, 34, "center") + "</div>"; }],
        ["split", "Split", function (c) { return dec("position:absolute;left:0;right:0;top:0;height:52%;background:" + c[3]) + "<div style='position:relative;padding:300px 48px 0'><h1 class='pg-cover-title' style='color:#fff!important;font-size:34pt'>" + T() + "</h1><p style='color:" + mix(c[2], "#ffffff", .3) + ";font-size:14pt;margin:6px 0 0'>Subtitle of the document</p></div><div style='position:relative;padding:120px 48px 0'>" + meta(c) + summary() + "</div>"; }],
        ["stripe", "Stripe", function (c) { return "<div style='position:relative;padding:280px 48px 0'><h1 class='pg-cover-title' style='color:" + c[3] + "!important;font-size:36pt'>" + T() + "</h1></div>" + dec("position:relative;height:14px;margin:18px 0;background:" + c[0]) + "<div style='position:relative;padding:0 48px'><p style='font-size:14pt;color:" + c[0] + ";margin:0'>Subtitle of the document</p>" + meta(c) + "</div>"; }],
        ["corner", "Corner", function (c) { return dec("position:absolute;right:0;top:0;width:62%;height:46%;background:" + c[0] + ";clip-path:polygon(100% 0,0 0,100% 100%)") + dec("position:absolute;left:0;bottom:0;width:40%;height:22%;background:" + c[2] + ";clip-path:polygon(0 0,0 100%,100% 100%)") + "<div style='position:relative;padding:420px 48px 0'>" + txt(c, 34) + "</div>"; }],
        ["block", "Block", function (c) { return "<div style='position:relative;margin:240px 10% 0;background:" + c[0] + ";border-radius:10px;padding:56px 40px;text-align:center'><h1 class='pg-cover-title' style='color:#fff!important;font-size:32pt;text-align:center!important'>" + T() + "</h1><p style='color:#fff;opacity:.85;font-size:13pt;margin:8px 0 0'>Subtitle of the document</p></div><div style='position:relative;text-align:center;padding-top:200px'>" + meta(c, "center") + "</div>"; }],
        ["margin", "Margin line", function (c) { return dec("position:absolute;left:20px;top:0;bottom:0;width:4px;background:" + c[0]) + "<div style='position:relative;padding:80px 48px 0 64px'><p style='letter-spacing:.2em;text-transform:uppercase;font-size:10pt;color:" + c[0] + ";margin:0'>Company name</p><h1 class='pg-cover-title' style='color:" + c[3] + "!important;font-size:40pt;margin-top:12px'>" + T() + "</h1><p style='font-size:14pt;color:#6B6F8C;margin:6px 0 0'>Subtitle of the document</p></div><div style='position:relative;padding:420px 48px 0 64px'>" + meta(c) + "</div>"; }],
        ["banner", "Banner", function (c) { return dec("position:absolute;left:0;right:0;top:0;height:70px;background:" + c[0]) + dec("position:absolute;left:0;right:0;bottom:0;height:70px;background:" + c[2]) + "<div style='position:relative;padding:330px 48px 0;text-align:center'>" + txt(c, 34, "center") + "</div>"; }],
        ["centre", "Classic centre", function (c) { return "<div style='position:relative;text-align:center;padding:300px 40px 0'><p style='letter-spacing:.3em;text-transform:uppercase;font-size:10pt;color:#6B6F8C;margin:0'>Company name</p><h1 class='pg-cover-title' style='color:" + c[3] + "!important;font-family:Georgia,serif;font-weight:400;font-size:36pt;text-align:center!important;margin-top:14px'>" + T() + "</h1>" + dec("width:80px;height:2px;margin:18px auto;background:" + c[0]) + "<p style='font-style:italic;font-size:13pt;color:#6B6F8C;margin:0'>Subtitle of the document</p></div><div style='position:relative;text-align:center;padding-top:280px'>" + meta(c, "center") + "</div>"; }],
        ["tiles", "Tiles", function (c) { var sq = ""; for (var i = 0; i < 9; i++) sq += "<i style='background:" + [c[0], c[1], c[2], c[3], mix(c[0], "#ffffff", .5), c[2], c[1], mix(c[3], "#ffffff", .4), c[0]][i] + "'></i>"; return "<div contenteditable='false' class='pgg-cv-tiles'>" + sq + "</div><div style='position:relative;padding:60px 48px 0'>" + txt(c, 34) + "</div>"; }],
        ["arc", "Arc", function (c) { return dec("position:absolute;right:-180px;top:-180px;width:560px;height:560px;border-radius:50%;background:" + c[0]) + dec("position:absolute;right:-60px;top:-60px;width:300px;height:300px;border-radius:50%;background:" + c[2] + ";opacity:.7") + "<div style='position:relative;padding:520px 48px 0'>" + txt(c, 34) + "</div>"; }],
        ["slant", "Slant", function (c) { return dec("position:absolute;inset:0;background:linear-gradient(162deg," + c[0] + " 0 44%,transparent 44%)") + "<div style='position:relative;padding:120px 48px 0'><h1 class='pg-cover-title' style='color:#fff!important;font-size:36pt'>" + T() + "</h1><p style='color:#fff;opacity:.9;font-size:14pt;margin:8px 0 0'>Subtitle of the document</p></div><div style='position:relative;padding:420px 48px 0'>" + meta(c) + summary() + "</div>"; }]
    ];
    function dec(st) { return "<div contenteditable='false' aria-hidden='true' style='" + st + "'></div>"; }
    function meta(c, al) { return "<p style='font-size:11pt;color:" + c[3] + ";margin:18px 0 0" + (al ? ";text-align:" + al : "") + "'><b>" + esc(VK.me || "Author name") + "</b><br/>" + esc(today()) + "</p>"; }
    function summary() { return "<p style='font-size:10.5pt;color:#6B6F8C;margin:14px 0 0;max-width:420px'>A short summary of the document. Click here and type your own.</p>"; }
    function txt(c, size, al) { return "<h1 class='pg-cover-title' style='color:" + c[3] + "!important;font-size:" + size + "pt" + (al ? ";text-align:" + al + "!important" : "") + "'>" + T() + "</h1><p style='font-size:14pt;color:" + c[0] + ";margin:8px 0 0" + (al ? ";text-align:" + al : "") + "'>Subtitle of the document</p>" + meta(c, al) + summary().replace("max-width:420px", "max-width:420px" + (al === "center" ? ";margin-left:auto;margin-right:auto" : "")); }
    function cvHtml(k) { var d = CV.filter(function (x) { return x[0] === k; })[0] || CV[0]; return "<div class='pg-cover pgg-cover' data-cover='d-" + d[0] + "'>" + d[2](pal()) + "</div>"; }
    menuHook("[data-pgg-covers]", function (el) {
        el.innerHTML = CV.map(function (d) { return "<button type='button' class='pgg-cvtile' data-cmd='pggCover' data-arg='" + d[0] + "' title='" + d[1] + " | A cover page in your theme colours; click its words to change them'><span class='pgg-cvpv'>" + cvHtml(d[0]) + "</span><small>" + d[1] + "</small></button>"; }).join("");
    });
    on("pggCover", function (k) {
        var old = page.querySelector(".pg-cover");
        if (old) { var nx = old.nextElementSibling; if (nx && nx.matches("hr.pg-pagebreak")) nx.remove(); old.remove(); }
        page.insertAdjacentHTML("afterbegin", cvHtml(k) + "<hr class='pg-pagebreak'>");
        changed(); if (PG.refresh) PG.refresh(); host.scrollTop = 0;
        VK.toast("Cover page added. Click its words to change them.", "success");
    });

    // ================================================================== Insert › Blank page
    on("pggBlankPage", function () { insert("<hr class='pg-pagebreak'><p><br></p><hr class='pg-pagebreak'><p><br></p>"); relayout(); VK.toast("A blank page was added here.", "success"); });

    // ================================================================== Insert › header and footer galleries
    function HF(foot) {
        var c = pal(), edge = foot ? "border-top" : "border-bottom", pad = foot ? "padding-top" : "padding-bottom";
        var t = T(), d = esc(today()), a = esc(VK.me || "Author name");
        return [
            ["blank", "Blank", "<p>Type here</p>"],
            ["three", "Three parts", "<div style='display:flex;justify-content:space-between;gap:12px'><span>Left</span><span>Centre</span><span>Right</span></div>"],
            ["titledate", "Title and date", "<div style='display:flex;justify-content:space-between;gap:12px;" + edge + ":1px solid " + c[0] + ";" + pad + ":4px'><span>" + t + "</span><span>" + d + "</span></div>"],
            ["band", "Band", "<div style='background:" + c[0] + ";color:#fff;padding:5px 12px;border-radius:6px'>" + t + "</div>"],
            ["side", "Side mark", "<div style='border-left:4px solid " + c[0] + ";padding-left:10px'><b>" + t + "</b> <span style='color:#6B6F8C'>· " + a + "</span></div>"],
            ["spaced", "Spaced capitals", "<div style='text-align:center;letter-spacing:.2em;text-transform:uppercase;font-size:8.5pt;color:" + c[3] + "'>" + t + "</div>"],
            ["dots", "Dotted rule", "<div style='" + edge + ":2px dotted " + c[0] + ";" + pad + ":4px'>" + t + "</div>"],
            ["shade", "Soft shade", "<div style='display:flex;justify-content:space-between;background:" + c[2] + ";color:" + c[3] + ";padding:5px 12px;border-radius:8px'><span>" + t + "</span><span>" + a + "</span></div>"],
            ["double", "Double rule", "<div style='" + edge + ":3px double " + c[3] + ";" + pad + ":4px;text-align:center'>" + t + "</div>"],
            ["pill", "Pill", "<div><span style='display:inline-block;background:" + c[0] + ";color:#fff;padding:2px 14px;border-radius:999px'>" + t + "</span></div>"],
            ["right", "Right aligned", "<div style='text-align:right;color:#6B6F8C'>" + t + " <b style='color:" + c[0] + "'>|</b> " + d + "</div>"],
            ["bar", "Colour bar", "<div style='display:flex;align-items:center;gap:10px'><span style='flex:0 0 36px;height:6px;border-radius:3px;background:" + c[0] + "'></span><span>" + t + "</span><span style='flex:1;height:1px;background:" + mix(c[0], "#ffffff", .5) + "'></span></div>"]
        ];
    }
    menuHook("[data-pgg-hf]", function (el) {
        var foot = el.getAttribute("data-pgg-hf") === "footer";
        el.innerHTML = HF(foot).map(function (h) { return "<button type='button' class='pgg-hftile' data-cmd='pggHf' data-arg='" + (foot ? "footer" : "header") + ":" + h[0] + "' title='" + h[1] + "'><span class='pgg-hfpv" + (foot ? " foot" : "") + "'>" + h[2] + "</span><small>" + h[1] + "</small></button>"; }).join("");
    });
    on("pggHf", function (a) {
        var p = String(a).split(":"), foot = p[0] === "footer", h = HF(foot).filter(function (x) { return x[0] === p[1]; })[0]; if (!h) return;
        var el = foot ? PG.footer : PG.header;
        el.innerHTML = h[2];
        if (!doc.showHeader) PG.setDoc("showHeader", true); else { changed(); relayout(); }
        VK.toast((foot ? "Footer" : "Header") + ": " + h[1] + ". Double-click it to change the words.", "success");
    });

    // ================================================================== Insert › page numbers
    var PN_POS = { "top-left": 1, "top-center": 1, "top-right": 1, "bottom-left": 1, "bottom-center": 1, "bottom-right": 1, "side-left": 1, "side-right": 1 };
    var PN_FMT = [["1", "1, 2, 3, …"], ["-1-", "- 1 -, - 2 -, - 3 -, …"], ["a", "a, b, c, …"], ["A", "A, B, C, …"], ["i", "i, ii, iii, …"], ["I", "I, II, III, …"]];
    function roman(n) { var v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1], s = ["m", "cm", "d", "cd", "c", "xc", "l", "xl", "x", "ix", "v", "iv", "i"], o = ""; for (var i = 0; i < v.length; i++) while (n >= v[i]) { o += s[i]; n -= v[i]; } return o; }
    function alpha(n) { var o = ""; while (n > 0) { var m = (n - 1) % 26; o = String.fromCharCode(97 + m) + o; n = Math.floor((n - 1) / 26); } return o; }
    function fmtNum(n) {
        var f = doc.pnFmt || "1";
        if (f === "i") return roman(n); if (f === "I") return roman(n).toUpperCase(); if (f === "a") return alpha(n); if (f === "A") return alpha(n).toUpperCase(); if (f === "-1-") return "- " + n + " -";
        return String(n);
    }
    function pnPos() { var k = doc.pageNumbers || "none"; return k === "bottom-ofn" ? "bottom-center" : k; }
    function pnStyle() { return doc.pageNumbers === "bottom-ofn" ? "ofn" : (doc.pnStyle || "plain"); }
    function pnText(k, n) { var s = pnStyle(), v = fmtNum(k + (+doc.pnStart || 1)); return s === "ofn" ? "Page " + v + " of " + fmtNum(n + (+doc.pnStart || 1) - 1) : s === "word" ? "Page " + v : s === "bracket" ? "[ " + v + " ]" : v; }
    function decorate() {
        var pos = pnPos(); if (pos === "none") return;
        var leaves = document.querySelectorAll(".pg-leaf"), n = leaves.length || +(document.getElementById("pageCount").textContent || 1);
        [].forEach.call(document.querySelectorAll(".pg-pnum"), function (el) {
            var leaf = el.closest(".pg-leaf"), k = leaf ? [].indexOf.call(leaves, leaf) : 0;
            el.className = "pg-pnum pg-pnum-" + pos + " pgg-pn pgg-pn-" + pnStyle();
            el.textContent = pnText(k, n);
        });
        host.style.setProperty("--pgg-c1", pal()[0]);
        // page numbers placed in the text ("current position") follow the page they sit on
        var fl = page.querySelectorAll("[data-fieldv='pageno']");
        if (fl.length) {
            var rects = [].map.call(leaves, function (l) { return l.getBoundingClientRect(); });
            [].forEach.call(fl, function (f) { var y = f.getBoundingClientRect().top, k = 0; rects.forEach(function (r, i) { if (y >= r.top - 4) k = i; }); f.textContent = fmtNum(k + (+doc.pnStart || 1)); });
        }
        printCss();
    }
    function printCss() {
        var tag = document.getElementById("pggPnPrint") || document.head.appendChild(Object.assign(document.createElement("style"), { id: "pggPnPrint" }));
        var pos = pnPos(); if (pos === "none") { tag.textContent = ""; return; }
        var f = doc.pnFmt || "1", st = { "1": "decimal", "-1-": "decimal", a: "lower-alpha", A: "upper-alpha", i: "lower-roman", I: "upper-roman" }[f] || "decimal";
        var num = "counter(page, " + st + ")", s = pnStyle();
        if (f === "-1-") num = '"- " ' + num + ' " -"';
        var content = s === "ofn" ? '"Page " ' + num + ' " of " counter(pages, ' + st + ")" : s === "word" ? '"Page " ' + num : s === "bracket" ? '"[ " ' + num + ' " ]"' : num;
        var box = { "top-left": "top-left", "top-center": "top-center", "top-right": "top-right", "bottom-left": "bottom-left", "bottom-center": "bottom-center", "bottom-right": "bottom-right", "side-left": "left-middle", "side-right": "right-middle" }[pos];
        var start = (+doc.pnStart || 1) - 1;
        tag.textContent = "@media print{@page{@" + box + "{content:" + content + ";font:10pt Inter,Arial,sans-serif;color:#555}}" + (start ? "@page:first{counter-reset:page " + start + "}" : "") + "}";
    }
    var flow0 = PG.flow;
    if (flow0) PG.flow = function () { var r = flow0.apply(this, arguments); try { decorate(); } catch (e) { } return r; };
    var lay0 = PG.layout;
    PG.layout = function () { var r = lay0.apply(this, arguments); try { decorate(); applyFx(); } catch (e) { } return r; };

    function pnTile(pos, style, name) {
        var c = pal()[0], x = { left: 10, center: 25, right: 40 }, svg = "<svg viewBox='0 0 50 64' width='50' height='64'><rect x='1' y='1' width='48' height='62' rx='3' fill='#fff' stroke='#C9CCE0'/>";
        for (var i = 0; i < 6; i++) svg += "<rect x='9' y='" + (16 + i * 6) + "' width='" + (i === 5 ? 18 : 32) + "' height='2' rx='1' fill='#D9DBEA'/>";
        var p = pos.split("-"), cx, cy;
        if (p[0] === "side") { cx = p[1] === "left" ? 4.5 : 45.5; cy = 32; } else { cx = x[p[1]]; cy = p[0] === "top" ? 8 : 57; }
        if (style === "circle") svg += "<circle cx='" + cx + "' cy='" + cy + "' r='4.2' fill='" + c + "'/><text x='" + cx + "' y='" + (cy + 2) + "' font-size='5.5' text-anchor='middle' fill='#fff' font-family='Inter,Arial'>1</text>";
        else if (style === "tab") svg += "<rect x='" + (cx - 5) + "' y='" + (cy - 4) + "' width='10' height='8' rx='2' fill='" + c + "'/><text x='" + cx + "' y='" + (cy + 2) + "' font-size='5.5' text-anchor='middle' fill='#fff' font-family='Inter,Arial'>1</text>";
        else {
            var t = style === "ofn" ? "Page 1 of 3" : style === "word" ? "Page 1" : style === "bracket" ? "[ 1 ]" : "1";
            var anchor = p[1] === "left" ? "start" : p[1] === "right" ? "end" : "middle", tx = p[1] === "left" ? 6 : p[1] === "right" ? 44 : cx;
            if (p[0] === "side") { anchor = "middle"; tx = cx; }
            svg += "<text x='" + tx + "' y='" + (cy + 2) + "' font-size='" + (t.length > 3 ? 5 : 6.5) + "' text-anchor='" + anchor + "' fill='" + (style === "bar" ? "#1E2060" : c) + "' font-family='Inter,Arial'>" + t + "</text>";
            if (style === "bar") svg += "<rect x='" + (p[1] === "right" ? 34 : p[1] === "left" ? 6 : cx - 5) + "' y='" + (p[0] === "top" ? cy + 4 : cy - 6) + "' width='10' height='1.6' fill='" + c + "'/>";
        }
        return "<button type='button' class='pgg-pntile' data-cmd='pggPn' data-arg='" + pos + "|" + style + "' title='" + name + "'>" + svg + "</svg><small>" + name + "</small></button>";
    }
    function pnGal(side) {
        if (side === "side") return "<div class='pgg-pngal'>" + pnTile("side-left", "plain", "Left edge") + pnTile("side-right", "plain", "Right edge") + pnTile("side-right", "circle", "Right circle") + pnTile("side-left", "tab", "Left tab") + pnTile("side-right", "tab", "Right tab") + pnTile("side-right", "word", "Right, Page 1") + "</div>";
        var s = side;
        return "<div class='pgg-pngal'>" + pnTile(s + "-left", "plain", "Plain left") + pnTile(s + "-center", "plain", "Plain centre") + pnTile(s + "-right", "plain", "Plain right") +
            pnTile(s + "-center", "circle", "Circle") + pnTile(s + "-right", "tab", "Colour tab") + pnTile(s + "-right", "bar", "Accent bar") +
            pnTile(s + "-center", "bracket", "Brackets") + pnTile(s + "-right", "word", "Page 1") + pnTile(s + "-center", "ofn", "Page 1 of 3") + "</div>";
    }
    menuHook("[data-pgg-pn]", function (el) {
        el.innerHTML = fly("Top of page", "arrow-up", head("Top of page") + pnGal("top"), "pgg-pnfly") + fly("Bottom of page", "arrow-down", head("Bottom of page") + pnGal("bottom"), "pgg-pnfly") +
            fly("Page margins", "arrows-h", head("In the side margins") + pnGal("side"), "pgg-pnfly") +
            item("pggPnHere", null, "i-cursor", "Current position", "a number in the text") + "<hr/>" +
            item("pggPnFormat", null, "list-ol", "Format page numbers…", (PN_FMT.filter(function (f) { return f[0] === (doc.pnFmt || "1"); })[0] || PN_FMT[0])[1]) +
            item("pggPn", "none", "ban", "Remove page numbers");
    });
    on("pggPn", function (a) {
        if (a === "none") { doc.pageNumbers = "none"; doc.pnStyle = null; changed(); relayout(); VK.toast("Page numbers removed.", "info"); return; }
        var p = String(a).split("|"); if (!PN_POS[p[0]]) return;
        doc.pageNumbers = p[0]; doc.pnStyle = p[1] === "plain" ? null : p[1]; changed(); relayout();
        VK.toast("Page numbers added. They print on every page.", "success");
    });
    on("pggPnHere", function () { insert("<span class='pg-fieldv' data-fieldv='pageno' contenteditable='false' title='Page number'>1</span>&nbsp;"); relayout(); });
    on("pggPnFormat", function () {
        var f = doc.pnFmt || "1", s = +doc.pnStart || 1;
        PG.panel("Page number format", "list-ol", "<label class='pgw-f'>Number format <select id='pggPnF'>" + PN_FMT.map(function (x) { return "<option value='" + x[0] + "'" + (x[0] === f ? " selected" : "") + ">" + x[1] + "</option>"; }).join("") + "</select></label>" +
            "<div class='pgg-radio'><label><input type='radio' name='pggPnS' value='0'" + (s === 1 ? " checked" : "") + " /> Start at 1</label><label><input type='radio' name='pggPnS' value='1'" + (s !== 1 ? " checked" : "") + " /> Start at <input id='pggPnN' type='number' min='0' max='9999' value='" + s + "' style='width:80px' /></label></div>" +
            "<p class='pg-bs-muted'>Tip: start at 0 when the first page is a cover page, so the page after it shows 1.</p>", "Use", function () {
                var sel = document.querySelector("input[name=pggPnS]:checked");
                doc.pnFmt = PG.fval("pggPnF") === "1" ? null : PG.fval("pggPnF");
                doc.pnStart = sel && sel.value === "1" ? Math.max(0, +PG.fval("pggPnN") || 0) : null;
                if (!doc.pageNumbers || doc.pageNumbers === "none") doc.pageNumbers = "bottom-center";
                changed(); relayout();
            }, "420px");
    });
    // fields updated by F9 / Update fields: our own kinds come back right after
    var fu0 = VK.handlers.pgFieldsUpdate;
    on("pgFieldsUpdate", function () { if (fu0) fu0.apply(this, arguments); dateFields(); decorate(); });

    // ================================================================== Insert › Date and time window
    function dateFormats(d) {
        function f(o) { try { return d.toLocaleString(undefined, o); } catch (e) { return d.toString(); } }
        function two(n) { return (n < 10 ? "0" : "") + n; }
        return [f({ day: "numeric", month: "long", year: "numeric" }), f({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), f({ day: "2-digit", month: "2-digit", year: "numeric" }),
            f({ day: "numeric", month: "short", year: "numeric" }), d.getFullYear() + "-" + two(d.getMonth() + 1) + "-" + two(d.getDate()), f({ month: "long", year: "numeric" }), f({ weekday: "short", day: "numeric", month: "short" }),
            f({ day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }), f({ hour: "2-digit", minute: "2-digit" }), f({ hour: "numeric", minute: "2-digit", hour12: true }), f({ hour: "2-digit", minute: "2-digit", second: "2-digit" })];
    }
    function dateFields() { var l = dateFormats(new Date()); [].forEach.call(page.querySelectorAll("[data-fieldv='pggdate']"), function (s) { s.textContent = l[+s.getAttribute("data-fmt") || 0]; }); }
    on("pggDateTime", function () {
        PG.keep();
        var l = dateFormats(new Date());
        var body = PG.panel("Date and time", "calendar", "<p class='pg-bs-muted'>Pick how the date or time should look.</p><div class='pgg-dtlist' role='listbox'>" + l.map(function (t, i) { return "<button type='button' class='" + (i ? "" : "on") + "' data-i='" + i + "'>" + esc(t) + "</button>"; }).join("") + "</div>" +
            "<label class='pgg-check'><input type='checkbox' id='pggDtAuto' /> Update by itself (shows today's date each time the document opens)</label>", "Insert", function (b) {
                var on1 = b.querySelector(".pgg-dtlist .on"), i = on1 ? +on1.getAttribute("data-i") : 0;
                if (document.getElementById("pggDtAuto").checked) insert("<span class='pg-fieldv' data-fieldv='pggdate' data-fmt='" + i + "' contenteditable='false'>" + esc(l[i]) + "</span>&nbsp;");
                else { PG.restore(); document.execCommand("insertText", false, l[i]); changed(); }
            }, "440px");
        body.addEventListener("click", function (e) { var t = e.target.closest(".pgg-dtlist button"); if (t) [].forEach.call(body.querySelectorAll(".pgg-dtlist button"), function (x) { x.classList.toggle("on", x === t); }); });
        body.addEventListener("dblclick", function (e) { if (e.target.closest(".pgg-dtlist button") && VK.handlers.pgxOk) VK.handlers.pgxOk(); });
    });

    // ================================================================== Insert › Symbol: recent symbols and the More symbols window
    var RECENT = "vk-pg-recent-sym", DEF_RECENT = ["€", "£", "₹", "¥", "©", "®", "™", "±", "≠", "≤", "≥", "÷", "×", "∞", "µ", "α", "β", "π", "Ω", "∑"];
    function recent() { var r = ls(RECENT, null); return r && r.length ? r : DEF_RECENT.slice(); }
    function remember(ch) { var r = recent().filter(function (x) { return x !== ch; }); r.unshift(ch); lsSet(RECENT, r.slice(0, 20)); }
    var it0 = VK.handlers.insertText;
    on("insertText", function (t) { if (t && t.length <= 2) remember(t); if (it0) it0.apply(this, arguments); else { PG.restore(); document.execCommand("insertText", false, t); changed(); } });
    menuHook("[data-pgg-recent]", function (el) {
        el.innerHTML = recent().map(function (s) { return "<button type='button' data-cmd='insertText' data-arg='" + esc(s) + "' title='" + esc(s) + " | U+" + s.codePointAt(0).toString(16).toUpperCase() + "'>" + esc(s) + "</button>"; }).join("");
    });
    var BLOCKS = [["Latin-1 letters and signs", 0xA1, 0xFF], ["Latin extended", 0x100, 0x17F], ["Greek", 0x391, 0x3C9], ["Cyrillic", 0x410, 0x44F], ["Devanagari", 0x900, 0x97F], ["Bengali", 0x980, 0x9FF],
        ["Punctuation", 0x2010, 0x205E], ["Superscripts and subscripts", 0x2070, 0x209C], ["Currency", 0x20A0, 0x20C0], ["Letter-like signs", 0x2100, 0x214F], ["Fractions and numerals", 0x2150, 0x218B],
        ["Arrows", 0x2190, 0x21FF], ["Maths", 0x2200, 0x22FF], ["Technical", 0x2300, 0x23FF], ["Box drawing", 0x2500, 0x257F], ["Blocks", 0x2580, 0x259F], ["Geometric shapes", 0x25A0, 0x25FF],
        ["Everyday symbols", 0x2600, 0x26FF], ["Decorative signs", 0x2700, 0x27BF], ["Braille", 0x2800, 0x28FF]];
    var SPECIAL = [["—", "Long dash", "Alt+Ctrl+Num -"], ["–", "Short dash", "Ctrl+Num -"], [" ", "Space that never breaks", "Ctrl+Shift+Space"], ["‑", "Hyphen that never breaks", "Ctrl+Shift+_"], ["­", "Hyphen shown only at a line end", "Ctrl+-"],
        ["©", "Copyright", "Alt+Ctrl+C"], ["®", "Registered", "Alt+Ctrl+R"], ["™", "Trade mark", "Alt+Ctrl+T"], ["§", "Section", ""], ["¶", "Paragraph", ""], ["…", "Three dots", "Alt+Ctrl+."],
        ["‘", "Opening single quote", ""], ["’", "Closing single quote", ""], ["“", "Opening double quote", ""], ["”", "Closing double quote", ""], [" ", "Wide space", ""], [" ", "Medium space", ""], [" ", "Thin space", ""], ["​", "Zero-width space", ""]];
    function cell(cp) { var ch = String.fromCodePoint(cp); return "<button type='button' data-cp='" + cp + "' title='U+" + cp.toString(16).toUpperCase() + "'>" + esc(ch) + "</button>"; }
    on("pggSymbols", function () {
        PG.keep();
        var blk = 0, pick = null;
        function grid() { var b = BLOCKS[blk], o = ""; for (var c = b[1]; c <= b[2]; c++) o += cell(c); return o; }
        var body = PG.panel("Symbols", "usd", "<div class='pgg-symtabs'><button type='button' class='on' data-tab='sym'>Symbols</button><button type='button' data-tab='spec'>Special characters</button></div>" +
            "<div class='pgg-symwrap' data-pane='sym'><div class='pgg-symbar'><label class='pgw-f'>Group <select id='pggSymBlk'>" + BLOCKS.map(function (b, i) { return "<option value='" + i + "'>" + b[0] + "</option>"; }).join("") + "</select></label>" +
            "<label class='pgw-f'>Character code (hex) <input id='pggSymHex' placeholder='20B9' maxlength='6' /></label></div>" +
            "<div class='pgg-symgrid' id='pggSymGrid'>" + grid() + "</div>" +
            "<div class='pgg-symfoot'><span class='pgg-symbig' id='pggSymBig'></span><span id='pggSymCode' class='pg-bs-muted'>Click a symbol, then Insert. Double-click inserts at once.</span></div>" +
            "<div class='pgg-symrec'><small class='pg-bs-muted'>Recently used</small><div>" + recent().map(function (s) { return "<button type='button' data-cp='" + s.codePointAt(0) + "'>" + esc(s) + "</button>"; }).join("") + "</div></div></div>" +
            "<div class='pgg-symwrap' data-pane='spec' hidden><div class='pgg-speclist'>" + SPECIAL.map(function (s, i) { return "<button type='button' data-sp='" + i + "'><b>" + (s[0].trim() ? esc(s[0]) : "␣") + "</b><span>" + s[1] + "</span><small>" + s[2] + "</small></button>"; }).join("") + "</div></div>", "Insert", function () {
                if (pick == null) { VK.toast("Pick a symbol first.", "info"); return false; }
                put(pick); return false;
            }, "640px");
        function put(ch) { PG.restore(); document.execCommand("insertText", false, ch); PG.keep(); remember(ch); changed(); VK.toast("Inserted " + (ch.trim() ? ch : "the character") + ".", "success"); }
        function sel(btn) { [].forEach.call(body.querySelectorAll(".pgg-symgrid button.on,.pgg-symrec button.on,.pgg-speclist button.on"), function (x) { x.classList.remove("on"); }); btn.classList.add("on"); }
        function show(cp) { pick = String.fromCodePoint(cp); document.getElementById("pggSymBig").textContent = pick; document.getElementById("pggSymCode").textContent = "U+" + cp.toString(16).toUpperCase() + " · " + (BLOCKS.filter(function (b) { return cp >= b[1] && cp <= b[2]; })[0] || ["Other"])[0]; }
        body.addEventListener("click", function (e) {
            var t = e.target.closest("[data-cp]"), tab = e.target.closest("[data-tab]"), sp = e.target.closest("[data-sp]");
            if (t) { sel(t); show(+t.getAttribute("data-cp")); }
            else if (sp) { sel(sp); pick = SPECIAL[+sp.getAttribute("data-sp")][0]; }
            else if (tab) { [].forEach.call(body.querySelectorAll("[data-tab]"), function (x) { x.classList.toggle("on", x === tab); }); [].forEach.call(body.querySelectorAll("[data-pane]"), function (p) { p.hidden = p.getAttribute("data-pane") !== tab.getAttribute("data-tab"); }); pick = null; }
        });
        body.addEventListener("dblclick", function (e) { var t = e.target.closest("[data-cp]"), sp = e.target.closest("[data-sp]"); if (t) put(String.fromCodePoint(+t.getAttribute("data-cp"))); else if (sp) put(SPECIAL[+sp.getAttribute("data-sp")][0]); });
        document.getElementById("pggSymBlk").addEventListener("change", function () { blk = +this.value; document.getElementById("pggSymGrid").innerHTML = grid(); });
        document.getElementById("pggSymHex").addEventListener("input", function () {
            var cp = parseInt(this.value, 16); if (!(cp > 31 && cp < 0x10FFFF)) return;
            var i = -1; BLOCKS.forEach(function (b, j) { if (cp >= b[1] && cp <= b[2]) i = j; });
            if (i >= 0 && i !== blk) { blk = i; document.getElementById("pggSymBlk").value = i; document.getElementById("pggSymGrid").innerHTML = grid(); }
            var b = body.querySelector(".pgg-symgrid [data-cp='" + cp + "']"); if (b) { sel(b); b.scrollIntoView({ block: "nearest" }); }
            show(cp);
        });
    });

    // ================================================================== Insert › Screenshot (a window, a screen or a clipping)
    function grabScreen() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return Promise.reject(new Error("This browser can't take screenshots."));
        return navigator.mediaDevices.getDisplayMedia({ video: true, audio: false }).then(function (stream) {
            var v = document.createElement("video"); v.muted = true; v.srcObject = stream;
            return v.play().then(function () { return new Promise(function (r) { setTimeout(r, 350); }); }).then(function () {
                var c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
                stream.getTracks().forEach(function (t) { t.stop(); }); return c;
            });
        });
    }
    function putPic(c, name) {
        var w = c.width, h = c.height, s = Math.min(1, 1600 / w), o = c;
        if (s < 1) { o = document.createElement("canvas"); o.width = Math.round(w * s); o.height = Math.round(h * s); o.getContext("2d").drawImage(c, 0, 0, o.width, o.height); }
        PG.restore(); PG.insertHTML("<img src='" + o.toDataURL("image/jpeg", .88) + "' alt='" + esc(name) + "' style='width:100%'>");
        VK.toast("Screenshot added.", "success");
    }
    on("pggShot", function (mode) {
        PG.keep();
        grabScreen().then(function (c) {
            if (mode !== "clip") { putPic(c, "Screenshot"); return; }
            var url = c.toDataURL("image/png"), box = null;
            var body = PG.panel("Screen clipping", "crop", "<p class='pg-bs-muted'>Drag over the part you want.</p><div class='pgg-clip' id='pggClip'><img src='" + url + "' alt='' draggable='false'/><i id='pggClipR'></i></div>", "Insert the part", function () {
                if (!box || box.w < 4 || box.h < 4) { putPic(c, "Screenshot"); return; }
                var o = document.createElement("canvas"); o.width = box.w; o.height = box.h; o.getContext("2d").drawImage(c, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h); putPic(o, "Screen clipping");
            }, "900px");
            var wrap = document.getElementById("pggClip"), img = wrap.querySelector("img"), rr = document.getElementById("pggClipR"), st = null;
            wrap.addEventListener("pointerdown", function (e) { var r = img.getBoundingClientRect(); st = { x: e.clientX - r.left, y: e.clientY - r.top }; wrap.setPointerCapture(e.pointerId); });
            wrap.addEventListener("pointermove", function (e) {
                if (!st) return; var r = img.getBoundingClientRect(), x = Math.max(0, Math.min(r.width, e.clientX - r.left)), y = Math.max(0, Math.min(r.height, e.clientY - r.top));
                var L = Math.min(st.x, x), T2 = Math.min(st.y, y), W = Math.abs(x - st.x), H = Math.abs(y - st.y);
                rr.style.cssText = "display:block;left:" + L + "px;top:" + T2 + "px;width:" + W + "px;height:" + H + "px";
                var k = c.width / r.width; box = { x: Math.round(L * k), y: Math.round(T2 * k), w: Math.round(W * k), h: Math.round(H * k) };
            });
            wrap.addEventListener("pointerup", function () { st = null; });
            if (!body) return;
        }).catch(function (e) { if (e && e.name === "NotAllowedError") return; VK.toast((e && e.message) || "The screenshot didn't work.", "warning"); });
    });

    // ================================================================== Insert › Object › Text from file
    function mdToHtml(t) {
        var out = [], list = null;
        function inl(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>").replace(/`(.+?)`/g, "<code>$1</code>"); }
        t.split(/\r?\n/).forEach(function (l) {
            var m;
            if ((m = /^(#{1,3})\s+(.*)/.exec(l))) { if (list) { out.push("</" + list + ">"); list = null; } out.push("<h" + m[1].length + ">" + inl(m[2]) + "</h" + m[1].length + ">"); }
            else if ((m = /^\s*[-*+]\s+(.*)/.exec(l)) || (m = /^\s*\d+[.)]\s+(.*)/.exec(l))) { var k = /^\s*\d/.test(l) ? "ol" : "ul"; if (list !== k) { if (list) out.push("</" + list + ">"); out.push("<" + k + ">"); list = k; } out.push("<li>" + inl(m[1]) + "</li>"); }
            else if (!l.trim()) { if (list) { out.push("</" + list + ">"); list = null; } }
            else { if (list) { out.push("</" + list + ">"); list = null; } out.push("<p>" + inl(l) + "</p>"); }
        });
        if (list) out.push("</" + list + ">");
        return out.join("");
    }
    function cleanHtml(h) {
        var d = new DOMParser().parseFromString(h, "text/html");
        [].forEach.call(d.querySelectorAll("script,style,iframe,object,embed,link,meta,form,input,button,textarea,select,frame,frameset,base"), function (x) { x.remove(); });
        [].forEach.call(d.body.querySelectorAll("*"), function (x) { [].slice.call(x.attributes).forEach(function (a) { if (/^on/i.test(a.name) || /^\s*(javascript|vbscript|data:text)/i.test(a.value)) x.removeAttribute(a.name); }); });
        var html = d.body.innerHTML; return PG.clean ? PG.clean(html) : html;
    }
    on("pggTextFile", function () {
        PG.keep();
        var input = document.createElement("input"); input.type = "file"; input.accept = ".txt,.md,.markdown,.html,.htm,.csv,text/plain,text/html,text/markdown";
        input.onchange = function () {
            var f = input.files[0]; if (!f) return;
            if (f.size > 5 * 1024 * 1024) { VK.toast("Pick a file under 5 MB.", "warning"); return; }
            var r = new FileReader();
            r.onload = function () {
                var t = String(r.result || ""), n = f.name.toLowerCase(), html;
                if (/\.html?$/.test(n)) html = cleanHtml(t);
                else if (/\.(md|markdown)$/.test(n)) html = mdToHtml(t);
                else if (/\.csv$/.test(n)) html = "<table class='pg-table'><tbody>" + t.split(/\r?\n/).filter(function (l) { return l.trim(); }).slice(0, 500).map(function (l, i) { return "<tr>" + l.split(",").map(function (c) { return (i ? "<td>" : "<th>") + esc(c.replace(/^"|"$/g, "")) + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</tbody></table><p><br></p>";
                else html = t.split(/\r?\n\r?\n/).map(function (p) { return "<p>" + esc(p).replace(/\r?\n/g, "<br>") + "</p>"; }).join("");
                insert(html); relayout(); VK.toast("Added the text of " + f.name + ".", "success");
            };
            r.readAsText(f);
        };
        input.click();
    });

    // ================================================================== Home › line and paragraph spacing, with pictures
    var LS = [["1", "1.0", "Single"], ["1.15", "1.15", "A little open"], ["1.5", "1.5", "One and a half"], ["2", "2.0", "Double"], ["2.5", "2.5", "Roomy"], ["3", "3.0", "Triple"]];
    function lsIcon(v) {
        var gap = 2 + (v - 1) * 5, y = 6, o = "";
        for (var i = 0; i < 4 && y < 40; i++) { o += "<rect x='6' y='" + y.toFixed(1) + "' width='" + (i === 3 ? 22 : 36) + "' height='2.4' rx='1.2'/>"; y += 2.4 + gap; }
        return "<svg viewBox='0 0 48 44' width='48' height='44'>" + o + "</svg>";
    }
    function curBlock() { var s = window.getSelection(), n = s.rangeCount ? s.getRangeAt(0).startContainer : null, el = n && (n.nodeType === 1 ? n : n.parentElement); return el && page.contains(el) ? el.closest("p,h1,h2,h3,h4,h5,h6,li,blockquote,div") : null; }
    function curLine() { var b = curBlock(); if (!b) return ""; var st = getComputedStyle(b), lh = parseFloat(st.lineHeight), fs = parseFloat(st.fontSize); if (!(lh > 0)) return "1.15"; var r = lh / fs; var best = "", d = 9; LS.forEach(function (x) { var k = Math.abs(+x[0] - r); if (k < d) { d = k; best = x[0]; } }); return d < .08 ? best : ""; }
    menuHook("[data-pgg-lines]", function (el) {
        var cur = curLine(), b = curBlock(), st = b ? getComputedStyle(b) : null;
        var before = st ? Math.round(parseFloat(st.marginTop) * .75) : 0, after = st ? Math.round(parseFloat(st.marginBottom) * .75) : 0;
        el.innerHTML = head("Line spacing") + "<div class='pgg-lsgal'>" + LS.map(function (x) {
            return "<button type='button' class='pgg-lstile" + (cur === x[0] ? " on" : "") + "' data-cmd='lineHeight' data-arg='" + x[0] + "' title='" + x[1] + " | " + x[2] + "'>" + lsIcon(+x[0]) + "<b>" + x[1] + "</b><small>" + x[2] + "</small>" + (cur === x[0] ? "<i class='fa fa-check'></i>" : "") + "</button>";
        }).join("") + "</div>" + head("Paragraph spacing") +
            "<div class='pgg-pssplit'><button type='button' class='pgg-pstile' data-cmd='spaceBefore' data-arg='12'><svg viewBox='0 0 40 32' width='40' height='32'><rect x='6' y='16' width='28' height='2.4' rx='1.2'/><rect x='6' y='22' width='28' height='2.4' rx='1.2'/><rect x='6' y='28' width='18' height='2.4' rx='1.2'/><path d='M20 2v9M16 7l4 4 4-4' class='a'/></svg><span><b>Space before</b><small>Now " + before + " pt · adds 12 pt</small></span></button>" +
            "<button type='button' class='pgg-pstile' data-cmd='spaceAfter' data-arg='12'><svg viewBox='0 0 40 32' width='40' height='32'><rect x='6' y='2' width='28' height='2.4' rx='1.2'/><rect x='6' y='8' width='28' height='2.4' rx='1.2'/><rect x='6' y='14' width='18' height='2.4' rx='1.2'/><path d='M20 30v-9M16 25l4-4 4 4' class='a'/></svg><span><b>Space after</b><small>Now " + after + " pt · adds 12 pt</small></span></button></div><hr/>" +
            item("pggLineOptions", null, "sliders", "Line spacing options…", "exact values") + item("spaceReset", null, "eraser", "Remove extra space", "before and after");
    });
    on("pggLineOptions", function () {
        PG.keep();
        var b = curBlock(), st = b ? getComputedStyle(b) : null, lh = st && parseFloat(st.lineHeight) > 0 ? (parseFloat(st.lineHeight) / parseFloat(st.fontSize)).toFixed(2) : "1.15";
        PG.panel("Line spacing options", "sliders", "<p class='pg-bs-muted'>For the paragraphs you picked.</p><div class='pgg-grid2'><label class='pgw-f'>Line spacing <input id='pggLoL' type='number' min='0.8' max='5' step='0.05' value='" + lh + "' /></label>" +
            "<label class='pgw-f'>Before (pt) <input id='pggLoB' type='number' min='0' max='96' value='" + (st ? Math.round(parseFloat(st.marginTop) * .75) : 0) + "' /></label><label class='pgw-f'>After (pt) <input id='pggLoA' type='number' min='0' max='96' value='" + (st ? Math.round(parseFloat(st.marginBottom) * .75) : 8) + "' /></label></div>", "Use", function () {
                PG.restore(); var L = +PG.fval("pggLoL") || 1.15, B = +PG.fval("pggLoB") || 0, A = +PG.fval("pggLoA") || 0;
                PG.eachBlock(function (x) { x.style.lineHeight = L; x.style.marginTop = B + "pt"; x.style.marginBottom = A + "pt"; }); changed(); relayout();
            }, "440px");
    });

    // ------------------------------------------------------------------ start
    dateFields(); applyFx(); setTimeout(decorate, 300);
})();

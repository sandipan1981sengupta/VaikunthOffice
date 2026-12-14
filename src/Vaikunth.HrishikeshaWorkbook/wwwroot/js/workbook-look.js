/* Hrishikesha Workbook · cell styles in sections (good/bad, data, headings, theme colour tints, number formats),
   built from the workbook's own theme colours. Our own names and colours. ES5 only. */
(function () {
    "use strict";
    if (!window.WB || !window.VK) return;
    var on = VK.on, mix = WB.mixColor;
    function pal() { var p = WB.CHART_PAL || ["#127A4F", "#1F56B8", "#E8B04B", "#C24A1C", "#5B2A86", "#14A3A0"]; return p.slice(0, 6); }
    var EXTRA = {
        h4: { size: 11, bold: true, color: "#3B3F5C" }, warntext: { color: "#C0392B" }, note2: { fill: "#FFFBD6", border: "tblr", color: "#5A4A06" },
        output: { fill: "#F2F2F2", color: "#3F3F3F", bold: true, border: "tblr" }
    };
    var NUM = { comma: { format: "comma", decimals: 2 }, comma0: { format: "comma", decimals: 0 }, currency: { format: "currency", decimals: 2 }, currency0: { format: "currency", decimals: 0 }, percent: { format: "percent", decimals: 0 } };
    // classic office-style colours, our own values: blue, orange, grey, amber, sky, green
    var CLASSIC = [["#4A72C0", "Blue"], ["#E8803A", "Orange"], ["#A3A3A3", "Grey"], ["#F5B800", "Amber"], ["#5C9AD2", "Sky"], ["#6DAA4A", "Green"]];
    function classic(i, pct) { return tint((CLASSIC[i] || CLASSIC[0])[0], pct); }
    function lum1(h) { var n = parseInt(String(h).replace("#", ""), 16); return isNaN(n) ? .5 : (.299 * (n >> 16 & 255) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; }
    function tint(c, pct) {
        var f = pct === 100 ? c : mix(c, "#FFFFFF", 1 - pct / 100);
        return { fill: f, color: pct >= 60 && lum1(f) < .66 ? "#FFFFFF" : mix(c, "#000000", pct === 100 ? .6 : .45) };
    }
    function accent(i, pct) {
        return tint(pal()[i] || "#127A4F", pct);
    }
    var base = VK.handlers.cellStyle;
    on("cellStyle", function (name) {
        var m = /^(acc|cls)(\d)-(\d+)$/.exec(name || ""), st = m ? (m[1] === "cls" ? classic(+m[2], +m[3]) : accent(+m[2], +m[3])) : EXTRA[name];
        if (NUM[name]) { WB.each(function (c) { c.format = NUM[name].format; c.decimals = NUM[name].decimals; }); return; }
        if (!st) { if (base) base(name); return; }
        WB.each(function (c) { ["fill", "color", "bold", "italic", "size", "border", "underline", "strike", "font"].forEach(function (k) { delete c[k]; }); for (var k in st) c[k] = st[k]; });
    });
    function btn(arg, cls, text, style) { return "<button type='button' data-cmd='cellStyle' data-arg='" + arg + "' class='" + cls + "'" + (style ? " style='" + style + "'" : "") + ">" + text + "</button>"; }
    function draw() {
        var p = pal(), acc = "";
        [20, 40, 60, 100].forEach(function (pct) {
            p.forEach(function (c, i) { var s = accent(i, pct); acc += btn("acc" + i + "-" + pct, "cs-acc", (pct === 100 ? "" : pct + "% · ") + "Accent " + (i + 1), "background:" + s.fill + ";color:" + s.color); });
        });
        var cls = "";
        [20, 40, 60, 100].forEach(function (pct) {
            CLASSIC.forEach(function (c, i) { var s = classic(i, pct); cls += btn("cls" + i + "-" + pct, "cs-acc", (pct === 100 ? "" : pct + "% · ") + c[1], "background:" + s.fill + ";color:" + s.color); });
        });
        var html = "<div class='wb-cs-head'>Good, bad and neutral</div><div class='wb-cs-row'>" + btn("normal", "cs-normal", "Normal") + btn("bad", "cs-bad", "Bad") + btn("good", "cs-good", "Good") + btn("neutral", "cs-neutral", "Neutral") + "</div>" +
            "<div class='wb-cs-head'>Data and model</div><div class='wb-cs-row'>" + btn("calc", "cs-calc", "Calculation") + btn("check", "cs-check", "Check cell") + btn("explain", "cs-explain", "Explanatory…") + btn("input", "cs-input", "Input") + btn("linked", "cs-linked", "Linked cell") + btn("note", "cs-note", "Note") + btn("output", "cs-output", "Output") + btn("warntext", "cs-warntext", "Warning text") + "</div>" +
            "<div class='wb-cs-head'>Titles and headings</div><div class='wb-cs-row'>" + btn("h1", "cs-h1", "Heading 1") + btn("h2", "cs-h2", "Heading 2") + btn("h3", "cs-h3", "Heading 3") + btn("h4", "cs-h4", "Heading 4") + btn("title", "cs-title", "Title") + btn("total", "cs-total", "Total") + "</div>" +
            "<div class='wb-cs-head'>Theme colour styles</div><div class='wb-cs-row wb-cs-acc'>" + acc + "</div>" +
            "<div class='wb-cs-head'>Classic colour styles</div><div class='wb-cs-row wb-cs-acc'>" + cls + "</div>" +
            "<div class='wb-cs-head'>Number format</div><div class='wb-cs-row'>" + btn("comma", "cs-num", "Comma") + btn("comma0", "cs-num", "Comma [0]") + btn("currency", "cs-num", "Currency") + btn("currency0", "cs-num", "Currency [0]") + btn("percent", "cs-num", "Percent") + "</div>";
        [].forEach.call(document.querySelectorAll("[data-wb-cstyles]"), function (el) { el.innerHTML = html; });
    }
    WB.drawCellStyles = draw;
    draw();
    // redraw when the theme changes (theme colours feed the accent styles)
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-cmd="bookTheme"],[data-cmd="themeColors"],[data-cmd="themeFonts"]')) setTimeout(draw, 50); }, true);
    var g0 = WB.onWindow; WB.onWindow = function () { if (g0) g0.apply(this, arguments); };
})();

/* Table styles in three families (light, medium, dark), drawn from one model so the sheet, the gallery
   previews and the xlsx export agree. Style ids are "t:<kind>:<colour>". Our own names and colours. ES5 only. */
(function () {
    "use strict";
    if (!window.WB || !window.VK) return;
    var mix = WB.mixColor;
    var COL = [["#3A3D4D", "Ink"], ["#4A72C0", "Blue"], ["#E8803A", "Orange"], ["#8F939E", "Grey"], ["#E0A800", "Amber"], ["#4A8CC8", "Sky"], ["#5E9A3E", "Green"]];
    var KINDS = [
        ["l1", "Light", "Light lines"], ["l2", "Light", "Light header"], ["l3", "Light", "Light grid"],
        ["m1", "Medium", "Medium bands"], ["m2", "Medium", "Medium blocks"], ["m3", "Medium", "Medium ink header"], ["m4", "Medium", "Medium soft"],
        ["d1", "Dark", "Dark solid"], ["d2", "Dark", "Dark pair"]
    ];
    var PAIRS = [[0, 0], [1, 2], [3, 4], [5, 6]];
    function lum(h) { h = String(h || "").replace("#", ""); var n = parseInt(h, 16); return isNaN(n) ? .5 : (.299 * (n >> 16 & 255) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; }
    function tint(c, pct) { return mix(c, "#FFFFFF", 1 - pct / 100); }
    function on(c) { return lum(c) > .62 ? "#1F2238" : "#FFFFFF"; }
    function deep(c) { return mix(c, "#000000", .35); }
    function parse(style) { var m = /^t:([lmd]\d):(\d)$/.exec(style || ""); return m ? { kind: m[1], k: +m[2] } : null; }
    /** One cell of a styled table: {fill, color, bold, b:{t,r,b,l}} (line colours). ci/ri count from the table's corner. */
    function cell(style, t, ci, ri, cols, rows) {
        var s = parse(style); if (!s) return null;
        var c = COL[s.k] ? COL[s.k][0] : COL[0][0], c2 = c;
        if (s.kind === "d2") { var pr = PAIRS[s.k] || PAIRS[0]; c = COL[pr[0]][0]; c2 = COL[pr[1]][0]; }
        var head = ri === 0 && !t.noHeader, total = t.totalRow && ri === rows && ri > 0, body = !head && !total;
        var bi = t.bandedCols ? ci : ri - (t.noHeader ? 0 : 1), band = t.banded !== false || t.bandedCols ? bi % 2 === 0 : false;
        var o = { fill: "", color: "", bold: false, b: {} };
        var K = s.kind;
        if (K === "l1") {
            if (head) { o.bold = true; o.color = s.k ? deep(c) : ""; o.b.b = c; o.b.t = c; }
            else if (total) { o.bold = true; o.b.t = c; o.b.b = c; }
            else { if (band) o.fill = tint(c, 18); if (ri === rows) o.b.b = c; }
        } else if (K === "l2") {
            if (head) { o.fill = c; o.color = on(c); o.bold = true; }
            else { o.b.b = tint(c, 45); if (total) { o.bold = true; o.b.t = c; } }
            if (ci === 0) o.b.l = c; if (ci === cols) o.b.r = c; if (ri === rows) o.b.b = c;
        } else if (K === "l3") {
            o.b.r = tint(c, 55); o.b.b = tint(c, 55); if (ci === 0) o.b.l = tint(c, 55); if (ri === 0) o.b.t = tint(c, 55);
            if (head) { o.bold = true; o.color = s.k ? deep(c) : ""; o.b.b = c; }
            else if (total) { o.bold = true; o.b.t = c; }
            else if (band) o.fill = tint(c, 18);
        } else if (K === "m1") {
            if (head) { o.fill = c; o.color = on(c); o.bold = true; }
            else if (total) { o.bold = true; o.b.t = c; }
            else { if (band) o.fill = tint(c, 22); o.b.b = tint(c, 55); }
        } else if (K === "m2") {
            o.b.r = "#FFFFFF"; o.b.b = "#FFFFFF";
            if (head) { o.fill = c; o.color = on(c); o.bold = true; }
            else if (total) { o.fill = c; o.color = on(c); o.bold = true; }
            else o.fill = tint(c, band ? 38 : 20);
        } else if (K === "m3") {
            if (head) { o.fill = "#2A2D3E"; o.color = "#FFFFFF"; o.bold = true; o.b.b = c; }
            else if (total) { o.bold = true; o.b.t = "#2A2D3E"; }
            else { if (band) o.fill = tint(c, 26); o.b.b = tint(c, 40); }
        } else if (K === "m4") {
            o.b.r = tint(c, 60); o.b.b = tint(c, 60); if (ci === 0) o.b.l = tint(c, 60); if (ri === 0) o.b.t = tint(c, 60);
            if (head) { o.fill = tint(c, 45); o.color = deep(c); o.bold = true; }
            else if (total) { o.bold = true; o.b.t = c; }
            else if (band) o.fill = tint(c, 16);
        } else if (K === "d1") {
            if (head) { o.fill = "#1C1E2B"; o.color = "#FFFFFF"; o.bold = true; o.b.b = "#FFFFFF"; }
            else if (total) { o.fill = mix(c, "#000000", .45); o.color = "#FFFFFF"; o.bold = true; }
            else { o.fill = band ? mix(c, "#000000", .18) : c; o.color = on(o.fill); }
        } else if (K === "d2") {
            if (head) { o.fill = c; o.color = on(c); o.bold = true; }
            else if (total) { o.fill = mix(c, "#000000", .3); o.color = "#FFFFFF"; o.bold = true; }
            else o.fill = tint(c2, band ? 48 : 24);
        }
        if (body && ((t.firstCol && ci === 0) || (t.lastCol && ci === cols))) o.bold = true;
        return o;
    }
    WB.tableCell = cell;
    WB.isTableStyle = function (st) { return !!parse(st); };
    // used by look() in workbook.js
    WB.tableLook = function (t, ci, ri, g) {
        var o = cell(t.style, t, ci, ri, g.c2 - g.c1, g.r2 - g.r1); if (!o) return null;
        var dark = document.documentElement.getAttribute("data-theme") === "dark";
        var sh = [], b = o.b;
        if (b.t) sh.push("inset 0 1px 0 " + b.t); if (b.b) sh.push("inset 0 -1px 0 " + (dark && b.b === "#FFFFFF" ? "#1B1E2E" : b.b));
        if (b.l) sh.push("inset 1px 0 0 " + b.l); if (b.r) sh.push("inset -1px 0 0 " + (dark && b.r === "#FFFFFF" ? "#1B1E2E" : b.r));
        var fill = o.fill, color = o.color;
        if (dark && fill && lum(fill) > .45 && o.color !== "#FFFFFF") { fill = mix(fill, "#1B1E2E", .7); color = "#E6E8F5"; }
        if (dark && !fill && color && lum(color) < .35) color = "";
        return { fill: fill, color: color, bold: o.bold, shadow: sh.join(",") };
    };
    // the export number for Excel's built-in look that sits closest
    WB.tableXlsx = function (st) {
        var s = parse(st); if (!s) return null;
        var i = ["l1", "l2", "l3"].indexOf(s.kind); if (i >= 0) return "TableStyleLight" + (i * 7 + s.k + 1);
        i = ["m1", "m2", "m3", "m4"].indexOf(s.kind); if (i >= 0) return "TableStyleMedium" + (i * 7 + s.k + 1);
        return s.kind === "d1" ? "TableStyleDark" + (s.k + 1) : "TableStyleDark" + (8 + Math.min(3, s.k));
    };
    function preview(st) {
        var t = { banded: true }, W = 15, H = 7, out = "";
        for (var r = 0; r < 5; r++) for (var cI = 0; cI < 4; cI++) {
            var o = cell(st, t, cI, r, 3, 4), x = cI * W, y = r * H, b = o.b;
            out += "<rect x='" + x + "' y='" + y + "' width='" + W + "' height='" + H + "' fill='" + (o.fill || "#FFFFFF") + "'/>";
            if (b.t) out += "<rect x='" + x + "' y='" + y + "' width='" + W + "' height='.8' fill='" + b.t + "'/>";
            if (b.b) out += "<rect x='" + x + "' y='" + (y + H - .8) + "' width='" + W + "' height='.8' fill='" + b.b + "'/>";
            if (b.l) out += "<rect x='" + x + "' y='" + y + "' width='.8' height='" + H + "' fill='" + b.l + "'/>";
            if (b.r) out += "<rect x='" + (x + W - .8) + "' y='" + y + "' width='.8' height='" + H + "' fill='" + b.r + "'/>";
            var tc = o.color || (o.fill && lum(o.fill) < .55 ? "#FFFFFF" : "#6B6F86");
            out += "<rect x='" + (x + 3) + "' y='" + (y + 2.8) + "' width='" + (W - 6) + "' height='1.4' rx='.7' fill='" + tc + "' opacity='" + (r === 0 ? .95 : .55) + "'/>";
        }
        return "<svg viewBox='0 0 60 35' width='60' height='35'>" + out + "</svg>";
    }
    function draw() {
        var html = "", fam = "";
        KINDS.forEach(function (k) {
            if (k[1] !== fam) { if (fam) html += "</div>"; fam = k[1]; html += "<div class='vk-rmenu-head'>" + fam + "</div><div class='wb-tsx-row'>"; }
            var n = k[0] === "d2" ? PAIRS.length : COL.length;
            for (var i = 0; i < n; i++) {
                var id = "t:" + k[0] + ":" + i, nm = k[2] + " · " + (k[0] === "d2" ? COL[PAIRS[i][0]][1] + (PAIRS[i][1] !== PAIRS[i][0] ? " and " + COL[PAIRS[i][1]][1] : "") : COL[i][1]);
                html += "<button type='button' class='wb-tsx' data-cmd='tableStyle' data-arg='" + id + "' title='" + nm + "'>" + preview(id) + "</button>";
            }
        });
        html += "</div>";
        [].forEach.call(document.querySelectorAll("[data-wb-tstyles]"), function (el) { el.innerHTML = html; });
    }
    WB.drawTableStyles = draw;
    draw();
})();

/* Number format menu: each format with its own small picture, a bold name and how the current value
   would look in it. Our own drawings. ES5 only. */
(function () {
    "use strict";
    if (!window.WB || !window.VK) return;
    var E = window.WBE;
    function svg(inner) { return "<svg viewBox='0 0 24 24' aria-hidden='true'>" + inner + "</svg>"; }
    function txt(t, size, y) { return "<text x='12' y='" + (y || 15.5) + "' text-anchor='middle' font-size='" + (size || 9) + "' font-weight='700' font-family='Inter,Arial,sans-serif' fill='currentColor'>" + t + "</text>"; }
    var F = [
        ["general", "General", "No set format", svg("<rect x='3' y='5' width='18' height='14' rx='3' class='bx'/>" + txt("abc", 7.5, 14.5))],
        ["number", "Number", "", svg("<rect x='3' y='5' width='18' height='14' rx='3' class='bx'/>" + txt("12", 9))],
        ["currency", "Currency", "", svg("<circle cx='12' cy='12' r='8.5' class='bx'/>" + txt("₹", 10, 15.8))],
        ["accounting", "Accounting", "", svg("<rect x='4' y='3.5' width='16' height='17' rx='2.5' class='bx'/><path d='M7.5 8h9M7.5 12h9M7.5 16h5' class='ln'/>")],
        ["date", "Short date", "", svg("<rect x='3.5' y='5' width='17' height='15' rx='2.5' class='bx'/><path d='M3.5 9.5h17M8 3v4M16 3v4' class='ln'/><rect x='7' y='12' width='3' height='3' rx='.6' class='dot'/>")],
        ["longdate", "Long date", "", svg("<rect x='3.5' y='5' width='17' height='15' rx='2.5' class='bx'/><path d='M3.5 9.5h17M8 3v4M16 3v4M7 13h10M7 16.5h7' class='ln'/>")],
        ["time", "Time", "", svg("<circle cx='12' cy='12' r='8.5' class='bx'/><path d='M12 7v5l3.5 2' class='ln'/>")],
        ["percent", "Percentage", "", svg("<path d='M6 18L18 6' class='ln'/><circle cx='7.5' cy='7.5' r='2.3' class='ln'/><circle cx='16.5' cy='16.5' r='2.3' class='ln'/>")],
        ["fraction", "Fraction", "", svg(txt("1", 7.5, 9.5) + "<path d='M7 12h10' class='ln'/>" + txt("2", 7.5, 20))],
        ["scientific", "Scientific", "", svg("<text x='4' y='17' font-size='9' font-weight='700' font-family='Inter,Arial,sans-serif' fill='currentColor'>10</text><text x='15' y='10' font-size='6.5' font-weight='700' font-family='Inter,Arial,sans-serif' fill='currentColor'>2</text>")],
        ["text", "Text", "", svg("<rect x='3' y='5' width='18' height='14' rx='3' class='bx'/>" + txt("ab", 8, 15) + "<path d='M18 8v8' class='ln'/>")]
    ];
    function cur() { var c = WB.cur(); return { cell: WB.sh().cells[E.addr(c.c, c.r)] || null }; }
    function sample(k, cell) {
        var v = cell ? WB.val(E.addr(WB.cur().c, WB.cur().r)) : null;
        if (k === "text") return cell && cell.input != null ? String(cell.input).slice(0, 24) : "As typed";
        if (typeof v !== "number") return k === "general" ? "No set format" : "";
        if (k === "general") return WB.show(v, null);
        try { return WB.show(v, { format: k, decimals: cell && cell.decimals != null ? cell.decimals : null }); } catch (e) { return ""; }
    }
    function esc(s) { return String(s).replace(/[&<>'"]/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
    function draw() {
        var m = document.getElementById("wbNfMenu"); if (!m) return;
        var cell = cur().cell, kind = WB.kindOf(cell) || "general";
        m.innerHTML = F.map(function (f) {
            var smp = sample(f[0], cell);
            return "<button type='button' class='vk-rmi wb-nf-item" + (f[0] === kind ? " on" : "") + "' role='menuitem' data-cmd='format' data-arg='" + f[0] + "'><span class='wb-nf-ico'>" + f[3] + "</span><span class='wb-nf-txt'><b>" + f[1] + "</b><small>" + esc(smp || " ") + "</small></span></button>";
        }).join("") + "<hr /><button type='button' class='vk-rmi wb-nf-more' role='menuitem' data-cmd='formatCells'><i class='fa fa-sliders'></i><span>More number formats…</span></button>";
    }
    function label() {
        var cell = cur().cell, kind = WB.kindOf(cell) || "general", f = F.filter(function (x) { return x[0] === kind; })[0];
        var l = document.getElementById("wbNfLabel"), ic = document.getElementById("wbNfIco");
        if (l) l.textContent = f ? f[1] : kind === "comma" ? "Comma" : "Custom";
        if (ic) ic.innerHTML = f ? f[3] : F[1][3];
    }
    WB.nfLabel = label;
    var t0 = WB.toggles; WB.toggles = function () { if (t0) t0.apply(this, arguments); try { label(); } catch (e) { } };
    var m0 = VK.onMenuOpen; VK.onMenuOpen = function (wrap, pop) { if (wrap && wrap.classList.contains("wb-nf")) draw(); if (m0) m0.apply(this, arguments); };
    label();
})();

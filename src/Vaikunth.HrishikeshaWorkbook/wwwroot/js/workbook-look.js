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
    function accent(i, pct) {
        var c = pal()[i] || "#127A4F";
        if (pct === 100) return { fill: c, color: "#FFFFFF" };
        return { fill: mix(c, "#FFFFFF", 1 - pct / 100), color: pct >= 60 ? "#FFFFFF" : mix(c, "#000000", .45) };
    }
    var base = VK.handlers.cellStyle;
    on("cellStyle", function (name) {
        var m = /^acc(\d)-(\d+)$/.exec(name || ""), st = m ? accent(+m[1], +m[2]) : EXTRA[name];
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
        var html = "<div class='wb-cs-head'>Good, bad and neutral</div><div class='wb-cs-row'>" + btn("normal", "cs-normal", "Normal") + btn("bad", "cs-bad", "Bad") + btn("good", "cs-good", "Good") + btn("neutral", "cs-neutral", "Neutral") + "</div>" +
            "<div class='wb-cs-head'>Data and model</div><div class='wb-cs-row'>" + btn("calc", "cs-calc", "Calculation") + btn("check", "cs-check", "Check cell") + btn("explain", "cs-explain", "Explanatory…") + btn("input", "cs-input", "Input") + btn("linked", "cs-linked", "Linked cell") + btn("note", "cs-note", "Note") + btn("output", "cs-output", "Output") + btn("warntext", "cs-warntext", "Warning text") + "</div>" +
            "<div class='wb-cs-head'>Titles and headings</div><div class='wb-cs-row'>" + btn("h1", "cs-h1", "Heading 1") + btn("h2", "cs-h2", "Heading 2") + btn("h3", "cs-h3", "Heading 3") + btn("h4", "cs-h4", "Heading 4") + btn("title", "cs-title", "Title") + btn("total", "cs-total", "Total") + "</div>" +
            "<div class='wb-cs-head'>Theme colour styles</div><div class='wb-cs-row wb-cs-acc'>" + acc + "</div>" +
            "<div class='wb-cs-head'>Number format</div><div class='wb-cs-row'>" + btn("comma", "cs-num", "Comma") + btn("comma0", "cs-num", "Comma [0]") + btn("currency", "cs-num", "Currency") + btn("currency0", "cs-num", "Currency [0]") + btn("percent", "cs-num", "Percent") + "</div>";
        [].forEach.call(document.querySelectorAll("[data-wb-cstyles]"), function (el) { el.innerHTML = html; });
    }
    WB.drawCellStyles = draw;
    draw();
    // redraw when the theme changes (theme colours feed the accent styles)
    document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-cmd="bookTheme"],[data-cmd="themeColors"],[data-cmd="themeFonts"]')) setTimeout(draw, 50); }, true);
    var g0 = WB.onWindow; WB.onWindow = function () { if (g0) g0.apply(this, arguments); };
})();

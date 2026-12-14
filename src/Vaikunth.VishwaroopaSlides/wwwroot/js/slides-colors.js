/* Vishwaroopa Slides · colour pickers for Font colour, Highlight, Shape fill and Shape outline, laid out as in PowerPoint:
   theme colours with their lighter and darker steps, standard colours, recent colours, More colours and an eyedropper.
   Each button shows its last colour as a bar under the icon; clicking the button itself applies that colour again. */
(function () {
    "use strict";
    var SL = window.SL, esc = SL.esc;
    var SET = { foreColor: "Font colour", hiliteColor: "Highlight", shapeFill: "Fill", shapeLine: "Outline", textFill: "Text fill", textLine: "Text outline", m3dColor: "Model colour", cameoBorder: "Border" };
    var STD = [["#C00000", "Dark red"], ["#FF0000", "Red"], ["#FFC000", "Orange"], ["#FFFF00", "Yellow"], ["#92D050", "Light green"], ["#00B050", "Green"], ["#00B0F0", "Light blue"], ["#0070C0", "Blue"], ["#002060", "Dark blue"], ["#7030A0", "Purple"]];
    var HILITE = [["#FFFF00", "Yellow"], ["#00FF00", "Bright green"], ["#00FFFF", "Turquoise"], ["#FF00FF", "Pink"], ["#0000FF", "Blue"], ["#FF0000", "Red"], ["#000080", "Dark blue"], ["#008080", "Teal"], ["#008000", "Green"], ["#800080", "Violet"], ["#800000", "Dark red"], ["#808000", "Dark yellow"], ["#808080", "Grey 50%"], ["#C0C0C0", "Grey 25%"], ["#000000", "Black"],
        ["#FDE68A", "Soft yellow"], ["#BBF7D0", "Mint"], ["#BAE6FD", "Sky"], ["#FBCFE8", "Blush"], ["#DDD6FE", "Lavender"]];
    var KEY = "vk-sl-recent-colors";
    function hex(c) { c = String(c || "").trim(); if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c[1] + c[1] + c[2] + c[2] + c[3] + c[3]; return /^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : null; }
    function mix(a, b, t) { a = hex(a) || "#888888"; b = hex(b) || "#888888"; var o = "#"; for (var i = 1; i < 7; i += 2) { var x = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t); o += (x < 16 ? "0" : "") + x.toString(16); } return o.toUpperCase(); }
    function lum(c) { c = hex(c) || "#888888"; var r = parseInt(c.substr(1, 2), 16), g = parseInt(c.substr(3, 2), 16), b = parseInt(c.substr(5, 2), 16); return (r * .299 + g * .587 + b * .114) / 255; }
    function recent() { try { return (JSON.parse(localStorage.getItem(KEY) || "[]") || []).filter(hex).slice(0, 10); } catch (e) { return []; } }
    function remember(c) { c = hex(c); if (!c) return; var r = recent().filter(function (x) { return x !== c; }); r.unshift(c); try { localStorage.setItem(KEY, JSON.stringify(r.slice(0, 10))); } catch (e) { } }

    // theme colours: 10 columns, each with 5 lighter or darker steps under it
    function themeCols() {
        var t = SL.theme(), p = SL.palette(), light = t.dark ? "#F2F2F2" : mix(hex(t.text) || "#1F2238", "#FFFFFF", .9);
        return [["#FFFFFF", "White"], ["#000000", "Black"], [light, "Background 2"], [hex(t.text) || "#1F2238", "Text"], [p[0], "Accent 1"], [p[1], "Accent 2"], [p[2], "Accent 3"], [p[3], "Accent 4"], [p[4], "Accent 5"], [p[5], "Accent 6"]]
            .map(function (c) { return [hex(c[0]) || "#888888", c[1]]; });
    }
    function steps(c) {
        var L = lum(c);
        if (L > .95) return [[mix(c, "#000", .05), "darker 5%"], [mix(c, "#000", .15), "darker 15%"], [mix(c, "#000", .25), "darker 25%"], [mix(c, "#000", .35), "darker 35%"], [mix(c, "#000", .5), "darker 50%"]];
        if (L < .08) return [[mix(c, "#FFF", .5), "lighter 50%"], [mix(c, "#FFF", .35), "lighter 35%"], [mix(c, "#FFF", .25), "lighter 25%"], [mix(c, "#FFF", .15), "lighter 15%"], [mix(c, "#FFF", .05), "lighter 5%"]];
        return [[mix(c, "#FFF", .8), "lighter 80%"], [mix(c, "#FFF", .6), "lighter 60%"], [mix(c, "#FFF", .4), "lighter 40%"], [mix(c, "#000", .25), "darker 25%"], [mix(c, "#000", .5), "darker 50%"]];
    }
    function sw(cmd, c, name) { return "<button type='button' class='sl-csw' data-cmd='" + cmd + "' data-arg='" + c + "' title='" + esc(name) + " " + c + "' style='background:" + c + "'></button>"; }
    function palette(cmd) {
        var html = "";
        if (cmd === "hiliteColor") {
            html += "<div class='sl-cp-h'>Highlight colours</div><div class='sl-cp-grid'>" + HILITE.map(function (c) { return sw(cmd, c[0], c[1]); }).join("") + "</div>";
        } else {
            var cols = themeCols();
            html += "<div class='sl-cp-h'>Theme colours</div><div class='sl-cp-grid'>" + cols.map(function (c) { return sw(cmd, c[0], c[1]); }).join("") + "</div>";
            html += "<div class='sl-cp-grid steps'>";
            for (var r = 0; r < 5; r++) html += cols.map(function (c) { var s = steps(c[0])[r]; return sw(cmd, s[0], c[1] + ", " + s[1]); }).join("");
            html += "</div><div class='sl-cp-h'>Standard colours</div><div class='sl-cp-grid'>" + STD.map(function (c) { return sw(cmd, c[0], c[1]); }).join("") + "</div>";
        }
        var rc = recent();
        if (rc.length) html += "<div class='sl-cp-h'>Recent colours</div><div class='sl-cp-grid'>" + rc.map(function (c) { return sw(cmd, c, "Recent"); }).join("") + "</div>";
        html += "<div class='sl-cp-acts'>" + (window.EyeDropper ? "<button type='button' class='vk-rmi' data-eyedrop='" + cmd + "'><i class='fa fa-eyedropper fa-fw'></i><span>Eyedropper</span></button>" : "") + "</div>";
        return html;
    }
    function menus() {
        var l = [];
        document.querySelectorAll(".vk-rmenu-split").forEach(function (m) {
            var main = m.querySelector(".vk-rb-main"), cmd = main && main.getAttribute("data-cmd"); if (!SET[cmd]) return;
            l.push({ m: m, main: main, cmd: cmd, pop: m.querySelector(".vk-rmenu-pop") });
        });
        return l;
    }
    function setBar(main, c) { if (!main) return; main.style.setProperty("--cbar", c === "transparent" || c === "none" ? "transparent" : c); }
    function setup() {
        menus().forEach(function (x) {
            if (x.main.querySelector(".sl-cbar")) return;
            x.main.classList.add("sl-cbtn"); x.main.insertAdjacentHTML("beforeend", "<i class='sl-cbar'></i>");
            setBar(x.main, x.main.getAttribute("data-arg"));
            var sws = x.pop.querySelector(".vk-rswatches"); if (!sws) return;
            var d = document.createElement("div"); d.className = "sl-cpal"; d.setAttribute("data-cpal", x.cmd); sws.parentNode.replaceChild(d, sws);
            x.pop.classList.add("sl-cpop");
            // "More colours…" goes after the palette, with the eyedropper
            var more = x.pop.querySelector("label.vk-rmi"); if (more) more.querySelector("span").textContent = "More colours…";
        });
        fill();
    }
    var sig = "";
    function fill(force) {
        var s = SL.deck.theme + SL.deck.variant + JSON.stringify(SL.deck.design || {}) + recent().join("");
        if (s === sig && !force) return; sig = s;
        document.querySelectorAll("[data-cpal]").forEach(function (d) { d.innerHTML = palette(d.getAttribute("data-cpal")); });
    }
    function picked(cmd, c) {
        if (!SET[cmd] || !c) return;
        menus().forEach(function (x) { if (x.cmd === cmd) { x.main.setAttribute("data-arg", c); setBar(x.main, c); } });
        var inp = document.querySelectorAll('input[type=color][data-cmd="' + cmd + '"]'); if (hex(c)) inp.forEach(function (i) { i.value = hex(c).toLowerCase(); });
        if (hex(c)) remember(c); setTimeout(function () { fill(); }, 0);
    }
    // a pick from any of these menus (or More colours) becomes the button's colour
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("button[data-cmd][data-arg]"); if (!b || b.classList.contains("vk-rb-main")) return;
        if (b.closest(".vk-rmenu-pop") && SET[b.getAttribute("data-cmd")]) picked(b.getAttribute("data-cmd"), b.getAttribute("data-arg"));
    }, true);
    document.addEventListener("change", function (e) { var i = e.target; if (i.matches && i.matches("input[type=color][data-cmd]") && SET[i.getAttribute("data-cmd")]) picked(i.getAttribute("data-cmd"), i.value); });
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-eyedrop]"); if (!b || !window.EyeDropper) return;
        var cmd = b.getAttribute("data-eyedrop"); VK.closeRibbonMenus();
        new window.EyeDropper().open().then(function (r) { if (!r || !r.sRGBHex) return; var c = hex(r.sRGBHex) || r.sRGBHex; VK.handlers[cmd](c); picked(cmd, c); }).catch(function () { });
    });
    SL.refreshers.push(function () { fill(); });
    setup();
    SL.colorPickers = { refresh: function () { fill(true); }, mix: mix, hex: hex, lum: lum, themeCols: themeCols };
})();

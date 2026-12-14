/* Vaikunth Desk · VKArt: our own illustrated artwork, drawn as SVG in the browser (no image files, nothing copied).
   Used by the picture themes in Slides and by the templates in Pages and Workbook.
   VKArt.svg(scene, colours, { mode: "full" | "band" | "side" | "top", card: "light" | "dark", seed, w, h }) → SVG text
   VKArt.url(svgText) → data: URL. Colours: [main, second, light, dark] as #RRGGBB. */
(function () {
    "use strict";
    var W = 1600, H = 900;
    function rng(seed) { var s = (seed >>> 0) || 7; return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
    function hx(c) { c = String(c || "#000").replace("#", ""); if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2]; return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)]; }
    function mix(a, b, t) { var x = hx(a), y = hx(b); return "#" + x.map(function (v, i) { var n = Math.round(v + (y[i] - v) * t).toString(16); return n.length < 2 ? "0" + n : n; }).join(""); }
    function lg(id, stops, x2, y2) { return "<linearGradient id='" + id + "' x1='0' y1='0' x2='" + (x2 == null ? 0 : x2) + "' y2='" + (y2 == null ? 1 : y2) + "'>" + stops.map(function (s) { return "<stop offset='" + s[0] + "' stop-color='" + s[1] + "'" + (s[2] != null ? " stop-opacity='" + s[2] + "'" : "") + "/>"; }).join("") + "</linearGradient>"; }
    function rg(id, stops, cx, cy, r) { return "<radialGradient id='" + id + "' cx='" + (cx || .5) + "' cy='" + (cy || .5) + "' r='" + (r || .5) + "'>" + stops.map(function (s) { return "<stop offset='" + s[0] + "' stop-color='" + s[1] + "'" + (s[2] != null ? " stop-opacity='" + s[2] + "'" : "") + "/>"; }).join("") + "</radialGradient>"; }
    function ridge(r, y, amp, step, rough) { var d = "M0 " + H + " L0 " + y; for (var x = 0; x <= W + step; x += step) d += " L" + x + " " + (y - Math.abs(Math.sin(x * .004 + r() * 3)) * amp - r() * rough).toFixed(0); return d + " L" + W + " " + H + "Z"; }
    function smooth(r, y, amp, f) { var d = "M0 " + H + " L0 " + y, ph = r() * 6; for (var x = 0; x <= W; x += 20) d += " L" + x + " " + (y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.3 + ph * 2) * amp * .35).toFixed(1); return d + " L" + W + " " + H + "Z"; }
    function star(cx, cy, r1, r2, n) { var d = ""; for (var i = 0; i < n * 2; i++) { var a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? r2 : r1; d += (i ? "L" : "M") + (cx + Math.cos(a) * r).toFixed(1) + " " + (cy + Math.sin(a) * r).toFixed(1); } return d + "Z"; }
    function stars(r, n, maxY) { var s = ""; for (var i = 0; i < n; i++) s += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * (maxY || H)).toFixed(0) + "' r='" + (r() * 2.2 + .4).toFixed(1) + "' fill='#fff' opacity='" + (r() * .8 + .2).toFixed(2) + "'/>"; return s; }
    function birds(r, n, x0, y0) { var s = ""; for (var i = 0; i < n; i++) { var x = x0 + r() * 260, y = y0 + r() * 120, k = .6 + r() * .8; s += "<path d='M" + x + " " + y + " q" + (12 * k) + " " + (-10 * k) + " " + (24 * k) + " 0 q" + (12 * k) + " " + (-10 * k) + " " + (24 * k) + " 0' fill='none' stroke='#1b1d2e' stroke-width='3' stroke-linecap='round' opacity='.55'/>"; } return s; }
    function leaf(x, y, len, wid, ang, fill, vein) { return "<g transform='translate(" + x + " " + y + ") rotate(" + ang + ")'><path d='M0 0 C" + (wid) + " " + (-len * .25) + " " + (wid * .8) + " " + (-len * .8) + " 0 " + (-len) + " C" + (-wid * .8) + " " + (-len * .8) + " " + (-wid) + " " + (-len * .25) + " 0 0Z' fill='" + fill + "'/>" + (vein ? "<path d='M0 0 L0 " + (-len * .95) + "' stroke='" + vein + "' stroke-width='3' opacity='.5'/>" : "") + "</g>"; }
    function flower(x, y, r, petals, fill, mid) { var s = "<g transform='translate(" + x + " " + y + ")'>"; for (var i = 0; i < petals; i++) s += "<ellipse cx='0' cy='" + (-r * .55) + "' rx='" + (r * .32) + "' ry='" + (r * .55) + "' fill='" + fill + "' transform='rotate(" + (i * 360 / petals) + ")'/>"; return s + "<circle r='" + (r * .22) + "' fill='" + mid + "'/></g>"; }
    function sun(cx, cy, r, c) { return "<circle cx='" + cx + "' cy='" + cy + "' r='" + (r * 3) + "' fill='url(#glow)'/><circle cx='" + cx + "' cy='" + cy + "' r='" + r + "' fill='" + c + "'/>"; }
    var GLOW = function (c) { return rg("glow", [[0, c, .55], [1, c, 0]]); };
    var DEFS_BLUR = "<filter id='bl8' x='-20%' y='-20%' width='140%' height='140%'><feGaussianBlur stdDeviation='8'/></filter><filter id='bl40' x='-30%' y='-30%' width='160%' height='160%'><feGaussianBlur stdDeviation='40'/></filter><filter id='bl90' x='-40%' y='-40%' width='180%' height='180%'><feGaussianBlur stdDeviation='90'/></filter>";

    // ------------------------------------------------------------ the scenes: each returns [defs, body] for 1600×900
    var S = {
        mountains: ["Mountain dawn", "mountains landscape nature travel hills", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[3], p[0], .35)], [.55, mix(p[0], p[2], .5)], [1, p[2]]]) + GLOW(p[2]), b = "<rect width='1600' height='900' fill='url(#sky)'/>" + sun(1150, 330, 80, mix(p[2], "#ffffff", .5));
            for (var k = 0; k < 5; k++) { var c = mix(mix(p[1], p[3], k / 4), p[2], .35 - k * .07); b += "<path d='" + ridge(r, 380 + k * 95, 150 - k * 18, 60 + k * 10, 40) + "' fill='" + c + "'/>"; if (k < 3) b += "<rect y='" + (470 + k * 95) + "' width='1600' height='60' fill='" + p[2] + "' opacity='.18' filter='url(#bl40)'/>"; }
            return [d, b + birds(r, 6, 420, 180)];
        }],
        sea: ["Ocean sunset", "sea ocean sunset water beach travel calm", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[3], p[1], .3)], [.6, p[0]], [1, mix(p[2], "#ffffff", .3)]]) + lg("sea", [[0, mix(p[1], p[3], .4)], [1, p[3]]]) + GLOW(mix(p[2], "#fff", .4));
            var b = "<rect width='1600' height='560' fill='url(#sky)'/>" + sun(800, 520, 120, mix(p[2], "#fff", .55)) + "<rect y='540' width='1600' height='360' fill='url(#sea)'/>";
            for (var k = 0; k < 30; k++) { var y = 556 + k * 12, w = 80 + r() * 380 * (1 - k / 40); b += "<rect x='" + (800 - w / 2 + (r() - .5) * 140).toFixed(0) + "' y='" + y + "' width='" + w.toFixed(0) + "' height='3.5' rx='2' fill='" + mix(p[2], "#fff", .5) + "' opacity='" + (.85 - k * .025).toFixed(2) + "'/>"; }
            b += "<path d='M260 590 l60 -120 l6 120z M228 596 h120 l-16 22 h-88z' fill='" + p[3] + "' opacity='.85'/>";
            return [d, b + "<path d='M0 900 L0 820 Q400 760 800 830 T1600 800 L1600 900Z' fill='" + mix(p[2], "#fff", .2) + "' opacity='.9'/>" + birds(r, 4, 1000, 220)];
        }],
        city: ["City at dusk", "city skyline urban business night buildings", "band", function (p, r) {
            var d = lg("sky", [[0, p[3]], [.7, mix(p[0], p[3], .4)], [1, mix(p[1], p[2], .4)]]) + GLOW(p[2]), b = "<rect width='1600' height='900' fill='url(#sky)'/>" + stars(r, 60, 400) + sun(1280, 200, 55, mix(p[2], "#fff", .6));
            for (var l = 0; l < 3; l++) for (var x = -30; x < W; x += 60 + r() * 70) {
                var w = 55 + r() * 80, h = 160 + r() * (220 + l * 150), y = H - h, c = mix(p[3], p[0], .5 - l * .22);
                b += "<rect x='" + x.toFixed(0) + "' y='" + y.toFixed(0) + "' width='" + w.toFixed(0) + "' height='" + h.toFixed(0) + "' fill='" + c + "'/>";
                if (l === 2) for (var wy = y + 16; wy < H - 16; wy += 24) for (var wx = x + 8; wx < x + w - 10; wx += 16) if (r() > .5) b += "<rect x='" + wx.toFixed(0) + "' y='" + wy.toFixed(0) + "' width='7' height='11' fill='" + p[2] + "' opacity='" + (.5 + r() * .5).toFixed(2) + "'/>";
            }
            return [d, b + "<rect y='860' width='1600' height='40' fill='" + p[3] + "'/>"];
        }],
        forest: ["Misty forest", "forest trees pine woods nature green", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[2], "#fff", .4)], [1, mix(p[0], p[2], .6)]]), b = "<rect width='1600' height='900' fill='url(#sky)'/>";
            for (var l = 0; l < 4; l++) { var c = mix(mix(p[1], p[3], l / 3), p[2], .45 - l * .14); for (var x = -50; x < W + 50; x += 34 + r() * 40) { var h = 200 + r() * 200 + l * 70, y = H - 40 + l * 12 - h; b += "<path d='M" + x.toFixed(0) + " " + (y + h).toFixed(0) + " L" + (x + h * .2).toFixed(0) + " " + y.toFixed(0) + " L" + (x + h * .4).toFixed(0) + " " + (y + h).toFixed(0) + "Z' fill='" + c + "'/>"; } if (l < 3) b += "<rect y='" + (560 + l * 90) + "' width='1600' height='90' fill='" + p[2] + "' opacity='.3' filter='url(#bl40)'/>"; }
            return [d, b];
        }],
        desert: ["Golden dunes", "desert dunes sand warm sun travel", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[2], "#fff", .5)], [1, mix(p[0], p[2], .5)]]) + GLOW(p[2]), b = "<rect width='1600' height='900' fill='url(#sky)'/>" + sun(420, 300, 90, mix(p[2], "#fff", .6));
            for (var k = 0; k < 5; k++) b += "<path d='" + smooth(r, 420 + k * 95, 50 - k * 4, .0025 + k * .0004) + "' fill='" + mix(mix(p[0], p[1], k / 4), p[3], k * .08) + "'/><path d='" + smooth(r, 424 + k * 95, 50 - k * 4, .0025 + k * .0004) + "' fill='none' stroke='" + mix(p[2], "#fff", .5) + "' stroke-width='2' opacity='.5'/>";
            return [d, b + birds(r, 3, 1000, 200)];
        }],
        aurora: ["Northern lights", "aurora night sky stars snow calm", "band", function (p, r) {
            var d = lg("sky", [[0, "#05081a"], [1, mix(p[3], "#0b1030", .3)]]) + lg("au", [[0, p[0], 0], [.5, p[0], .9], [1, p[1], 0]], 1, 0), b = "<rect width='1600' height='900' fill='url(#sky)'/>" + stars(r, 160, 600);
            for (var k = 0; k < 3; k++) { var y = 180 + k * 90, dd = "M-100 " + y; for (var x = 0; x <= 1700; x += 100) dd += " Q" + (x - 50) + " " + (y + (r() - .5) * 200) + " " + x + " " + (y + (r() - .5) * 120); b += "<path d='" + dd + "' stroke='url(#au)' stroke-width='" + (120 - k * 30) + "' fill='none' opacity='.9' filter='url(#bl40)'/>"; }
            b += "<path d='" + ridge(r, 700, 120, 80, 30) + "' fill='" + mix(p[3], "#000", .3) + "'/><path d='" + smooth(r, 800, 20, .003) + "' fill='#e8eefc'/>";
            return [d, b];
        }],
        nebula: ["Deep space", "space galaxy nebula stars planet science", "side", function (p, r) {
            var d = lg("sky", [[0, "#04050f"], [1, mix(p[3], "#04050f", .4)]]) + rg("pl", [[0, mix(p[2], "#fff", .4)], [.7, p[0]], [1, p[3]]], .35, .35, .7) +
                "<filter id='neb'><feTurbulence type='fractalNoise' baseFrequency='.004' numOctaves='4' seed='" + Math.floor(r() * 99) + "'/><feColorMatrix values='0 0 0 0 " + (hx(p[0])[0] / 255).toFixed(2) + " 0 0 0 0 " + (hx(p[0])[1] / 255).toFixed(2) + " 0 0 0 0 " + (hx(p[0])[2] / 255).toFixed(2) + " 1.6 0 0 0 -.55'/></filter>";
            var b = "<rect width='1600' height='900' fill='url(#sky)'/><rect width='1600' height='900' filter='url(#neb)' opacity='.85'/>" + "<circle cx='" + (300 + r() * 1000) + "' cy='" + (200 + r() * 400) + "' r='260' fill='" + p[1] + "' opacity='.35' filter='url(#bl90)'/>" + stars(r, 260) +
                "<circle cx='1220' cy='620' r='170' fill='url(#pl)'/><ellipse cx='1220' cy='620' rx='290' ry='54' fill='none' stroke='" + mix(p[2], "#fff", .3) + "' stroke-width='10' opacity='.75' transform='rotate(-16 1220 620)'/>";
            return [d, b];
        }],
        bloom: ["Botanical", "flowers leaves botanical nature spring garden floral", "side", function (p, r) {
            var d = lg("bg", [[0, mix(p[2], "#fff", .6)], [1, mix(p[2], "#fff", .3)]]), b = "<rect width='1600' height='900' fill='url(#bg)'/>";
            for (var k = 0; k < 18; k++) { var cx = k < 9 ? 1380 + r() * 260 : r() * 260 - 60, cy = k < 9 ? r() * 900 : 600 + r() * 360; b += leaf(cx, cy, 160 + r() * 160, 60 + r() * 40, r() * 360, mix(p[1], p[3], r() * .5), mix(p[1], "#fff", .5)); }
            for (k = 0; k < 7; k++) { var fx = k < 4 ? 1300 + r() * 260 : r() * 220, fy = k < 4 ? 80 + r() * 740 : 640 + r() * 220; b += flower(fx, fy, 50 + r() * 40, 5 + Math.floor(r() * 3), k % 2 ? p[0] : mix(p[0], p[2], .4), p[2]); }
            return [d, b];
        }],
        lotus: ["Lotus pond", "lotus pond water flowers calm india", "band", function (p, r) {
            var d = lg("w", [[0, mix(p[1], "#fff", .55)], [1, mix(p[1], p[3], .3)]]), b = "<rect width='1600' height='900' fill='url(#w)'/>";
            for (var k = 0; k < 14; k++) b += "<ellipse cx='" + (r() * W).toFixed(0) + "' cy='" + (200 + r() * 700).toFixed(0) + "' rx='" + (60 + r() * 120).toFixed(0) + "' ry='" + (14 + r() * 20).toFixed(0) + "' fill='none' stroke='#fff' stroke-width='2' opacity='.35'/>";
            for (k = 0; k < 10; k++) { var x = r() * W, y = 520 + r() * 360, rr = 50 + r() * 60; b += "<path d='M" + x + " " + y + " m" + (-rr) + " 0 a" + rr + " " + (rr * .45) + " 0 1 0 " + (rr * 2) + " 0 l" + (-rr) + " 0z' fill='" + mix(p[1], p[3], .4 + r() * .3) + "'/>"; }
            for (k = 0; k < 5; k++) { var lx = 150 + k * 330 + r() * 80, ly = 600 + r() * 200, s = "<g transform='translate(" + lx + " " + ly + ")'>"; [-50, -25, 0, 25, 50].forEach(function (a, i) { s += "<path d='M0 0 C30 -40 20 -100 0 -130 C-20 -100 -30 -40 0 0Z' fill='" + (i % 2 ? mix(p[0], "#fff", .35) : p[0]) + "' transform='rotate(" + a + ")'/>"; }); b += s + "<circle cy='-20' r='14' fill='" + p[2] + "'/></g>"; }
            return [d, b];
        }],
        blossom: ["Blossom branch", "cherry blossom spring flowers branch pink", "side", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .7) + "'/><path d='M1650 -20 C1400 120 1300 220 1100 260 C980 285 900 360 820 420 M1300 180 C1250 260 1240 340 1180 420 M1100 260 C1060 200 1000 160 920 150' stroke='" + mix(p[3], "#4a2a20", .5) + "' stroke-width='18' fill='none' stroke-linecap='round'/>";
            for (var k = 0; k < 40; k++) { var t = r(), x = 1650 - t * 820 + (r() - .5) * 120, y = -20 + t * 440 + (r() - .5) * 140; b += flower(x.toFixed(0), y.toFixed(0), 18 + r() * 16, 5, r() > .5 ? p[0] : mix(p[0], "#fff", .5), p[2]); }
            for (k = 0; k < 26; k++) b += "<ellipse cx='" + (r() * 1500).toFixed(0) + "' cy='" + (300 + r() * 600).toFixed(0) + "' rx='9' ry='5' fill='" + mix(p[0], "#fff", .3) + "' transform='rotate(" + (r() * 180).toFixed(0) + ")' opacity='.75'/>";
            return ["", b];
        }],
        watercolor: ["Watercolour wash", "watercolor paint art soft wash creative", "side", function (p, r) {
            var d = "<filter id='wc' x='-20%' y='-20%' width='140%' height='140%'><feTurbulence type='fractalNoise' baseFrequency='.012' numOctaves='3' seed='" + Math.floor(r() * 99) + "'/><feDisplacementMap in='SourceGraphic' scale='90'/><feGaussianBlur stdDeviation='6'/></filter><filter id='paper'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2'/><feColorMatrix values='0 0 0 0 .5 0 0 0 0 .45 0 0 0 0 .4 0 0 0 .08 0'/></filter>";
            var b = "<rect width='1600' height='900' fill='#fdfbf7'/>";
            [[1350, 220, 380, p[0]], [1480, 620, 300, p[1]], [180, 760, 320, p[2]], [1150, 820, 240, mix(p[0], p[1], .5)], [80, 120, 220, mix(p[1], p[2], .5)]].forEach(function (c) { b += "<circle cx='" + c[0] + "' cy='" + c[1] + "' r='" + c[2] + "' fill='" + c[3] + "' opacity='.55' filter='url(#wc)'/>"; });
            return [d, b + "<rect width='1600' height='900' filter='url(#paper)'/>"];
        }],
        marble: ["Marble", "marble stone luxury elegant texture", "full", function (p, r) {
            var d = "<filter id='mb'><feTurbulence type='turbulence' baseFrequency='.0025 .006' numOctaves='5' seed='" + Math.floor(r() * 99) + "'/><feColorMatrix values='0 0 0 0 " + (hx(p[1])[0] / 255).toFixed(2) + " 0 0 0 0 " + (hx(p[1])[1] / 255).toFixed(2) + " 0 0 0 0 " + (hx(p[1])[2] / 255).toFixed(2) + " -2.6 0 0 0 1.3'/></filter>";
            return [d, "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .75) + "'/><rect width='1600' height='900' filter='url(#mb)' opacity='.45'/><path d='M0 700 Q400 640 900 720 T1600 660' stroke='" + p[0] + "' stroke-width='3' fill='none' opacity='.6'/><path d='M0 712 Q400 652 900 732 T1600 672' stroke='" + p[0] + "' stroke-width='1' fill='none' opacity='.6'/>"];
        }],
        glass: ["Glass shapes", "glass modern gradient tech abstract frosted", "full", function (p, r) {
            var d = lg("g1", [[0, p[0]], [1, p[1]]], 1, 1) + lg("gl", [[0, "#fff", .55], [1, "#fff", .12]], 1, 1);
            var b = "<rect width='1600' height='900' fill='" + mix(p[3], p[0], .2) + "'/><circle cx='1200' cy='200' r='360' fill='" + p[0] + "' filter='url(#bl90)'/><circle cx='300' cy='780' r='380' fill='" + p[1] + "' filter='url(#bl90)'/><circle cx='900' cy='600' r='240' fill='" + p[2] + "' opacity='.8' filter='url(#bl90)'/>";
            b += "<rect x='1040' y='120' width='420' height='300' rx='40' fill='url(#gl)' stroke='#fff' stroke-opacity='.5' stroke-width='2' transform='rotate(-8 1250 270)'/><circle cx='1340' cy='620' r='130' fill='url(#gl)' stroke='#fff' stroke-opacity='.5' stroke-width='2'/><rect x='140' y='110' width='240' height='240' rx='60' fill='url(#gl)' stroke='#fff' stroke-opacity='.45' stroke-width='2' transform='rotate(14 260 230)'/>";
            return [d, b];
        }],
        waves: ["Flowing waves", "waves abstract flow lines modern", "band", function (p, r) {
            var d = lg("bg", [[0, mix(p[2], "#fff", .55)], [1, mix(p[2], "#fff", .25)]]), b = "<rect width='1600' height='900' fill='url(#bg)'/>";
            for (var k = 0; k < 7; k++) { d += lg("w" + k, [[0, mix(p[0], p[1], k / 7)], [1, mix(p[1], p[3], k / 9)]], 1, 0); b += "<path d='" + smooth(r, 430 + k * 70, 60 + r() * 40, .0018 + r() * .002) + "' fill='url(#w" + k + ")' opacity='" + (.55 + k * .06).toFixed(2) + "'/>"; }
            return [d, b];
        }],
        lowpoly: ["Crystal facets", "geometric triangles polygon abstract tech crystal", "side", function (p, r) {
            var b = "", cols = 14, rows = 8, pts = [];
            for (var y = 0; y <= rows; y++) { pts.push([]); for (var x = 0; x <= cols; x++) pts[y].push([(x * W / cols + (x && x < cols ? (r() - .5) * 80 : 0)).toFixed(0), (y * H / rows + (y && y < rows ? (r() - .5) * 80 : 0)).toFixed(0)]); }
            for (y = 0; y < rows; y++) for (x = 0; x < cols; x++) { var a = pts[y][x], c = pts[y][x + 1], dd = pts[y + 1][x], e = pts[y + 1][x + 1], t = Math.min(1, (x / cols * .7 + y / rows * .3) + r() * .12);
                b += "<path d='M" + a + "L" + c + "L" + dd + "Z' fill='" + mix(mix(p[2], p[0], t), p[3], t * t * .4) + "'/><path d='M" + c + "L" + e + "L" + dd + "Z' fill='" + mix(mix(p[2], p[1], t), p[3], t * t * .5) + "'/>"; }
            return ["", b];
        }],
        isometric: ["Building blocks", "isometric blocks cubes 3d tech business build", "side", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .7) + "'/>", s = 54;
            function cube(x, y, h, c) { return "<path d='M" + x + " " + (y - h) + " l" + s + " " + (-s * .58) + " l" + s + " " + (s * .58) + " l" + (-s) + " " + (s * .58) + "z' fill='" + mix(c, "#fff", .35) + "'/><path d='M" + x + " " + (y - h) + " l" + s + " " + (s * .58) + " v" + h + " l" + (-s) + " " + (-s * .58) + "z' fill='" + c + "'/><path d='M" + (x + s) + " " + (y - h + s * .58) + " l" + s + " " + (-s * .58) + " v" + h + " l" + (-s) + " " + (s * .58) + "z' fill='" + mix(c, "#000", .25) + "'/>"; }
            for (var i = 0; i < 5; i++) for (var j = 0; j < 5; j++) { var x = 1380 + (i - j) * s, y = 260 + (i + j) * s * .58, h = 30 + Math.floor(r() * 6) * 45; b += cube(x, y + 200, h, [p[0], p[1], p[3]][(i + j) % 3]); }
            for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) { x = 180 + (i - j) * s * .7, y = 640 + (i + j) * s * .4; b += cube(x, y, 20 + Math.floor(r() * 3) * 30, [p[1], p[0]][(i + j) % 2]); }
            return ["", b];
        }],
        network: ["Connected nodes", "network technology data ai connection digital", "full", function (p, r) {
            var d = lg("bg", [[0, mix(p[3], "#050816", .5)], [1, mix(p[3], p[0], .25)]], 1, 1), b = "<rect width='1600' height='900' fill='url(#bg)'/>", n = [];
            for (var i = 0; i < 46; i++) n.push([r() * W, r() * H]);
            n.forEach(function (a, i) { n.slice(i + 1).forEach(function (c) { var dx = a[0] - c[0], dy = a[1] - c[1], dist = Math.sqrt(dx * dx + dy * dy); if (dist < 260) b += "<line x1='" + a[0].toFixed(0) + "' y1='" + a[1].toFixed(0) + "' x2='" + c[0].toFixed(0) + "' y2='" + c[1].toFixed(0) + "' stroke='" + mix(p[0], "#fff", .3) + "' stroke-opacity='" + (.95 - dist / 330).toFixed(2) + "' stroke-width='2'/>"; }); });
            n.forEach(function (a, i) { b += "<circle cx='" + a[0].toFixed(0) + "' cy='" + a[1].toFixed(0) + "' r='" + (i % 5 ? 6 : 12) + "' fill='" + (i % 3 ? mix(p[0], "#fff", .3) : p[1]) + "'/>" + (i % 5 ? "" : "<circle cx='" + a[0].toFixed(0) + "' cy='" + a[1].toFixed(0) + "' r='26' fill='" + p[1] + "' opacity='.25' filter='url(#bl8)'/>"); });
            return [d, b];
        }],
        festive: ["Festival lights", "festival celebration party lights diwali lanterns event", "top", function (p, r) {
            var d = lg("bg", [[0, p[3]], [1, mix(p[3], p[0], .35)]]), b = "<rect width='1600' height='900' fill='url(#bg)'/>";
            for (var k = 0; k < 40; k++) b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + (20 + r() * 70).toFixed(0) + "' fill='" + [p[0], p[1], p[2]][k % 3] + "' opacity='" + (.12 + r() * .25).toFixed(2) + "' filter='url(#bl8)'/>";
            for (k = 0; k < 2; k++) { var y0 = 40 + k * 60, dd = "M-20 " + y0 + " Q400 " + (y0 + 140) + " 800 " + (y0 + 20) + " T1620 " + y0; b += "<path d='" + dd + "' stroke='" + mix(p[2], "#fff", .4) + "' stroke-width='3' fill='none'/>"; for (var x = 30; x < 1600; x += 80) { var t = x / 1600, yy = y0 + Math.sin(t * Math.PI * 2) * 60 * (k ? -1 : 1) + 60; b += "<circle cx='" + x + "' cy='" + yy.toFixed(0) + "' r='8' fill='" + [p[0], p[1], p[2]][x / 80 % 3 | 0] + "'/><circle cx='" + x + "' cy='" + yy.toFixed(0) + "' r='20' fill='" + p[2] + "' opacity='.3' filter='url(#bl8)'/>"; } }
            [[150, 250], [1450, 260], [1300, 700], [260, 720]].forEach(function (l, i) { b += "<line x1='" + l[0] + "' y1='0' x2='" + l[0] + "' y2='" + (l[1] - 50) + "' stroke='" + p[2] + "' stroke-width='2' opacity='.6'/><ellipse cx='" + l[0] + "' cy='" + l[1] + "' rx='38' ry='52' fill='" + (i % 2 ? p[0] : p[1]) + "'/><ellipse cx='" + l[0] + "' cy='" + l[1] + "' rx='70' ry='90' fill='" + p[2] + "' opacity='.25' filter='url(#bl40)'/>"; });
            return [d, b];
        }],
        mandala: ["Mandala", "mandala pattern culture india ornament elegant", "side", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .78) + "'/>", g = "<g transform='translate(1500 450)'>";
            for (var ring = 7; ring >= 1; ring--) { var n = ring * 6 + 6, rad = ring * 62; for (var i = 0; i < n; i++) g += "<ellipse cx='0' cy='" + (-rad) + "' rx='" + (rad * .09 + 6) + "' ry='" + (30 + ring * 4) + "' fill='" + (ring % 2 ? p[0] : p[1]) + "' opacity='" + (.35 + ring * .06).toFixed(2) + "' transform='rotate(" + (i * 360 / n) + ")'/>"; g += "<circle r='" + (rad - 34) + "' fill='none' stroke='" + p[3] + "' stroke-width='2' opacity='.4'/>"; }
            b += g + "<circle r='40' fill='" + p[2] + "'/></g>";
            return ["", b + b.replace("translate(1500 450)", "translate(60 860) scale(.45)").replace(/^<rect[^>]*>/, "")];
        }],
        papercut: ["Paper layers", "paper cut layers craft hills soft depth", "band", function (p, r) {
            var d = "<filter id='ds' x='-10%' y='-10%' width='120%' height='130%'><feDropShadow dx='0' dy='-6' stdDeviation='10' flood-opacity='.25'/></filter>", b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .55) + "'/><circle cx='1180' cy='260' r='110' fill='" + mix(p[2], "#fff", .1) + "'/>";
            for (var k = 0; k < 6; k++) b += "<path d='" + smooth(r, 330 + k * 95, 55, .002 + k * .0006) + "' fill='" + mix(mix(p[0], p[1], k / 5), p[3], k * .09) + "' filter='url(#ds)'/>";
            return [d, b];
        }],
        tropical: ["Tropical leaves", "tropical palm leaves summer beach jungle", "side", function (p, r) {
            var d = lg("bg", [[0, mix(p[2], "#fff", .5)], [1, mix(p[0], p[2], .5)]]), b = "<rect width='1600' height='900' fill='url(#bg)'/>" + "<circle cx='300' cy='260' r='120' fill='" + mix(p[2], "#fff", .6) + "' opacity='.8'/>";
            function palm(x, y, s, a, c) { var g = "<g transform='translate(" + x + " " + y + ") rotate(" + a + ") scale(" + s + ")'><path d='M0 0 Q20 -200 0 -420' stroke='" + c + "' stroke-width='10' fill='none'/>"; for (var i = 0; i < 14; i++) { var t = i / 14, yy = -40 - t * 370, side = i % 2 ? 1 : -1; g += "<path d='M" + (side * 2) + " " + yy.toFixed(0) + " q" + (side * 90) + " " + (-30 + t * 40) + " " + (side * (170 - t * 110)) + " " + (40 - t * 30) + " q" + (-side * 80) + " " + (-10) + " " + (-side * (170 - t * 110)) + " " + (-40 + t * 30) + "z' fill='" + c + "'/>"; } return g + "</g>"; }
            b += palm(1560, 980, 1.3, -38, mix(p[1], p[3], .3)) + palm(1660, 760, 1.1, -62, p[1]) + palm(1420, 1000, 1, -14, mix(p[1], p[3], .55)) + palm(-60, 980, 1, 30, mix(p[1], p[3], .4));
            return [d, b];
        }],
        autumn: ["Autumn leaves", "autumn fall leaves warm season", "side", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .7) + "'/>";
            function maple(x, y, s, a, c) { return "<g transform='translate(" + x + " " + y + ") rotate(" + a + ") scale(" + s + ")'><path d='" + star(0, 0, 60, 26, 5) + "' fill='" + c + "'/><path d='M0 10 L0 70' stroke='" + c + "' stroke-width='5'/></g>"; }
            for (var k = 0; k < 34; k++) { var right = k < 22, x = right ? 1250 + r() * 380 : r() * 300, y = r() * 900; b += maple(x.toFixed(0), y.toFixed(0), (.5 + r() * .9).toFixed(2), (r() * 360).toFixed(0), [p[0], p[1], mix(p[0], p[1], .5), p[3]][k % 4]); }
            return ["", b];
        }],
        snow: ["Snowy peaks", "snow winter mountains cold ice", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[0], "#fff", .3)], [1, "#f4f8ff"]]), b = "<rect width='1600' height='900' fill='url(#sky)'/>";
            for (var k = 0; k < 3; k++) { var y = 420 + k * 120, path = ridge(r, y, 200 - k * 40, 140, 60); d += lg("sn" + k, [[0, "#ffffff"], [.35, mix("#ffffff", p[1], .25)], [1, mix(p[1], p[3], k * .3)]]); b += "<path d='" + path + "' fill='url(#sn" + k + ")'/>"; }
            b += "<path d='" + smooth(r, 800, 18, .003) + "' fill='#fff'/>";
            for (k = 0; k < 90; k++) b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + (1 + r() * 4).toFixed(1) + "' fill='#fff' opacity='.85'/>";
            return [d, b];
        }],
        rays: ["Sunburst", "sun rays light bright energy morning", "full", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .4) + "'/><g transform='translate(800 1000)'>";
            for (var i = 0; i < 36; i++) b += "<path d='M0 0 L-60 -1600 L60 -1600Z' fill='" + (i % 2 ? p[0] : p[2]) + "' opacity='.28' transform='rotate(" + (i * 10) + ")'/>";
            b += "</g><circle cx='800' cy='1000' r='360' fill='" + mix(p[0], "#fff", .3) + "' opacity='.7' filter='url(#bl90)'/>";
            for (i = 0; i < 24; i++) b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * 700).toFixed(0) + "' r='" + (10 + r() * 40).toFixed(0) + "' fill='#fff' opacity='" + (.15 + r() * .25).toFixed(2) + "'/>";
            return ["", b];
        }],
        hills: ["Tea garden hills", "hills green tea garden farm rolling fields", "band", function (p, r) {
            var d = lg("sky", [[0, mix(p[2], "#fff", .65)], [1, mix(p[2], "#fff", .2)]]) + GLOW(p[2]), b = "<rect width='1600' height='900' fill='url(#sky)'/>" + sun(1320, 240, 70, mix(p[2], "#fff", .6));
            for (var k = 0; k < 5; k++) { var c = mix(mix(p[0], p[1], k / 4), p[3], k * .1), path = smooth(r, 420 + k * 90, 60, .0016 + k * .0005); b += "<path d='" + path + "' fill='" + c + "'/>"; for (var j = 1; j < 4; j++) b += "<path d='" + path + "' fill='none' stroke='" + mix(c, "#fff", .25) + "' stroke-width='3' opacity='.55' transform='translate(0 " + (j * 22) + ")'/>"; }
            return [d, b + birds(r, 5, 300, 160)];
        }],
        blobs: ["Soft blend", "gradient soft blur mesh colour modern", "full", function (p, r) {
            var d = "<filter id='grain'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2'/><feColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .07 0'/></filter>", b = "<rect width='1600' height='900' fill='" + p[2] + "'/>";
            [[p[0], .9], [p[1], .8], [p[3], .35], [p[0], .6], [mix(p[1], p[2], .5), .7]].forEach(function (c) { b += "<circle cx='" + (r() * W).toFixed(0) + "' cy='" + (r() * H).toFixed(0) + "' r='" + (240 + r() * 260).toFixed(0) + "' fill='" + c[0] + "' opacity='" + c[1] + "' filter='url(#bl90)'/>"; });
            return [d, b + "<rect width='1600' height='900' filter='url(#grain)'/>"];
        }],
        confetti: ["Confetti", "confetti party fun celebration kids birthday", "full", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[2], "#fff", .82) + "'/>";
            for (var k = 0; k < 260; k++) { var x = r() * W, y = r() * H, c = [p[0], p[1], mix(p[0], p[1], .5), p[3]][k % 4], t = k % 3; if (Math.abs(x - 800) < 560 && Math.abs(y - 435) < 210) continue; b += t === 0 ? "<rect x='" + x.toFixed(0) + "' y='" + y.toFixed(0) + "' width='" + (18 + r() * 22).toFixed(0) + "' height='" + (8 + r() * 8).toFixed(0) + "' fill='" + c + "' transform='rotate(" + (r() * 180).toFixed(0) + " " + x.toFixed(0) + " " + y.toFixed(0) + ")'/>" : t === 1 ? "<circle cx='" + x.toFixed(0) + "' cy='" + y.toFixed(0) + "' r='" + (6 + r() * 9).toFixed(1) + "' fill='" + c + "'/>" : "<path d='M" + x.toFixed(0) + " " + y.toFixed(0) + " q14 -16 28 0 t28 0' stroke='" + c + "' stroke-width='6' fill='none' stroke-linecap='round'/>"; }
            return ["", b];
        }],
        circuit: ["Circuit board", "technology circuit electronics engineering data digital", "side", function (p, r) {
            var b = "<rect width='1600' height='900' fill='" + mix(p[3], "#04120c", .6) + "'/>";
            for (var k = 0; k < 60; k++) { var x = r() * W, y = r() * H, l1 = 40 + r() * 160, l2 = 40 + r() * 120, dir = r() > .5 ? 1 : -1; b += "<path d='M" + x.toFixed(0) + " " + y.toFixed(0) + " h" + (l1 * dir).toFixed(0) + " l30 30 v" + l2.toFixed(0) + "' stroke='" + (k % 3 ? p[0] : p[1]) + "' stroke-width='3' fill='none' opacity='.75'/><circle cx='" + x.toFixed(0) + "' cy='" + y.toFixed(0) + "' r='6' fill='none' stroke='" + p[2] + "' stroke-width='3'/>"; }
            return ["", b];
        }],
        chalk: ["Chalkboard doodles", "chalkboard school education class doodles science maths", "full", function (p, r) {
            var c = mix(p[2], "#fff", .5), b = "<rect width='1600' height='900' fill='" + mix(p[3], "#1c2b25", .6) + "'/><g fill='none' stroke='" + c + "' stroke-width='4' stroke-linecap='round' opacity='.55'>" +
                "<circle cx='150' cy='150' r='60'/><path d='M100 150h100M150 100v100'/><path d='M1380 120 l60 100 h-120z'/><path d='M1300 760 q40 -60 80 0 t80 0 t80 0'/><path d='M120 720 h160 v120 h-160z M120 720 l80 -60 l80 60'/><path d='M1460 420 a40 40 0 1 0 1 0'/><text x='260' y='420' font-size='46' fill='" + c + "' stroke='none' font-family='Comic Sans MS,cursive'>a²+b²=c²</text><text x='1120' y='560' font-size='40' fill='" + c + "' stroke='none' font-family='Comic Sans MS,cursive'>E=mc²</text><path d='" + star(700, 120, 30, 12, 5) + "'/><path d='M900 820 l30 -60 l30 60 M915 790 h30'/></g>";
            return ["", b];
        }]
    };
    var DARK = { aurora: 1, nebula: 1, network: 1, festive: 1, circuit: 1, chalk: 1, city: 1 };
    var LIST = Object.keys(S).map(function (k) { return { id: k, name: S[k][0], tags: S[k][1], mode: S[k][2], dark: !!DARK[k] }; });

    function card(kind, dark) {
        var f = dark ? "#0b1022" : "#ffffff", o = dark ? .5 : .66;
        return "<clipPath id='cardClip'><rect x='180' y='250' width='1240' height='370' rx='46'/></clipPath><g clip-path='url(#cardClip)'><use href='#scene' xlink:href='#scene' filter='url(#bl40)'/></g>" +
            "<rect x='180' y='250' width='1240' height='370' rx='46' fill='" + f + "' fill-opacity='" + o + "' stroke='#ffffff' stroke-opacity='" + (dark ? .3 : .8) + "' stroke-width='2.5'/>";
    }
    // content slides: the whole picture, softly faded where the text goes
    function lgFade(id, c, x2, y2, st) { return "<linearGradient id='" + id + "' x1='0' y1='0' x2='" + x2 + "' y2='" + y2 + "'>" + st.map(function (q) { return "<stop offset='" + q[0] + "' stop-color='" + c + "' stop-opacity='" + q[1] + "'/>"; }).join("") + "</linearGradient>"; }
    function fade(kind, dark) {
        var f = dark ? "#0d1124" : "#ffffff";
        if (kind === "side") return "<defs>" + lgFade("fd", f, 1, 0, [[0, .93], [.64, .93], [.84, 0]]) + "</defs><rect width='1600' height='900' fill='url(#fd)'/>";
        if (kind === "band") return "<defs>" + lgFade("fd", f, 0, 1, [[0, .93], [.66, .93], [.84, 0]]) + "</defs><rect width='1600' height='900' fill='url(#fd)'/>";
        return "<rect width='1600' height='900' fill='" + f + "' fill-opacity='" + (dark ? .42 : .64) + "'/>";
    }
    function svg(id, pal, opts) {
        opts = opts || {}; var sc = S[id] || S.waves, r = rng((opts.seed || 1) * 7919 + id.length * 131), out = sc[3](pal, r), mode = opts.mode || "full", body = out[1], defs = DEFS_BLUR + out[0];
        var plain = opts.plain || (opts.card === "dark" ? "#12152a" : "#ffffff");
        var content;
        if (mode === "title") content = "<g id='scene'>" + body + "</g>" + card(0, !!opts.dark);
        else if (mode === "content") content = "<g id='scene'>" + body + "</g>" + (id === "chalk" ? "" : fade(sc[2], !!opts.dark));
        else if (mode === "full") content = "<g id='scene'>" + body + "</g>" + (opts.card ? card(opts.card, opts.card === "dark") : "");
        else if (mode === "band") content = "<rect width='1600' height='900' fill='" + plain + "'/><clipPath id='cl'><rect y='700' width='1600' height='200'/></clipPath><g clip-path='url(#cl)'><g transform='translate(0 300) scale(1 .667)'><g id='scene'>" + body + "</g></g></g><rect y='696' width='1600' height='4' fill='" + pal[0] + "'/>";
        else if (mode === "side") content = "<rect width='1600' height='900' fill='" + plain + "'/><clipPath id='cl'><rect x='1270' width='330' height='900'/></clipPath><g clip-path='url(#cl)'><g id='scene'>" + body + "</g></g><rect x='1266' width='4' height='900' fill='" + pal[0] + "'/>";
        else content = "<rect width='1600' height='900' fill='" + plain + "'/><clipPath id='cl'><rect width='1600' height='150'/></clipPath><g clip-path='url(#cl)'><g id='scene'>" + body + "</g></g><rect y='150' width='1600' height='4' fill='" + pal[0] + "'/>";
        return "<svg xmlns='http://www.w3.org/2000/svg' xmlns:xlink='http://www.w3.org/1999/xlink' viewBox='0 0 1600 900' width='" + (opts.w || 1600) + "' height='" + (opts.h || 900) + "' preserveAspectRatio='xMidYMid slice'><defs>" + defs + "</defs>" + content + "</svg>";
    }
    function url(s) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s).replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29"); }
    /** A PNG or JPEG of a scene (for PowerPoint, Word and Excel files, which want pictures, not SVG). */
    function raster(s, w, h, type) {
        return new Promise(function (ok, bad) {
            var im = new Image(); im.onload = function () { var c = document.createElement("canvas"); c.width = w || 1600; c.height = h || 900; c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL(type || "image/jpeg", .9)); }; im.onerror = bad; im.src = url(s);
        });
    }
    // palettes: [main, second, light, dark], named; used to make many looks from each scene
    var PALETTES = [
        ["Saffron", ["#F08A24", "#C2410C", "#FFE3B8", "#4A1D0A"]], ["Lagoon", ["#0EA5B7", "#0F766E", "#CCF5F2", "#05343A"]], ["Royal", ["#6D4AFF", "#3B2BA8", "#E3DCFF", "#1A1240"]],
        ["Rose", ["#E8517A", "#9D1F4B", "#FFE0E8", "#3E0A1C"]], ["Forest", ["#3F9C4A", "#1E5E31", "#DDF3D6", "#0B2614"]], ["Ocean", ["#2F7FD8", "#1C4E99", "#D8EAFF", "#0A1C3A"]],
        ["Amber", ["#E7A93B", "#9C5B12", "#FFF0CF", "#3A2104"]], ["Plum", ["#A64FB5", "#5C1F6F", "#F2DDF6", "#26092F"]], ["Teal night", ["#2BC4B4", "#7C5CFF", "#BFF5EC", "#07141F"]],
        ["Coral", ["#FF7058", "#D2384F", "#FFE4DC", "#3D0E10"]], ["Slate", ["#64748B", "#334155", "#E2E8F0", "#0F172A"]], ["Mint", ["#34C79A", "#0E7C66", "#D9FBEF", "#06322A"]]
    ];
    window.VKArt = { scenes: LIST, svg: svg, url: url, raster: raster, palettes: PALETTES, mix: mix, rng: rng };
})();

/* Vaikunth Desk · our own shape library, shape styles, WordArt looks, picture frames, filters, crops and icon groups,
   shared by Workbook and Pages. Paths are drawn for any width × height. ES5 only. */
(function () {
    "use strict";
    // ------------------------------------------------------------ the shape library: name, group, path for a w×h box
    function poly(pts) { return "M" + pts.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + " Z"; }
    function star(n, w, h, inner) { var pts = [], i, a, r; for (i = 0; i < n * 2; i++) { a = -Math.PI / 2 + i * Math.PI / n; r = i % 2 ? inner : 1; pts.push([w / 2 + Math.cos(a) * r * w / 2, h / 2 + Math.sin(a) * r * h / 2]); } return poly(pts); }
    function ngon(n, w, h, rot) { var pts = [], i, a; for (i = 0; i < n; i++) { a = (rot || -Math.PI / 2) + i * 2 * Math.PI / n; pts.push([w / 2 + Math.cos(a) * w / 2, h / 2 + Math.sin(a) * h / 2]); } return poly(pts); }
    var SH = {
        rect: ["Rectangle", "basic", function (w, h) { return poly([[0, 0], [w, 0], [w, h], [0, h]]); }],
        round: ["Rounded rectangle", "basic", function (w, h) { var r = Math.min(w, h) * .18; return "M" + r + " 0 H" + (w - r) + " Q" + w + " 0 " + w + " " + r + " V" + (h - r) + " Q" + w + " " + h + " " + (w - r) + " " + h + " H" + r + " Q0 " + h + " 0 " + (h - r) + " V" + r + " Q0 0 " + r + " 0 Z"; }],
        ellipse: ["Oval", "basic", function (w, h) { return "M0 " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 " + w + " " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 0 " + h / 2 + " Z"; }],
        triangle: ["Triangle", "basic", function (w, h) { return poly([[w / 2, 0], [w, h], [0, h]]); }],
        rtri: ["Right triangle", "basic", function (w, h) { return poly([[0, 0], [w, h], [0, h]]); }],
        diamond: ["Diamond", "basic", function (w, h) { return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]); }],
        parallel: ["Slanted box", "basic", function (w, h) { var d = w * .22; return poly([[d, 0], [w, 0], [w - d, h], [0, h]]); }],
        trapezoid: ["Trapezoid", "basic", function (w, h) { var d = w * .2; return poly([[d, 0], [w - d, 0], [w, h], [0, h]]); }],
        pentagon: ["Pentagon", "basic", function (w, h) { return ngon(5, w, h); }],
        hexagon: ["Hexagon", "basic", function (w, h) { return ngon(6, w, h, 0); }],
        octagon: ["Octagon", "basic", function (w, h) { return ngon(8, w, h, Math.PI / 8); }],
        plus: ["Plus", "basic", function (w, h) { var a = w * .34, b = h * .34; return poly([[a, 0], [w - a, 0], [w - a, b], [w, b], [w, h - b], [w - a, h - b], [w - a, h], [a, h], [a, h - b], [0, h - b], [0, b], [a, b]]); }],
        heart: ["Heart", "basic", function (w, h) { return "M" + w / 2 + " " + h * .3 + " C" + w * .5 + " " + h * .05 + " " + 0 + " " + h * .02 + " " + 0 + " " + h * .32 + " C0 " + h * .6 + " " + w * .35 + " " + h * .78 + " " + w / 2 + " " + h + " C" + w * .65 + " " + h * .78 + " " + w + " " + h * .6 + " " + w + " " + h * .32 + " C" + w + " " + h * .02 + " " + w * .5 + " " + h * .05 + " " + w / 2 + " " + h * .3 + " Z"; }],
        moon: ["Moon", "basic", function (w, h) { return "M" + w * .7 + " 0 A" + w * .5 + " " + h / 2 + " 0 1 0 " + w * .7 + " " + h + " A" + w * .38 + " " + h * .42 + " 0 1 1 " + w * .7 + " 0 Z"; }],
        can: ["Cylinder", "basic", function (w, h) { var e = h * .12; return "M0 " + e + " A" + w / 2 + " " + e + " 0 0 1 " + w + " " + e + " V" + (h - e) + " A" + w / 2 + " " + e + " 0 0 1 0 " + (h - e) + " Z M0 " + e + " A" + w / 2 + " " + e + " 0 0 0 " + w + " " + e; }],
        frame: ["Frame", "basic", function (w, h) { var t = Math.min(w, h) * .12; return poly([[0, 0], [w, 0], [w, h], [0, h]]) + " M" + t + " " + t + " V" + (h - t) + " H" + (w - t) + " V" + t + " Z"; }],
        arrowR: ["Right arrow", "arrows", function (w, h) { var a = w * .62; return poly([[0, h * .28], [a, h * .28], [a, 0], [w, h / 2], [a, h], [a, h * .72], [0, h * .72]]); }],
        arrowL: ["Left arrow", "arrows", function (w, h) { var a = w * .38; return poly([[w, h * .28], [a, h * .28], [a, 0], [0, h / 2], [a, h], [a, h * .72], [w, h * .72]]); }],
        arrowU: ["Up arrow", "arrows", function (w, h) { var a = h * .38; return poly([[w * .28, h], [w * .28, a], [0, a], [w / 2, 0], [w, a], [w * .72, a], [w * .72, h]]); }],
        arrowD: ["Down arrow", "arrows", function (w, h) { var a = h * .62; return poly([[w * .28, 0], [w * .28, a], [0, a], [w / 2, h], [w, a], [w * .72, a], [w * .72, 0]]); }],
        arrowLR: ["Two-way arrow", "arrows", function (w, h) { var a = w * .24; return poly([[0, h / 2], [a, 0], [a, h * .28], [w - a, h * .28], [w - a, 0], [w, h / 2], [w - a, h], [w - a, h * .72], [a, h * .72], [a, h]]); }],
        chevron: ["Chevron", "arrows", function (w, h) { var d = w * .3; return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]]); }],
        pentArrow: ["Step arrow", "arrows", function (w, h) { var d = w * .22; return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h]]); }],
        uturn: ["U-turn arrow", "arrows", function (w, h) { return "M" + w * .1 + " " + h + " V" + h * .4 + " A" + w * .3 + " " + h * .3 + " 0 0 1 " + w * .7 + " " + h * .4 + " V" + h * .55 + " H" + w * .9 + " L" + w * .6 + " " + h * .85 + " L" + w * .3 + " " + h * .55 + " H" + w * .5 + " V" + h * .4 + " A" + w * .1 + " " + h * .1 + " 0 0 0 " + w * .3 + " " + h * .4 + " V" + h + " Z"; }],
        star4: ["4-point star", "stars", function (w, h) { return star(4, w, h, .38); }],
        star5: ["5-point star", "stars", function (w, h) { return star(5, w, h, .42); }],
        star6: ["6-point star", "stars", function (w, h) { return star(6, w, h, .55); }],
        star8: ["8-point star", "stars", function (w, h) { return star(8, w, h, .7); }],
        burst: ["Burst", "stars", function (w, h) { return star(12, w, h, .72); }],
        seal: ["Seal", "stars", function (w, h) { return star(24, w, h, .86); }],
        ribbon: ["Ribbon banner", "stars", function (w, h) { var d = w * .1; return poly([[0, h * .2], [d * 2, h * .2], [d * 2, 0], [w - d * 2, 0], [w - d * 2, h * .2], [w, h * .2], [w - d, h * .55], [w, h * .9], [w - d * 2, h * .9], [w - d * 2, h * .7], [d * 2, h * .7], [d * 2, h * .9], [0, h * .9], [d, h * .55]]); }],
        speech: ["Speech bubble", "callouts", function (w, h) { var r = Math.min(w, h) * .14, b = h * .76; return "M" + r + " 0 H" + (w - r) + " Q" + w + " 0 " + w + " " + r + " V" + (b - r) + " Q" + w + " " + b + " " + (w - r) + " " + b + " H" + w * .42 + " L" + w * .2 + " " + h + " L" + w * .26 + " " + b + " H" + r + " Q0 " + b + " 0 " + (b - r) + " V" + r + " Q0 0 " + r + " 0 Z"; }],
        thought: ["Thought bubble", "callouts", function (w, h) { var b = h * .78; return "M" + w / 2 + " 0 A" + w / 2 + " " + b / 2 + " 0 1 1 " + w / 2 + " " + b + " A" + w / 2 + " " + b / 2 + " 0 1 1 " + w / 2 + " 0 Z M" + w * .2 + " " + h * .86 + " a" + w * .05 + " " + h * .05 + " 0 1 0 0.1 0 Z M" + w * .1 + " " + h * .97 + " a" + w * .03 + " " + h * .03 + " 0 1 0 0.1 0 Z"; }],
        callR: ["Box callout", "callouts", function (w, h) { var b = w * .78; return poly([[0, 0], [b, 0], [b, h * .35], [w, h * .5], [b, h * .55], [b, h], [0, h]]); }],
        note: ["Folded note", "callouts", function (w, h) { var f = Math.min(w, h) * .22; return poly([[0, 0], [w, 0], [w, h - f], [w - f, h], [0, h]]) + " M" + (w - f) + " " + h + " V" + (h - f) + " H" + w; }],
        process: ["Process", "flow", function (w, h) { return poly([[0, 0], [w, 0], [w, h], [0, h]]); }],
        decision: ["Decision", "flow", function (w, h) { return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]); }],
        terminal: ["Start or end", "flow", function (w, h) { var r = h / 2; return "M" + r + " 0 H" + (w - r) + " A" + r + " " + r + " 0 0 1 " + (w - r) + " " + h + " H" + r + " A" + r + " " + r + " 0 0 1 " + r + " 0 Z"; }],
        data: ["Data", "flow", function (w, h) { var d = w * .18; return poly([[d, 0], [w, 0], [w - d, h], [0, h]]); }],
        doc: ["Document", "flow", function (w, h) { return "M0 0 H" + w + " V" + h * .82 + " C" + w * .75 + " " + h * .65 + " " + w * .5 + " " + h * 1.1 + " 0 " + h * .86 + " Z"; }],
        store: ["Stored data", "flow", function (w, h) { var d = w * .14; return "M" + d + " 0 H" + w + " Q" + (w - d * 1.4) + " " + h / 2 + " " + w + " " + h + " H" + d + " Q" + (-d * .4) + " " + h / 2 + " " + d + " 0 Z"; }],
        line: ["Line", "lines", function (w, h) { return "M0 " + h / 2 + " H" + w; }],
        arrowLine: ["Arrow line", "lines", function (w, h) { return "M0 " + h / 2 + " H" + (w - 12) + " M" + (w - 14) + " " + (h / 2 - 8) + " L" + w + " " + h / 2 + " L" + (w - 14) + " " + (h / 2 + 8); }],
        dblArrow: ["Two-way line", "lines", function (w, h) { return "M0 " + h / 2 + " H" + w + " M14 " + (h / 2 - 8) + " L0 " + h / 2 + " L14 " + (h / 2 + 8) + " M" + (w - 14) + " " + (h / 2 - 8) + " L" + w + " " + h / 2 + " L" + (w - 14) + " " + (h / 2 + 8); }],
        elbow: ["Elbow connector", "lines", function (w, h) { return "M0 0 H" + w / 2 + " V" + h + " H" + w; }],
        curve: ["Curve", "lines", function (w, h) { return "M0 " + h + " C" + w * .35 + " " + (-h * .4) + " " + w * .65 + " " + h * 1.4 + " " + w + " 0"; }],
        brace: ["Brace", "lines", function (w, h) { return "M" + w + " 0 Q" + w / 2 + " 0 " + w / 2 + " " + h * .12 + " V" + h * .4 + " Q" + w / 2 + " " + h / 2 + " 0 " + h / 2 + " Q" + w / 2 + " " + h / 2 + " " + w / 2 + " " + h * .6 + " V" + h * .88 + " Q" + w / 2 + " " + h + " " + w + " " + h; }]
    };
    var GROUPS = [["basic", "Basic shapes"], ["arrows", "Block arrows"], ["stars", "Stars and banners"], ["callouts", "Callouts"], ["equation", "Equation shapes"], ["flow", "Flowchart"], ["lines", "Lines"]];

    // v43: more shapes, our own drawings (basic, arrows, equation, flowchart, stars, callouts)
    var MORE = {
        heptagon: ["Heptagon", "basic", function (w, h) { return ngon(7, w, h); }],
        decagon: ["Decagon", "basic", function (w, h) { return ngon(10, w, h); }],
        dodecagon: ["Dodecagon", "basic", function (w, h) { return ngon(12, w, h); }],
        donut: ["Ring", "basic", function (w, h) { var r = Math.min(w, h) * .25; return "M0 " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 " + w + " " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 0 " + h / 2 + " Z M" + r + " " + h / 2 + " A" + (w / 2 - r) + " " + (h / 2 - r) + " 0 1 1 " + (w - r) + " " + h / 2 + " A" + (w / 2 - r) + " " + (h / 2 - r) + " 0 1 1 " + r + " " + h / 2 + " Z"; }],
        noSym: ["No sign", "basic", function (w, h) { var t = Math.min(w, h) * .14, rx = w / 2, ry = h / 2; return "M0 " + ry + " A" + rx + " " + ry + " 0 1 0 " + w + " " + ry + " A" + rx + " " + ry + " 0 1 0 0 " + ry + " Z M" + w * .26 + " " + h * .19 + " L" + w * .81 + " " + h * .74 + " A" + (rx - t) + " " + (ry - t) + " 0 0 0 " + w * .26 + " " + h * .19 + " Z M" + w * .19 + " " + h * .26 + " A" + (rx - t) + " " + (ry - t) + " 0 0 0 " + w * .74 + " " + h * .81 + " Z"; }],
        teardrop: ["Teardrop", "basic", function (w, h) { return "M" + w / 2 + " " + h + " A" + w / 2 + " " + h / 2 + " 0 1 1 " + w + " " + h / 2 + " V0 H" + w / 2 + " A" + w / 2 + " " + h / 2 + " 0 0 0 " + w / 2 + " " + h + " Z"; }],
        pie: ["Pie", "basic", function (w, h) { return "M" + w / 2 + " " + h / 2 + " L" + w + " " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 1 " + w / 2 + " 0 Z"; }],
        chord: ["Chord", "basic", function (w, h) { return "M" + w * .85 + " " + h * .15 + " A" + w / 2 + " " + h / 2 + " 0 1 1 " + w * .15 + " " + h * .85 + " Z"; }],
        cube: ["Cube", "basic", function (w, h) { var d = Math.min(w, h) * .25; return poly([[0, d], [d, 0], [w, 0], [w, h - d], [w - d, h], [0, h]]) + " M0 " + d + " H" + (w - d) + " L" + w + " 0 M" + (w - d) + " " + d + " V" + h; }],
        bevel: ["Bevel", "basic", function (w, h) { var d = Math.min(w, h) * .15; return poly([[0, 0], [w, 0], [w, h], [0, h]]) + " M" + d + " " + d + " H" + (w - d) + " V" + (h - d) + " H" + d + " Z M0 0 L" + d + " " + d + " M" + w + " 0 L" + (w - d) + " " + d + " M" + w + " " + h + " L" + (w - d) + " " + (h - d) + " M0 " + h + " L" + d + " " + (h - d); }],
        plaque: ["Plaque", "basic", function (w, h) { var r = Math.min(w, h) * .18; return "M" + r + " 0 H" + (w - r) + " A" + r + " " + r + " 0 0 0 " + w + " " + r + " V" + (h - r) + " A" + r + " " + r + " 0 0 0 " + (w - r) + " " + h + " H" + r + " A" + r + " " + r + " 0 0 0 0 " + (h - r) + " V" + r + " A" + r + " " + r + " 0 0 0 " + r + " 0 Z"; }],
        smiley: ["Smiling face", "basic", function (w, h) { return "M0 " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 " + w + " " + h / 2 + " A" + w / 2 + " " + h / 2 + " 0 1 0 0 " + h / 2 + " Z M" + w * .3 + " " + h * .38 + " a" + w * .05 + " " + h * .06 + " 0 1 0 .1 0 Z M" + w * .66 + " " + h * .38 + " a" + w * .05 + " " + h * .06 + " 0 1 0 .1 0 Z M" + w * .28 + " " + h * .62 + " Q" + w / 2 + " " + h * .84 + " " + w * .72 + " " + h * .62 + " Q" + w / 2 + " " + h * .76 + " " + w * .28 + " " + h * .62 + " Z"; }],
        sun: ["Sun", "basic", function (w, h) { return star(16, w, h, .72) + " M" + w * .3 + " " + h / 2 + " A" + w * .2 + " " + h * .2 + " 0 1 0 " + w * .7 + " " + h / 2 + " A" + w * .2 + " " + h * .2 + " 0 1 0 " + w * .3 + " " + h / 2 + " Z"; }],
        cloud: ["Cloud", "basic", function (w, h) { return "M" + w * .22 + " " + h * .9 + " C" + w * .02 + " " + h * .9 + " " + 0 + " " + h * .55 + " " + w * .18 + " " + h * .5 + " C" + w * .14 + " " + h * .2 + " " + w * .45 + " " + h * .08 + " " + w * .55 + " " + h * .28 + " C" + w * .66 + " " + h * .05 + " " + w * .95 + " " + h * .18 + " " + w * .86 + " " + h * .45 + " C" + w * 1.02 + " " + h * .52 + " " + w + " " + h * .9 + " " + w * .8 + " " + h * .9 + " Z"; }],
        bolt: ["Lightning", "basic", function (w, h) { return poly([[w * .38, 0], [w * .72, h * .3], [w * .58, h * .36], [w, h * .7], [w * .5, h * .5], [w * .64, h * .44], [0, h * .12]]); }],
        foldedCorner: ["Folded corner", "basic", function (w, h) { var f = Math.min(w, h) * .2; return poly([[0, 0], [w, 0], [w, h - f], [w - f, h], [0, h]]) + " M" + (w - f) + " " + h + " L" + (w - f * .8) + " " + (h - f * .8) + " L" + w + " " + (h - f); }],
        notchR: ["Notched arrow", "arrows", function (w, h) { var a = w * .62, n = w * .12; return poly([[0, h * .28], [a, h * .28], [a, 0], [w, h / 2], [a, h], [a, h * .72], [0, h * .72], [n, h / 2]]); }],
        stripeR: ["Striped arrow", "arrows", function (w, h) { var a = w * .62; return poly([[w * .18, h * .28], [a, h * .28], [a, 0], [w, h / 2], [a, h], [a, h * .72], [w * .18, h * .72]]) + " M0 " + h * .28 + " h" + w * .05 + " v" + h * .44 + " h-" + w * .05 + " Z M" + w * .08 + " " + h * .28 + " h" + w * .06 + " v" + h * .44 + " h-" + w * .06 + " Z"; }],
        arrowUD: ["Up and down arrow", "arrows", function (w, h) { var a = h * .24; return poly([[w / 2, 0], [w, a], [w * .72, a], [w * .72, h - a], [w, h - a], [w / 2, h], [0, h - a], [w * .28, h - a], [w * .28, a], [0, a]]); }],
        quad: ["Four-way arrow", "arrows", function (w, h) { var a = .2, b = .38, c = .62, d = .8, t = .12; return poly([[w / 2, 0], [w * .64, h * a], [w * .56, h * a], [w * .56, h * b + 0], [w * d, h * b + 0], [w * d, h * (b - t + .02)], [w, h / 2], [w * d, h * (c + t - .02)], [w * d, h * c], [w * .56, h * c], [w * .56, h * d], [w * .64, h * d], [w / 2, h], [w * .36, h * d], [w * .44, h * d], [w * .44, h * c], [w * a, h * c], [w * a, h * (c + t - .02)], [0, h / 2], [w * a, h * (b - t + .02)], [w * a, h * b], [w * .44, h * b], [w * .44, h * a], [w * .36, h * a]]); }],
        curvedR: ["Curved arrow", "arrows", function (w, h) { return "M0 " + h + " C0 " + h * .35 + " " + w * .3 + " " + h * .2 + " " + w * .7 + " " + h * .2 + " V0 L" + w + " " + h * .32 + " L" + w * .7 + " " + h * .64 + " V" + h * .44 + " C" + w * .4 + " " + h * .44 + " " + w * .2 + " " + h * .6 + " " + w * .22 + " " + h + " Z"; }],
        circArrow: ["Circular arrow", "arrows", function (w, h) { return "M" + w * .1 + " " + h * .6 + " A" + w * .4 + " " + h * .4 + " 0 1 1 " + w * .78 + " " + h * .86 + " L" + w * .86 + " " + h * .96 + " L" + w * .6 + " " + h + " L" + w * .64 + " " + h * .72 + " L" + w * .7 + " " + h * .78 + " A" + w * .28 + " " + h * .28 + " 0 1 0 " + w * .24 + " " + h * .6 + " Z"; }],
        calloutArrow: ["Arrow callout", "arrows", function (w, h) { var b = w * .62; return poly([[0, 0], [b, 0], [b, h * .3], [w * .78, h * .3], [w * .78, h * .15], [w, h / 2], [w * .78, h * .85], [w * .78, h * .7], [b, h * .7], [b, h], [0, h]]); }],
        eqPlus: ["Plus sign", "equation", function (w, h) { var a = w * .38, b = h * .38; return poly([[a, h * .08], [w - a, h * .08], [w - a, b], [w * .92, b], [w * .92, h - b], [w - a, h - b], [w - a, h * .92], [a, h * .92], [a, h - b], [w * .08, h - b], [w * .08, b], [a, b]]); }],
        eqMinus: ["Minus sign", "equation", function (w, h) { return poly([[w * .08, h * .38], [w * .92, h * .38], [w * .92, h * .62], [w * .08, h * .62]]); }],
        eqTimes: ["Times sign", "equation", function (w, h) { var c = function (x, y) { return [w * x, h * y]; }; return poly([c(.2, .08), c(.5, .38), c(.8, .08), c(.92, .2), c(.62, .5), c(.92, .8), c(.8, .92), c(.5, .62), c(.2, .92), c(.08, .8), c(.38, .5), c(.08, .2)]); }],
        eqDivide: ["Divide sign", "equation", function (w, h) { var r = Math.min(w, h) * .1; return poly([[w * .08, h * .42], [w * .92, h * .42], [w * .92, h * .58], [w * .08, h * .58]]) + " M" + (w / 2 - r) + " " + h * .2 + " a" + r + " " + r + " 0 1 0 " + 2 * r + " 0 a" + r + " " + r + " 0 1 0 -" + 2 * r + " 0 Z M" + (w / 2 - r) + " " + h * .8 + " a" + r + " " + r + " 0 1 0 " + 2 * r + " 0 a" + r + " " + r + " 0 1 0 -" + 2 * r + " 0 Z"; }],
        eqEqual: ["Equals sign", "equation", function (w, h) { return poly([[w * .08, h * .22], [w * .92, h * .22], [w * .92, h * .42], [w * .08, h * .42]]) + " " + poly([[w * .08, h * .58], [w * .92, h * .58], [w * .92, h * .78], [w * .08, h * .78]]); }],
        eqNotEqual: ["Not-equal sign", "equation", function (w, h) { return poly([[w * .08, h * .22], [w * .92, h * .22], [w * .92, h * .42], [w * .08, h * .42]]) + " " + poly([[w * .08, h * .58], [w * .92, h * .58], [w * .92, h * .78], [w * .08, h * .78]]) + " " + poly([[w * .6, 0], [w * .72, h * .06], [w * .4, h], [w * .28, h * .94]]); }],
        fPredef: ["Predefined step", "flow", function (w, h) { var d = w * .1; return poly([[0, 0], [w, 0], [w, h], [0, h]]) + " M" + d + " 0 V" + h + " M" + (w - d) + " 0 V" + h; }],
        fManual: ["Manual input", "flow", function (w, h) { return poly([[0, h * .3], [w, 0], [w, h], [0, h]]); }],
        fManualOp: ["Manual step", "flow", function (w, h) { var d = w * .18; return poly([[0, 0], [w, 0], [w - d, h], [d, h]]); }],
        fPrep: ["Preparation", "flow", function (w, h) { var d = w * .18; return poly([[d, 0], [w - d, 0], [w, h / 2], [w - d, h], [d, h], [0, h / 2]]); }],
        fConnector: ["Connector", "flow", function (w, h) { var r = Math.min(w, h) / 2; return "M" + (w / 2 - r) + " " + h / 2 + " a" + r + " " + r + " 0 1 0 " + 2 * r + " 0 a" + r + " " + r + " 0 1 0 -" + 2 * r + " 0 Z"; }],
        fOffpage: ["Off-page link", "flow", function (w, h) { return poly([[0, 0], [w, 0], [w, h * .7], [w / 2, h], [0, h * .7]]); }],
        fCard: ["Card", "flow", function (w, h) { var d = w * .2; return poly([[d, 0], [w, 0], [w, h], [0, h], [0, h * .3]]); }],
        fMultiDoc: ["Several documents", "flow", function (w, h) { var d = w * .08; return "M" + 2 * d + " 0 H" + w + " V" + h * .7 + " H" + (w - d) + " M" + d + " " + d + " H" + (w - d) + " V" + h * .78 + " M0 " + 2 * d + " H" + (w - 2 * d) + " V" + h * .82 + " C" + w * .6 + " " + h * .7 + " " + w * .35 + " " + h * 1.08 + " 0 " + h * .88 + " Z"; }],
        fDelay: ["Delay", "flow", function (w, h) { return "M0 0 H" + w * .6 + " A" + w * .4 + " " + h / 2 + " 0 0 1 " + w * .6 + " " + h + " H0 Z"; }],
        fDisplay: ["Display", "flow", function (w, h) { return "M0 " + h / 2 + " L" + w * .18 + " 0 H" + w * .8 + " A" + w * .2 + " " + h / 2 + " 0 0 1 " + w * .8 + " " + h + " H" + w * .18 + " Z"; }],
        fMerge: ["Merge", "flow", function (w, h) { return poly([[0, 0], [w, 0], [w / 2, h]]); }],
        fSort: ["Sort", "flow", function (w, h) { return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) + " M0 " + h / 2 + " H" + w; }],
        star7: ["7-point star", "stars", function (w, h) { return star(7, w, h, .5); }],
        star10: ["10-point star", "stars", function (w, h) { return star(10, w, h, .6); }],
        star16: ["16-point star", "stars", function (w, h) { return star(16, w, h, .78); }],
        wave: ["Wave banner", "stars", function (w, h) { return "M0 " + h * .2 + " C" + w * .25 + " " + (-h * .1) + " " + w * .5 + " " + h * .5 + " " + w + " " + h * .15 + " V" + h * .8 + " C" + w * .5 + " " + h * 1.15 + " " + w * .25 + " " + h * .55 + " 0 " + h * .85 + " Z"; }],
        scroll: ["Scroll", "stars", function (w, h) { var r = h * .12; return "M" + r * 2 + " " + r + " H" + w + " V" + (h - r) + " H" + r * 2 + " Z M" + r * 2 + " " + r + " a" + r + " " + r + " 0 1 0 0 " + 2 * r + " M0 " + (h - 2 * r) + " a" + r + " " + r + " 0 1 0 " + 2 * r + " 0 V" + r * 2; }],
        ovalCallout: ["Oval callout", "callouts", function (w, h) { var b = h * .78; return "M" + w * .3 + " " + b * .95 + " A" + w / 2 + " " + b / 2 + " 0 1 1 " + w * .45 + " " + b + " L" + w * .18 + " " + h + " Z"; }],
        roundCallout: ["Rounded callout", "callouts", function (w, h) { var r = Math.min(w, h) * .2, b = h * .76; return "M" + r + " 0 H" + (w - r) + " A" + r + " " + r + " 0 0 1 " + w + " " + r + " V" + (b - r) + " A" + r + " " + r + " 0 0 1 " + (w - r) + " " + b + " H" + w * .62 + " L" + w * .8 + " " + h + " L" + w * .44 + " " + b + " H" + r + " A" + r + " " + r + " 0 0 1 0 " + (b - r) + " V" + r + " A" + r + " " + r + " 0 0 1 " + r + " 0 Z"; }],
        lineCallout: ["Line callout", "callouts", function (w, h) { return poly([[w * .3, 0], [w, 0], [w, h * .6], [w * .3, h * .6]]) + " M" + w * .3 + " " + h * .3 + " L0 " + h; }],
        cornerCallout: ["Corner callout", "callouts", function (w, h) { return poly([[0, 0], [w, 0], [w, h * .7], [w * .3, h * .7], [0, h], [w * .1, h * .7], [0, h * .7]]); }]
    };
    for (var mk in MORE) if (!SH[mk]) SH[mk] = MORE[mk];
    function isLine(k) { return SH[k] && SH[k][1] === "lines"; }
    // ------------------------------------------------------------ shape styles (own presets), WordArt looks, picture frames
    var STYLES = [
        { n: "Green fill", fill: "#127A4F", line: "#0B5A39", color: "#fff" }, { n: "Ocean fill", fill: "#2F7FD8", line: "#1C4E99", color: "#fff" },
        { n: "Saffron fill", fill: "#F08A24", line: "#C2410C", color: "#fff" }, { n: "Rose fill", fill: "#E8517A", line: "#9D1F4B", color: "#fff" },
        { n: "Royal fill", fill: "#6D4AFF", line: "#3B2BA8", color: "#fff" }, { n: "Slate fill", fill: "#334155", line: "#0F172A", color: "#fff" },
        { n: "Soft green", fill: "#DDF3E6", line: "#127A4F", color: "#0B3D27" }, { n: "Soft blue", fill: "#D8EAFF", line: "#2F7FD8", color: "#0A1C3A" },
        { n: "Soft amber", fill: "#FFF0CF", line: "#E7A93B", color: "#3A2104" }, { n: "Soft rose", fill: "#FFE0E8", line: "#E8517A", color: "#3E0A1C" },
        { n: "Outline", fill: "none", line: "#127A4F", color: "#127A4F" }, { n: "Outline dark", fill: "none", line: "#1F2238", color: "#1F2238" },
        { n: "Sunrise", fill: "grad:#F08A24:#E8517A", line: "none", color: "#fff" }, { n: "Lagoon", fill: "grad:#0EA5B7:#6D4AFF", line: "none", color: "#fff" },
        { n: "Meadow", fill: "grad:#34C79A:#2F7FD8", line: "none", color: "#fff" }, { n: "Dusk", fill: "grad:#A64FB5:#1C4E99", line: "none", color: "#fff" },
        { n: "Glass", fill: "rgba(255,255,255,.55)", line: "rgba(31,34,56,.18)", color: "#1F2238", shadow: true }, { n: "Raised", fill: "#ffffff", line: "#DDE3E0", color: "#1F2238", shadow: true }
    ];
    var WA = [
        { n: "Ink", css: "color:var(--wb-shape-ink,#1F2238);font-weight:800" },
        { n: "Sunrise gradient", css: "background:linear-gradient(90deg,#F08A24,#E8517A);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900" },
        { n: "Lagoon gradient", css: "background:linear-gradient(90deg,#0EA5B7,#6D4AFF);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900" },
        { n: "Forest gradient", css: "background:linear-gradient(180deg,#34C79A,#0E5E3B);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900" },
        { n: "Gold", css: "background:linear-gradient(180deg,#FFE29A,#C8871B 55%,#8A5A0C);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900" },
        { n: "Outline green", css: "color:transparent;-webkit-text-stroke:2px #127A4F;font-weight:900" },
        { n: "Outline rose", css: "color:#fff;-webkit-text-stroke:2px #E8517A;font-weight:900" },
        { n: "Lifted", css: "color:#2F7FD8;font-weight:900;text-shadow:0 3px 0 #1C4E99,0 8px 16px rgba(0,0,0,.25)" },
        { n: "Glow", css: "color:#fff;font-weight:800;text-shadow:0 0 8px #34C79A,0 0 18px #34C79A" },
        { n: "Neon pink", css: "color:#FFE0E8;font-weight:800;text-shadow:0 0 6px #E8517A,0 0 16px #E8517A,0 0 28px #9D1F4B" },
        { n: "Echo", css: "color:#6D4AFF;font-weight:900;text-shadow:4px 4px 0 #E3DCFF,8px 8px 0 rgba(109,74,255,.25)" },
        { n: "Stamp", css: "color:#C2410C;font-weight:900;letter-spacing:.06em;text-transform:uppercase;text-shadow:1px 1px 0 #fff,2px 2px 0 #C2410C" },
        { n: "Serif classic", css: "color:var(--wb-shape-ink,#1F2238);font-family:Georgia,serif;font-style:italic;font-weight:700" },
        { n: "Chalk", css: "color:#F5F7F2;font-weight:700;text-shadow:0 0 2px #fff;background:#24413A;border-radius:8px;padding:0 .2em" },
        { n: "Reflection", css: "color:#0F766E;font-weight:900;-webkit-box-reflect:below -6px linear-gradient(transparent 40%,rgba(0,0,0,.28))" },
        { n: "Candy", css: "background:repeating-linear-gradient(45deg,#E8517A 0 6px,#F08A24 6px 12px);-webkit-background-clip:text;background-clip:text;color:transparent;font-weight:900" }
    ];
    var FRAMES = [
        { n: "Plain", css: "" }, { n: "White border", css: "border:6px solid #fff;box-shadow:0 8px 22px rgba(0,0,0,.25)" },
        { n: "Rounded", css: "border-radius:18px" }, { n: "Rounded shadow", css: "border-radius:18px;box-shadow:0 14px 30px -8px rgba(0,0,0,.4)" },
        { n: "Circle", css: "border-radius:50%" }, { n: "Soft edge", css: "-webkit-mask-image:radial-gradient(ellipse at center,#000 55%,transparent 75%);mask-image:radial-gradient(ellipse at center,#000 55%,transparent 75%)" },
        { n: "Polaroid", css: "border:8px solid #fff;border-bottom-width:30px;box-shadow:0 10px 24px rgba(0,0,0,.3);transform:rotate(-2deg)" }, { n: "Green frame", css: "border:5px solid #127A4F;border-radius:10px" },
        { n: "Thin line", css: "border:1px solid #1F2238" }, { n: "Hexagon", css: "clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)" },
        { n: "Tilted", css: "transform:perspective(600px) rotateY(-12deg);box-shadow:12px 14px 26px rgba(0,0,0,.3)" }, { n: "Glow", css: "border-radius:12px;box-shadow:0 0 0 4px rgba(52,199,154,.5),0 0 26px rgba(52,199,154,.7)" }
    ];
    var FILTERS = { none: ["Original", ""], gray: ["Black and white", "grayscale(1)"], sepia: ["Old photo", "sepia(.85)"], warm: ["Warm", "sepia(.3) saturate(1.4) hue-rotate(-10deg)"], cool: ["Cool", "saturate(1.1) hue-rotate(18deg) brightness(1.03)"], bright: ["Brighter", "brightness(1.22)"], dark: ["Darker", "brightness(.78)"], contrast: ["More contrast", "contrast(1.4)"], vivid: ["Vivid", "saturate(1.8)"], soft: ["Soft blur", "blur(2px)"], invert: ["Negative", "invert(1)"], fade: ["Washed out", "contrast(.75) brightness(1.15) saturate(.7)"] };
    function fillOf(f, id) {
        if (!f || f === "none") return ["none", ""];
        var m = /^grad:([^:]+):(.+)$/.exec(f); if (!m) return [f, ""];
        return ["url(#g" + id + ")", "<defs><linearGradient id='g" + id + "' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='" + m[1] + "'/><stop offset='1' stop-color='" + m[2] + "'/></linearGradient></defs>"];
    }
    var ICONS = {
        "People": "user users user-circle male female child id-badge address-card handshake-o graduation-cap user-md wheelchair",
        "Business": "briefcase building bank line-chart bar-chart pie-chart area-chart money inr usd eur gbp credit-card calculator balance-scale suitcase trophy bullseye",
        "Office": "envelope phone calendar clock-o file-text-o folder-open clipboard paperclip print archive book bookmark tag tags thumb-tack",
        "Arrows": "arrow-right arrow-left arrow-up arrow-down arrow-circle-right refresh exchange level-up level-down random repeat expand compress chevron-circle-right",
        "Signs": "check check-circle times-circle exclamation-triangle info-circle question-circle ban plus-circle minus-circle star star-half-o heart flag bell lock unlock key shield",
        "Tech": "laptop desktop mobile tablet wifi cloud database server code cogs cog plug battery-full microchip rocket bug sitemap",
        "Travel": "plane car bus train ship bicycle truck map map-marker globe compass road home hotel suitcase",
        "Nature": "leaf tree sun-o moon-o snowflake-o tint fire bolt pagelines paw envira umbrella",
        "Health and food": "heartbeat medkit stethoscope hospital-o ambulance coffee cutlery beer birthday-cake apple lemon-o",
        "Ideas": "lightbulb-o puzzle-piece magic diamond gift camera music film paint-brush pencil cube cubes"
    };
    var CROPS = { circle: "circle(50% at 50% 50%)", round: "inset(0 round 22px)", hex: "polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)", tri: "polygon(50% 0,100% 100%,0 100%)", star: "polygon(50% 0,61% 35%,98% 35%,68% 57%,79% 91%,50% 70%,21% 91%,32% 57%,2% 35%,39% 35%)", diamond: "polygon(50% 0,100% 50%,50% 100%,0 50%)", arch: "inset(0 round 50% 50% 0 0)", wave: "polygon(0 8%,25% 0,50% 8%,75% 0,100% 8%,100% 92%,75% 100%,50% 92%,25% 100%,0 92%)" };
    function shapeSvg(o, withText) {
        var k = o.shape, w = o.w, h = o.h; if (!SH[k]) return "";
        var fl = fillOf(isLine(k) ? "none" : o.fill, o.id || "x"), lw = o.lineW == null ? (isLine(k) ? 3 : 1.5) : o.lineW, pad = lw;
        var t = "";
        if (withText && o.text) { var lines = String(o.text).split("\n"), fs = o.size || 16, y0 = h / 2 - (lines.length - 1) * fs * .6; t = lines.map(function (ln, i) { return "<text x='" + w / 2 + "' y='" + (y0 + i * fs * 1.2) + "' font-family='Inter, Arial, sans-serif' font-size='" + fs + "' fill='" + (o.color || "#1F2238") + "' text-anchor='middle' dominant-baseline='middle'" + (o.bold ? " font-weight='700'" : "") + ">" + String(ln).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }) + "</text>"; }).join(""); }
        return "<svg xmlns='http://www.w3.org/2000/svg' viewBox='" + (-pad) + " " + (-pad) + " " + (w + pad * 2) + " " + (h + pad * 2) + "' width='" + (w + pad * 2) + "' height='" + (h + pad * 2) + "'>" + fl[1] +
            "<path d='" + SH[k][2](w, h) + "' fill='" + fl[0] + "' fill-rule='evenodd' stroke='" + (o.line || "none") + "' stroke-width='" + lw + "'" + (o.dash ? " stroke-dasharray='" + (o.dash === "dot" ? "2 4" : "8 5") + "'" : "") + " stroke-linejoin='round' stroke-linecap='round' opacity='" + (o.alpha == null ? 1 : o.alpha) + "'/>" + t + "</svg>";
    }
    function shapeIcon(k) { var b = isLine(k); return "<svg viewBox='-2 -2 36 28' width='30' height='24'><path d='" + SH[k][2](32, 24) + "' fill='" + (b ? "none" : "currentColor") + "' fill-opacity='.18' fill-rule='evenodd' stroke='currentColor' stroke-width='1.6' stroke-linejoin='round'/></svg>"; }
    window.VKShapes = { SH: SH, GROUPS: GROUPS, isLine: isLine, STYLES: STYLES, WA: WA, FRAMES: FRAMES, FILTERS: FILTERS, ICONS: ICONS, CROPS: CROPS, fillOf: fillOf, shapeSvg: shapeSvg, shapeIcon: shapeIcon, poly: poly, star: star, ngon: ngon };
})();

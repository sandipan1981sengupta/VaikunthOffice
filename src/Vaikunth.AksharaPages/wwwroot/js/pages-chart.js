/* Akshara Pages · v46 chart window: 12 chart families with their own variants (our own drawings), a grid of data with
   several series, live preview, live variant thumbnails, chart title, legend, data labels, gridlines and colour sets.
   Charts are pictures in the page with their data kept on them, so a double-click opens them again. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !window.VK) return;
    var doc = PG.doc, esc = PG.esc;
    var CP = VK.colorPickers || {};
    function mix(a, b, t) { return CP.mix ? CP.mix(a, b, t) : a; }
    function pal() { return doc.theme && doc.theme.pal ? doc.theme.pal : ["#3F45B5", "#14A3A0", "#E8E9F7", "#1E2060"]; }
    var COLOURS = {
        theme: function () { var p = pal(); return [p[0], p[1], "#E8A33D", "#D9534F", "#7C5CD6", "#2E9E5B", "#DB2777", "#0EA5E9"]; },
        bright: function () { return ["#4F6BED", "#F2994A", "#27AE60", "#EB5757", "#9B51E0", "#2D9CDB", "#F2C94C", "#6FCF97"]; },
        ocean: function () { return ["#0B4F6C", "#01BAEF", "#20BF55", "#0E7C7B", "#5DA9E9", "#17BEBB", "#2E86AB", "#A3E7FC"]; },
        sunset: function () { return ["#C0392B", "#E67E22", "#F1C40F", "#D35400", "#8E44AD", "#E84393", "#FD7272", "#FAD390"]; },
        mono: function () { var c = pal()[0]; return [c, mix(c, "#ffffff", .25), mix(c, "#ffffff", .45), mix(c, "#ffffff", .62), mix(c, "#000000", .3), mix(c, "#ffffff", .75), mix(c, "#000000", .5), mix(c, "#ffffff", .85)]; },
        earth: function () { return ["#6B4226", "#A47148", "#D9AE61", "#7A9E7E", "#3E6259", "#C9A227", "#8C5E58", "#B5C99A"]; }
    };
    var FAM = [
        ["column", "Column", [["clustered", "Clustered"], ["stacked", "Stacked"], ["percent", "100% stacked"]]],
        ["bar", "Bar", [["clustered", "Clustered"], ["stacked", "Stacked"], ["percent", "100% stacked"]]],
        ["line", "Line", [["plain", "Lines"], ["markers", "Lines with markers"], ["smooth", "Smooth lines"], ["stacked", "Stacked lines"]]],
        ["area", "Area", [["plain", "Area"], ["stacked", "Stacked area"], ["percent", "100% stacked area"]]],
        ["pie", "Pie", [["pie", "Pie"], ["exploded", "Pulled-out slices"], ["doughnut", "Doughnut"], ["half", "Half doughnut"]]],
        ["scatter", "Scatter (X Y)", [["markers", "Points"], ["lines", "Points with lines"], ["bubble", "Bubbles"]]],
        ["radar", "Radar", [["lines", "Radar"], ["filled", "Filled radar"]]],
        ["waterfall", "Waterfall", [["plain", "Rise and fall"]]],
        ["funnel", "Funnel", [["plain", "Funnel"]]],
        ["combo", "Combo", [["colline", "Columns and a line"], ["arealine", "Area and a line"]]],
        ["treemap", "Treemap", [["plain", "Boxes by size"]]],
        ["histogram", "Histogram", [["plain", "Spread of values"]]]
    ];
    function fam(k) { return FAM.filter(function (f) { return f[0] === k; })[0] || FAM[0]; }

    // ------------------------------------------------------------------ data
    function sample() { return { title: "Sales by quarter", type: "column", variant: "clustered", colours: "theme", legend: "bottom", labels: false, grid: true, series: ["North", "South", "East"], cats: ["Q1", "Q2", "Q3", "Q4"], data: [[42, 25, 20], [25, 44, 20], [35, 18, 30], [45, 28, 50]] }; }
    function fromOld(c) {
        if (!c) return sample();
        if (c.series) return c;
        var map = { doughnut: ["pie", "doughnut"], pie: ["pie", "pie"], bar: ["bar", "clustered"], line: ["line", "markers"], area: ["area", "plain"], column: ["column", "clustered"] }[c.type] || ["column", "clustered"];
        return { title: c.title || "", type: map[0], variant: map[1], colours: "theme", legend: "bottom", labels: true, grid: true, series: ["Value"], cats: (c.rows || []).map(function (r) { return r[0]; }), data: (c.rows || []).map(function (r) { return [+r[1] || 0]; }) };
    }
    function num(v) { return +v || 0; }

    // ------------------------------------------------------------------ drawing
    function nice(max) { if (max <= 0) return 1; var e = Math.pow(10, Math.floor(Math.log(max) / Math.LN10)), f = max / e; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e; }
    function fmt(v) { return Math.abs(v) >= 1000 ? (Math.round(v / 100) / 10) + "k" : String(Math.round(v * 10) / 10); }
    function smoothPath(p) {
        if (p.length < 3) return "M" + p.map(function (q) { return q.join(" "); }).join(" L");
        var d = "M" + p[0][0] + " " + p[0][1];
        for (var i = 0; i < p.length - 1; i++) { var a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c; d += " C" + (b[0] + (c[0] - a[0]) / 6) + " " + (b[1] + (c[1] - a[1]) / 6) + " " + (c[0] - (e[0] - b[0]) / 6) + " " + (c[1] - (e[1] - b[1]) / 6) + " " + c[0] + " " + c[1]; }
        return d;
    }
    function draw(c, W, H, thumb) {
        W = W || 640; H = H || 400;
        var C = (COLOURS[c.colours] || COLOURS.theme)(), S = c.series.length, N = c.cats.length, D = c.data, t = c.type, v = c.variant;
        var ink = thumb ? "none" : "#3B3F5C", soft = "#7A7E99", title = thumb ? "" : (c.title || "");
        var o = "<svg xmlns='http://www.w3.org/2000/svg' width='" + W + "' height='" + H + "' viewBox='0 0 " + W + " " + H + "' font-family='Inter, Arial, sans-serif'><rect width='" + W + "' height='" + H + "' rx='" + (thumb ? 6 : 14) + "' fill='#ffffff'/>";
        if (title) o += "<text x='" + W / 2 + "' y='34' text-anchor='middle' font-size='18' font-weight='700' fill='" + pal()[3] + "'>" + esc(title) + "</text>";
        var legend = thumb ? "none" : c.legend, top = title ? 56 : (thumb ? 8 : 24), bottom = H - (legend === "bottom" ? 58 : 34), left = thumb ? 8 : 56, right = W - (legend === "right" ? 140 : (thumb ? 8 : 24));
        if (thumb) bottom = H - 8;
        var single = t === "pie" || t === "funnel" || t === "waterfall" || t === "treemap" || t === "histogram";
        // legend
        function leg(names, colours) {
            if (legend === "none") return "";
            var s = "";
            if (legend === "bottom") { var tw = names.reduce(function (a, n) { return a + 26 + Math.min(14, String(n).length) * 7.2; }, 0), x = Math.max(16, (W - tw) / 2); names.forEach(function (n, i) { s += "<rect x='" + x + "' y='" + (H - 28) + "' width='12' height='12' rx='3' fill='" + colours[i % colours.length] + "'/><text x='" + (x + 17) + "' y='" + (H - 18) + "' font-size='12' fill='" + ink + "'>" + esc(String(n).slice(0, 14)) + "</text>"; x += 26 + Math.min(14, String(n).length) * 7.2; }); }
            else names.forEach(function (n, i) { var y = top + 10 + i * 22; s += "<rect x='" + (W - 126) + "' y='" + y + "' width='12' height='12' rx='3' fill='" + colours[i % colours.length] + "'/><text x='" + (W - 108) + "' y='" + (y + 10) + "' font-size='12' fill='" + ink + "'>" + esc(String(n).slice(0, 14)) + "</text>"; });
            return s;
        }
        // ---------- pie family
        if (t === "pie") {
            var vals = c.cats.map(function (_, i) { return Math.max(0, num((D[i] || [])[0])); }), sum = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
            var cx = (left + right) / 2, cy = (top + bottom) / 2 + (v === "half" ? (bottom - top) / 4 : 0), R = Math.min(right - left, (bottom - top) * (v === "half" ? 1.6 : 1)) / 2 - 6, a0 = v === "half" ? Math.PI : -Math.PI / 2, span = v === "half" ? Math.PI : Math.PI * 2, inner = v === "doughnut" || v === "half" ? R * .56 : 0;
            vals.forEach(function (val, i) {
                var a1 = a0 + val / sum * span, mid = (a0 + a1) / 2, pull = v === "exploded" ? R * .07 : 0, dx = Math.cos(mid) * pull, dy = Math.sin(mid) * pull, big = a1 - a0 > Math.PI ? 1 : 0;
                var P = function (r, a) { return (cx + dx + r * Math.cos(a)).toFixed(1) + " " + (cy + dy + r * Math.sin(a)).toFixed(1); };
                o += "<path d='M" + P(inner || 0, a0) + " L" + P(R, a0) + " A" + R + " " + R + " 0 " + big + " 1 " + P(R, a1) + (inner ? " L" + P(inner, a1) + " A" + inner + " " + inner + " 0 " + big + " 0 " + P(inner, a0) : " L" + (cx + dx) + " " + (cy + dy)) + " Z' fill='" + C[i % C.length] + "' stroke='#fff' stroke-width='2'/>";
                if (c.labels && !thumb && val / sum > .04) { var lr = inner ? (R + inner) / 2 : R * .64; o += "<text x='" + (cx + dx + lr * Math.cos(mid)) + "' y='" + (cy + dy + lr * Math.sin(mid) + 4) + "' text-anchor='middle' font-size='12' font-weight='700' fill='#fff'>" + Math.round(val / sum * 100) + "%</text>"; }
                a0 = a1;
            });
            if (inner && !thumb) o += "<text x='" + cx + "' y='" + (cy + (v === "half" ? -8 : 6)) + "' text-anchor='middle' font-size='20' font-weight='800' fill='" + pal()[3] + "'>" + fmt(sum) + "</text>";
            return o + leg(c.cats, C) + "</svg>";
        }
        if (t === "funnel") {
            var fv = c.cats.map(function (_, i) { return Math.max(0, num((D[i] || [])[0])); }), fm = Math.max.apply(null, fv.concat([1])), bh = (bottom - top) / Math.max(1, N), mid2 = (left + right) / 2;
            fv.forEach(function (val, i) { var w = (right - left) * val / fm; o += "<rect x='" + (mid2 - w / 2) + "' y='" + (top + i * bh + 2) + "' width='" + w + "' height='" + (bh - 4) + "' rx='4' fill='" + C[i % C.length] + "'/>"; if (!thumb) o += "<text x='" + mid2 + "' y='" + (top + i * bh + bh / 2 + 4) + "' text-anchor='middle' font-size='12' font-weight='700' fill='#fff'>" + esc(c.cats[i]) + (c.labels ? " · " + fmt(val) : "") + "</text>"; });
            return o + "</svg>";
        }
        if (t === "treemap") {
            var items = c.cats.map(function (n, i) { return [n, Math.max(0, num((D[i] || [])[0])), i]; }).filter(function (x) { return x[1] > 0; }).sort(function (a, b) { return b[1] - a[1]; });
            (function lay(list, x, y, w, h) {
                if (!list.length) return;
                if (list.length === 1) { var it = list[0]; o += "<rect x='" + (x + 1) + "' y='" + (y + 1) + "' width='" + Math.max(0, w - 2) + "' height='" + Math.max(0, h - 2) + "' rx='4' fill='" + C[it[2] % C.length] + "'/>" + (thumb || w < 40 ? "" : "<text x='" + (x + 8) + "' y='" + (y + 20) + "' font-size='12' font-weight='700' fill='#fff'>" + esc(it[0]) + "</text>" + (c.labels ? "<text x='" + (x + 8) + "' y='" + (y + 36) + "' font-size='11' fill='#fff'>" + fmt(it[1]) + "</text>" : "")); return; }
                var tot = list.reduce(function (a, b) { return a + b[1]; }, 0), acc = 0, k = 0; while (k < list.length - 1 && (acc + list[k][1]) <= tot / 2) { acc += list[k][1]; k++; } if (k === 0) { acc = list[0][1]; k = 1; }
                var f = acc / tot;
                if (w >= h) { lay(list.slice(0, k), x, y, w * f, h); lay(list.slice(k), x + w * f, y, w * (1 - f), h); } else { lay(list.slice(0, k), x, y, w, h * f); lay(list.slice(k), x, y + h * f, w, h * (1 - f)); }
            })(items, left, top, right - left, bottom - top);
            return o + "</svg>";
        }
        // ---------- radar
        if (t === "radar") {
            var rcx = (left + right) / 2, rcy = (top + bottom) / 2, RR = Math.min(right - left, bottom - top) / 2 - (thumb ? 2 : 22), rmax = nice(Math.max.apply(null, [1].concat.apply([], D.map(function (r) { return r.map(num); }))));
            function rp(i, val) { var a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(3, N); return [rcx + Math.cos(a) * RR * val / rmax, rcy + Math.sin(a) * RR * val / rmax]; }
            for (var g = 1; g <= 4; g++) o += "<polygon points='" + c.cats.map(function (_, i) { return rp(i, rmax * g / 4).join(","); }).join(" ") + "' fill='none' stroke='#E3E5EF'/>";
            c.cats.forEach(function (n, i) { var e = rp(i, rmax); o += "<line x1='" + rcx + "' y1='" + rcy + "' x2='" + e[0] + "' y2='" + e[1] + "' stroke='#E3E5EF'/>"; if (!thumb) { var l = rp(i, rmax * 1.12); o += "<text x='" + l[0] + "' y='" + (l[1] + 4) + "' text-anchor='middle' font-size='11' fill='" + soft + "'>" + esc(n) + "</text>"; } });
            c.series.forEach(function (_, s) { var pts = c.cats.map(function (__, i) { return rp(i, num((D[i] || [])[s])).join(","); }).join(" "); o += "<polygon points='" + pts + "' fill='" + C[s % C.length] + "' fill-opacity='" + (v === "filled" ? .35 : 0) + "' stroke='" + C[s % C.length] + "' stroke-width='" + (thumb ? 1.5 : 2.5) + "'/>"; });
            return o + leg(c.series, C) + "</svg>";
        }
        // ---------- axes for the rest
        var horiz = t === "bar", stacked = v === "stacked" || v === "percent", pct = v === "percent";
        var maxV = 0, minV = 0;
        if (t === "waterfall") { var run = 0; c.cats.forEach(function (_, i) { run += num((D[i] || [])[0]); maxV = Math.max(maxV, run); minV = Math.min(minV, run); }); }
        else if (t === "histogram") { }
        else if (t === "scatter") { D.forEach(function (r) { r.forEach(function (x) { maxV = Math.max(maxV, num(x)); minV = Math.min(minV, num(x)); }); }); }
        else c.cats.forEach(function (_, i) { var r = D[i] || [], pos = 0, neg = 0; c.series.forEach(function (__, s) { var x = num(r[s]); if (stacked) { if (x > 0) pos += x; else neg += x; } else { pos = Math.max(pos, x); neg = Math.min(neg, x); } }); maxV = Math.max(maxV, pos); minV = Math.min(minV, neg); });
        // histogram: values from every cell, put into bins
        var bins = null;
        if (t === "histogram") {
            var all = [].concat.apply([], D.map(function (r) { return r.map(num); })), lo = Math.min.apply(null, all.concat([0])), hi = Math.max.apply(null, all.concat([1])), nb = Math.max(4, Math.min(10, Math.round(Math.sqrt(all.length)) + 2)), bw = (hi - lo) / nb || 1;
            bins = []; for (var b = 0; b < nb; b++) bins.push([lo + b * bw, lo + (b + 1) * bw, 0]);
            all.forEach(function (x) { var k = Math.min(nb - 1, Math.floor((x - lo) / bw)); bins[k][2]++; });
            maxV = Math.max.apply(null, bins.map(function (q) { return q[2]; }).concat([1])); minV = 0;
        }
        if (pct) { maxV = 100; minV = 0; }
        var top2 = nice(maxV), bot2 = minV < 0 ? -nice(-minV) : 0, span2 = top2 - bot2 || 1;
        var X0 = left, X1 = right, Y0 = bottom, Y1 = top;
        function vy(val) { return Y0 - (val - bot2) / span2 * (Y0 - Y1); }
        function vx(val) { return X0 + (val - bot2) / span2 * (X1 - X0); }
        if (!thumb && t !== "scatter") {
            for (var gi = 0; gi <= 4; gi++) {
                var gv = bot2 + span2 * gi / 4;
                if (horiz) { var gx = vx(gv); if (c.grid) o += "<line x1='" + gx + "' x2='" + gx + "' y1='" + Y1 + "' y2='" + Y0 + "' stroke='#E9EBF3'/>"; o += "<text x='" + gx + "' y='" + (Y0 + 16) + "' font-size='11' text-anchor='middle' fill='" + soft + "'>" + fmt(gv) + (pct ? "%" : "") + "</text>"; }
                else { var gy = vy(gv); if (c.grid) o += "<line x1='" + X0 + "' x2='" + X1 + "' y1='" + gy + "' y2='" + gy + "' stroke='#E9EBF3'/>"; o += "<text x='" + (X0 - 8) + "' y='" + (gy + 4) + "' font-size='11' text-anchor='end' fill='" + soft + "'>" + fmt(gv) + (pct ? "%" : "") + "</text>"; }
            }
            o += horiz ? "<line x1='" + vx(0) + "' x2='" + vx(0) + "' y1='" + Y1 + "' y2='" + Y0 + "' stroke='#B9BCD6'/>" : "<line x1='" + X0 + "' x2='" + X1 + "' y1='" + vy(0) + "' y2='" + vy(0) + "' stroke='#B9BCD6'/>";
        }
        var slot = (horiz ? (Y0 - Y1) : (X1 - X0)) / Math.max(1, bins ? bins.length : N);
        function catLabel(i, txt) { if (thumb) return ""; return horiz ? "<text x='" + (X0 - 8) + "' y='" + (Y1 + (i + .5) * slot + 4) + "' font-size='11' text-anchor='end' fill='" + soft + "'>" + esc(String(txt).slice(0, 10)) + "</text>" : "<text x='" + (X0 + (i + .5) * slot) + "' y='" + (Y0 + 18) + "' font-size='11' text-anchor='middle' fill='" + soft + "'>" + esc(String(txt).slice(0, 12)) + "</text>"; }
        function label(x, y, val, anchor) { return c.labels && !thumb ? "<text x='" + x + "' y='" + y + "' font-size='10.5' font-weight='600' text-anchor='" + (anchor || "middle") + "' fill='" + ink + "'>" + fmt(val) + "</text>" : ""; }
        if (t === "histogram") {
            bins.forEach(function (q, i) { var x = X0 + i * slot, y = vy(q[2]); o += "<rect x='" + (x + 1) + "' y='" + y + "' width='" + (slot - 2) + "' height='" + (Y0 - y) + "' fill='" + C[0] + "'/>" + label(x + slot / 2, y - 5, q[2]) + catLabel(i, fmt(q[0]) + "–" + fmt(q[1])); });
            return o + "</svg>";
        }
        if (t === "waterfall") {
            var r0 = 0;
            c.cats.forEach(function (n, i) { var d = num((D[i] || [])[0]), a = vy(r0), b2 = vy(r0 + d), x = X0 + i * slot + slot * .18, w = slot * .64; o += "<rect x='" + x + "' y='" + Math.min(a, b2) + "' width='" + w + "' height='" + Math.max(1, Math.abs(b2 - a)) + "' rx='3' fill='" + (d >= 0 ? "#2E9E5B" : "#D9534F") + "'/>"; if (i < N - 1) o += "<line x1='" + (x + w) + "' x2='" + (x + slot) + "' y1='" + b2 + "' y2='" + b2 + "' stroke='#9AA0BC' stroke-dasharray='3 3'/>"; o += label(x + w / 2, Math.min(a, b2) - 5, d) + catLabel(i, n); r0 += d; });
            return o + leg(["Rise", "Fall"], ["#2E9E5B", "#D9534F"]) + "</svg>";
        }
        if (t === "scatter") {
            // first column = X, the other series = Y
            var xs = D.map(function (r) { return num(r[0]); }), xmax = nice(Math.max.apply(null, xs.concat([1]))), ys = c.series.slice(1), ymax = nice(Math.max.apply(null, [1].concat.apply([], D.map(function (r) { return r.slice(1).map(num); }))));
            function sx(x) { return X0 + x / xmax * (X1 - X0); } function sy(y) { return Y0 - y / ymax * (Y0 - Y1); }
            if (!thumb) for (var q = 0; q <= 4; q++) { if (c.grid) o += "<line x1='" + X0 + "' x2='" + X1 + "' y1='" + sy(ymax * q / 4) + "' y2='" + sy(ymax * q / 4) + "' stroke='#E9EBF3'/><line y1='" + Y1 + "' y2='" + Y0 + "' x1='" + sx(xmax * q / 4) + "' x2='" + sx(xmax * q / 4) + "' stroke='#E9EBF3'/>"; o += "<text x='" + (X0 - 8) + "' y='" + (sy(ymax * q / 4) + 4) + "' font-size='11' text-anchor='end' fill='" + soft + "'>" + fmt(ymax * q / 4) + "</text><text x='" + sx(xmax * q / 4) + "' y='" + (Y0 + 16) + "' font-size='11' text-anchor='middle' fill='" + soft + "'>" + fmt(xmax * q / 4) + "</text>"; }
            (ys.length ? ys : ["Y"]).forEach(function (_, s) {
                var pts = D.map(function (r) { return [sx(num(r[0])), sy(num(r[s + 1])), num(r[s + 1])]; }).sort(function (a, b) { return a[0] - b[0]; }), col = C[s % C.length];
                if (v === "lines") o += "<polyline points='" + pts.map(function (p) { return p[0] + "," + p[1]; }).join(" ") + "' fill='none' stroke='" + col + "' stroke-width='2'/>";
                pts.forEach(function (p) { var r = v === "bubble" ? 4 + Math.sqrt(p[2] / ymax) * (thumb ? 6 : 18) : (thumb ? 2 : 5); o += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + r + "' fill='" + col + "' fill-opacity='" + (v === "bubble" ? .55 : 1) + "' stroke='#fff' stroke-width='1'/>"; });
            });
            return o + leg(ys.length ? ys : ["Y"], C) + "</svg>";
        }
        // values per category, stacked when asked
        function stackOf(i, s) { var r = D[i] || [], base = 0, tot = 0; c.series.forEach(function (_, k) { tot += Math.abs(num(r[k])); }); for (var k = 0; k < s; k++) base += num(r[k]); var val = num(r[s]); if (pct && tot) { base = base / tot * 100; val = val / tot * 100; } return [base, val]; }
        var barSeries = t === "combo" ? c.series.slice(0, Math.max(1, S - 1)) : c.series, lineSeries = t === "combo" ? (S > 1 ? [S - 1] : []) : [];
        if (t === "column" || t === "bar" || (t === "combo" && v === "colline")) {
            var nb2 = stacked ? 1 : barSeries.length, bw2 = slot * .72 / nb2;
            c.cats.forEach(function (n, i) {
                barSeries.forEach(function (_, s) {
                    var sv = stacked ? stackOf(i, s) : [0, num((D[i] || [])[s])], col = C[s % C.length];
                    if (horiz) { var y = Y1 + i * slot + slot * .14 + (stacked ? 0 : s * bw2), xa = vx(sv[0]), xb = vx(sv[0] + sv[1]); o += "<rect x='" + Math.min(xa, xb) + "' y='" + y + "' width='" + Math.max(.5, Math.abs(xb - xa)) + "' height='" + (bw2 - (stacked ? 0 : 2)) + "' rx='" + (stacked ? 0 : 3) + "' fill='" + col + "'/>" + label(Math.max(xa, xb) + 4, y + bw2 / 2 + 4, sv[1], "start"); }
                    else { var x = X0 + i * slot + slot * .14 + (stacked ? 0 : s * bw2), ya = vy(sv[0]), yb = vy(sv[0] + sv[1]); o += "<rect x='" + x + "' y='" + Math.min(ya, yb) + "' width='" + (bw2 - (stacked ? 0 : 2)) + "' height='" + Math.max(.5, Math.abs(yb - ya)) + "' rx='" + (stacked ? 0 : 3) + "' fill='" + col + "'/>" + label(x + bw2 / 2, Math.min(ya, yb) - 5, sv[1]); }
                });
                o += catLabel(i, n);
            });
        }
        if (t === "area" || (t === "combo" && v === "arealine")) {
            var areaS = t === "combo" ? barSeries : c.series;
            for (var s2 = areaS.length - 1; s2 >= 0; s2--) {
                var pts2 = c.cats.map(function (_, i) { var sv = stacked ? stackOf(i, s2) : [0, num((D[i] || [])[s2])]; return [X0 + (i + .5) * slot, vy(sv[0] + sv[1]), vy(sv[0])]; });
                var base = stacked ? pts2.slice().reverse().map(function (p) { return p[0] + " " + p[2]; }) : [pts2[pts2.length - 1][0] + " " + vy(0), pts2[0][0] + " " + vy(0)];
                o += "<path d='M" + pts2.map(function (p) { return p[0] + " " + p[1]; }).join(" L") + " L" + base.join(" L") + " Z' fill='" + C[s2 % C.length] + "' fill-opacity='" + (stacked ? .85 : .45) + "' stroke='" + C[s2 % C.length] + "' stroke-width='2'/>";
            }
            c.cats.forEach(function (n, i) { o += catLabel(i, n); });
        }
        if (t === "line" || t === "combo") {
            var ls = t === "combo" ? lineSeries : c.series.map(function (_, i) { return i; });
            ls.forEach(function (s) {
                var col = C[s % C.length], pts3 = c.cats.map(function (_, i) { var sv = v === "stacked" ? stackOf(i, s) : [0, num((D[i] || [])[s])]; return [X0 + (i + .5) * slot, vy(sv[0] + sv[1]), sv[1]]; });
                o += "<path d='" + (v === "smooth" ? smoothPath(pts3) : "M" + pts3.map(function (p) { return p[0] + " " + p[1]; }).join(" L")) + "' fill='none' stroke='" + col + "' stroke-width='" + (thumb ? 2 : 3) + "' stroke-linejoin='round' stroke-linecap='round'/>";
                if (v === "markers" || t === "combo" || v === "stacked") pts3.forEach(function (p) { o += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + (thumb ? 2 : 4.5) + "' fill='#fff' stroke='" + col + "' stroke-width='2'/>"; });
                pts3.forEach(function (p) { o += label(p[0], p[1] - 9, p[2]); });
            });
            if (t === "line") c.cats.forEach(function (n, i) { o += catLabel(i, n); });
        }
        return o + leg(c.series, C) + "</svg>";
    }
    PG.chartDraw = draw;

    // ------------------------------------------------------------------ family icons (small, our own)
    function famIcon(k) {
        var m = { column: "<rect x='3' y='9' width='3' height='8'/><rect x='8' y='4' width='3' height='13'/><rect x='13' y='7' width='3' height='10'/>", bar: "<rect x='3' y='3' width='12' height='3'/><rect x='3' y='8' width='8' height='3'/><rect x='3' y='13' width='14' height='3'/>",
            line: "<path d='M2 15l5-6 4 3 7-8' fill='none' stroke='currentColor' stroke-width='2'/>", area: "<path d='M2 17V12l5-5 4 3 7-6v13z'/>", pie: "<path d='M10 2a8 8 0 1 0 8 8h-8z'/><path d='M12 0a8 8 0 0 1 8 8h-8z' opacity='.55'/>",
            scatter: "<circle cx='5' cy='13' r='1.8'/><circle cx='9' cy='8' r='1.8'/><circle cx='13' cy='11' r='1.8'/><circle cx='16' cy='4' r='1.8'/>", radar: "<polygon points='10,2 18,8 15,17 5,17 2,8' fill='none' stroke='currentColor' stroke-width='1.6'/><polygon points='10,6 14,9 12,14 7,13 6,9' opacity='.6'/>",
            waterfall: "<rect x='2' y='4' width='3' height='9'/><rect x='6' y='4' width='3' height='4' opacity='.6'/><rect x='10' y='8' width='3' height='4'/><rect x='14' y='5' width='3' height='12'/>", funnel: "<rect x='2' y='3' width='16' height='3'/><rect x='4' y='8' width='12' height='3'/><rect x='7' y='13' width='6' height='3'/>",
            combo: "<rect x='3' y='10' width='3' height='7'/><rect x='8' y='7' width='3' height='10'/><rect x='13' y='9' width='3' height='8'/><path d='M2 8l6-4 5 2 6-4' fill='none' stroke='currentColor' stroke-width='1.8'/>", treemap: "<rect x='2' y='2' width='9' height='16'/><rect x='12' y='2' width='6' height='9' opacity='.6'/><rect x='12' y='12' width='6' height='6' opacity='.8'/>",
            histogram: "<rect x='2' y='11' width='3' height='6'/><rect x='5' y='6' width='3' height='11'/><rect x='8' y='3' width='3' height='14'/><rect x='11' y='7' width='3' height='10'/><rect x='14' y='12' width='3' height='5'/>" }[k];
        return "<svg viewBox='0 0 20 20' width='18' height='18' fill='currentColor'>" + m + "</svg>";
    }

    // ------------------------------------------------------------------ the window
    function chartDialog(old, img) {
        var c = fromOld(old);
        function grid() {
            var h = "<table class='pgc-grid'><thead><tr><th></th>" + c.series.map(function (s, j) { return "<th><input data-s='" + j + "' value='" + esc(s) + "' />" + (c.series.length > 1 ? "<button type='button' data-dels='" + j + "' title='Remove this series'>×</button>" : "") + "</th>"; }).join("") + "<th><button type='button' class='pgc-add' data-adds='1' title='Add a series'>+</button></th></tr></thead><tbody>";
            c.cats.forEach(function (n, i) { h += "<tr><th><input data-c='" + i + "' value='" + esc(n) + "' /></th>" + c.series.map(function (_, j) { return "<td><input data-v='" + i + "," + j + "' value='" + esc((c.data[i] || [])[j] == null ? "" : c.data[i][j]) + "' inputmode='decimal' /></td>"; }).join("") + "<td>" + (c.cats.length > 1 ? "<button type='button' data-delc='" + i + "' title='Remove this row'>×</button>" : "") + "</td></tr>"; });
            return h + "<tr><td colspan='" + (c.series.length + 2) + "'><button type='button' class='pgc-add' data-addc='1'>+ Add a row</button> <button type='button' class='pgc-add' data-paste='1'>Paste from a sheet…</button></td></tr></tbody></table>";
        }
        function variants() { var f = fam(c.type); return f[2].map(function (v) { var cc = JSON.parse(JSON.stringify(c)); cc.type = f[0]; cc.variant = v[0]; if (f[0] === "scatter" && cc.series.length < 2) { cc.series = ["X", "Y"]; } return "<button type='button' class='pgc-var" + (v[0] === c.variant ? " on" : "") + "' data-var='" + v[0] + "' title='" + v[1] + "'>" + draw(cc, 120, 80, true) + "<small>" + v[1] + "</small></button>"; }).join(""); }
        var body = PG.panel(img ? "Edit chart" : "Insert a chart", "bar-chart",
            "<div class='pgc'><nav class='pgc-fams'>" + FAM.map(function (f) { return "<button type='button' data-fam='" + f[0] + "' class='" + (f[0] === c.type ? "on" : "") + "'>" + famIcon(f[0]) + "<span>" + f[1] + "</span></button>"; }).join("") + "</nav>" +
            "<div class='pgc-main'><div class='pgc-vars' id='pgcVars'>" + variants() + "</div>" +
            "<div class='pgc-row'><label class='pgw-f'>Chart title <input id='pgcTitle' value='" + esc(c.title) + "' /></label>" +
            "<label class='pgw-f'>Legend <select id='pgcLegend'><option value='bottom'>At the bottom</option><option value='right'>On the right</option><option value='none'>No legend</option></select></label>" +
            "<label class='pgw-f'>Colours <select id='pgcCol'>" + Object.keys(COLOURS).map(function (k) { return "<option value='" + k + "'>" + { theme: "Document theme", bright: "Bright", ocean: "Ocean", sunset: "Sunset", mono: "One colour", earth: "Earth" }[k] + "</option>"; }).join("") + "</select></label></div>" +
            "<div class='pgc-checks'><label><input type='checkbox' id='pgcLabels' /> Data labels</label><label><input type='checkbox' id='pgcGrid' /> Gridlines</label><span class='pgc-hint' id='pgcHint'></span></div>" +
            "<div class='pgc-prev' id='pgcPrev'></div><div class='pgc-data'><div class='pgc-dh'>Data <small>Categories down the side, series across the top. Type over any cell.</small></div><div id='pgcGridBox'>" + grid() + "</div></div></div></div>",
            img ? "Save" : "Insert", function () {
                var svg = draw(c, 640, 400);
                PG.svgToPng(svg, 640, 400).then(function (src) {
                    if (img) { img.src = src; img.setAttribute("data-chart", JSON.stringify(c)); img.alt = (c.title || "Chart") + " chart"; PG.changed(); }
                    else { PG.restore(); PG.insertHTML("<img class='pg-chart' src='" + src + "' alt='" + esc(c.title || "Chart") + " chart' data-chart='" + esc(JSON.stringify(c)) + "' style='width:100%;max-width:640px;height:auto'/><p><br></p>"); }
                    VK.toast(img ? "Chart updated." : "Chart added. Double-click it to change it.", "success");
                });
            }, "1080px");
        var dlg = body.closest("dialog"); if (dlg) dlg.classList.add("pgc-dialog");
        document.getElementById("pgcLegend").value = c.legend; document.getElementById("pgcCol").value = c.colours;
        document.getElementById("pgcLabels").checked = !!c.labels; document.getElementById("pgcGrid").checked = c.grid !== false;
        function hint() { var h = { scatter: "The first series gives X, the others give Y.", pie: "A pie uses the first series.", funnel: "A funnel uses the first series.", waterfall: "Each row rises or falls by its value.", treemap: "Boxes are sized by the first series.", histogram: "Every value is counted into ranges.", combo: "The last series is drawn as a line." }[c.type] || ""; document.getElementById("pgcHint").textContent = h; }
        function prev() { document.getElementById("pgcPrev").innerHTML = draw(c, 640, 400).replace("<svg ", "<svg style='width:100%;height:auto' "); hint(); }
        function vars() { document.getElementById("pgcVars").innerHTML = variants(); }
        function regrid() { document.getElementById("pgcGridBox").innerHTML = grid(); }
        body.addEventListener("click", function (e) {
            var f = e.target.closest("[data-fam]"), v = e.target.closest("[data-var]"), t = e.target;
            if (f) { c.type = f.getAttribute("data-fam"); c.variant = fam(c.type)[2][0][0]; [].forEach.call(body.querySelectorAll("[data-fam]"), function (b) { b.classList.toggle("on", b === f); }); vars(); prev(); return; }
            if (v) { c.variant = v.getAttribute("data-var"); vars(); prev(); return; }
            if (t.closest("[data-adds]")) { c.series.push("Series " + (c.series.length + 1)); c.data.forEach(function (r) { r.push(0); }); regrid(); vars(); prev(); }
            else if (t.closest("[data-addc]")) { c.cats.push("Item " + (c.cats.length + 1)); c.data.push(c.series.map(function () { return 0; })); regrid(); vars(); prev(); }
            else if (t.closest("[data-dels]")) { var j = +t.closest("[data-dels]").getAttribute("data-dels"); c.series.splice(j, 1); c.data.forEach(function (r) { r.splice(j, 1); }); regrid(); vars(); prev(); }
            else if (t.closest("[data-delc]")) { var i = +t.closest("[data-delc]").getAttribute("data-delc"); c.cats.splice(i, 1); c.data.splice(i, 1); regrid(); vars(); prev(); }
            else if (t.closest("[data-paste]")) {
                PG.ask("Paste rows from a sheet", "Paste here (first row: names of the series)", "", function (txt) {
                    var rows = String(txt || "").split(/\r?\n/).filter(function (l) { return l.trim(); }).map(function (l) { return l.split(/\t|,/).map(function (x) { return x.trim(); }); });
                    if (rows.length < 2) { VK.toast("Paste at least a header row and one row of numbers.", "info"); return; }
                    c.series = rows[0].slice(1); c.cats = rows.slice(1).map(function (r) { return r[0]; }); c.data = rows.slice(1).map(function (r) { return c.series.map(function (_, j) { return +String(r[j + 1] || "").replace(/[^\d.\-]/g, "") || 0; }); });
                    regrid(); vars(); prev();
                });
            }
        });
        body.addEventListener("input", function (e) {
            var t = e.target;
            if (t.id === "pgcTitle") c.title = t.value;
            else if (t.hasAttribute("data-s")) c.series[+t.getAttribute("data-s")] = t.value;
            else if (t.hasAttribute("data-c")) c.cats[+t.getAttribute("data-c")] = t.value;
            else if (t.hasAttribute("data-v")) { var p = t.getAttribute("data-v").split(","); (c.data[+p[0]] = c.data[+p[0]] || [])[+p[1]] = +String(t.value).replace(/[^\d.\-]/g, "") || 0; }
            else return;
            prev(); clearTimeout(body._vt); body._vt = setTimeout(vars, 250);
        });
        body.addEventListener("change", function (e) {
            var t = e.target;
            if (t.id === "pgcLegend") c.legend = t.value; else if (t.id === "pgcCol") { c.colours = t.value; vars(); } else if (t.id === "pgcLabels") c.labels = t.checked; else if (t.id === "pgcGrid") c.grid = t.checked; else return;
            prev();
        });
        body.addEventListener("keydown", function (e) {   // Enter moves down the grid like a sheet
            var t = e.target; if (e.key !== "Enter" || !t.closest(".pgc-grid")) return; e.preventDefault();
            var td = t.closest("td,th"), tr = td.parentNode, idx = [].indexOf.call(tr.children, td), nx = tr.nextElementSibling; var inp = nx && nx.children[idx] && nx.children[idx].querySelector("input"); if (inp) inp.focus();
        });
        prev();
    }
    PG.chartDialog = chartDialog;
})();

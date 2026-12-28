/* Vishwaroopa Slides · Chart Design and Chart Format tabs, and a fuller chart drawer.
   b.chart.opt = { legend: "b|t|l|r|none", labels: none|in|out|end, gridH, gridV, axisX, axisY, titleX, titleY, table,
                   colors: "c1".."c4" | "m0".."m6", style: 1..12, bg, plot, border, trend } — our own styles. */
(function () {
    "use strict";
    var SL = window.SL, on = VK.on, esc = SL.esc;
    function nice(max) { if (max <= 0) return 1; var e = Math.pow(10, Math.floor(Math.log(max) / Math.LN10)), m = max / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; }
    function hexOf(c) { c = SL.resolve(c || ""); return /^#[0-9a-f]{6}$/i.test(c) ? c : "#3F45B5"; }
    function mix(a, b, t) { a = hexOf(a); b = hexOf(b); var o = "#"; for (var i = 1; i < 7; i += 2) { var x = Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t); o += (x < 16 ? "0" : "") + x.toString(16); } return o.toUpperCase(); }
    function opt(c) { var o = c.opt || {}; return { legend: o.legend || (c.legend === false ? "none" : "b"), labels: o.labels || "none", gridH: o.gridH !== false, gridV: !!o.gridV, axisX: o.axisX !== false, axisY: o.axisY !== false, titleX: o.titleX || "", titleY: o.titleY || "", table: !!o.table, colors: o.colors || "c1", style: o.style || 1, bg: o.bg || "", plot: o.plot || "", border: o.border || "", trend: !!o.trend, showTitle: o.showTitle !== false }; }
    SL.chartOpt = opt;
    /** the colours a chart uses */
    function colors(o) {
        var p = SL.palette().map(hexOf);
        if (o.colors === "c2") return [p[1], p[2], p[3], p[4], p[5], p[6], p[0]];
        if (o.colors === "c3") return [p[2], p[4], p[6], p[0], p[3], p[5], p[1]];
        if (o.colors === "c4") return ["#5B6080", p[0], "#A9ADC8", p[1], "#2E3150", p[2], "#D5D8E2"];
        var m = /^m(\d)$/.exec(o.colors || ""); if (m) { var base = p[+m[1]] || p[0]; return [base, mix(base, "#000000", .3), mix(base, "#FFFFFF", .35), mix(base, "#000000", .55), mix(base, "#FFFFFF", .6), mix(base, "#000000", .15), mix(base, "#FFFFFF", .15)]; }
        return p;
    }
    SL.chartColors = colors;
    function fmt(v) { return Math.abs(v) >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + "k" : +(+v).toFixed(2); }

    SL.chartSvg = function (c, w, h, fs) {
        var o = opt(c), pal = colors(o), labels = c.labels || [], series = (c.series || []).filter(function (s) { return s && s.values; });
        var sty = o.style, round = sty === 2 || sty === 7 ? 6 : sty === 5 ? 0 : 3, grad = sty === 3 || sty === 9, outline = sty === 4 || sty === 10, shadow = sty === 6 || sty === 9, darkBg = sty === 8 || sty === 12, thin = sty === 11, minimal = sty === 5;
        fs = Math.max(10, Math.min(22, (fs || 16) * .8));
        var col = darkBg ? "#E9EBF5" : "currentColor";
        var out = "<svg viewBox='0 0 " + w.toFixed(0) + " " + h.toFixed(0) + "' width='100%' height='100%' style='color:" + (darkBg ? "#E9EBF5" : "inherit") + "'>", defs = "", uid = "c" + Math.round(Math.random() * 1e8);
        if (grad || shadow) {
            if (grad) pal.forEach(function (p, i) { defs += "<linearGradient id='" + uid + "g" + i + "' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='" + mix(p, "#FFFFFF", .35) + "'/><stop offset='1' stop-color='" + p + "'/></linearGradient>"; });
            if (shadow) defs += "<filter id='" + uid + "s' x='-10%' y='-10%' width='130%' height='130%'><feDropShadow dx='0' dy='2' stdDeviation='2' flood-opacity='.3'/></filter>";
            out += "<defs>" + defs + "</defs>";
        }
        function fill(i) { return grad ? "url(#" + uid + "g" + (i % pal.length) + ")" : outline ? mix(pal[i % pal.length], "#FFFFFF", .75) : pal[i % pal.length]; }
        function stroke(i) { return outline ? " stroke='" + pal[i % pal.length] + "' stroke-width='2'" : ""; }
        var fx = shadow ? " filter='url(#" + uid + "s)'" : "";
        if (darkBg || o.bg) out += "<rect width='" + w + "' height='" + h + "' rx='8' fill='" + (o.bg || (sty === 12 ? "#14162A" : "#1F2238")) + "'/>";
        if (o.border) out += "<rect x='1' y='1' width='" + (w - 2) + "' height='" + (h - 2) + "' rx='8' fill='none' stroke='" + o.border + "' stroke-width='2'/>";
        var top = 10, isPie = /pie|doughnut/.test(c.type), legItems = isPie ? labels : series.map(function (s) { return s.name; });
        if (c.title && o.showTitle) { out += "<text x='" + w / 2 + "' y='" + (fs * 1.3) + "' text-anchor='middle' font-weight='700' font-size='" + fs * 1.2 + "' fill='" + col + "'>" + esc(c.title) + "</text>"; top = fs * 2.2; }
        var showLeg = o.legend !== "none" && (series.length > 1 || isPie), legH = 0, legW = 0, L = 8, R = 8, B = 4;
        if (showLeg) {
            if (o.legend === "l" || o.legend === "r") {
                legW = Math.min(w * .3, fs * 1.6 + Math.max.apply(null, legItems.map(function (n) { return String(n).length; }).concat([4])) * fs * .58);
                var ly0 = top + 6, items = legItems.map(function (n, i) { return "<g transform='translate(0," + (i * fs * 1.5) + ")'><rect width='" + fs * .8 + "' height='" + fs * .8 + "' rx='2' fill='" + pal[i % pal.length] + "'/><text x='" + fs * 1.1 + "' y='" + fs * .75 + "' font-size='" + fs + "' fill='" + col + "'>" + esc(n) + "</text></g>"; }).join("");
                out += "<g transform='translate(" + (o.legend === "l" ? 8 : w - legW) + "," + ly0 + ")'>" + items + "</g>";
                if (o.legend === "l") L += legW; else R += legW;
            } else {
                legH = fs * 1.8; var lx = 0, its = legItems.map(function (n, i) { var it = "<g transform='translate(" + lx + ",0)'><rect width='" + fs * .8 + "' height='" + fs * .8 + "' rx='2' fill='" + pal[i % pal.length] + "'/><text x='" + fs * 1.1 + "' y='" + fs * .75 + "' font-size='" + fs + "' fill='" + col + "'>" + esc(n) + "</text></g>"; lx += fs * 2 + String(n).length * fs * .58; return it; });
                var ly = o.legend === "t" ? top : h - legH + fs * .35; out += "<g transform='translate(" + Math.max(0, (w - lx) / 2) + "," + ly + ")'>" + its.join("") + "</g>";
                if (o.legend === "t") top += legH; else B += legH;
            }
        }
        var tableH = o.table && !isPie ? (series.length + 1) * fs * 1.3 : 0; B += tableH;
        var ph = h - top - B;
        if (isPie) {
            var vals = (series[0] || { values: [] }).values.map(function (v) { return Math.max(0, +v || 0); }), tot = vals.reduce(function (a, b) { return a + b; }, 0) || 1;
            var pw0 = w - L - R, r = Math.min(pw0, ph) / 2 - 6, cx = L + pw0 / 2, cy = top + ph / 2, a0 = -Math.PI / 2;
            vals.forEach(function (v, i) {
                var a1 = a0 + v / tot * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0, ex = sty === 7 ? 6 : 0, am = (a0 + a1) / 2, dx = Math.cos(am) * ex, dy = Math.sin(am) * ex;
                if (v / tot >= .9999) out += "<circle cx='" + cx + "' cy='" + cy + "' r='" + r + "' fill='" + fill(i) + "'" + stroke(i) + fx + "/>";
                else out += "<path d='M" + (cx + dx) + " " + (cy + dy) + "L" + (cx + dx + r * Math.cos(a0)) + " " + (cy + dy + r * Math.sin(a0)) + "A" + r + " " + r + " 0 " + big + " 1 " + (cx + dx + r * Math.cos(a1)) + " " + (cy + dy + r * Math.sin(a1)) + "Z' fill='" + fill(i) + "' stroke='" + (outline ? pal[i % pal.length] : "rgba(255,255,255,.85)") + "' stroke-width='" + (outline ? 2 : 1.5) + "'" + fx + "/>";
                var pct = Math.round(v / tot * 100), rr = o.labels === "out" ? 1.14 : c.type === "doughnut" ? .76 : .64;
                if (pct >= 4 && o.labels !== "none" || (o.labels === "none" && pct >= 5 && !c.opt)) out += "<text x='" + (cx + r * rr * Math.cos(am)) + "' y='" + (cy + r * rr * Math.sin(am) + fs * .35) + "' text-anchor='middle' font-size='" + fs + "' font-weight='700' fill='" + (o.labels === "out" ? col : outline ? pal[i % pal.length] : "#fff") + "'>" + (o.labels === "end" ? fmt(v) : pct + "%") + "</text>";
                a0 = a1;
            });
            if (c.type === "doughnut") out += "<circle cx='" + cx + "' cy='" + cy + "' r='" + r * .52 + "' class='sl-hole'" + (darkBg || o.bg ? " style='fill:" + (o.bg || "#1F2238") + "'" : "") + "/>";
            return out + "</svg>";
        }
        var stacked = /^stacked/.test(c.type), pct100 = c.type === "stacked100", horiz = c.type === "bar" || c.type === "stackedBar", scatter = c.type === "scatter", radar = c.type === "radar";
        var all = [];
        if (stacked) labels.forEach(function (l, i) { var pos = 0, neg = 0; series.forEach(function (s) { var v = +s.values[i] || 0; if (v > 0) pos += v; else neg += v; }); all.push(pos, neg); });
        else series.forEach(function (s) { s.values.forEach(function (v) { all.push(+v || 0); }); });
        if (pct100) all = [100, 0];
        var mx = nice(Math.max.apply(null, all.concat([0]))), mn = Math.min.apply(null, all.concat([0])) < 0 ? -nice(-Math.min.apply(null, all)) : 0;
        if (radar) {
            var rcx = L + (w - L - R) / 2, rcy = top + ph / 2, rr2 = Math.min(w - L - R, ph) / 2 - fs * 1.6, n = Math.max(3, labels.length);
            for (var ring = 1; ring <= 4; ring++) { var pts = []; for (var k = 0; k < n; k++) { var an = -Math.PI / 2 + k * 2 * Math.PI / n; pts.push((rcx + rr2 * ring / 4 * Math.cos(an)).toFixed(1) + "," + (rcy + rr2 * ring / 4 * Math.sin(an)).toFixed(1)); } out += "<polygon points='" + pts.join(" ") + "' fill='none' stroke='" + col + "' stroke-opacity='.18'/>"; }
            labels.forEach(function (l, k) { var an = -Math.PI / 2 + k * 2 * Math.PI / n; out += "<line x1='" + rcx + "' y1='" + rcy + "' x2='" + (rcx + rr2 * Math.cos(an)) + "' y2='" + (rcy + rr2 * Math.sin(an)) + "' stroke='" + col + "' stroke-opacity='.18'/><text x='" + (rcx + (rr2 + fs) * Math.cos(an)) + "' y='" + (rcy + (rr2 + fs) * Math.sin(an) + fs * .3) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='" + col + "'>" + esc(l) + "</text>"; });
            series.forEach(function (s, si) {
                var pts = labels.map(function (l, k) { var an = -Math.PI / 2 + k * 2 * Math.PI / n, v = Math.max(0, (+s.values[k] || 0) / (mx || 1)); return (rcx + rr2 * v * Math.cos(an)).toFixed(1) + "," + (rcy + rr2 * v * Math.sin(an)).toFixed(1); });
                out += "<polygon points='" + pts.join(" ") + "' fill='" + pal[si % pal.length] + "' fill-opacity='.22' stroke='" + pal[si % pal.length] + "' stroke-width='" + (thin ? 1.5 : 2.5) + "'" + fx + "/>";
            });
            return out + "</svg>";
        }
        // names of the bars get the room they need (at most a third of the chart)
        var nameW = horiz && o.axisX ? Math.min(w * .34, Math.max.apply(null, labels.map(function (l) { return String(l).length; }).concat([3])) * fs * .5 + 10) : 0, fits = Math.floor((nameW - 10) / (fs * .47));
        if (horiz && (o.labels === "end" || o.labels === "out")) R += fs * 1.6;
        var left = L + (horiz ? Math.max(4, nameW) : o.axisY ? fs * 3 : 4) + (o.titleY ? fs * 1.4 : 0), bottom = (o.axisX ? fs * 1.8 : 4) + (o.titleX ? fs * 1.4 : 0), pw = w - left - R, py = ph - bottom, nL = Math.max(1, labels.length);
        var scale = function (v) { return (v - mn) / (mx - mn || 1); };
        // scatter: x from the labels (numbers), y from each series
        var xs = scatter ? labels.map(function (l) { return parseFloat(l) || 0; }) : null, xmx = scatter ? nice(Math.max.apply(null, xs.concat([0]))) : 0;
        for (var t = 0; t <= 4; t++) {
            var tv = mn + (mx - mn) * t / 4, lbl = pct100 ? Math.round(tv) + "%" : fmt(tv);
            if (horiz) { var gx = left + pw * t / 4; if (o.gridH && !minimal) out += "<line x1='" + gx + "' y1='" + top + "' x2='" + gx + "' y2='" + (top + py) + "' stroke='" + col + "' stroke-opacity='.15'/>"; if (o.axisY) out += "<text x='" + gx + "' y='" + (top + py + fs * 1.2) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='" + col + "'>" + lbl + "</text>"; }
            else { var gy = top + py - py * t / 4; if (o.gridH && !minimal) out += "<line x1='" + left + "' y1='" + gy + "' x2='" + (left + pw) + "' y2='" + gy + "' stroke='" + col + "' stroke-opacity='.15'" + (thin ? " stroke-dasharray='3 3'" : "") + "/>"; if (o.axisY) out += "<text x='" + (left - 6) + "' y='" + (gy + fs * .32) + "' text-anchor='end' font-size='" + fs * .85 + "' fill='" + col + "'>" + lbl + "</text>"; }
        }
        var band = (horiz ? py : pw) / nL;
        if (o.gridV) for (var v2 = 0; v2 <= nL; v2++) { if (horiz) out += "<line x1='" + left + "' y1='" + (top + band * v2) + "' x2='" + (left + pw) + "' y2='" + (top + band * v2) + "' stroke='" + col + "' stroke-opacity='.1'/>"; else out += "<line x1='" + (left + band * v2) + "' y1='" + top + "' x2='" + (left + band * v2) + "' y2='" + (top + py) + "' stroke='" + col + "' stroke-opacity='.1'/>"; }
        if (o.axisX) {
            if (scatter) for (var t2 = 0; t2 <= 4; t2++) out += "<text x='" + (left + pw * t2 / 4) + "' y='" + (top + py + fs * 1.2) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='" + col + "'>" + fmt(xmx * t2 / 4) + "</text>";
            else labels.forEach(function (l, i) {
                if (horiz) out += "<text x='" + (left - 6) + "' y='" + (top + band * (i + .5) + fs * .32) + "' text-anchor='end' font-size='" + fs * .85 + "' fill='" + col + "'>" + esc(String(l).length > fits ? String(l).slice(0, Math.max(3, fits - 1)) + "…" : l) + "</text>";
                else out += "<text x='" + (left + band * (i + .5)) + "' y='" + (top + py + fs * 1.2) + "' text-anchor='middle' font-size='" + fs * .85 + "' fill='" + col + "'>" + esc(l) + "</text>";
            });
            out += "<line x1='" + left + "' y1='" + (top + py) + "' x2='" + (left + pw) + "' y2='" + (top + py) + "' stroke='" + col + "' stroke-opacity='.35'/>";
        }
        if (o.titleX) out += "<text x='" + (left + pw / 2) + "' y='" + (top + py + bottom - fs * .3) + "' text-anchor='middle' font-size='" + fs * .9 + "' font-weight='600' fill='" + col + "'>" + esc(o.titleX) + "</text>";
        if (o.titleY) out += "<text transform='translate(" + (L + fs) + "," + (top + py / 2) + ") rotate(-90)' text-anchor='middle' font-size='" + fs * .9 + "' font-weight='600' fill='" + col + "'>" + esc(o.titleY) + "</text>";
        if (o.plot) out = out.replace("<line", "<rect x='" + left + "' y='" + top + "' width='" + pw + "' height='" + py + "' fill='" + o.plot + "'/><line");
        function label(x, y, v, anchor) { if (o.labels === "none") return ""; return "<text x='" + x + "' y='" + y + "' text-anchor='" + (anchor || "middle") + "' font-size='" + fs * .8 + "' font-weight='600' fill='" + (o.labels === "in" && !outline ? "#fff" : col) + "'>" + fmt(v) + (pct100 ? "%" : "") + "</text>"; }
        var lineTypes = c.type === "line" || c.type === "area" || scatter;
        series.forEach(function (s, si) {
            var asLine = lineTypes || (c.type === "combo" && si > 0);
            if (asLine) {
                var pts = s.values.map(function (v, i) { return [scatter ? left + pw * (xs[i] || 0) / (xmx || 1) : left + band * (i + .5), top + py - py * scale(+v || 0), +v || 0]; });
                if (!pts.length) return;
                var d = pts.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("");
                if (c.type === "area") out += "<path d='" + d + "L" + pts[pts.length - 1][0] + " " + (top + py - py * scale(0)) + "L" + pts[0][0] + " " + (top + py - py * scale(0)) + "Z' fill='" + fill(si) + "' fill-opacity='" + (grad ? 1 : .35) + "'/>";
                if (!scatter) out += "<path d='" + d + "' fill='none' stroke='" + pal[si % pal.length] + "' stroke-width='" + (thin ? 1.6 : sty === 7 ? 4.5 : 3) + "' stroke-linejoin='round'" + fx + "/>";
                pts.forEach(function (p) { out += "<circle cx='" + p[0] + "' cy='" + p[1] + "' r='" + (scatter ? 5 : thin ? 2.5 : 4) + "' fill='" + (outline ? "#fff" : pal[si % pal.length]) + "'" + (outline ? " stroke='" + pal[si % pal.length] + "' stroke-width='2'" : "") + "/>" + label(p[0], p[1] - fs * .6, p[2]); });
                if (o.trend && pts.length > 1) { var n2 = pts.length, sx = 0, sy = 0, sxy = 0, sxx = 0; pts.forEach(function (p) { sx += p[0]; sy += p[1]; sxy += p[0] * p[1]; sxx += p[0] * p[0]; }); var m = (n2 * sxy - sx * sy) / (n2 * sxx - sx * sx || 1), q = (sy - m * sx) / n2; out += "<line x1='" + pts[0][0] + "' y1='" + (m * pts[0][0] + q) + "' x2='" + pts[n2 - 1][0] + "' y2='" + (m * pts[n2 - 1][0] + q) + "' stroke='" + pal[si % pal.length] + "' stroke-width='1.5' stroke-dasharray='6 4'/>"; }
                return;
            }
            var k = stacked ? 1 : Math.max(1, c.type === "combo" ? 1 : series.length), bw = band * (sty === 11 ? .5 : .72) / k;
            s.values.forEach(function (v, i) {
                v = +v || 0; var lo, hi;
                if (stacked) {
                    var tot = 0, below = 0; series.forEach(function (s2, j) { var x = +s2.values[i] || 0; tot += Math.abs(x); if (j < si) below += x; });
                    if (pct100) { below = below / (tot || 1) * 100; v = v / (tot || 1) * 100; }
                    lo = scale(below); hi = scale(below + v); if (lo > hi) { var tmp = lo; lo = hi; hi = tmp; }
                } else { lo = Math.min(scale(v), scale(0)); hi = Math.max(scale(v), scale(0)); }
                var off = stacked || c.type === "combo" ? 0 : bw * si;
                if (horiz) { var rx = left + pw * lo, ry = top + band * i + band * .14 + off, rw = Math.max(1, pw * (hi - lo)), rh = bw * .92; out += "<rect x='" + rx + "' y='" + ry + "' width='" + rw + "' height='" + rh + "' rx='" + round + "' fill='" + fill(si) + "'" + stroke(si) + fx + "/>" + label(rx + rw + (o.labels === "end" || o.labels === "out" ? 4 : -4), ry + rh / 2 + fs * .3, v, o.labels === "in" ? "end" : "start"); }
                else { var bx = left + band * i + band * .14 + off, by = top + py - py * hi, bww = bw * .92, bh = Math.max(1, py * (hi - lo)); out += "<rect x='" + bx + "' y='" + by + "' width='" + bww + "' height='" + bh + "' rx='" + round + "' fill='" + fill(si) + "'" + stroke(si) + fx + "/>" + label(bx + bww / 2, o.labels === "in" ? by + fs * 1.1 : by - 4, v); }
            });
        });
        if (tableH) {
            var ty = h - tableH - 2, cw = pw / nL;
            series.forEach(function (s, si) {
                out += "<rect x='" + (L) + "' y='" + (ty + (si + 1) * fs * 1.3 - fs) + "' width='" + fs * .7 + "' height='" + fs * .7 + "' fill='" + pal[si % pal.length] + "'/>";
                s.values.forEach(function (v, i) { out += "<text x='" + (left + cw * (i + .5)) + "' y='" + (ty + (si + 1) * fs * 1.3) + "' text-anchor='middle' font-size='" + fs * .8 + "' fill='" + col + "'>" + fmt(+v || 0) + "</text>"; });
            });
            out += "<line x1='" + L + "' y1='" + (ty + fs * .25) + "' x2='" + (w - R) + "' y2='" + (ty + fs * .25) + "' stroke='" + col + "' stroke-opacity='.25'/>";
        }
        return out + "</svg>";
    };

    // ------------------------------------------------------------ the ribbon
    function ch() { var b = SL.box(); return b && b.kind === "chart" ? b : null; }
    function setOpt(fn) { var b = ch(); if (!b) { VK.toast("Select a chart first."); return; } SL.mark(); var c = b.chart = b.chart || {}; c.opt = c.opt || {}; fn(c.opt, c); SL.commit(); }
    on("chEl", function (arg) {
        setOpt(function (o, c) {
            var p = arg.split(":"), k = p[0], v = p.slice(1).join(":");
            if (k === "legend") { o.legend = v; c.legend = v !== "none"; }
            else if (k === "labels") o.labels = v;
            else if (k === "title") { o.showTitle = v !== "0"; if (v !== "0" && !c.title) c.title = "Chart title"; }
            else if (k === "titleX" || k === "titleY") { if (v === "0") delete o[k]; else o[k] = k === "titleX" ? "Axis title" : "Axis title"; }
            else o[k] = v === "1";
        });
    });
    on("chAxisTitle", function (k) { var b = ch(); if (!b) return; var o = SL.chartOpt(b.chart || {}); SL.ask(k === "titleX" ? "Horizontal axis title" : "Vertical axis title", "Leave empty to remove it", o[k] || "", function (v) { setOpt(function (oo) { if (v) oo[k] = v; else delete oo[k]; }); }); });
    on("chTitle", function () { var b = ch(); if (!b) return; SL.ask("Chart title", "Leave empty to remove it", (b.chart || {}).title || "", function (v) { setOpt(function (o, c) { c.title = v; o.showTitle = !!v; }); }); });
    var LAYOUTS = [
        { name: "Title and legend below", legend: "b", labels: "none", gridH: true, axisX: true, axisY: true, showTitle: true },
        { name: "Legend on the right", legend: "r", labels: "none", gridH: true, axisX: true, axisY: true, showTitle: true },
        { name: "Values on the bars", legend: "t", labels: "end", gridH: false, axisX: true, axisY: false, showTitle: true },
        { name: "Values inside, no grid", legend: "b", labels: "in", gridH: false, axisX: true, axisY: false, showTitle: true },
        { name: "Grid both ways", legend: "b", labels: "none", gridH: true, gridV: true, axisX: true, axisY: true, showTitle: true },
        { name: "With a data table", legend: "none", labels: "none", gridH: true, axisX: true, axisY: true, table: true, showTitle: true },
        { name: "Axis titles", legend: "r", labels: "none", gridH: true, axisX: true, axisY: true, titleX: "Axis title", titleY: "Axis title", showTitle: true },
        { name: "Bare", legend: "none", labels: "none", gridH: false, axisX: true, axisY: false, showTitle: false },
        { name: "Values and legend left", legend: "l", labels: "end", gridH: true, axisX: true, axisY: true, showTitle: true },
        { name: "Trend lines", legend: "b", labels: "none", gridH: true, axisX: true, axisY: true, trend: true, showTitle: true }
    ];
    function sample(type) { return { type: type || "column", title: "", labels: ["A", "B", "C", "D"], series: [{ name: "One", values: [4, 6, 5, 8] }, { name: "Two", values: [3, 4, 6, 5] }] }; }
    function thumb(c, w, h) { return SL.chartSvg(c, w || 96, h || 64, 9); }
    on("chLayouts", function () {
        var b = ch(); if (!b) { VK.toast("Select a chart first."); return; }
        var a = document.querySelector('.vk-ribbon-panel:not([hidden]) [data-cmd="chLayouts"]'), t = (b.chart || {}).type;
        SL.popover(a, "<div class='sl-pop-h'>Quick layout</div><div class='sl-chg-grid'>" + LAYOUTS.map(function (l, i) { var c = sample(t); c.title = l.showTitle ? "Title" : ""; c.opt = Object.assign({ style: (b.chart.opt || {}).style, colors: (b.chart.opt || {}).colors }, l); return "<button type='button' class='sl-chg' data-cmd='chLayout' data-arg='" + i + "' title='" + esc(l.name) + "'>" + thumb(c) + "</button>"; }).join("") + "</div>", "sl-optpop sl-chpop");
    });
    on("chLayout", function (i) { var l = LAYOUTS[+i]; if (!l) return; setOpt(function (o, c) { ["legend", "labels", "gridH", "gridV", "axisX", "axisY", "table", "titleX", "titleY", "trend", "showTitle"].forEach(function (k) { if (k in l) o[k] = l[k]; else delete o[k]; }); c.legend = l.legend !== "none"; if (l.showTitle && !c.title) c.title = "Chart title"; }); });
    var STYLES = ["Flat", "Rounded bars", "Soft gradient", "Outlined", "Square and minimal", "Shadowed", "Bold and exploded", "Dark card", "Gradient with shadow", "Outlined, light", "Thin lines", "Midnight"];
    function drawStyles() {
        var el = document.getElementById("chStyleStrip"), b = ch(); if (!el) return;
        var t = b ? (b.chart || {}).type : "column", cs = b ? (b.chart.opt || {}).colors : "c1";
        el.innerHTML = "<div class='sl-strip-tiles'>" + STYLES.slice(0, 6).map(function (n, i) { var c = sample(t); c.opt = { style: i + 1, colors: cs, legend: "none", axisY: false }; return "<button type='button' class='sl-chs' data-cmd='chStyle' data-arg='" + (i + 1) + "' title='" + n + "'>" + thumb(c, 64, 46) + "</button>"; }).join("") +
            "</div><div class='sl-strip-nav'><button type='button' data-cmd='chStyles' title='All chart styles'><i class='fa fa-caret-down'></i><i class='fa fa-minus sl-more-bar'></i></button></div>";
    }
    on("chStyles", function () {
        var b = ch(); if (!b) return; var a = document.querySelector('.vk-ribbon-panel:not([hidden]) #chStyleStrip');
        SL.popover(a, "<div class='sl-pop-h'>Chart styles</div><div class='sl-chg-grid g4'>" + STYLES.map(function (n, i) { var c = sample(b.chart.type); c.opt = { style: i + 1, colors: (b.chart.opt || {}).colors, legend: "none", axisY: false }; return "<button type='button' class='sl-chg' data-cmd='chStyle' data-arg='" + (i + 1) + "' title='" + n + "'>" + thumb(c, 110, 72) + "</button>"; }).join("") + "</div>", "sl-optpop sl-chpop");
    });
    on("chStyle", function (n) { setOpt(function (o) { o.style = +n; }); });
    on("chColors", function () {
        var b = ch(); if (!b) { VK.toast("Select a chart first."); return; }
        var a = document.querySelector('.vk-ribbon-panel:not([hidden]) [data-cmd="chColors"]'), h = "<div class='sl-pop-h'>Colourful</div>";
        function row(k, n) { var cs = colors({ colors: k }); return "<button type='button' class='sl-chcol' data-cmd='chColor' data-arg='" + k + "' title='" + n + "'>" + cs.slice(0, 6).map(function (c) { return "<i style='background:" + c + "'></i>"; }).join("") + "</button>"; }
        h += row("c1", "Theme colours") + row("c2", "Colourful, shifted") + row("c3", "Colourful, mixed") + row("c4", "Muted with accents") + "<div class='sl-pop-h'>One colour</div>";
        for (var i = 0; i < 7; i++) h += row("m" + i, "Shades of accent " + (i + 1));
        SL.popover(a, h, "sl-optpop sl-chpop");
    });
    on("chColor", function (k) { setOpt(function (o) { o.colors = k; }); });
    on("chSwitch", function () {
        setOpt(function (o, c) {
            var L = c.labels || [], S = c.series || [];
            var ns = L.map(function (l, i) { return { name: l, values: S.map(function (s) { return s.values[i]; }) }; });
            c.labels = S.map(function (s) { return s.name; }); c.series = ns;
        });
    });
    on("chType", function (t) { setOpt(function (o, c) { c.type = t; }); });
    on("chFill", function (v) { setOpt(function (o) { if (v === "none") delete o.bg; else o.bg = v; }); });
    on("chPlotFill", function (v) { setOpt(function (o) { if (v === "none") delete o.plot; else o.plot = v; }); });
    on("chBorder", function (v) { setOpt(function (o) { if (v === "none") delete o.border; else o.border = v; }); });
    on("chFont", function (v) { var b = ch(); if (!b) return; SL.mark(); if (v === "auto") delete b.color; else b.color = v; SL.commit(); });
    on("chFontSize", function (d) { var b = ch(); if (!b) return; SL.mark(); b.fontSize = Math.max(8, Math.min(40, (b.fontSize || 16) + (+d))); SL.commit(); });
    on("chReset", function () { setOpt(function (o, c) { delete c.opt; }); });

    var sig = "";
    SL.refreshers.push(function () {
        var b = ch(), s = b ? JSON.stringify([b.chart.type, (b.chart.opt || {}).colors]) + SL.palette().join() : "-";
        if (s !== sig) { sig = s; drawStyles(); }
        if (!b) return; var o = opt(b.chart || {});
        ["gridH", "gridV", "axisX", "axisY", "table", "trend"].forEach(function (k) { document.querySelectorAll('[data-cmd="chToggle"][data-arg="' + k + '"]').forEach(function (x) { x.classList.toggle("on", !!o[k]); var i = x.querySelector("input"); if (i) i.checked = !!o[k]; }); });
    });
    on("chToggle", function (k) { setOpt(function (o) { var cur = opt({ opt: o }); o[k] = !cur[k]; }); });
    drawStyles();

    // ------------------------------------------------------------ export: the same choices for PowerPoint's own chart
    var prevKinds = SL.exportKinds || {}; SL.exportKinds = prevKinds;
    prevKinds.chart = function (x) {
        var b = x.b, c = b.chart || {}, o = opt(c), T = x.pptx.ChartType, hex = x.hex;
        var map = { column: T.bar, bar: T.bar, stacked: T.bar, stacked100: T.bar, stackedBar: T.bar, line: T.line, area: T.area, pie: T.pie, doughnut: T.doughnut, scatter: T.scatter, radar: T.radar, combo: T.bar };
        var type = map[c.type] || T.bar, labels = c.labels || [];
        var data = (c.series || []).map(function (s) { return { name: s.name, labels: labels, values: (s.values || []).map(function (v) { return +v || 0; }) }; });
        if (/pie|doughnut/.test(c.type)) data = data.slice(0, 1);
        if (c.type === "scatter") data = [{ name: "X", values: labels.map(function (l) { return parseFloat(l) || 0; }) }].concat(data);
        var tc = hex(b.color, hex(x.th.text)), cs = Math.max(8, Math.round(Math.max(6, Math.round((b.fontSize || 16) * x.ppx)) * .75));
        var pos = { b: "b", t: "t", l: "l", r: "r" }[o.legend];
        var co = Object.assign({}, x.common, {
            barDir: c.type === "bar" || c.type === "stackedBar" ? "bar" : "col", barGrouping: c.type === "stacked100" ? "percentStacked" : /^stacked/.test(c.type) ? "stacked" : "clustered", barGapWidthPct: 60,
            chartColors: colors(o).map(function (p) { return hex(p); }),
            showLegend: !!pos && (data.length > 1 || /pie|doughnut/.test(c.type)), legendPos: pos || "b", legendFontSize: cs, legendColor: tc,
            showTitle: !!c.title && o.showTitle, title: c.title || "", titleFontSize: Math.round(cs * 1.2), titleColor: tc,
            catAxisHidden: !o.axisX, valAxisHidden: !o.axisY, catAxisLabelColor: tc, valAxisLabelColor: tc, catAxisLabelFontSize: cs, valAxisLabelFontSize: cs,
            valGridLine: o.gridH ? { color: "D0D3DE", style: "solid", size: .5 } : { style: "none" }, catGridLine: o.gridV ? { color: "E3E5EE", style: "solid", size: .5 } : { style: "none" },
            showCatAxisTitle: !!o.titleX, catAxisTitle: o.titleX || "", showValAxisTitle: !!o.titleY, valAxisTitle: o.titleY || "",
            showValue: o.labels !== "none" && !/pie|doughnut/.test(c.type), showPercent: /pie|doughnut/.test(c.type) && (o.labels !== "none" || !c.opt), dataLabelColor: o.labels === "in" ? "FFFFFF" : tc, dataLabelFontSize: cs,
            dataLabelPosition: { "in": "inEnd", out: "outEnd", end: "outEnd" }[o.labels] || undefined, holeSize: 52, showDataTable: o.table,
            fill: o.bg ? hex(o.bg) : undefined, plotArea: o.plot ? { fill: { color: hex(o.plot) } } : undefined, border: o.border ? { pt: 1.5, color: hex(o.border) } : undefined
        });
        if (/pie|doughnut|radar/.test(c.type)) { delete co.barDir; delete co.barGrouping; }
        delete co.rotate;
        if (c.type === "combo" && data.length > 1) {
            x.slide.addChart([{ type: T.bar, data: [data[0]], options: { chartColors: [co.chartColors[0]], barGrouping: "clustered" } }, { type: T.line, data: data.slice(1), options: { chartColors: co.chartColors.slice(1), secondaryValAxis: false } }], co);
            return;
        }
        x.slide.addChart(type, data, co);
    };
})();

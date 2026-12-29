/* Ananta Canvas · exact geometry: lines, arcs and outlines kept as corner points with a bend, and the sums behind drafting
   (crossings, trim, extend, offset, round corners, hatching). Nothing here touches the screen.
   An outline is { p: [[x, y, b], ...], c: closed }. b bends the way to the next point into an arc: the tangent of a quarter of its angle. ES5. */
(function () {
    "use strict";
    var CV = window.CV, X = CV.exact = {}, PI = Math.PI, EPS = 1e-6;
    function r4(n) { return Math.round(n * 1e4) / 1e4; }
    function dist(a, b) { return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1])); }
    X.dist = dist; X.r4 = r4;

    // ------------------------------------------------------------ one step: straight, or an arc
    /** A step from a to b with bend k. For arcs: centre c, radius r, start angle a0 and sweep sw (radians). */
    function seg(a, b, k) {
        var s = { a: [a[0], a[1]], b: [b[0], b[1]], k: k || 0 }, d = dist(a, b);
        if (Math.abs(s.k) < 1e-7 || d < EPS) { s.k = 0; s.len = d; return s; }
        var q = (1 - k * k) / (4 * k); s.c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * q, (a[1] + b[1]) / 2 + (b[0] - a[0]) * q]; s.r = Math.abs(d * (1 + k * k) / (4 * k)); s.a0 = Math.atan2(a[1] - s.c[1], a[0] - s.c[0]); s.sw = 4 * Math.atan(k); s.len = s.r * Math.abs(s.sw);
        return s;
    }
    X.seg = seg;
    X.segs = function (e) { var o = [], n = e.p.length; for (var i = 0; i < (e.c ? n : n - 1); i++) { var a = e.p[i], b = e.p[(i + 1) % n]; o.push(seg(a, b, a[2] || 0)); } return o; };
    /** The point at share t of a step. */
    function at(s, t) { if (!s.k) return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]; var a = s.a0 + s.sw * t; return [s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]; }
    X.at = at;
    /** Which way a step runs at share t. */
    function dir(s, t) { if (!s.k) { var d = s.len || 1; return [(s.b[0] - s.a[0]) / d, (s.b[1] - s.a[1]) / d]; } var a = s.a0 + s.sw * t, g = s.sw > 0 ? 1 : -1; return [-Math.sin(a) * g, Math.cos(a) * g]; }
    X.dir = dir;
    /** The share of a step that lies nearest to a point. open = also before the start and after the end. */
    function shareOf(s, p, open) {
        var t; if (!s.k) { var dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], n = dx * dx + dy * dy; t = n < EPS * EPS ? 0 : ((p[0] - s.a[0]) * dx + (p[1] - s.a[1]) * dy) / n; return open ? t : Math.max(0, Math.min(1, t)); }
        var a = Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.a0, f = 2 * PI / Math.abs(s.sw); t = a / s.sw; t = t - Math.floor(t / f) * f; if (f - t < 1e-9) t = 0;
        if (t <= 1 + 1e-9) return Math.min(t, 1); var after = t - 1, before = f - t; return open ? (after < before ? t : t - f) : after < before ? 1 : 0;
    }
    X.shareOf = shareOf;
    function near(s, p) { var t = shareOf(s, p), q = at(s, t); return { t: t, p: q, d: dist(p, q) }; }
    X.near = near;
    /** Nearest place on an outline: { u: step number + share, p, d, i } */
    X.nearest = function (e, p) { var best = null; X.segs(e).forEach(function (s, i) { var n = near(s, p); if (!best || n.d < best.d - 1e-9) best = { u: i + n.t, p: n.p, d: n.d, i: i }; }); return best; };

    // ------------------------------------------------------------ crossings
    /** Where two steps cross: [[x, y, share on s, share on q], ...]. wide: "s" lets s run on for ever, "q" the other, "sq" both. */
    X.cross = function (s, q, wide) {
        wide = wide || ""; var pts = [], out = [];
        if (!s.k && !q.k) {
            var a = s.b[0] - s.a[0], b = s.b[1] - s.a[1], c = q.b[0] - q.a[0], d = q.b[1] - q.a[1], z = a * d - b * c; if (Math.abs(z) < 1e-9 * Math.max(1, s.len * q.len)) return [];
            var t = ((q.a[0] - s.a[0]) * d - (q.a[1] - s.a[1]) * c) / z; pts.push([s.a[0] + a * t, s.a[1] + b * t]);
        } else if (s.k && q.k) {
            var D = dist(s.c, q.c); if (D < EPS || D > s.r + q.r + EPS || D < Math.abs(s.r - q.r) - EPS) return [];
            var m = (s.r * s.r - q.r * q.r + D * D) / (2 * D), h = Math.sqrt(Math.max(0, s.r * s.r - m * m)), ux = (q.c[0] - s.c[0]) / D, uy = (q.c[1] - s.c[1]) / D, mx = s.c[0] + ux * m, my = s.c[1] + uy * m;
            pts.push([mx - uy * h, my + ux * h]); if (h > 1e-4) pts.push([mx + uy * h, my - ux * h]);
        } else {
            var L = s.k ? q : s, A = s.k ? s : q, lx = L.b[0] - L.a[0], ly = L.b[1] - L.a[1], n = L.len || 1; lx /= n; ly /= n; var px = A.c[0] - L.a[0], py = A.c[1] - L.a[1], w = px * lx + py * ly, off = Math.abs(px * ly - py * lx); if (off > A.r + EPS) return [];
            var g = Math.sqrt(Math.max(0, A.r * A.r - off * off)); pts.push([L.a[0] + lx * (w - g), L.a[1] + ly * (w - g)]); if (g > 1e-4) pts.push([L.a[0] + lx * (w + g), L.a[1] + ly * (w + g)]);
        }
        pts.forEach(function (p) { var ts = shareOf(s, p, true), tq = shareOf(q, p, true), e = 1e-6; if (wide.indexOf("s") < 0 && (ts < -e || ts > 1 + e)) return; if (wide.indexOf("q") < 0 && (tq < -e || tq > 1 + e)) return; out.push([p[0], p[1], ts, tq]); });
        return out;
    };

    // ------------------------------------------------------------ pieces of an outline
    function bend(s, t0, t1) { return s.k ? Math.tan(s.sw * (t1 - t0) / 4) : 0; }
    /** The piece from u0 to u1 (step number + share). On a closed outline it may run past the start. */
    X.piece = function (e, u0, u1) {
        var S = X.segs(e), n = S.length, out = []; if (e.c && u1 <= u0) u1 += n; var i = Math.floor(u0 + 1e-9), t = Math.max(0, u0 - i), guard = 0;
        while (guard++ < 5000) { var s = S[i % n], end = Math.min(1, u1 - i), p = at(s, t); if (end - t > 1e-9) out.push([p[0], p[1], bend(s, t, end)]); if (i + 1 >= u1 - 1e-9 || end < 1) { var q = at(s, end); out.push([q[0], q[1], 0]); break; } i++; t = 0; }
        return out.length > 1 ? { p: out, c: 0 } : null;
    };
    /** Takes away the piece round a click, up to the nearest crossings. others = steps that cut. Gives the outlines left, or null when nothing crosses it. */
    X.trim = function (e, others, click) {
        var S = X.segs(e), n = S.length, cuts = [], u = X.nearest(e, click).u;
        S.forEach(function (s, i) { others.forEach(function (q) { X.cross(s, q).forEach(function (c) { cuts.push(i + Math.max(0, Math.min(1, c[2]))); }); }); S.forEach(function (q, j) { if (j <= i + 1 && !(j < i - 1) || e.c && (i + 1) % n === j || e.c && (j + 1) % n === i || Math.abs(i - j) < 2) return; X.cross(s, q).forEach(function (c) { cuts.push(i + c[2]); }); }); });
        cuts.sort(function (a, b) { return a - b; }); cuts = cuts.filter(function (c, i) { return !i || c - cuts[i - 1] > 1e-6; });
        if (e.c) { if (cuts.length > 1 && cuts[0] < 1e-6 && n - cuts[cuts.length - 1] < 1e-6) cuts.pop(); if (cuts.length < 2) return null; var lo = null, hi = null; cuts.forEach(function (c) { if (c <= u) lo = c; }); cuts.forEach(function (c) { if (hi == null && c > u) hi = c; }); if (lo == null) lo = cuts[cuts.length - 1]; if (hi == null) hi = cuts[0]; var one = X.piece(e, hi, lo), all = one ? [one] : []; all.gone = X.piece(e, lo, hi); return all; }
        var a = 0, b = n; cuts.forEach(function (c) { if (c <= u && c > 1e-6) a = c; }); for (var i = cuts.length - 1; i >= 0; i--) if (cuts[i] > u && cuts[i] < n - 1e-6) b = cuts[i]; if (a === 0 && b === n) return null;
        var out = []; if (a > 1e-6) out.push(X.piece(e, 0, a)); if (b < n - 1e-6) out.push(X.piece(e, b, n)); out = out.filter(Boolean); out.gone = X.piece(e, a, b); return out;
    };
    /** Makes the end nearest to a click longer until it meets something. */
    X.extend = function (e, others, click) {
        if (e.c) return null; var S = X.segs(e), n = S.length, front = X.nearest(e, click).u < n / 2, s = front ? S[0] : S[n - 1], best = null;
        others.forEach(function (q) { X.cross(s, q, "s").forEach(function (c) { var over = front ? -c[2] : c[2] - 1; if (over > 1e-6 && (best == null || over < best)) best = over; }); });
        if (best == null && s.k) return null; if (best == null) return null;
        var p = e.p.map(function (q) { return q.slice(); }), to = at(s, front ? -best : 1 + best); if (front) { p[0] = [to[0], to[1], bend(s, -best, 1)]; } else { p[n - 1][2] = bend(s, 0, 1 + best); p[n] = [to[0], to[1], 0]; } return { p: p, c: 0 };
    };
    /** Longer (or shorter, below 0) by a length at the end nearest to a click. */
    X.lengthen = function (e, by, click) { var S = X.segs(e), n = S.length, front = X.nearest(e, click).u < n / 2, s = front ? S[0] : S[n - 1], f = by / s.len; if (f <= -1) return null; var p = e.p.map(function (q) { return q.slice(); }), to = at(s, front ? -f : 1 + f); if (front) p[0] = [to[0], to[1], bend(s, -f, 1)]; else { p[n - 1][2] = bend(s, 0, 1 + f); p[n] = [to[0], to[1], 0]; } return { p: p, c: 0 }; };

    /** The same outline at a distance. d above 0 goes to the right of the way it runs (seen on the page). */
    X.offset = function (e, d) {
        var S = X.segs(e), o = []; S.forEach(function (s) {
            if (s.len < EPS) return;
            if (!s.k) { var u = dir(s, 0), nx = -u[1] * d, ny = u[0] * d; o.push(seg([s.a[0] + nx, s.a[1] + ny], [s.b[0] + nx, s.b[1] + ny], 0)); }
            else { var r = s.r + (s.sw > 0 ? -d : d); if (r < 1e-3) return; var k = r / s.r; o.push(seg([s.c[0] + (s.a[0] - s.c[0]) * k, s.c[1] + (s.a[1] - s.c[1]) * k], [s.c[0] + (s.b[0] - s.c[0]) * k, s.c[1] + (s.b[1] - s.c[1]) * k], s.k)); }
        });
        if (!o.length) return null; var n = o.length, cut = [];
        if (n === 1) return { p: [[o[0].a[0], o[0].a[1], o[0].k], [o[0].b[0], o[0].b[1], 0]], c: 0 };
        for (var i = 0; i < (e.c ? n : n - 1); i++) { var s = o[i], q = o[(i + 1) % n], best = null; if (dist(s.b, q.a) < 1e-4) { cut[i] = [s.b, 1, 0]; continue; } X.cross(s, q, "sq").forEach(function (c) { var g = dist(c, s.b) + dist(c, q.a); if (!best || g < best[3]) best = [[c[0], c[1]], c[2], c[3], g]; }); cut[i] = best && best[3] < Math.abs(d) * 24 ? best : null; }
        var p = [];
        for (i = 0; i < n; i++) { var c0 = i || e.c ? cut[(i - 1 + n) % n] : null, c1 = cut[i], t0 = c0 ? c0[2] : 0, t1 = i < n - 1 || e.c ? (c1 ? c1[1] : 1) : 1; if (t1 - t0 < 1e-6 && n > 2) continue; var a = at(o[i], t0), b = at(o[i], t1); p.push([a[0], a[1], bend(o[i], t0, t1)]); if (!c1 || !e.c && i === n - 1) p.push([b[0], b[1], 0]); }
        if (p.length < 2) return null; if (e.c) { var A0 = X.area(e), A1 = X.area({ p: p, c: 1 }); if (A0 * A1 <= 0) return null; } return { p: p, c: e.c };
    };
    /** Which side of an outline a point is on: 1 = right of the way it runs, -1 = left. */
    X.side = function (e, p) { var n = X.nearest(e, p), S = X.segs(e), s = S[n.i], t = n.u - n.i, u = dir(s, t), z = u[0] * (p[1] - n.p[1]) - u[1] * (p[0] - n.p[0]); if (Math.abs(t) < 1e-6 || Math.abs(t - 1) < 1e-6) { var o = S[(n.i + (t < .5 ? S.length - 1 : 1)) % S.length]; if (e.c || S.length > 1) { var v = dir(o, t < .5 ? 1 : 0); z = (u[0] + v[0]) * (p[1] - n.p[1]) - (u[1] + v[1]) * (p[0] - n.p[0]); } } return z >= 0 ? 1 : -1; };

    /** Rounds (r) or cuts (r, flat) the corner at point i between two straight steps. */
    X.corner = function (e, i, r, flat) {
        var n = e.p.length; if (!e.c && (i <= 0 || i >= n - 1)) return null; var a = e.p[(i - 1 + n) % n], b = e.p[i], c = e.p[(i + 1) % n]; if (a[2] || b[2]) return null; var q = corner3(a, b, c, r, flat); if (!q) return null;
        var p = e.p.map(function (x) { return x.slice(); }); p.splice(i, 1, q[0], q[1]); return { p: p, c: e.c };
    };
    function corner3(a, b, c, r, flat) {
        var la = dist(a, b), lc = dist(b, c); if (la < EPS || lc < EPS) return null; var u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc], co = u[0] * v[0] + u[1] * v[1], th = Math.acos(Math.max(-1, Math.min(1, co))); if (th < 1e-3 || PI - th < 1e-3) return null;
        var t = flat ? r : r / Math.tan(th / 2); if (t > la + 1e-6 || t > lc + 1e-6) return null; var z = u[0] * v[1] - u[1] * v[0], k = flat ? 0 : Math.tan((PI - th) / 4) * (z > 0 ? -1 : 1);
        return [[b[0] + u[0] * t, b[1] + u[1] * t, k], [b[0] + v[0] * t, b[1] + v[1] * t, 0]];
    }
    X.corners = function (e, r, flat) { var i = 0, k = 0, cur = e, was; for (var g = 0; g < 600 && i < cur.p.length; g++) { was = X.corner(cur, i, r, flat); if (was) { cur = was; i += 2; k++; } else i++; } return k ? cur : null; };
    /** Joins two loose lines with a rounded or cut corner. Clicks say which parts stay. */
    X.meet = function (e1, p1, e2, p2, r, flat) {
        function pick(e, p) { var S = X.segs(e), n = X.nearest(e, p); return { s: S[n.i], i: n.i, t: n.u - n.i, n: S.length }; }
        var A = pick(e1, p1), B = pick(e2, p2); if (A.s.k || B.s.k || e1.c || e2.c) return null; var c = X.cross(A.s, B.s, "sq")[0]; if (!c) return null; var ta = c[2], tb = c[3], o = [c[0], c[1]];
        var keepA = A.t < ta, keepB = B.t < tb, a = keepA ? X.piece(e1, 0, A.i + .000001 + 0) : null, far1 = keepA ? A.s.a : A.s.b, far2 = keepB ? B.s.a : B.s.b, q = r > 0 ? corner3(far1, o, far2, r, flat) : [[o[0], o[1], 0]]; if (!q) return null;
        var left = keepA ? e1.p.slice(0, A.i + 1) : rev({ p: e1.p.slice(A.i + 1), c: 0 }).p, right = keepB ? rev({ p: e2.p.slice(0, B.i + 1), c: 0 }).p : e2.p.slice(B.i + 1); a = null; left = left.map(function (x) { return x.slice(); }); left[left.length - 1][2] = 0; return { p: left.concat(q, right.map(function (x) { return x.slice(); })), c: 0 };
    };
    function rev(e) { var n = e.p.length, p = []; for (var i = n - 1; i >= 0; i--) p.push([e.p[i][0], e.p[i][1], e.c ? -(e.p[(i - 1 + n) % n][2] || 0) : i ? -(e.p[i - 1][2] || 0) : 0]); return { p: p, c: e.c }; }
    X.rev = rev;
    /** Joins outlines whose ends touch. Gives fewer, longer outlines. */
    X.joinAll = function (list, tol) {
        tol = tol || .5; var open = list.filter(function (e) { return !e.c; }), shut = list.filter(function (e) { return e.c; }), hit = true;
        while (hit) { hit = false; for (var i = 0; i < open.length && !hit; i++) for (var j = i + 1; j < open.length && !hit; j++) { var a = open[i], b = open[j], A = a.p, B = b.p, e = function (x, y) { return dist(x, y) <= tol; }; if (e(A[A.length - 1], B[0])) hit = [a, b]; else if (e(A[A.length - 1], B[B.length - 1])) hit = [a, rev(b)]; else if (e(A[0], B[B.length - 1])) hit = [b, a]; else if (e(A[0], B[0])) hit = [rev(a), b]; if (hit) { open.splice(j, 1); open[i] = { p: hit[0].p.slice(0, -1).concat(hit[1].p), c: 0 }; } } }
        open = open.map(function (e) { var n = e.p.length; if (n > 2 && dist(e.p[0], e.p[n - 1]) <= tol) return { p: e.p.slice(0, -1), c: 1 }; return e; }); return shut.concat(open);
    };
    /** Two pieces at a point. */
    X.cut = function (e, u) { var n = X.segs(e).length; if (e.c) { var q = X.piece(e, u, u + n - 1e-9); return q ? [q] : []; } return [X.piece(e, 0, u), X.piece(e, u, n)].filter(Boolean); };

    // ------------------------------------------------------------ sizes
    X.len = function (e) { return X.segs(e).reduce(function (a, s) { return a + s.len; }, 0); };
    X.area = function (e) { var a = 0; X.segs({ p: e.p, c: 1 }).forEach(function (s) { a += (s.a[0] * s.b[1] - s.b[0] * s.a[1]) / 2; if (s.k) a += s.r * s.r * (s.sw - Math.sin(s.sw)) / 2; }); return a; };
    X.bounds = function (e) { var x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12; function add(p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); } e.p.forEach(add); X.segs(e).forEach(function (s) { if (!s.k) return; for (var i = 0; i < 4; i++) { var a = i * PI / 2 - s.a0, t = a / s.sw, f = 2 * PI / Math.abs(s.sw); t = t - Math.floor(t / f) * f; if (t <= 1) add(at(s, t)); } }); return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; };
    X.inside = function (rings, p) { var c = false; rings.forEach(function (r) { for (var i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; }); return c; };
    /** As drawing steps for CV.dstr. */
    X.path = function (e, sx, sy) {
        sx = sx || 1; sy = sy || 1; var S = X.segs(e), o = []; if (!S.length) return [["M", 0, 0]]; o.push(["M", S[0].a[0] * sx, S[0].a[1] * sy]);
        S.forEach(function (s) { if (!s.k) { o.push(["L", s.b[0] * sx, s.b[1] * sy]); return; } CV.geo.arc(s.c[0], s.c[1], s.r, s.r, s.a0 * 180 / PI, (s.a0 + s.sw) * 180 / PI, "L").slice(1).forEach(function (c) { o.push(["C", c[1] * sx, c[2] * sy, c[3] * sx, c[4] * sy, c[5] * sx, c[6] * sy]); }); }); if (e.c) o.push(["Z"]); return o;
    };
    X.flat = function (e, n) { var o = []; X.segs(e).forEach(function (s) { var k = s.k ? Math.max(2, Math.ceil(Math.abs(s.sw) / (2 * PI) * (n || 48))) : 1; for (var i = 0; i < k; i++) o.push(at(s, i / k)); }); if (!e.c) { var l = e.p[e.p.length - 1]; o.push([l[0], l[1]]); } return o; };

    // ------------------------------------------------------------ making outlines
    X.circle = function (c, r) { return { p: [[c[0] - r, c[1], 1], [c[0] + r, c[1], 1]], c: 1 }; };
    X.isCircle = function (e) { return e.c && e.p.length === 2 && Math.abs(Math.abs(e.p[0][2]) - 1) < 1e-4 && Math.abs(Math.abs(e.p[1][2]) - 1) < 1e-4 ? { c: [(e.p[0][0] + e.p[1][0]) / 2, (e.p[0][1] + e.p[1][1]) / 2], r: dist(e.p[0], e.p[1]) / 2 } : null; };
    X.arc3 = function (a, m, b) { var d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1])); if (Math.abs(d) < 1e-6) return { p: [[a[0], a[1], 0], [b[0], b[1], 0]], c: 0 }; var A = a[0] * a[0] + a[1] * a[1], M = m[0] * m[0] + m[1] * m[1], B = b[0] * b[0] + b[1] * b[1], c = [(A * (m[1] - b[1]) + M * (b[1] - a[1]) + B * (a[1] - m[1])) / d, (A * (b[0] - m[0]) + M * (a[0] - b[0]) + B * (m[0] - a[0])) / d], w = function (x) { return (x % (2 * PI) + 2 * PI) % (2 * PI); }, t0 = Math.atan2(a[1] - c[1], a[0] - c[0]), tm = w(Math.atan2(m[1] - c[1], m[0] - c[0]) - t0), tb = w(Math.atan2(b[1] - c[1], b[0] - c[0]) - t0), sw = tm < tb ? tb : tb - 2 * PI; return { p: [[a[0], a[1], Math.tan(sw / 4)], [b[0], b[1], 0]], c: 0, o: c }; };
    X.circle3 = function (a, m, b) { var q = X.arc3(a, m, b); return q.o ? X.circle(q.o, dist(q.o, a)) : null; };
    X.poly = function (c, r, n, a0) { var p = []; for (var i = 0; i < n; i++) { var a = (a0 || 0) + i * 2 * PI / n; p.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a), 0]); } return { p: p, c: 1 }; };

    // ------------------------------------------------------------ hatching: line families, each [angle, gap, dash on, dash off, shift, start of the dashes, start moves by in each row]. Gaps in px at size 1
    X.HATCH = {
        slant: ["Slanting lines", [[45, 8]]], slant2: ["Slanting, other way", [[-45, 8]]], cross: ["Crossed lines", [[45, 8], [-45, 8]]], net: ["Square net", [[0, 8], [90, 8]]], level: ["Level lines", [[0, 7]]], upright: ["Upright lines", [[90, 7]]],
        metal: ["Metal", [[45, 12], [45, 12, 0, 0, 3]]], iron: ["Cast iron", [[45, 5]]], brick: ["Brick", [[0, 8], [90, 20, 8, 8, 0], [90, 20, 8, 8, 10, 8]]], block: ["Block work", [[0, 14], [90, 28, 14, 14, 0], [90, 28, 14, 14, 14, 14]]], tiles: ["Floor tiles", [[0, 22], [90, 22]]], wood: ["Wood", [[0, 5, 34, 4], [0, 15, 12, 6, 2]]],
        glass: ["Glass", [[45, 26, 22, 18], [45, 26, 12, 28, 5]]], earth: ["Earth", [[45, 5, 14, 14], [-45, 5, 14, 14, 0, 14]]], water: ["Water", [[0, 6, 26, 8], [0, 12, 10, 12, 3]]], sand: ["Sand", [[37, 9, .6, 7], [-24, 11, .6, 9]]], concrete: ["Concrete", [[37, 13, .6, 9], [12, 26, 5, 24], [72, 30, 5, 30], [-48, 28, 5, 27]]],
        lining: ["Heat lining", [[60, 9], [-60, 9]]], stone: ["Stone", [[20, 18, 22, 10], [100, 24, 14, 20], [-35, 32, 12, 26]]], grass: ["Grass", [[70, 11, 5, 13], [90, 14, 6, 15], [110, 12, 5, 14]]], honey: ["Honeycomb", [[0, 6.928, 8, 16, 0, 0, 12], [120, 6.928, 8, 16, 0, 0, 12], [60, 6.928, 8, 16, 0, 16, 12]]], dots: ["Dots", [[0, 7, .6, 6.4]]], roof: ["Roof sheet", [[90, 10], [90, 10, 0, 0, 3]]], solid: ["Filled", []]
    };
    /** The hatch lines inside some rings, as drawing steps. Even and odd rings make holes. */
    X.hatch = function (rings, kind, size, turn) {
        var H = X.HATCH[kind]; if (!H) return []; var out = [], x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; size = size || 1; rings.forEach(function (r) { r.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }); });
        H[1].forEach(function (f) {
            var a = -((f[0] || 0) + (turn || 0)) * PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, gap = f[1] * size, on = (f[2] || 0) * size, off = (f[3] || 0) * size, sh = (f[4] || 0) * size, slip0 = (f[5] || 0) * size, row = (f[6] || 0) * size, lo = 1e9, hi = -1e9;
            [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(function (p) { var v = p[0] * vx + p[1] * vy; lo = Math.min(lo, v); hi = Math.max(hi, v); }); if ((hi - lo) / gap > 1500) gap = (hi - lo) / 1500;
            for (var i = Math.ceil((lo - sh) / gap); i * gap + sh <= hi; i++) {
                var slip = slip0 - i * row, v = i * gap + sh + 1e-5, hits = []; rings.forEach(function (r) { for (var k = 0, j = r.length - 1; k < r.length; j = k++) { var p = r[j], q = r[k], vp = p[0] * vx + p[1] * vy, vq = q[0] * vx + q[1] * vy; if ((vp > v) === (vq > v)) continue; var t = (v - vp) / (vq - vp); hits.push((p[0] + (q[0] - p[0]) * t) * ux + (p[1] + (q[1] - p[1]) * t) * uy); } }); hits.sort(function (m, n) { return m - n; });
                for (var h = 0; h + 1 < hits.length; h += 2) { var s = hits[h], e = hits[h + 1]; if (e - s < .05) continue; if (!on) { put(s, e, v); continue; } var per = on + off, n = Math.floor((s - slip) / per); for (; n * per + slip < e; n++) { var b = Math.max(s, n * per + slip), c = Math.min(e, n * per + slip + on); if (c - b > .02) put(b, c, v); if (out.length > 24000) return; } }
            }
            function put(b, c, v) { out.push(["M", b * ux + v * vx, b * uy + v * vy], ["L", c * ux + v * vx, c * uy + v * vy]); }
        }); return out;
    };
    var hc = {}, hn = 0;
    /** The hatch of one shape, kept while the shape stays the same. ht: { k: kind, z: size, a: turn, c: colour } */
    X.hatchPart = function (s, parts) {
        var ht = s.ht; if (!ht || !parts[0]) return null; if (ht.k === "solid") return null; var key = JSON.stringify([ht, CV.dstr(parts[0].d)]); if (!hc[key]) { if (++hn > 400) { hc = {}; hn = 1; } hc[key] = X.hatch(CV.flat(parts[0].d, 14), ht.k, ht.z, ht.a); } return { d: hc[key], f: "0", s: 1, w: ht.w || .8, sc: ht.c || null };
    };
    var parts0 = CV.parts; CV.parts = function (s) { var p = parts0(s); if (!s.ht) return p; var h = X.hatchPart(s, p); return h && h.d.length ? [p[0], h].concat(p.slice(1)) : p; };
})();

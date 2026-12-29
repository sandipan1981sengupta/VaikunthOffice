/* Ananta Canvas · tidy up by itself: layered flows, trees for teams, mind maps, circles, grids and lanes.
   Each way gives new middle points for shapes; the lines find their own way after. ES5. */
(function () {
    "use strict";
    var CV = window.CV;
    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function links(nodes, edges) { var id = {}; nodes.forEach(function (n) { id[n.id] = n; }); return edges.filter(function (e) { return e.a !== e.b && id[e.a] && id[e.b]; }); }
    function groups(nodes, edges) {
        var up = {}, out = {}, list = []; nodes.forEach(function (n) { up[n.id] = n.id; });
        function top(x) { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }
        edges.forEach(function (e) { up[top(e.a)] = top(e.b); });
        nodes.forEach(function (n) { var t = top(n.id); if (!out[t]) { out[t] = { nodes: [], edges: [] }; list.push(out[t]); } out[t].nodes.push(n); }); edges.forEach(function (e) { out[top(e.a)].edges.push(e); });
        return list;
    }
    /** Which step comes when: the longest way from a start. Loops are cut where they turn back. */
    function ranks(nodes, edges) {
        var out = {}, state = {}, back = {}, rank = {}, order = [], inn = {};
        nodes.forEach(function (n) { out[n.id] = []; inn[n.id] = 0; }); edges.forEach(function (e, i) { out[e.a].push([e.b, i]); inn[e.b]++; });
        function go(root) {
            var st = [[root, 0]]; state[root] = 1;
            while (st.length) { var t = st[st.length - 1], l = out[t[0]]; if (t[1] >= l.length) { state[t[0]] = 2; order.push(t[0]); st.pop(); continue; } var e = l[t[1]++]; if (state[e[0]] === 1) back[e[1]] = 1; else if (!state[e[0]]) { state[e[0]] = 1; st.push([e[0], 0]); } }
        }
        nodes.forEach(function (n) { if (!inn[n.id] && !state[n.id]) go(n.id); }); nodes.forEach(function (n) { if (!state[n.id]) go(n.id); });
        order.reverse().forEach(function (id) { rank[id] = rank[id] || 0; out[id].forEach(function (e) { if (!back[e[1]]) rank[e[0]] = Math.max(rank[e[0]] || 0, rank[id] + 1); }); });
        // a start that leads only far down moves next to what it leads to
        order.forEach(function (id) { if (inn[id]) return; var m = 1e9; out[id].forEach(function (e) { if (!back[e[1]]) m = Math.min(m, rank[e[0]]); }); if (m < 1e9 && m > rank[id] + 1) rank[id] = m - 1; });
        return { rank: rank, back: back };
    }
    CV.ranks = ranks;
    /** Keeps an order with gaps while staying as near as possible to where each one wants to be. */
    function spread(want, gap) {
        var off = [0], b = [], i; for (i = 1; i < want.length; i++) off.push(off[i - 1] + gap(i - 1, i));
        want.forEach(function (w, i) { var c = { s: w - off[i], n: 1 }; while (b.length && b[b.length - 1].s / b[b.length - 1].n > c.s / c.n) { var q = b.pop(); c.s += q.s; c.n += q.n; } b.push(c); });
        var out = []; b.forEach(function (c) { for (var k = 0; k < c.n; k++) out.push(c.s / c.n); }); return out.map(function (v, i) { return v + off[i]; });
    }
    function layered(nodes, edges, o) {
        var tb = o.dir === "tb" || o.dir === "bt", R = ranks(nodes, edges), L = [], N = {}, up = {}, dn = {}, gapA = o.gx, gapB = o.gy, i, sweep;
        nodes.forEach(function (n) { var r = R.rank[n.id]; (L[r] = L[r] || []).push(n.id); N[n.id] = { a: tb ? n.w : n.h, b: tb ? n.h : n.w }; up[n.id] = []; dn[n.id] = []; });
        for (i = 0; i < L.length; i++) L[i] = L[i] || [];
        edges.forEach(function (e, k) {
            var a = R.back[k] ? e.b : e.a, b = R.back[k] ? e.a : e.b, ra = R.rank[a], rb = R.rank[b], p = a; if (ra === rb) return; if (ra > rb) { var t = a; a = b; b = t; t = ra; ra = rb; rb = t; p = a; }
            for (var r = ra + 1; r < rb; r++) { var d = "~" + k + "." + r; N[d] = { a: 14, b: 0, dummy: 1 }; up[d] = [p]; dn[d] = []; dn[p].push(d); L[r].push(d); p = d; }
            dn[p].push(b); up[b].push(p);
        });
        function pos() { var at = {}; L.forEach(function (l) { l.forEach(function (id, i) { at[id] = i; }); }); return at; }
        function cross() { var at = pos(), n = 0; L.forEach(function (l) { var es = []; l.forEach(function (id) { dn[id].forEach(function (t) { es.push([at[id], at[t]]); }); }); if (es.length > 400) return; for (var i = 0; i < es.length; i++) for (var j = i + 1; j < es.length; j++) if ((es[i][0] - es[j][0]) * (es[i][1] - es[j][1]) < 0) n++; }); return n; }
        function sortBy(l, nb) { var at = pos(), key = {}; l.forEach(function (id, i) { var q = nb[id]; key[id] = q.length ? q.reduce(function (s, t) { return s + at[t]; }, 0) / q.length : at[id]; }); return l.map(function (id, i) { return [id, i]; }).sort(function (x, y) { return key[x[0]] - key[y[0]] || x[1] - y[1]; }).map(function (x) { return x[0]; }); }
        var best = L.map(function (l) { return l.slice(); }), bc = cross();
        for (sweep = 0; sweep < 10 && bc; sweep++) { if (sweep % 2) for (i = L.length - 2; i >= 0; i--) L[i] = sortBy(L[i], dn); else for (i = 1; i < L.length; i++) L[i] = sortBy(L[i], up); var c = cross(); if (c < bc) { bc = c; best = L.map(function (l) { return l.slice(); }); } }
        L = best;
        var X = {}; L.forEach(function (l) { var x = 0; l.forEach(function (id) { X[id] = x + N[id].a / 2; x += N[id].a + gapA; }); });
        function mid(q) { var far = q.filter(function (t) { return N[t].dummy; }); if (far.length && far.length < q.length) q = far; var v = q.map(function (t) { return X[t]; }).sort(function (m, n) { return m - n; }), h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; }
        function place(l, nb, nb2) { var want = l.map(function (id) { var q = nb[id].length ? nb[id] : nb2 ? nb2[id] : []; return q.length ? mid(q) : X[id]; }), x = spread(want, function (i, j) { return (N[l[i]].a + N[l[j]].a) / 2 + (N[l[i]].dummy && N[l[j]].dummy ? gapA * .4 : gapA); }); l.forEach(function (id, i) { X[id] = x[i]; }); }
        for (sweep = 0; sweep < 14; sweep++) { if (sweep % 2) for (i = L.length - 2; i >= 0; i--) place(L[i], dn, up); else for (i = 1; i < L.length; i++) place(L[i], up, dn); }
        var y = 0, out = {}, side = {}; L.forEach(function (l, r) { var h = Math.max.apply(null, l.map(function (id) { return N[id].b; }).concat([1])); l.forEach(function (id) { if (!N[id].dummy) out[id] = [X[id], y + h / 2]; }); side[r] = y; y += h + gapB; });
        var flip = o.dir === "bt" || o.dir === "rl"; for (var k in out) { var v = out[k]; if (flip) v[1] = -v[1]; out[k] = tb ? { x: v[0], y: v[1] } : { x: v[1], y: v[0] }; }
        return out;
    }
    /** Trees: who reports to whom. style: down, right, hang (small teams stand under each other), left, up. */
    function tree(nodes, edges, o) {
        var kids = {}, par = {}, N = {}, out = {}, seen = {}, lr = o.dir === "right" || o.dir === "left";
        nodes.forEach(function (n) { kids[n.id] = []; N[n.id] = n; }); edges.forEach(function (e) { if (!par[e.b] && e.a !== e.b) { var p = e.a, loop = false; while (p) { if (p === e.b) { loop = true; break; } p = par[p]; } if (!loop) { par[e.b] = e.a; kids[e.a].push(e.b); } } });
        var gx = o.gx, gy = o.gy, depthH = [];
        (function meas() { function d(id, k) { depthH[k] = Math.max(depthH[k] || 0, lr ? N[id].w : N[id].h); kids[id].forEach(function (c) { d(c, k + 1); }); } nodes.forEach(function (n) { if (!par[n.id]) d(n.id, 0); }); })();
        function hang(id) { return o.hang && !lr && kids[id].length >= (o.hang === 2 ? 1 : 3) && kids[id].every(function (c) { return !kids[c].length; }); }
        function size(id) {
            var n = N[id], own = lr ? n.h : n.w; if (seen[id]) return own; seen[id] = 1;
            if (hang(id)) { n._s = Math.max(own, own / 2 + 24 + Math.max.apply(null, kids[id].map(function (c) { return N[c].w; }))); return n._s; }
            var s = 0; kids[id].forEach(function (c, i) { s += size(c) + (i ? gx : 0); }); return (n._s = Math.max(own, s));
        }
        function put(id, a, b, k) {
            var n = N[id], h = depthH[k];
            if (hang(id)) { var px = a + n.w / 2, y = b + h + gy; out[id] = { x: px, y: b + h / 2 }; kids[id].forEach(function (c) { var q = N[c]; out[c] = { x: px + 24 + q.w / 2, y: y + q.h / 2 }; y += q.h + 16; }); n._hang = 1; return; }
            var s = 0; kids[id].forEach(function (c, i) { s += N[c]._s + (i ? gx : 0); }); var at = a + (n._s - s) / 2, f = null, l = null;
            kids[id].forEach(function (c) { put(c, at, b + h + gy, k + 1); var m = lr ? out[c].y : out[c].x; if (f == null) f = m; l = m; at += N[c]._s + gx; });
            var mid = f == null ? a + n._s / 2 : (f + l) / 2; out[id] = lr ? { x: b + n.w / 2, y: mid } : { x: mid, y: b + h / 2 };
        }
        var at = 0; nodes.forEach(function (n) { if (!par[n.id]) { size(n.id); put(n.id, at, 0, 0); at += n._s + gx * 1.6; } });
        if (o.dir === "left") for (var i in out) out[i].x = -out[i].x; if (o.dir === "up") for (i in out) out[i].y = -out[i].y;
        nodes.forEach(function (n) { delete n._s; }); return out;
    }
    function mind(nodes, edges, o) {
        var deg = {}, kids = {}; nodes.forEach(function (n) { deg[n.id] = 0; kids[n.id] = []; }); edges.forEach(function (e) { deg[e.b]++; kids[e.a].push(e.b); });
        var root = nodes.filter(function (n) { return !deg[n.id]; }).sort(function (a, b) { return kids[b.id].length - kids[a.id].length; })[0] || nodes[0], first = kids[root.id], half = Math.ceil(first.length / 2), out = {}; out[root.id] = { x: 0, y: 0 };
        [[first.slice(0, half), 1], [first.slice(half), -1]].forEach(function (s) {
            var ids = {}, q = s[0].slice(); while (q.length) { var id = q.pop(); if (ids[id] || id === root.id) continue; ids[id] = 1; q = q.concat(kids[id]); }
            var ns = nodes.filter(function (n) { return ids[n.id]; }); if (!ns.length) return; ns.sort(function (a, b) { return s[0].indexOf(a.id) - s[0].indexOf(b.id); });
            var t = tree(ns, edges.filter(function (e) { return ids[e.a] && ids[e.b]; }), { dir: "right", gx: 18, gy: 56 }), y0 = 1e9, y1 = -1e9; ns.forEach(function (n) { y0 = Math.min(y0, t[n.id].y - n.h / 2); y1 = Math.max(y1, t[n.id].y + n.h / 2); });
            ns.forEach(function (n) { out[n.id] = { x: s[1] * (root.w / 2 + 70 + t[n.id].x), y: t[n.id].y - (y0 + y1) / 2 }; });
        });
        nodes.forEach(function (n, i) { if (!out[n.id]) out[n.id] = { x: i * 40, y: 400 }; }); return out;
    }
    function around(nodes, edges, o) {
        var out = {}, kids = {}, deg = {}; nodes.forEach(function (n) { kids[n.id] = []; deg[n.id] = 0; }); edges.forEach(function (e) { kids[e.a].push(e.b); deg[e.b]++; });
        var big = Math.max.apply(null, nodes.map(function (n) { return Math.max(n.w, n.h * 1.6); }));
        if (o.kind === "circle") { var r = Math.max(130, nodes.length * (big + 30) / 2 / Math.PI); nodes.forEach(function (n, i) { var a = -Math.PI / 2 + i * 2 * Math.PI / nodes.length; out[n.id] = { x: r * Math.cos(a), y: r * Math.sin(a) }; }); return out; }
        var root = nodes.filter(function (n) { return !deg[n.id]; }).sort(function (a, b) { return kids[b.id].length - kids[a.id].length; })[0] || nodes[0], lev = {}, leaves = {}, per = [];
        (function w(id, k, seen) { lev[id] = k; per[k] = (per[k] || 0) + 1; seen[id] = 1; var s = 0; kids[id].forEach(function (c) { if (!seen[c]) { w(c, k + 1, seen); s += leaves[c]; } }); leaves[id] = s || 1; })(root.id, 0, {});
        var rad = [0]; for (var k = 1; k < per.length; k++) rad[k] = Math.max(rad[k - 1] + big * .75 + 50, per[k] * (big + 16) / 2 / Math.PI);
        (function p(id, a0, a1, seen) { var a = (a0 + a1) / 2, r = rad[lev[id]]; out[id] = { x: r * Math.cos(a), y: r * Math.sin(a) }; seen[id] = 1; var at = a0; kids[id].forEach(function (c) { if (seen[c] || lev[c] !== lev[id] + 1) return; var w = (a1 - a0) * leaves[c] / leaves[id]; p(c, at, at + w, seen); at += w; }); })(root.id, -Math.PI / 2, Math.PI * 1.5, {});
        nodes.forEach(function (n, i) { if (!out[n.id]) out[n.id] = { x: i * 40, y: rad[rad.length - 1] + 200 }; }); return out;
    }
    function grid(nodes, edges, o) { var c = o.cols || Math.ceil(Math.sqrt(nodes.length * 1.5)), w = Math.max.apply(null, nodes.map(function (n) { return n.w; })) + o.gx, h = Math.max.apply(null, nodes.map(function (n) { return n.h; })) + o.gy, out = {}; nodes.forEach(function (n, i) { out[n.id] = { x: (i % c) * w, y: Math.floor(i / c) * h }; }); return out; }
    function natural(nodes, edges, o) {
        var n = nodes.length, P = nodes.map(function (q, i) { var a = i * 2.39996, r = 60 * Math.sqrt(i + 1); return { x: r * Math.cos(a), y: r * Math.sin(a), n: q }; }), at = {}, it, i, j, big = nodes.reduce(function (s, q) { return s + Math.max(q.w, q.h); }, 0) / n, K = big + 70; nodes.forEach(function (q, i) { at[q.id] = i; });
        for (it = 0; it < 260; it++) {
            var t = K * .9 * (1 - it / 260) + 1, F = P.map(function () { return [0, 0]; });
            for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { var dx = P[i].x - P[j].x || .1, dy = P[i].y - P[j].y || .1, d2 = dx * dx + dy * dy, f = K * K / d2; if (d2 > K * K * 25) continue; F[i][0] += dx * f; F[i][1] += dy * f; F[j][0] -= dx * f; F[j][1] -= dy * f; }
            edges.forEach(function (e) { var a = at[e.a], b = at[e.b], dx = P[a].x - P[b].x, dy = P[a].y - P[b].y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = d / K; F[a][0] -= dx * f; F[a][1] -= dy * f; F[b][0] += dx * f; F[b][1] += dy * f; });
            P.forEach(function (p, i) { var d = Math.sqrt(F[i][0] * F[i][0] + F[i][1] * F[i][1]) || 1, m = Math.min(d, t); p.x += F[i][0] / d * m - p.x * .004; p.y += F[i][1] / d * m - p.y * .004; });
        }
        for (it = 0; it < 60; it++) { var hit = false; for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { var a = P[i], b = P[j], ox = (a.n.w + b.n.w) / 2 + 24 - Math.abs(a.x - b.x), oy = (a.n.h + b.n.h) / 2 + 24 - Math.abs(a.y - b.y); if (ox > 0 && oy > 0) { hit = true; if (ox < oy) { var s = a.x < b.x ? -ox / 2 : ox / 2; a.x += s; b.x -= s; } else { s = a.y < b.y ? -oy / 2 : oy / 2; a.y += s; b.y -= s; } } } if (!hit) break; }
        var out = {}; P.forEach(function (p) { out[p.n.id] = { x: p.x, y: p.y }; }); return out;
    }
    CV.LAYOUTS = [["lr", "Left to right", "long-arrow-right"], ["tb", "Top to bottom", "long-arrow-down"], ["rl", "Right to left", "long-arrow-left"], ["bt", "Bottom to top", "long-arrow-up"], ["treedown", "Team tree", "sitemap"], ["treehang", "Team tree, close together", "indent"], ["treeright", "Tree to the right", "code-fork"], ["mind", "Mind map", "lightbulb-o"], ["radial", "Around the main one", "sun-o"], ["circle", "In a circle", "circle-o"], ["grid", "Rows and columns", "th"], ["natural", "Let it settle", "share-alt"]];
    /** Lays out shapes. Gives { id: {x, y} } with the middle of each. */
    CV.layout = function (kind, nodes, edges, o) {
        o = o || {}; var gx = o.gx || 44, gy = o.gy || 64, parts, out = {}, ax = 0, tb = kind === "tb" || kind === "bt"; edges = links(nodes, edges);
        if (kind === "grid") return grid(nodes, edges, { gx: gx, gy: gy * .7, cols: o.cols }); if (kind === "circle") return around(nodes, edges, { kind: "circle" }); if (kind === "natural") return natural(nodes, edges, {});
        if (/^tree/.test(kind)) return tree(nodes, edges, { dir: kind === "treeright" ? "right" : "down", hang: kind === "treehang" ? 1 : 0, gx: kind === "treeright" ? 20 : 26, gy: gy * .8 });
        parts = groups(nodes, edges); parts.sort(function (a, b) { return b.nodes.length - a.nodes.length; });
        parts.forEach(function (g) {
            var p = kind === "mind" ? mind(g.nodes, g.edges, {}) : kind === "radial" ? around(g.nodes, g.edges, {}) : layered(g.nodes, g.edges, { dir: kind, gx: gx, gy: gy }), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, k;
            g.nodes.forEach(function (n) { var q = p[n.id]; x0 = Math.min(x0, q.x - n.w / 2); x1 = Math.max(x1, q.x + n.w / 2); y0 = Math.min(y0, q.y - n.h / 2); y1 = Math.max(y1, q.y + n.h / 2); });
            for (k in p) out[k] = tb ? { x: p[k].x - x0 + ax, y: p[k].y - y0 } : { x: p[k].x - x0, y: p[k].y - y0 + ax };
            ax += (tb ? x1 - x0 : y1 - y0) + gx * 1.3;
        });
        return out;
    };
    // ------------------------------------------------------------ on a page
    CV.edgesOf = function (pg) { return pg.lines.filter(function (l) { return l.a.s && l.b.s; }).map(function (l) { return { a: l.a.s, b: l.b.s, l: l }; }); };
    CV.lanesOf = function (pg) { return pg.shapes.filter(function (s) { return s.lanes; }); };
    CV.laneAt = function (s, pg) { var c = CV.center(s), pools = CV.lanesOf(pg), i, j; for (i = 0; i < pools.length; i++) { var p = pools[i], r = CV.laneRects(p), x = c.x - p.x, y = c.y - p.y; for (j = 0; j < r.length; j++) if (x >= r[j].x && x <= r[j].x + r[j].w && y >= r[j].y && y <= r[j].y + r[j].h) return { p: p, i: j, r: r[j] }; } return null; };
    /** Steps in lanes: the order runs along the lanes and every step stays with its team. */
    CV.layoutLanes = function (pg, pool, only) {
        var v = pool.v, inn = pg.shapes.filter(function (s) { if (s === pool || CV.def(s).box) return false; var l = CV.laneAt(s, pg); return l && l.p === pool; }); if (!inn.length) return;
        var ids = {}; inn.forEach(function (s) { ids[s.id] = s; }); var es = CV.edgesOf(pg).filter(function (e) { return ids[e.a] && ids[e.b]; }), rk = ranks(inn, es).rank, cells = {}, cols = 0, L = pool.lanes.length;
        inn.sort(function (a, b) { return rk[a.id] - rk[b.id]; });
        var colOf = {}; inn.forEach(function (s) { var ln = CV.laneAt(s, pg).i, c = rk[s.id]; es.forEach(function (e) { if (e.b === s.id && colOf[e.a] != null && rk[e.a] < rk[s.id]) c = Math.max(c, colOf[e.a] + (ids[e.a]._ln === ln ? 1 : 0)); }); while (cells[c + "/" + ln]) c++; cells[c + "/" + ln] = s; s._ln = ln; colOf[s.id] = c; cols = Math.max(cols, c + 1); });
        var size = [], i, at = (v ? (pool.title === 0 ? 0 : 30) + 34 : 34) + 30, th = [], gap = 46; for (i = 0; i < cols; i++) size[i] = 0; for (i = 0; i < L; i++) th[i] = 0;
        inn.forEach(function (s) { size[colOf[s.id]] = Math.max(size[colOf[s.id]], v ? s.h : s.w); th[s._ln] = Math.max(th[s._ln], (v ? s.w : s.h) + 44); });
        var head = pool.title === 0 ? 0 : 30, now = CV.laneRects(pool).map(function (r) { return v ? r.w : r.h; }); pool.lanes.forEach(function (l, i) { l.z = Math.round(Math.max(now[i], th[i])); }); var tot = pool.lanes.reduce(function (a, l) { return a + l.z; }, 0);
        var len = at; size.forEach(function (z) { len += z + gap; }); len += -gap + 30; if (v) { pool.w = tot; pool.h = Math.max(pool.h, len); } else { pool.h = tot + head; pool.w = Math.max(pool.w, len); }
        var r = CV.laneRects(pool), start = []; size.forEach(function (z) { start.push(at + z / 2); at += z + gap; });
        inn.forEach(function (s) { var q = r[s._ln], c = start[colOf[s.id]]; if (v) { s.y = Math.round(pool.y + c - s.h / 2); s.x = Math.round(pool.x + q.x + q.w / 2 - s.w / 2); } else { s.x = Math.round(pool.x + c - s.w / 2); s.y = Math.round(pool.y + q.in.y + q.in.h / 2 - s.h / 2); } delete s._ln; });
    };
    /** Tidies a page, or only the shapes given. */
    CV.arrange = function (kind, pg, ids, o) {
        o = o || {}; pg = pg || CV.page(); var pools = CV.lanesOf(pg);
        if (pools.length && !ids && (!kind || kind === "lr" || kind === "tb")) { pools.forEach(function (p) { CV.layoutLanes(pg, p); }); CV.stale(pg); return; }
        var list = pg.shapes.filter(function (s) { var d = CV.def(s); return ids ? ids.indexOf(s.id) >= 0 && !d.box : !(d.box || d.free || d.lineOnly || CV.hidden(s) || CV.locked(s)); }); if (list.length < 2) return;
        var es = CV.edgesOf(pg), linked = {}; es.forEach(function (e) { linked[e.a] = linked[e.b] = 1; }); if (!ids && es.length) list = list.filter(function (s) { return linked[s.id]; }); if (list.length < 2) return;
        kind = kind || CV.bestLayout(pg); var lab = es.some(function (e) { return e.l.text; }), nodes = list.map(function (s) { return { id: s.id, w: s.w, h: s.h + (CV.def(s).tb && CV.plain(s) ? 26 : 0) }; }), was = CV.bounds(list, pg);
        var p = CV.layout(kind, nodes, es, { gx: o.gx || (lab ? 52 : 40), gy: o.gy || (lab && (kind === "lr" || kind === "rl") ? 84 : 60) }), x0 = 1e9, y0 = 1e9;
        nodes.forEach(function (n) { x0 = Math.min(x0, p[n.id].x - n.w / 2); y0 = Math.min(y0, p[n.id].y - n.h / 2); }); var ox = ids ? was.x : Math.max(40, Math.min(was.x, 60)), oy = ids ? was.y : pg.br ? Math.max(76, Math.min(was.y, 90)) : Math.max(40, Math.min(was.y, 60));
        list.forEach(function (s, i) { s.x = Math.round(p[s.id].x - x0 - s.w / 2 + ox); s.y = Math.round(p[s.id].y - y0 - nodes[i].h / 2 + oy); });
        if (/^(lr|rl)$/.test(kind)) pg.dir = "lr"; else if (/^(tb|bt|treedown|treehang)$/.test(kind)) pg.dir = "tb"; else delete pg.dir;
        if (kind === "treehang") list.forEach(function (s, i) { if (nodes[i]._hang) pg.lines.forEach(function (l) { if (l.a.s === s.id) { l.a.p = 2; l.b.p = 3; } }); });
        CV.stale(pg);
    };
    function clear(ls) { ls.forEach(function (l) { delete l.pts; if (!l.keep) { delete l.a.p; delete l.b.p; } delete l.tp; }); }
    CV.arrange = (function (go) { return function (kind, pg, ids, o) { pg = pg || CV.page(); var set = ids && ids.reduce(function (m, i) { m[i] = 1; return m; }, {}); clear(pg.lines.filter(function (l) { return !set || set[l.a.s] || set[l.b.s]; })); go(kind, pg, ids, o); fitPage(pg); }; })(CV.arrange);
    CV.bestLayout = function (pg) { var k = CV.doc.kind; return pg.lay || (k === "org" ? "treedown" : k === "mind" ? "mind" : k === "network" ? "treedown" : k === "project" ? "lr" : pg.w > pg.h ? "lr" : "tb"); };
    /** The page grows to the right and down so nothing hangs outside it. */
    function fitPage(pg) { if (pg.fixed) return; var b = CV.bounds(pg.shapes.filter(function (s) { return !CV.hidden(s); }), pg), w = Math.ceil(b.x + b.w + 30), h = Math.ceil(b.y + b.h + 30); if (w > pg.w) pg.w = w; if (h > pg.h) pg.h = h; }
    CV.fitPage = fitPage;
})();

/* Vaikunth Desk · word by word compare of two texts or two lists of paragraphs (used by Compare in Akshara Pages). ES5. */
(function () {
    "use strict";
    /** Edit script of two arrays by their keys: [["=", a, b] | ["-", a] | ["+", b]] (Myers, with common ends cut off first). */
    function script(a, b) {
        var out = [], s = 0, e = 0, n = a.length, m = b.length, i;
        while (s < n && s < m && a[s] === b[s]) s++;
        while (e < n - s && e < m - s && a[n - 1 - e] === b[m - 1 - e]) e++;
        for (i = 0; i < s; i++) out.push(["=", i, i]);
        middle(a, b, s, n - e, s, m - e, out);
        for (i = 0; i < e; i++) out.push(["=", n - e + i, m - e + i]);
        return out;
    }
    function middle(a, b, a0, a1, b0, b1, out) {
        var N = a1 - a0, M = b1 - b0, max = N + M, i; if (!max) return;
        if (!N) { for (i = b0; i < b1; i++) out.push(["+", i]); return; }
        if (!M) { for (i = a0; i < a1; i++) out.push(["-", i]); return; }
        var cap = Math.min(max, 3000), v = {}, trace = [], d, k, x, y, found = false; v[1] = 0;
        for (d = 0; d <= cap && !found; d++) {
            var copy = {}; for (k = -d - 1; k <= d + 1; k++) if (v[k] !== undefined) copy[k] = v[k];
            trace.push(copy);
            for (k = -d; k <= d; k += 2) {
                x = k === -d || (k !== d && (v[k - 1] || 0) < (v[k + 1] || 0)) ? v[k + 1] || 0 : (v[k - 1] || 0) + 1;
                y = x - k;
                while (x < N && y < M && a[a0 + x] === b[b0 + y]) { x++; y++; }
                v[k] = x; if (x >= N && y >= M) { found = true; break; }
            }
        }
        if (!found) { for (i = a0; i < a1; i++) out.push(["-", i]); for (i = b0; i < b1; i++) out.push(["+", i]); return; }
        var back = []; x = N; y = M;
        for (d = trace.length - 1; d >= 0 && (x > 0 || y > 0); d--) {
            var t = trace[d]; k = x - y;
            var pk = k === -d || (k !== d && (t[k - 1] === undefined ? -1 : t[k - 1]) < (t[k + 1] === undefined ? -1 : t[k + 1])) ? k + 1 : k - 1, px = t[pk] || 0, py = px - pk;
            while (x > px && y > py) { x--; y--; back.push(["=", a0 + x, b0 + y]); }
            if (d === 0) break;
            if (x === px) { y--; back.push(["+", b0 + y]); } else { x--; back.push(["-", a0 + x]); }
        }
        while (back.length) out.push(back.pop());
    }
    function words(t) { return String(t || "").match(/\d[\d,.]*\d|[\p{L}\p{M}\p{N}_’']+|\s+|[^\p{L}\p{M}\p{N}_’'\s]/gu) || []; }
    /** [{k: "=" | "-" | "+", t: text}] */
    function text(a, b) {
        var A = words(a), B = words(b), out = [];
        script(A, B).forEach(function (o) { var t = o[0] === "+" ? B[o[1]] : A[o[1]], l = out[out.length - 1]; if (l && l.k === o[0]) l.t += t; else out.push({ k: o[0], t: t }); });
        // a lone space between two changes only makes the result hard to read
        for (var i = 1; i < out.length - 1; i++) if (out[i].k === "=" && /^\s+$/.test(out[i].t) && out[i - 1].k !== "=" && out[i + 1].k !== "=") { out[i].k = "both"; }
        var res = [], del = "", ins = "";
        function flush() { if (del) res.push({ k: "-", t: del }); if (ins) res.push({ k: "+", t: ins }); del = ins = ""; }
        out.forEach(function (o) { if (o.k === "=") { flush(); res.push(o); } else if (o.k === "both") { del += o.t; ins += o.t; } else if (o.k === "-") del += o.t; else ins += o.t; });
        flush(); return res;
    }
    /** How alike two texts are, 0 to 1, by shared words. */
    function alike(a, b) {
        var A = String(a).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [], B = String(b).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [], c = {}, n = 0;
        if (!A.length || !B.length) return 0;
        A.forEach(function (w) { c["$" + w] = (c["$" + w] || 0) + 1; }); B.forEach(function (w) { if (c["$" + w]) { c["$" + w]--; n++; } });
        return 2 * n / (A.length + B.length);
    }
    /** Pairs up two lists of paragraphs: [{k: "=" | "-" | "+" | "~", a, b}] ("~" is a changed paragraph). */
    function blocks(a, b) {
        var s = script(a, b), out = [], i = 0;
        while (i < s.length) {
            if (s[i][0] === "=") { out.push({ k: "=", a: s[i][1], b: s[i][2] }); i++; continue; }
            var A = [], B = []; while (i < s.length && s[i][0] !== "=") { (s[i][0] === "-" ? A : B).push(s[i][1]); i++; }
            var from = 0;
            A.forEach(function (x) {
                var best = -1, score = .4; for (var j = from; j < B.length; j++) { var q = alike(a[x], b[B[j]]); if (q > score) { score = q; best = j; } }
                if (best < 0) { out.push({ k: "-", a: x }); return; }
                for (; from < best; from++) out.push({ k: "+", b: B[from] });
                out.push({ k: "~", a: x, b: B[best] }); from = best + 1;
            });
            for (; from < B.length; from++) out.push({ k: "+", b: B[from] });
        }
        return out;
    }
    window.VKDiff = { script: script, text: text, blocks: blocks, alike: alike };
})();

/* Vaikunth Desk · equations shared by Workbook and Slides (Pages has the same language in pages-objects.js):
   a small formula language drawn as real maths (fractions, roots, sums with limits), a gallery of well-known
   formulas, a plain-text form for exports, and the Equation window (#vkEqDialog in the app's view).
   Our own drawing, names and wording. ES5 only (NUglify). */
(function () {
    "use strict";
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    var GREEK = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", theta: "θ", lambda: "λ", mu: "μ", pi: "π", sigma: "σ", Sigma: "Σ", omega: "ω", Omega: "Ω", phi: "φ", epsilon: "ε", rho: "ρ", tau: "τ", inf: "∞", infinity: "∞" };
    var FN = { sin: 1, cos: 1, tan: 1, log: 1, ln: 1, exp: 1, max: 1, min: 1 };
    var BIG = { sum: "∑", prod: "∏", int: "∫" };
    function close(s, i) { var d = 0; for (var j = i; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") { d--; if (!d) return j; } } return s.length; }
    function args(t) { var out = [], d = 0, st = 0; for (var j = 0; j < t.length; j++) { var c = t[j]; if (c === "(") d++; else if (c === ")") d--; else if (c === "," && !d) { out.push(t.slice(st, j)); st = j + 1; } } out.push(t.slice(st)); return out.map(function (x) { return x.trim(); }); }
    var SYM = { "+-": "±", "<=": "≤", ">=": "≥", "!=": "≠", "->": "→", "...": "⋯" };
    function group(s, i) {
        if (s[i] === "(") { var c = close(s, i); return { h: parse(s.slice(i + 1, c)), t: text(s.slice(i + 1, c)), n: c + 1 }; }
        var m = /^([A-Za-z0-9Ͱ-Ͽ′']+|.)/.exec(s.slice(i)); var w = m ? m[1] : ""; return { h: word(w), t: GREEK[w] || w, n: i + w.length };
    }
    function word(w) { if (GREEK[w]) return GREEK[w]; if (FN[w]) return "<span class='eq-fn'>" + w + "</span>"; return esc(w).replace(/(\d+)/g, "<span class='eq-n'>$1</span>"); }
    function parse(s) {
        var out = "", i = 0, m;
        while (i < s.length) {
            var rest = s.slice(i);
            if ((m = /^(frac|sqrt|binom|sum|prod|int|lim|bar|abs|vec)\(/.exec(rest))) {
                var c = close(s, i + m[1].length), a = args(s.slice(i + m[1].length + 1, c)), k = m[1]; i = c + 1;
                if (k === "frac") out += "<span class='eq-frac'><span class='eq-num'>" + parse(a[0] || "") + "</span><span class='eq-den'>" + parse(a[1] || "") + "</span></span>";
                else if (k === "binom") out += "<span class='eq-par'>(</span><span class='eq-frac eq-binom'><span class='eq-num'>" + parse(a[0] || "") + "</span><span class='eq-den'>" + parse(a[1] || "") + "</span></span><span class='eq-par'>)</span>";
                else if (k === "sqrt") out += "<span class='eq-sqrt'><span class='eq-rad'>√</span><span class='eq-under'>" + parse(a[0] || "") + "</span></span>";
                else if (k === "lim") out += "<span class='eq-op'><span class='eq-fn'>lim</span><span class='eq-dn'>" + parse(a[0] || "") + "</span></span>";
                else if (k === "bar") out += "<span class='eq-bar'>" + parse(a[0] || "") + "</span>";
                else if (k === "abs") out += "|" + parse(a[0] || "") + "|";
                else if (k === "vec") out += "<span class='eq-vec'>" + parse(a[0] || "") + "</span>";
                else out += "<span class='eq-op'>" + (a[1] ? "<span class='eq-up'>" + parse(a[1]) + "</span>" : "") + "<span class='eq-sym'>" + BIG[k] + "</span>" + (a[0] ? "<span class='eq-dn'>" + parse(a[0]) + "</span>" : "") + "</span>";
                continue;
            }
            var ch = s[i];
            if (ch === "^" || ch === "_") { var g = group(s, i + 1); out += ch === "^" ? "<sup>" + g.h + "</sup>" : "<sub>" + g.h + "</sub>"; i = g.n; continue; }
            if ((m = /^[A-Za-z]+/.exec(rest))) {
                var w = m[0];
                if (GREEK[w] || FN[w]) { out += word(w); i += w.length; continue; }
                out += esc(ch); i++; continue;
            }
            if ((m = /^\d+(\.\d+)?/.exec(rest))) { out += "<span class='eq-n'>" + m[0] + "</span>"; i += m[0].length; continue; }
            if ((m = /^(\+-|<=|>=|!=|->|\.\.\.)/.exec(rest))) { out += "<span class='eq-o'>" + SYM[m[0]] + "</span>"; i += m[0].length; continue; }
            if (/[=+\-<>±×÷→]/.test(ch)) {
                var prev = out.replace(/(<span class='eq-sp'> <\/span>)+$/, "");
                var un = (ch === "-" || ch === "+") && (/^\s*$/.test(prev) || /[(=±,]\s*$/.test(prev) || /eq-o'>[^<]*<\/span>$/.test(prev));
                out += "<span class='" + (un ? "eq-u" : "eq-o") + "'>" + (ch === "-" ? "−" : esc(ch)) + "</span>"; i++; continue;
            }
            if (ch === "*") { out += "<span class='eq-o'>·</span>"; i++; continue; }
            if (ch === " ") { out += "<span class='eq-sp'> </span>"; i++; continue; }
            out += esc(ch); i++;
        }
        return out;
    }
    // the same formula as one line of plain characters, for exports, copy and the file's text
    var SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "n": "ⁿ", "i": "ⁱ", "+": "⁺", "-": "⁻", "(": "⁽", ")": "⁾", "x": "ˣ", "k": "ᵏ", "t": "ᵗ" };
    var SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "i": "ᵢ", "n": "ₙ", "k": "ₖ", "x": "ₓ", "+": "₊", "-": "₋" };
    function small(t, map, mark) { var o = ""; for (var j = 0; j < t.length; j++) { if (!map[t[j]]) return mark + (t.length > 1 ? "(" + t + ")" : t); o += map[t[j]]; } return o; }
    function wrap(t) { return /^[\w.′α-ω]+$/.test(t) ? t : "(" + t + ")"; }
    function text(s) {
        var out = "", i = 0, m;
        while (i < s.length) {
            var rest = s.slice(i);
            if ((m = /^(frac|sqrt|binom|sum|prod|int|lim|bar|abs|vec)\(/.exec(rest))) {
                var c = close(s, i + m[1].length), a = args(s.slice(i + m[1].length + 1, c)).map(text), k = m[1]; i = c + 1;
                if (k === "frac") out += wrap(a[0] || "") + "/" + wrap(a[1] || "");
                else if (k === "binom") out += "C(" + a[0] + ", " + (a[1] || "") + ")";
                else if (k === "sqrt") out += "√" + wrap(a[0] || "");
                else if (k === "lim") out += "lim[" + a[0] + "] ";
                else if (k === "bar") out += a[0] + "̄";
                else if (k === "abs") out += "|" + a[0] + "|";
                else if (k === "vec") out += a[0] + "⃗";
                else out += BIG[k] + (a[0] || a[1] ? "[" + (a[0] || "") + (a[1] ? ".." + a[1] : "") + "] " : "");
                continue;
            }
            var ch = s[i];
            if (ch === "^" || ch === "_") { var g = group(s, i + 1); out += ch === "^" ? small(g.t, SUP, "^") : small(g.t, SUB, "_"); i = g.n; continue; }
            if ((m = /^[A-Za-z]+/.exec(rest)) && GREEK[m[0]]) { out += GREEK[m[0]]; i += m[0].length; continue; }
            if (m) { out += m[0]; i += m[0].length; continue; }
            if ((m = /^(\+-|<=|>=|!=|->|\.\.\.)/.exec(rest))) { out += SYM[m[0]]; i += m[0].length; continue; }
            out += ch === "*" ? "·" : ch === "-" ? "−" : ch; i++;
        }
        return out;
    }


    // the same formula as Office Math (m:oMath), for real equations in exported files; rpr goes inside each m:r
    function omml(s, rpr) {
        function R(t, up) { return "<m:r>" + (up ? "<m:rPr><m:sty m:val=\"p\"/></m:rPr>" : "") + (rpr || "") + "<m:t xml:space=\"preserve\">" + esc(t) + "</m:t></m:r>"; }
        function E(tag, items) { return "<m:" + tag + ">" + items.join("") + "</m:" + tag + ">"; }
        function topEq(s, from) { var d = 0; for (var j = from; j < s.length; j++) { if (s[j] === "(") d++; else if (s[j] === ")") d--; else if (s[j] === "=" && !d) return j; } return s.length; }
        function lastWord(s, i) { var j = i; while (j > 0 && /[A-Za-z]/.test(s[j - 1])) j--; return s.slice(j, i); }
        function base(o) {
            if (!o.length) return [R(" ")];
            var last = o[o.length - 1], cl = R(")"), op = R("(");
            if (last === cl) { var d = 0; for (var j = o.length - 1; j >= 0; j--) { if (o[j] === cl) d++; else if (o[j] === op && --d === 0) { var inner = o.slice(j + 1, o.length - 1); o.splice(j, o.length - j); return ["<m:d><m:e>" + inner.join("") + "</m:e></m:d>"]; } } }
            o.pop(); return [last];
        }
        function grp(s, i) {
            if (i >= s.length) return { items: [], n: i };
            if (s[i] === "(") { var c = close(s, i); return { items: P(s.slice(i + 1, c)), n: c + 1 }; }
            var m = /^([A-Za-z0-9Ͱ-Ͽ′']+|.)/.exec(s.slice(i)), w = m ? m[1] : s[i];
            return { items: [GREEK[w] ? R(GREEK[w]) : FN[w] ? R(w, true) : R(w)], n: i + w.length };
        }
        function P(s) {
            var o = [], i = 0, m;
            while (i < s.length) {
                var rest = s.slice(i);
                if ((m = /^(frac|sqrt|binom|sum|prod|int|lim|bar|abs|vec)\(/.exec(rest))) {
                    var k = m[1], c = close(s, i + k.length), a = args(s.slice(i + k.length + 1, c)); i = c + 1;
                    var a0 = a[0] || "", a1 = a[1] || "";
                    if (k === "frac") o.push("<m:f>" + E("num", P(a0)) + E("den", P(a1)) + "</m:f>");
                    else if (k === "binom") o.push("<m:d><m:e><m:f><m:fPr><m:type m:val=\"noBar\"/></m:fPr>" + E("num", P(a0)) + E("den", P(a1)) + "</m:f></m:e></m:d>");
                    else if (k === "sqrt") o.push("<m:rad><m:radPr><m:degHide m:val=\"1\"/></m:radPr><m:deg/>" + E("e", P(a0)) + "</m:rad>");
                    else if (k === "lim") o.push("<m:func><m:fName><m:limLow><m:e>" + R("lim", true) + "</m:e>" + E("lim", P(a0)) + "</m:limLow></m:fName><m:e/></m:func>");
                    else if (k === "bar") o.push("<m:bar><m:barPr><m:pos m:val=\"top\"/></m:barPr>" + E("e", P(a0)) + "</m:bar>");
                    else if (k === "abs") o.push("<m:d><m:dPr><m:begChr m:val=\"|\"/><m:endChr m:val=\"|\"/></m:dPr>" + E("e", P(a0)) + "</m:d>");
                    else if (k === "vec") o.push("<m:acc><m:accPr><m:chr m:val=\"⃗\"/></m:accPr>" + E("e", P(a0)) + "</m:acc>");
                    else {
                        var end = topEq(s, i), body = s.slice(i, end); i = end;
                        o.push("<m:nary><m:naryPr><m:chr m:val=\"" + BIG[k] + "\"/><m:limLoc m:val=\"" + (k === "int" ? "subSup" : "undOvr") + "\"/>" + (a0 ? "" : "<m:subHide m:val=\"1\"/>") + (a1 ? "" : "<m:supHide m:val=\"1\"/>") + "</m:naryPr>" +
                            E("sub", P(a0)) + E("sup", P(a1)) + E("e", P(body.replace(/^\s+/, ""))) + "</m:nary>");
                    }
                    continue;
                }
                var ch = s[i];
                if (ch === "^" || ch === "_") { var g = grp(s, i + 1); i = g.n; var b = base(o); o.push(ch === "^" ? "<m:sSup>" + E("e", b) + E("sup", g.items) + "</m:sSup>" : "<m:sSub>" + E("e", b) + E("sub", g.items) + "</m:sSub>"); continue; }
                if ((m = /^[A-Za-z]+/.exec(rest))) {
                    var w = m[0];
                    if (GREEK[w]) { o.push(R(GREEK[w])); i += w.length; continue; }
                    if (FN[w]) { o.push(R(w, true)); i += w.length; continue; }
                    o.push(R(ch)); i++; continue;
                }
                if (ch === " ") { if (i > 0 && /[A-Za-z]/.test(s[i - 1] || "") && /[A-Za-z]/.test(s[i + 1] || "") && !FN[lastWord(s, i)]) o.push(R(" ")); i++; continue; }
                if ((m = /^\d+(\.\d+)?/.exec(rest))) { o.push(R(m[0])); i += m[0].length; continue; }
                if ((m = /^(\+-|<=|>=|!=|->|\.\.\.)/.exec(rest))) { o.push(R(SYM[m[0]])); i += m[0].length; continue; }
                o.push(R(ch === "-" ? "−" : ch === "*" ? "·" : ch)); i++;
            }
            return o;
        }
        return "<m:oMath>" + P(s || "").join("") + "</m:oMath>";
    }

    // well-known formulas (public maths), our own names; the second list suits money and numbers work
    var EQS = [
        ["Area of a circle", "A = pi r^2"], ["Right triangle sides", "a^2 + b^2 = c^2"], ["Roots of a quadratic", "x = frac(-b +- sqrt(b^2 - 4ac), 2a)"],
        ["Binomial expansion", "(x + a)^n = sum(k=0, n) binom(n, k) x^k a^(n-k)"], ["Power series of e", "e^x = 1 + frac(x, 1!) + frac(x^2, 2!) + frac(x^3, 3!) + ..."],
        ["Sum of 1 to n", "sum(i=1, n) i = frac(n(n + 1), 2)"], ["Euler's identity", "e^(i pi) + 1 = 0"], ["Distance between points", "d = sqrt((x_2 - x_1)^2 + (y_2 - y_1)^2)"],
        ["Slope of a line", "m = frac(y_2 - y_1, x_2 - x_1)"], ["Compound interest", "A = P(1 + frac(r, n))^(nt)"], ["Sine and cosine", "sin^2 theta + cos^2 theta = 1"],
        ["Average", "bar(x) = frac(1, n) sum(i=1, n) x_i"], ["Standard deviation", "sigma = sqrt(frac(1, N) sum(i=1, N) (x_i - mu)^2)"],
        ["Rate of change", "f′(x) = lim(h->0) frac(f(x + h) - f(x), h)"], ["Area under a curve", "int(a, b) f(x) dx = F(b) - F(a)"], ["Mass and energy", "E = mc^2"],
        ["Wave series", "f(x) = a_0 + sum(n=1, inf) (a_n cos frac(n pi x, L) + b_n sin frac(n pi x, L))"]
    ];
    var BIZ = [
        ["Simple interest", "SI = frac(P * R * T, 100)"], ["Loan instalment", "EMI = frac(P r (1 + r)^n, (1 + r)^n - 1)"], ["Percentage change", "Delta% = frac(New - Old, Old) * 100"],
        ["Yearly growth rate", "CAGR = (frac(End, Start))^(frac(1, years)) - 1"], ["Break-even units", "Units = frac(Fixed cost, Price - Variable cost)"],
        ["Profit margin", "Margin = frac(Revenue - Cost, Revenue)"], ["Present value", "PV = frac(FV, (1 + r)^n)"], ["Net present value", "NPV = sum(t=0, n) frac(C_t, (1 + r)^t)"],
        ["Straight line", "y = mx + c"], ["Speed", "v = frac(d, t)"]
    ];
    function tiles(list, cmd, base) {
        return list.map(function (q, i) { return "<button type='button' data-cmd='" + cmd + "' data-arg='" + (base + i) + "' title='" + esc(q[0]) + "'><b>" + esc(q[0]) + "</b><span class='vk-eq'>" + parse(q[1]) + "</span></button>"; }).join("");
    }
    var ALL = EQS.concat(BIZ);
    var VKEq = window.VKEq = {
        html: function (src) { return parse(src || ""); },
        text: function (src) { return text(src || "").replace(/\s+/g, " ").trim(); },
        omml: omml,
        list: ALL,
        /** Gallery HTML: well-known formulas, then (with money=true) money and numbers. Buttons run cmd with the index. */
        gallery: function (cmd, money) {
            var h = "<div class='vk-rmenu-head'>Well-known formulas</div><div class='vk-eqgal'>" + tiles(EQS, cmd, 0) + "</div>";
            if (money) h = "<div class='vk-rmenu-head'>Money and numbers</div><div class='vk-eqgal'>" + tiles(BIZ, cmd, EQS.length) + "</div>" + h;
            return h;
        }
    };

    // ------------------------------------------------------------------ the Equation window (new or edit, live preview)
    var cb = null;
    function dlg() { return document.getElementById("vkEqDialog"); }
    function box() { return document.getElementById("vkEqText"); }
    function preview() { var p = document.getElementById("vkEqPreview"), b = box(); if (p && b) p.innerHTML = "<span class='vk-eq'>" + (parse(b.value) || "&nbsp;") + "</span>"; }
    VKEq.open = function (src, fn, editing) {
        var d = dlg(); if (!d) return;
        cb = fn; box().value = src || ""; preview();
        var ok = d.querySelector("[data-cmd=vkEqOk]"); if (ok) ok.textContent = editing ? "Save" : "Insert";
        var h = d.querySelector("h3"); if (h) h.textContent = editing ? "Edit equation" : "Equation";
        if (!d.open) d.showModal();
        setTimeout(function () { var b = box(); b.focus(); b.select(); }, 60);
    };
    function wire() {
        var d = dlg(); if (!d || d.getAttribute("data-wired")) return; d.setAttribute("data-wired", "1");
        box().addEventListener("input", preview);
        box().addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.vkEqOk(); } });
        d.addEventListener("click", function (e) {
            var g = e.target.closest("[data-eqg]"); if (!g) return; e.preventDefault();
            var b = box(), s = b.selectionStart || b.value.length, t = g.getAttribute("data-eqg");
            b.value = b.value.slice(0, s) + t + b.value.slice(b.selectionEnd || s); b.focus();
            var at = s + (t.indexOf("()") >= 0 ? t.indexOf("()") + 1 : t.length); b.setSelectionRange(at, at); preview();
        });
    }
    if (window.VK && VK.on) VK.on("vkEqOk", function () {
        var d = dlg(), t = (box().value || "").trim(); if (d) (VK.closeDialog || function (x) { x.close(); })(d);
        var f = cb; cb = null; if (t && f) f(t);
    });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", wire); else wire();
})();

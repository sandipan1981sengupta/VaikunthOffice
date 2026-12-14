/* Hrishikesha Workbook · function pack 2: LAMBDA helpers, the rest of the statistics (t, F, chi-squared, beta, gamma …),
   database functions, bonds and securities, complex numbers, Bessel functions and a few text and maths extras.
   Descriptions are our own wording. Loaded right after workbook-fns.js. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, H = E.h, def = H.def, num = H.num, str = H.str, nums = H.nums, flat = H.flat, grid = H.grid, crit = H.crit;
    var int = H.int, n1 = H.n1, s1 = H.s1, scalar = H.scalar, sum = H.sum, cmp = H.cmp;
    var DIV0 = H.DIV0, VALUE = H.VALUE, NA = H.NA, NUM = H.NUM, CALC = H.CALC;
    E.categories.db = "Database"; E.categories.lambda = "LAMBDA and helpers";
    function opt(a, i, d) { return a[i] === undefined || a[i] === "" ? d : a[i]; }
    function arr(rows) { return { rows: rows, arr: true }; }
    function mean(l) { return l.length ? sum(l) / l.length : 0; }
    function variance(l, pop) { var m = mean(l), s = 0; l.forEach(function (v) { s += (v - m) * (v - m); }); var d = l.length - (pop ? 0 : 1); if (d <= 0) throw DIV0; return s / d; }
    function bool(v) { v = scalar(v); if (typeof v === "boolean") return v; if (typeof v === "number") return v !== 0; if (v === "" || v == null) return false; var s = String(v).toUpperCase(); if (s === "TRUE") return true; if (s === "FALSE") return false; throw VALUE; }
    function lam(v) { if (!E.isLambda(v)) throw VALUE; return v; }
    function call(f, args) { var r = E.callLambda(f, args); return r; }
    function cellOf(v) { return v && v.rows ? scalar(v) : v; }

    // ------------------------------------------------------------ LAMBDA and its helpers
    def("lambda", "LAMBDA", "LAMBDA([name1, …], calculation)", "Makes your own function. Give it a name in Name Manager and use it like any other: =GST(B2).", function () { return CALC; });
    def("lambda", "ISOMITTED", "ISOMITTED(name)", "Inside a LAMBDA: TRUE when that argument was left out.", function () { return false; });
    if (E.fns.LET) { E.fns.LET.cat = "lambda"; E.fns.LET.sig = "LET(name1, value1, [name2, value2, …], calculation)"; E.fns.LET.desc = "Gives names to answers inside a formula, so each is worked out once and the formula reads easily."; }
    def("lambda", "MAP", "MAP(array1, [array2, …], lambda)", "Runs the LAMBDA on each value (or each set of matching values) and returns the answers in the same shape.", function (a) {
        var f = lam(a[a.length - 1]), gs = a.slice(0, -1).map(grid); if (!gs.length) throw VALUE;
        return arr(gs[0].map(function (row, r) { return row.map(function (v, c) { return cellOf(call(f, gs.map(function (g) { return g[r] ? g[r][c] : ""; }))); }); }));
    });
    def("lambda", "REDUCE", "REDUCE([initial], array, lambda)", "Carries a running answer through the array: the LAMBDA gets (so far, value) and returns the new answer.", function (a) {
        var f = lam(a[2]), acc = opt(a, 0, 0); flat([a[1]]).forEach(function (v) { acc = call(f, [acc, v]); }); return acc;
    });
    def("lambda", "SCAN", "SCAN([initial], array, lambda)", "Like REDUCE, but returns every step of the running answer.", function (a) {
        var f = lam(a[2]), acc = opt(a, 0, 0);
        return arr(grid(a[1]).map(function (row) { return row.map(function (v) { acc = call(f, [acc, v]); return cellOf(acc); }); }));
    });
    def("lambda", "BYROW", "BYROW(array, lambda)", "Runs the LAMBDA on each row and returns one answer per row.", function (a) {
        var f = lam(a[1]); return arr(grid(a[0]).map(function (row) { return [cellOf(call(f, [arr([row])]))]; }));
    });
    def("lambda", "BYCOL", "BYCOL(array, lambda)", "Runs the LAMBDA on each column and returns one answer per column.", function (a) {
        var f = lam(a[1]), g = grid(a[0]), out = [];
        for (var c = 0; c < (g[0] || []).length; c++) out.push(cellOf(call(f, [arr(g.map(function (row) { return [row[c]]; }))])));
        return arr([out]);
    });
    def("lambda", "MAKEARRAY", "MAKEARRAY(rows, columns, lambda)", "Builds a table of the size you give; the LAMBDA gets (row, column) for each cell.", function (a) {
        var R = int(a[0]), C = int(a[1]), f = lam(a[2]); if (R < 1 || C < 1 || R * C > 1e6) throw VALUE; var out = [];
        for (var r = 1; r <= R; r++) { var row = []; for (var c = 1; c <= C; c++) row.push(cellOf(call(f, [r, c]))); out.push(row); }
        return arr(out);
    });

    // ------------------------------------------------------------ special functions for the distributions
    function lgamma(x) { var c = [.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61503916999185, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (x < .5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x); x -= 1; var s = c[0]; for (var i = 1; i < 9; i++) s += c[i] / (x + i); var t = x + 7.5; return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(s); }
    function gammaFn(x) { if (x <= 0 && x === Math.floor(x)) throw NUM; return x < .5 ? Math.PI / (Math.sin(Math.PI * x) * gammaFn(1 - x)) : Math.exp(lgamma(x)); }
    // regularized lower incomplete gamma P(a, x)
    function gammaP(a, x) {
        if (x <= 0) return 0;
        if (x < a + 1) { var s = 1 / a, t = s, n = a; for (var i = 0; i < 500; i++) { n++; t *= x / n; s += t; if (Math.abs(t) < Math.abs(s) * 1e-15) break; } return s * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
        return 1 - gammaQcf(a, x);
    }
    function gammaQcf(a, x) {
        var b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
        for (var i = 1; i < 500; i++) { var an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
        return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
    }
    // regularized incomplete beta I_x(a, b)
    function betaI(x, a, b) {
        if (x <= 0) return 0; if (x >= 1) return 1;
        var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
        return x < (a + 1) / (a + b + 2) ? bt * betaCf(x, a, b) / a : 1 - bt * betaCf(1 - x, b, a) / b;
    }
    function betaCf(x, a, b) {
        var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; var h = d;
        for (var m = 1; m <= 500; m++) {
            var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
            d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
            aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
            d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var del = d * c; h *= del;
            if (Math.abs(del - 1) < 1e-15) break;
        }
        return h;
    }
    function erf(x) { // high precision via incomplete gamma
        var v = gammaP(.5, x * x); return x >= 0 ? v : -v;
    }
    function normCdf(z) { return .5 * (1 + erf(z / Math.SQRT2)); }
    function normPdf(z) { return Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); }
    /** Inverse of an increasing cdf on [lo, hi] by bisection then Newton-free refinement. */
    function invert(cdf, p, lo, hi) {
        if (!(p >= 0 && p <= 1)) throw NUM;
        while (cdf(hi) < p && hi < 1e12) hi *= 2;
        for (var i = 0; i < 200; i++) { var mid = (lo + hi) / 2; if (cdf(mid) < p) lo = mid; else hi = mid; if (hi - lo < 1e-14 * Math.max(1, Math.abs(mid))) break; }
        return (lo + hi) / 2;
    }
    function normInv(p) { if (p <= 0 || p >= 1) throw NUM; return invert(normCdf, p, -40, 40); }
    function tCdf(t, df) { var x = df / (df + t * t), ib = .5 * betaI(x, df / 2, .5); return t >= 0 ? 1 - ib : ib; }
    function tPdf(t, df) { return Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2)) / Math.sqrt(df * Math.PI) * Math.pow(1 + t * t / df, -(df + 1) / 2); }
    function tInv(p, df) { if (p <= 0 || p >= 1 || df < 1) throw NUM; return invert(function (t) { return tCdf(t, df); }, p, -1e3, 1e3); }
    function chiCdf(x, k) { return x <= 0 ? 0 : gammaP(k / 2, x / 2); }
    function chiPdf(x, k) { return x < 0 ? 0 : Math.exp((k / 2 - 1) * Math.log(x) - x / 2 - (k / 2) * Math.LN2 - lgamma(k / 2)); }
    function fCdf(x, d1, d2) { return x <= 0 ? 0 : betaI(d1 * x / (d1 * x + d2), d1 / 2, d2 / 2); }
    function fPdf(x, d1, d2) { return x < 0 ? 0 : Math.exp(.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) - Math.log(x) - (lgamma(d1 / 2) + lgamma(d2 / 2) - lgamma((d1 + d2) / 2))); }
    function gammaCdf(x, a, b) { return x <= 0 ? 0 : gammaP(a, x / b); }
    function gammaPdf(x, a, b) { return x < 0 ? 0 : Math.exp((a - 1) * Math.log(x) - x / b - lgamma(a) - a * Math.log(b)); }
    function betaPdf(x, a, b) { return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log(1 - x) - (lgamma(a) + lgamma(b) - lgamma(a + b))); }
    function lnComb(n, k) { return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1); }
    function binomPmf(k, n, p) { if (k < 0 || k > n) return 0; if (p === 0) return k === 0 ? 1 : 0; if (p === 1) return k === n ? 1 : 0; return Math.exp(lnComb(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p)); }
    function pos(v, strict) { var x = n1(v); if (strict ? x <= 0 : x < 0) throw NUM; return x; }
    function prob(v) { var x = n1(v); if (x < 0 || x > 1) throw NUM; return x; }

    // ------------------------------------------------------------ statistics
    function dist(names, sig, desc, fn) { names.forEach(function (n) { def("stats", n, n + sig, desc, fn); }); }
    dist(["T.DIST"], "(x, degrees, cumulative)", "Student's t distribution (left tail when cumulative).", function (a) { var x = n1(a[0]), d = n1(a[1]); if (d < 1) throw NUM; return bool(a[2]) ? tCdf(x, d) : tPdf(x, d); });
    dist(["T.DIST.RT"], "(x, degrees)", "Right tail of Student's t distribution.", function (a) { var d = n1(a[1]); if (d < 1) throw NUM; return 1 - tCdf(n1(a[0]), d); });
    dist(["T.DIST.2T"], "(x, degrees)", "Both tails of Student's t distribution.", function (a) { var x = n1(a[0]), d = n1(a[1]); if (x < 0 || d < 1) throw NUM; return 2 * (1 - tCdf(x, d)); });
    dist(["TDIST"], "(x, degrees, tails)", "Older form: one or two tails of Student's t.", function (a) { var x = n1(a[0]), d = n1(a[1]), t = int(a[2]); if (x < 0 || d < 1 || (t !== 1 && t !== 2)) throw NUM; return t * (1 - tCdf(x, d)); });
    dist(["T.INV"], "(probability, degrees)", "The t value with this left-tail probability.", function (a) { return tInv(n1(a[0]), n1(a[1])); });
    dist(["T.INV.2T", "TINV"], "(probability, degrees)", "The t value with this two-tailed probability.", function (a) { var p = n1(a[0]); if (p <= 0 || p > 1) throw NUM; return tInv(1 - p / 2, n1(a[1])); });
    dist(["T.TEST", "TTEST"], "(array1, array2, tails, type)", "Probability from Student's t test: type 1 paired, 2 equal variance, 3 unequal variance.", function (a) {
        var x = nums([a[0]]), y = nums([a[1]]), tails = int(a[2]), type = int(a[3]), t, df;
        if (type === 1) { if (x.length !== y.length) throw NA; var d = x.map(function (v, i) { return v - y[i]; }); t = mean(d) / Math.sqrt(variance(d) / d.length); df = d.length - 1; }
        else if (type === 2) { var n1_ = x.length, n2 = y.length, sp = ((n1_ - 1) * variance(x) + (n2 - 1) * variance(y)) / (n1_ + n2 - 2); t = (mean(x) - mean(y)) / Math.sqrt(sp * (1 / n1_ + 1 / n2)); df = n1_ + n2 - 2; }
        else if (type === 3) { var vx = variance(x) / x.length, vy = variance(y) / y.length; t = (mean(x) - mean(y)) / Math.sqrt(vx + vy); df = (vx + vy) * (vx + vy) / (vx * vx / (x.length - 1) + vy * vy / (y.length - 1)); }
        else throw NUM;
        if (tails !== 1 && tails !== 2) throw NUM;
        return tails * (1 - tCdf(Math.abs(t), df));
    });
    dist(["CHISQ.DIST"], "(x, degrees, cumulative)", "Chi-squared distribution (left tail when cumulative).", function (a) { var x = pos(a[0]), k = n1(a[1]); if (k < 1) throw NUM; return bool(a[2]) ? chiCdf(x, k) : chiPdf(x, k); });
    dist(["CHISQ.DIST.RT", "CHIDIST"], "(x, degrees)", "Right tail of the chi-squared distribution.", function (a) { var x = pos(a[0]), k = n1(a[1]); if (k < 1) throw NUM; return 1 - chiCdf(x, k); });
    dist(["CHISQ.INV"], "(probability, degrees)", "The chi-squared value with this left-tail probability.", function (a) { var p = prob(a[0]), k = n1(a[1]); return invert(function (x) { return chiCdf(x, k); }, p, 0, Math.max(10, k * 4)); });
    dist(["CHISQ.INV.RT", "CHIINV"], "(probability, degrees)", "The chi-squared value with this right-tail probability.", function (a) { var p = prob(a[0]), k = n1(a[1]); return invert(function (x) { return chiCdf(x, k); }, 1 - p, 0, Math.max(10, k * 4)); });
    dist(["CHISQ.TEST", "CHITEST"], "(actual, expected)", "Probability that the actual counts fit the expected ones (chi-squared test).", function (a) {
        var A = grid(a[0]), X = grid(a[1]), s = 0, R = A.length, C = (A[0] || []).length;
        if (R !== X.length || C !== (X[0] || []).length) throw NA;
        for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) { var e = num(X[r][c]); if (!e) throw DIV0; s += Math.pow(num(A[r][c]) - e, 2) / e; }
        var df = R > 1 && C > 1 ? (R - 1) * (C - 1) : R * C - 1; return 1 - chiCdf(s, df);
    });
    dist(["F.DIST"], "(x, degrees1, degrees2, cumulative)", "F distribution (left tail when cumulative).", function (a) { var x = pos(a[0]), d1 = n1(a[1]), d2 = n1(a[2]); return bool(a[3]) ? fCdf(x, d1, d2) : fPdf(x, d1, d2); });
    dist(["F.DIST.RT", "FDIST"], "(x, degrees1, degrees2)", "Right tail of the F distribution.", function (a) { return 1 - fCdf(pos(a[0]), n1(a[1]), n1(a[2])); });
    dist(["F.INV"], "(probability, degrees1, degrees2)", "The F value with this left-tail probability.", function (a) { var p = prob(a[0]), d1 = n1(a[1]), d2 = n1(a[2]); return invert(function (x) { return fCdf(x, d1, d2); }, p, 0, 100); });
    dist(["F.INV.RT", "FINV"], "(probability, degrees1, degrees2)", "The F value with this right-tail probability.", function (a) { var p = prob(a[0]), d1 = n1(a[1]), d2 = n1(a[2]); return invert(function (x) { return fCdf(x, d1, d2); }, 1 - p, 0, 100); });
    dist(["F.TEST", "FTEST"], "(array1, array2)", "Two-tailed probability that the two variances are not different.", function (a) {
        var x = nums([a[0]]), y = nums([a[1]]), f = variance(x) / variance(y), p = fCdf(f, x.length - 1, y.length - 1); return 2 * Math.min(p, 1 - p);
    });
    dist(["GAMMA.DIST", "GAMMADIST"], "(x, alpha, beta, cumulative)", "Gamma distribution.", function (a) { var x = pos(a[0]), al = pos(a[1], 1), be = pos(a[2], 1); return bool(a[3]) ? gammaCdf(x, al, be) : gammaPdf(x, al, be); });
    dist(["GAMMA.INV", "GAMMAINV"], "(probability, alpha, beta)", "The x with this gamma left-tail probability.", function (a) { var p = prob(a[0]), al = pos(a[1], 1), be = pos(a[2], 1); return invert(function (x) { return gammaCdf(x, al, be); }, p, 0, al * be * 10 + 10); });
    dist(["GAMMALN.PRECISE"], "(x)", "Natural log of the gamma function.", function (a) { return lgamma(pos(a[0], 1)); });
    dist(["BETA.DIST"], "(x, alpha, beta, cumulative, [A], [B])", "Beta distribution, optionally between A and B.", function (a) { var lo = n1(opt(a, 4, 0)), hi = n1(opt(a, 5, 1)), x = (n1(a[0]) - lo) / (hi - lo), al = pos(a[1], 1), be = pos(a[2], 1); if (x < 0 || x > 1) throw NUM; return bool(a[3]) ? betaI(x, al, be) : betaPdf(x, al, be) / (hi - lo); });
    dist(["BETADIST"], "(x, alpha, beta, [A], [B])", "Older form: cumulative beta distribution.", function (a) { var lo = n1(opt(a, 3, 0)), hi = n1(opt(a, 4, 1)), x = (n1(a[0]) - lo) / (hi - lo); if (x < 0 || x > 1) throw NUM; return betaI(x, pos(a[1], 1), pos(a[2], 1)); });
    dist(["BETA.INV", "BETAINV"], "(probability, alpha, beta, [A], [B])", "The x with this cumulative beta probability.", function (a) { var p = prob(a[0]), al = pos(a[1], 1), be = pos(a[2], 1), lo = n1(opt(a, 3, 0)), hi = n1(opt(a, 4, 1)); return lo + (hi - lo) * invert(function (x) { return betaI(x, al, be); }, p, 0, 1); });
    dist(["BINOM.DIST.RANGE"], "(trials, probability, successes, [successes2])", "Chance that the successes land between two counts.", function (a) { var n = int(a[0]), p = prob(a[1]), s1_ = int(a[2]), s2 = int(opt(a, 3, s1_)), t = 0; for (var k = s1_; k <= s2; k++) t += binomPmf(k, n, p); return t; });
    dist(["BINOM.INV", "CRITBINOM"], "(trials, probability, alpha)", "The smallest number of successes whose cumulative chance reaches alpha.", function (a) { var n = int(a[0]), p = prob(a[1]), al = prob(a[2]), t = 0; for (var k = 0; k <= n; k++) { t += binomPmf(k, n, p); if (t >= al - 1e-12) return k; } return n; });
    dist(["BINOMDIST"], "(successes, trials, probability, cumulative)", "Older form of BINOM.DIST.", function (a) { var k = int(a[0]), n = int(a[1]), p = prob(a[2]); if (!bool(a[3])) return binomPmf(k, n, p); var t = 0; for (var i = 0; i <= k; i++) t += binomPmf(i, n, p); return t; });
    dist(["NEGBINOM.DIST"], "(failures, successes, probability, cumulative)", "Chance of so many failures before the given number of successes.", function (a) { var f = int(a[0]), s = int(a[1]), p = prob(a[2]); function pm(k) { return Math.exp(lnComb(k + s - 1, k) + s * Math.log(p) + k * Math.log(1 - p)); } if (!bool(a[3])) return pm(f); var t = 0; for (var k = 0; k <= f; k++) t += pm(k); return t; });
    dist(["NEGBINOMDIST"], "(failures, successes, probability)", "Older form of NEGBINOM.DIST.", function (a) { var f = int(a[0]), s = int(a[1]), p = prob(a[2]); return Math.exp(lnComb(f + s - 1, f) + s * Math.log(p) + f * Math.log(1 - p)); });
    dist(["HYPGEOM.DIST"], "(sample_successes, sample_size, population_successes, population_size, cumulative)", "Chance of so many successes when drawing without putting back.", function (a) {
        var k = int(a[0]), n = int(a[1]), K = int(a[2]), N = int(a[3]);
        function pm(i) { return Math.exp(lnComb(K, i) + lnComb(N - K, n - i) - lnComb(N, n)); }
        if (!bool(a[4])) return pm(k); var t = 0; for (var i = Math.max(0, n - N + K); i <= k; i++) t += pm(i); return t;
    });
    dist(["HYPGEOMDIST"], "(sample_successes, sample_size, population_successes, population_size)", "Older form of HYPGEOM.DIST.", function (a) { var k = int(a[0]), n = int(a[1]), K = int(a[2]), N = int(a[3]); return Math.exp(lnComb(K, k) + lnComb(N - K, n - k) - lnComb(N, n)); });
    dist(["LOGNORM.DIST"], "(x, mean, standard_dev, cumulative)", "Log-normal distribution.", function (a) { var x = pos(a[0], 1), m = n1(a[1]), s = pos(a[2], 1), z = (Math.log(x) - m) / s; return bool(a[3]) ? normCdf(z) : normPdf(z) / (x * s); });
    dist(["LOGNORMDIST"], "(x, mean, standard_dev)", "Older form: cumulative log-normal.", function (a) { return normCdf((Math.log(pos(a[0], 1)) - n1(a[1])) / pos(a[2], 1)); });
    dist(["LOGNORM.INV", "LOGINV"], "(probability, mean, standard_dev)", "The x with this cumulative log-normal probability.", function (a) { return Math.exp(n1(a[1]) + pos(a[2], 1) * normInv(n1(a[0]))); });
    dist(["EXPONDIST"], "(x, lambda, cumulative)", "Older form of EXPON.DIST.", function (a) { var x = pos(a[0]), l = pos(a[1], 1); return bool(a[2]) ? 1 - Math.exp(-l * x) : l * Math.exp(-l * x); });
    dist(["WEIBULL", "WEIBULL.DIST"], "(x, alpha, beta, cumulative)", "Weibull distribution, used for how long things last.", function (a) { var x = pos(a[0]), k = pos(a[1], 1), l = pos(a[2], 1); return bool(a[3]) ? 1 - Math.exp(-Math.pow(x / l, k)) : k / l * Math.pow(x / l, k - 1) * Math.exp(-Math.pow(x / l, k)); });
    dist(["PHI"], "(x)", "Height of the standard normal curve at x.", function (a) { return normPdf(n1(a[0])); });
    dist(["GAUSS"], "(z)", "Chance that a standard normal value falls between the mean and z.", function (a) { return normCdf(n1(a[0])) - .5; });
    dist(["Z.TEST", "ZTEST"], "(array, x, [sigma])", "One-tailed probability of a z test.", function (a) { var l = nums([a[0]]), s = a[2] === undefined || a[2] === "" ? Math.sqrt(variance(l)) : n1(a[2]); return 1 - normCdf((mean(l) - n1(a[1])) / (s / Math.sqrt(l.length))); });
    dist(["CONFIDENCE.T"], "(alpha, standard_dev, size)", "Half-width of a confidence interval using Student's t.", function (a) { var al = n1(a[0]), s = pos(a[1], 1), n = int(a[2]); if (al <= 0 || al >= 1 || n < 2) throw NUM; return tInv(1 - al / 2, n - 1) * s / Math.sqrt(n); });
    dist(["PERMUTATIONA"], "(number, chosen)", "Ordered arrangements when items can repeat.", function (a) { return Math.pow(int(a[0]), int(a[1])); });
    dist(["PERCENTRANK.EXC"], "(array, x, [significance])", "Rank of x as a percentage, excluding 0 and 1.", function (a) {
        var l = nums([a[0]]).sort(function (p, q) { return p - q; }), x = n1(a[1]), d = int(opt(a, 2, 3)), n = l.length; if (!n || x < l[0] || x > l[n - 1]) throw NA;
        var i = 0; while (i < n - 1 && l[i + 1] <= x) i++; var r = (i + 1 + (l[i] === x ? 0 : (x - l[i]) / (l[i + 1] - l[i]))) / (n + 1), f = Math.pow(10, d); return Math.floor(r * f) / f;
    });
    dist(["SKEW.P"], "(number1, …)", "Skewness of a whole population.", function (a) { var l = nums(a), m = mean(l), s = Math.sqrt(variance(l, true)), t = 0; if (!s) throw DIV0; l.forEach(function (v) { t += Math.pow((v - m) / s, 3); }); return t / l.length; });
    function aVals(a) { var out = []; a.forEach(function (x) { if (x && x.rows) flat([x]).forEach(function (v) { if (v === "") return; out.push(typeof v === "number" ? v : v === true ? 1 : 0); }); else if (x !== "") out.push(n1(x)); }); return out; }
    dist(["STDEVA"], "(value1, …)", "Standard deviation of a sample, counting text as 0 and TRUE as 1.", function (a) { return Math.sqrt(variance(aVals(a))); });
    dist(["STDEVPA"], "(value1, …)", "Standard deviation of a population, counting text as 0 and TRUE as 1.", function (a) { return Math.sqrt(variance(aVals(a), true)); });
    dist(["VARA"], "(value1, …)", "Variance of a sample, counting text as 0 and TRUE as 1.", function (a) { return variance(aVals(a)); });
    dist(["VARPA"], "(value1, …)", "Variance of a population, counting text as 0 and TRUE as 1.", function (a) { return variance(aVals(a), true); });
    def("stats", "LOGEST", "LOGEST(known_y, [known_x], [const])", "Fits y = b·m^x and returns m and b.", function (a) {
        var ys = nums([a[0]]), xs = a[1] === undefined || a[1] === "" ? ys.map(function (v, i) { return i + 1; }) : nums([a[1]]); if (xs.length !== ys.length) throw NA;
        var ly = ys.map(function (y) { if (y <= 0) throw NUM; return Math.log(y); }), mx = mean(xs), my = mean(ly), sxy = 0, sxx = 0;
        if (a[2] === false) { xs.forEach(function (x, i) { sxy += x * ly[i]; sxx += x * x; }); return arr([[Math.exp(sxy / sxx), 1]]); }
        xs.forEach(function (x, i) { sxy += (x - mx) * (ly[i] - my); sxx += (x - mx) * (x - mx); }); var m = sxy / sxx; return arr([[Math.exp(m), Math.exp(my - m * mx)]]);
    });

    // ------------------------------------------------------------ maths
    function trig(name, fn, desc) { def("trig", name, name + "(number)", desc, function (a) { var v = fn(n1(a[0])); if (!isFinite(v)) throw NUM; return v; }); }
    trig("COTH", function (x) { if (!x) throw DIV0; var e = Math.exp(2 * x); return (e + 1) / (e - 1); }, "Hyperbolic cotangent.");
    trig("CSCH", function (x) { if (!x) throw DIV0; return 2 / (Math.exp(x) - Math.exp(-x)); }, "Hyperbolic cosecant.");
    trig("SECH", function (x) { return 2 / (Math.exp(x) + Math.exp(-x)); }, "Hyperbolic secant.");
    trig("ACOTH", function (x) { if (Math.abs(x) <= 1) throw NUM; return .5 * Math.log((x + 1) / (x - 1)); }, "Inverse hyperbolic cotangent.");
    def("math", "CEILING.PRECISE", "CEILING.PRECISE(number, [significance])", "Rounds up to the next multiple, whatever the signs.", function (a) { var x = n1(a[0]), s = Math.abs(n1(opt(a, 1, 1))); return s ? Math.ceil(x / s) * s : 0; });
    def("math", "FLOOR.PRECISE", "FLOOR.PRECISE(number, [significance])", "Rounds down to the multiple below, whatever the signs.", function (a) { var x = n1(a[0]), s = Math.abs(n1(opt(a, 1, 1))); return s ? Math.floor(x / s) * s : 0; });
    def("math", "SERIESSUM", "SERIESSUM(x, n, m, coefficients)", "Sum of a power series: a1·x^n + a2·x^(n+m) + …", function (a) { var x = n1(a[0]), n = n1(a[1]), m = n1(a[2]), t = 0; nums([a[3]]).forEach(function (c, i) { t += c * Math.pow(x, n + i * m); }); return t; });
    def("math", "MINVERSE", "MINVERSE(array)", "The inverse of a square matrix.", function (a) {
        var g = grid(a[0]), n = g.length; if (!n || g[0].length !== n) throw VALUE;
        var M = g.map(function (row, i) { return row.map(function (v) { if (typeof v !== "number") throw VALUE; return v; }).concat(g.map(function (r2, j) { return i === j ? 1 : 0; })); });
        for (var c = 0; c < n; c++) {
            var piv = c; for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
            if (Math.abs(M[piv][c]) < 1e-14) throw NUM; var t = M[c]; M[c] = M[piv]; M[piv] = t;
            var d = M[c][c]; for (var k = 0; k < 2 * n; k++) M[c][k] /= d;
            for (r = 0; r < n; r++) if (r !== c) { var f = M[r][c]; if (f) for (k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k]; }
        }
        return arr(M.map(function (row) { return row.slice(n); }));
    });
    def("math", "ERF.PRECISE", "ERF.PRECISE(x)", "The error function from 0 to x.", function (a) { return erf(n1(a[0])); });
    def("math", "ERFC.PRECISE", "ERFC.PRECISE(x)", "1 minus the error function.", function (a) { return 1 - erf(n1(a[0])); });
    def("math", "PERCENTOF", "PERCENTOF(subset, total)", "What share of the total the subset makes up.", function (a) { var t = sum(nums([a[1]])); if (!t) throw DIV0; return sum(nums([a[0]])) / t; });

    // ------------------------------------------------------------ lookup extras
    def("lookup", "TRIMRANGE", "TRIMRANGE(range, [rows], [columns])", "Drops empty rows and columns from the edges of a range (0 none, 1 start, 2 end, 3 both).", function (a) {
        var g = grid(a[0]).map(function (r) { return r.slice(); }), tr = int(opt(a, 1, 3)), tc = int(opt(a, 2, 3));
        function emptyRow(r) { return r.every(function (v) { return v === "" || v == null; }); }
        if (tr & 1) while (g.length && emptyRow(g[0])) g.shift();
        if (tr & 2) while (g.length && emptyRow(g[g.length - 1])) g.pop();
        if (!g.length) throw CALC;
        function emptyCol(c) { return g.every(function (r) { return r[c] === "" || r[c] == null; }); }
        if (tc & 1) while (g[0].length && emptyCol(0)) g.forEach(function (r) { r.shift(); });
        if (tc & 2) while (g[0].length && emptyCol(g[0].length - 1)) g.forEach(function (r) { r.pop(); });
        if (!g[0].length) throw CALC;
        return arr(g);
    });
    function aggWith(f, vals) {
        if (E.isLambda(f)) return cellOf(call(f, [arr(vals.map(function (v) { return [v]; }))]));
        var name = typeof f === "string" ? f.toUpperCase() : "SUM", fn = E.fns[name]; if (!fn) throw VALUE;
        return cellOf(fn.fn([arr(vals.map(function (v) { return [v]; }))]));
    }
    def("lookup", "GROUPBY", "GROUPBY(row_fields, values, function, [headers], [totals])", "Groups rows by the first range and sums (or runs your LAMBDA on) the values of each group. Totals: 0 none, 1 grand total.", function (a) {
        var keys = grid(a[0]), vals = grid(a[1]), f = a[2], hdr = int(opt(a, 3, 0)), tot = int(opt(a, 4, 1)), order = [], groups = {};
        if (keys.length !== vals.length) throw VALUE;
        var start = hdr ? 1 : 0, out = [];
        if (hdr) out.push(keys[0].concat(vals[0]));
        for (var r = start; r < keys.length; r++) {
            var k = JSON.stringify(keys[r].map(function (v) { return typeof v === "string" ? v.toLowerCase() : v; }));
            if (!groups[k]) { groups[k] = { key: keys[r], rows: [] }; order.push(k); }
            groups[k].rows.push(vals[r]);
        }
        order.sort(function (x, y) { var p = groups[x].key, q = groups[y].key; for (var i = 0; i < p.length; i++) { if (cmp("<", p[i], q[i]) === true) return -1; if (cmp(">", p[i], q[i]) === true) return 1; } return 0; });
        order.forEach(function (k) { var g = groups[k]; out.push(g.key.concat(g.rows[0].map(function (_, c) { return aggWith(f, g.rows.map(function (row) { return row[c]; })); }))); });
        if (tot) { var all = vals.slice(start), blank = keys[0].map(function (_, i) { return i ? "" : "Total"; }); out.push(blank.concat(all[0].map(function (_, c) { return aggWith(f, all.map(function (row) { return row[c]; })); }))); }
        return arr(out);
    });
    def("lookup", "PIVOTBY", "PIVOTBY(row_fields, column_fields, values, function)", "A quick pivot table in a formula: groups by rows and columns and sums (or runs your LAMBDA on) the values.", function (a) {
        var rk = flat([a[0]]), ck = flat([a[1]]), vs = flat([a[2]]), f = a[3], rows = [], cols = [], cell = {};
        if (rk.length !== ck.length || rk.length !== vs.length) throw VALUE;
        function add(list, v) { if (list.indexOf(v) < 0) list.push(v); }
        rk.forEach(function (r, i) { add(rows, r); add(cols, ck[i]); var k = r + "\u0001" + ck[i]; (cell[k] || (cell[k] = [])).push(vs[i]); });
        var srt = function (x, y) { return cmp("<", x, y) === true ? -1 : cmp(">", x, y) === true ? 1 : 0; }; rows.sort(srt); cols.sort(srt);
        var out = [[""].concat(cols, ["Total"])];
        rows.forEach(function (r) { var line = [r]; cols.forEach(function (c) { var l = cell[r + "\u0001" + c]; line.push(l ? aggWith(f, l) : ""); }); line.push(aggWith(f, vs.filter(function (v, i) { return rk[i] === r; }))); out.push(line); });
        var last = ["Total"]; cols.forEach(function (c) { last.push(aggWith(f, vs.filter(function (v, i) { return ck[i] === c; }))); }); last.push(aggWith(f, vs)); out.push(last);
        return arr(out);
    });

    // ------------------------------------------------------------ text extras (byte forms behave like the normal ones for our text)
    [["FINDB", "FIND"], ["SEARCHB", "SEARCH"], ["LEFTB", "LEFT"], ["RIGHTB", "RIGHT"], ["MIDB", "MID"], ["REPLACEB", "REPLACE"]].forEach(function (p) {
        var base = E.fns[p[1]]; if (base) def("text", p[0], base.sig.replace(p[1], p[0]), "Same as " + p[1] + " (kept for files from other spreadsheet apps).", function (a, si) { return base.fn(a, si); });
    });
    function widthMap(s, toHalf) { return String(s).replace(toHalf ? /[！-～　]/g : /[!-~ ]/g, function (ch) { var c = ch.charCodeAt(0); if (toHalf) return c === 0x3000 ? " " : String.fromCharCode(c - 0xFEE0); return c === 32 ? "　" : String.fromCharCode(c + 0xFEE0); }); }
    def("text", "ASC", "ASC(text)", "Turns full-width letters and digits into normal width.", function (a) { return widthMap(s1(a[0]), true); });
    def("text", "DBCS", "DBCS(text)", "Turns normal letters and digits into full width.", function (a) { return widthMap(s1(a[0]), false); });
    def("text", "JIS", "JIS(text)", "Same as DBCS.", function (a) { return widthMap(s1(a[0]), false); });
    def("text", "PHONETIC", "PHONETIC(text)", "The reading guide of the text (the text itself here).", function (a) { return s1(a[0]); });
    def("text", "ENCODEURL", "ENCODEURL(text)", "Makes text safe to put in a web address.", function (a) { return encodeURIComponent(s1(a[0])); });
    def("text", "USDOLLAR", "USDOLLAR(number, [decimals])", "The number as dollar text, like $1,234.50.", function (a) { var d = int(opt(a, 1, 2)), x = n1(a[0]); return (x < 0 ? "-$" : "$") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: Math.max(0, d), maximumFractionDigits: Math.max(0, d) }); });

    // ------------------------------------------------------------ database functions: (database, field, criteria)
    function dbRows(a) {
        var db = grid(a[0]), head = db[0].map(function (h) { return str(h).toLowerCase(); }), fld = scalar(a[1]), fi;
        if (fld === "" || fld == null) fi = -1; else if (typeof fld === "number") fi = fld - 1; else fi = head.indexOf(String(fld).toLowerCase());
        var cr = grid(a[2]), ch = cr[0].map(function (h) { return str(h).toLowerCase(); }), tests = [];
        for (var r = 1; r < cr.length; r++) {
            var t = []; ch.forEach(function (h, c) { var v = cr[r][c]; if (v === "" || v == null) return; var col = head.indexOf(h); if (col < 0) return; t.push([col, crit(v)]); });
            tests.push(t);
        }
        if (!tests.length) tests.push([]);
        var out = [];
        for (var i = 1; i < db.length; i++) if (tests.some(function (t) { return t.every(function (x) { return x[1](db[i][x[0]]); }); })) out.push(fi < 0 ? db[i] : db[i][fi]);
        return { list: out, field: fi };
    }
    function dnums(a) { return dbRows(a).list.filter(function (v) { return typeof v === "number"; }); }
    function dbfn(name, desc, fn) { def("db", name, name + "(database, field, criteria)", desc, fn); }
    dbfn("DSUM", "Adds the field for the rows that meet the criteria.", function (a) { return sum(dnums(a)); });
    dbfn("DAVERAGE", "Average of the field for the rows that meet the criteria.", function (a) { var l = dnums(a); if (!l.length) throw DIV0; return mean(l); });
    dbfn("DCOUNT", "Counts numbers in the field for the rows that meet the criteria.", function (a) { var r = dbRows(a); return r.field < 0 ? r.list.length : r.list.filter(function (v) { return typeof v === "number"; }).length; });
    dbfn("DCOUNTA", "Counts filled cells in the field for the rows that meet the criteria.", function (a) { var r = dbRows(a); return r.field < 0 ? r.list.length : r.list.filter(function (v) { return v !== "" && v != null; }).length; });
    dbfn("DMAX", "Largest value of the field for the rows that meet the criteria.", function (a) { var l = dnums(a); return l.length ? Math.max.apply(null, l) : 0; });
    dbfn("DMIN", "Smallest value of the field for the rows that meet the criteria.", function (a) { var l = dnums(a); return l.length ? Math.min.apply(null, l) : 0; });
    dbfn("DPRODUCT", "Multiplies the field for the rows that meet the criteria.", function (a) { return dnums(a).reduce(function (p, v) { return p * v; }, 1); });
    dbfn("DGET", "The one value of the field that meets the criteria.", function (a) { var l = dbRows(a).list; if (!l.length) throw VALUE; if (l.length > 1) throw NUM; return l[0]; });
    dbfn("DSTDEV", "Sample standard deviation of the field for matching rows.", function (a) { return Math.sqrt(variance(dnums(a))); });
    dbfn("DSTDEVP", "Population standard deviation of the field for matching rows.", function (a) { return Math.sqrt(variance(dnums(a), true)); });
    dbfn("DVAR", "Sample variance of the field for matching rows.", function (a) { return variance(dnums(a)); });
    dbfn("DVARP", "Population variance of the field for matching rows.", function (a) { return variance(dnums(a), true); });

    // ------------------------------------------------------------ bonds and securities
    function ymd(n) { var d = E.fromSerial(Math.floor(n1(n))); return d; }
    function serial(d) { return E.toSerial(d.y, d.m, d.d); }
    function addMonths(d, m) { var y = d.y, mo = d.m + m; while (mo > 12) { mo -= 12; y++; } while (mo < 1) { mo += 12; y--; } var last = new Date(Date.UTC(y, mo, 0)).getUTCDate(); return { y: y, m: mo, d: Math.min(d.d, last) }; }
    function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
    function days360(s, e, eu) {
        var sd = s.d, ed = e.d;
        if (eu) { if (sd === 31) sd = 30; if (ed === 31) ed = 30; }
        else { var sl = s.m === 2 && sd === (isLeap(s.y) ? 29 : 28); if (sl) sd = 30; if (sd === 31) sd = 30; if (ed === 31 && sd >= 30) ed = 30; }
        return (e.y - s.y) * 360 + (e.m - s.m) * 30 + (ed - sd);
    }
    function dayCount(s, e, basis) { var S = ymd(s), Ee = ymd(e); switch (basis) { case 0: return days360(S, Ee, false); case 4: return days360(S, Ee, true); default: return n1(e) - n1(s); } }
    function yearDays(basis, y) { return basis === 1 ? (isLeap(y) ? 366 : 365) : basis === 3 ? 365 : 360; }
    function chkBasis(b) { b = int(b === undefined || b === "" ? 0 : b); if (b < 0 || b > 4) throw NUM; return b; }
    // coupon dates around settlement
    function coupons(settle, mat, freq) {
        if ([1, 2, 4].indexOf(freq) < 0) throw NUM; var M = ymd(mat), step = 12 / freq, n = 0, prev = M, next;
        var s = Math.floor(n1(settle)); if (s >= Math.floor(n1(mat))) throw NUM;
        while (serial(prev) > s) { n++; next = prev; prev = addMonths(M, -step * n); }
        return { pcd: serial(prev), ncd: serial(next), num: n };
    }
    function couponDays(pcd, ncd, basis, freq) { if (basis === 1) return ncd - pcd; return (basis === 3 ? 365 : 360) / freq; }
    function args(a, from) { var basis = chkBasis(a[from]); return basis; }
    def("money", "COUPPCD", "COUPPCD(settlement, maturity, frequency, [basis])", "The coupon date just before settlement.", function (a) { return coupons(a[0], a[1], int(a[2])).pcd; });
    def("money", "COUPNCD", "COUPNCD(settlement, maturity, frequency, [basis])", "The next coupon date after settlement.", function (a) { return coupons(a[0], a[1], int(a[2])).ncd; });
    def("money", "COUPNUM", "COUPNUM(settlement, maturity, frequency, [basis])", "How many coupons are still to be paid.", function (a) { return coupons(a[0], a[1], int(a[2])).num; });
    def("money", "COUPDAYBS", "COUPDAYBS(settlement, maturity, frequency, [basis])", "Days from the last coupon to settlement.", function (a) { var b = args(a, 3), c = coupons(a[0], a[1], int(a[2])); return dayCount(c.pcd, a[0], b); });
    def("money", "COUPDAYS", "COUPDAYS(settlement, maturity, frequency, [basis])", "Days in the coupon period that holds settlement.", function (a) { var b = args(a, 3), f = int(a[2]), c = coupons(a[0], a[1], f); return couponDays(c.pcd, c.ncd, b, f); });
    def("money", "COUPDAYSNC", "COUPDAYSNC(settlement, maturity, frequency, [basis])", "Days from settlement to the next coupon.", function (a) { var b = args(a, 3), f = int(a[2]), c = coupons(a[0], a[1], f); return b === 0 || b === 4 ? couponDays(c.pcd, c.ncd, b, f) - dayCount(c.pcd, a[0], b) : c.ncd - Math.floor(n1(a[0])); });
    function bondPrice(settle, mat, rate, yld, redemp, freq, basis) {
        var c = coupons(settle, mat, freq), E_ = couponDays(c.pcd, c.ncd, basis, freq), A = dayCount(c.pcd, settle, basis), DSC = (basis === 0 || basis === 4) ? E_ - A : c.ncd - Math.floor(n1(settle)), N = c.num, cp = 100 * rate / freq, r = yld / freq;
        if (N === 1) return (redemp + cp) / (1 + DSC / E_ * r) - A / E_ * cp;
        var p = redemp / Math.pow(1 + r, N - 1 + DSC / E_);
        for (var k = 1; k <= N; k++) p += cp / Math.pow(1 + r, k - 1 + DSC / E_);
        return p - A / E_ * cp;
    }
    function solve(f, target, guess) { var x = guess, h; for (var i = 0; i < 100; i++) { var y = f(x) - target; h = Math.max(1e-7, Math.abs(x) * 1e-7); var d = (f(x + h) - f(x - h)) / (2 * h); if (!d) break; var nx = x - y / d; if (!isFinite(nx)) break; if (Math.abs(nx - x) < 1e-12) return nx; x = nx; } if (Math.abs(f(x) - target) < 1e-6) return x; throw NUM; }
    def("money", "PRICE", "PRICE(settlement, maturity, rate, yield, redemption, frequency, [basis])", "Price per 100 face value of a bond that pays regular interest.", function (a) { return bondPrice(a[0], a[1], n1(a[2]), n1(a[3]), n1(a[4]), int(a[5]), chkBasis(a[6])); });
    def("money", "YIELD", "YIELD(settlement, maturity, rate, price, redemption, frequency, [basis])", "Yield of a bond that pays regular interest.", function (a) { var b = chkBasis(a[6]), f = int(a[5]); return solve(function (y) { return bondPrice(a[0], a[1], n1(a[2]), y, n1(a[4]), f, b); }, n1(a[3]), n1(a[2]) || .05); });
    function macaulay(settle, mat, rate, yld, freq, basis) {
        var c = coupons(settle, mat, freq), E_ = couponDays(c.pcd, c.ncd, basis, freq), A = dayCount(c.pcd, settle, basis), f0 = (E_ - A) / E_, cp = 100 * rate / freq, r = yld / freq, pv = 0, w = 0;
        for (var k = 1; k <= c.num; k++) { var t = k - 1 + f0, cf = cp + (k === c.num ? 100 : 0), d = cf / Math.pow(1 + r, t); pv += d; w += t * d; }
        return w / pv / freq;
    }
    def("money", "DURATION", "DURATION(settlement, maturity, coupon, yield, frequency, [basis])", "Macaulay duration of a bond, in years.", function (a) { return macaulay(a[0], a[1], n1(a[2]), n1(a[3]), int(a[4]), chkBasis(a[5])); });
    def("money", "MDURATION", "MDURATION(settlement, maturity, coupon, yield, frequency, [basis])", "Modified duration of a bond, in years.", function (a) { var f = int(a[4]); return macaulay(a[0], a[1], n1(a[2]), n1(a[3]), f, chkBasis(a[5])) / (1 + n1(a[3]) / f); });
    function yfrac(s, e, b) { var S = ymd(s); return dayCount(s, e, b) / (b === 1 ? (isLeap(S.y) ? 366 : 365) : yearDays(b, S.y)); }
    def("money", "ACCRINT", "ACCRINT(issue, first_interest, settlement, rate, par, frequency, [basis])", "Interest that has built up on a security paying regular interest.", function (a) { var b = chkBasis(a[6]); return n1(a[4]) * n1(a[3]) * yfrac(a[0], a[2], b); });
    def("money", "ACCRINTM", "ACCRINTM(issue, settlement, rate, par, [basis])", "Interest built up on a security that pays at maturity.", function (a) { var b = chkBasis(a[4]); return n1(a[3]) * n1(a[2]) * yfrac(a[0], a[1], b); });
    def("money", "DISC", "DISC(settlement, maturity, price, redemption, [basis])", "Discount rate of a security.", function (a) { var b = chkBasis(a[4]), r = n1(a[3]); return (r - n1(a[2])) / r / yfrac(a[0], a[1], b); });
    def("money", "INTRATE", "INTRATE(settlement, maturity, investment, redemption, [basis])", "Interest rate of a fully invested security.", function (a) { var b = chkBasis(a[4]), inv = n1(a[2]); return (n1(a[3]) - inv) / inv / yfrac(a[0], a[1], b); });
    def("money", "RECEIVED", "RECEIVED(settlement, maturity, investment, discount, [basis])", "Amount received at maturity of a fully invested security.", function (a) { var b = chkBasis(a[4]); return n1(a[2]) / (1 - n1(a[3]) * yfrac(a[0], a[1], b)); });
    def("money", "PRICEDISC", "PRICEDISC(settlement, maturity, discount, redemption, [basis])", "Price per 100 of a discounted security.", function (a) { var b = chkBasis(a[4]); return n1(a[3]) * (1 - n1(a[2]) * yfrac(a[0], a[1], b)); });
    def("money", "YIELDDISC", "YIELDDISC(settlement, maturity, price, redemption, [basis])", "Yearly yield of a discounted security.", function (a) { var b = chkBasis(a[4]), p = n1(a[2]); return (n1(a[3]) - p) / p / yfrac(a[0], a[1], b); });
    def("money", "PRICEMAT", "PRICEMAT(settlement, maturity, issue, rate, yield, [basis])", "Price per 100 of a security that pays interest at maturity.", function (a) { var b = chkBasis(a[5]), r = n1(a[3]), y = n1(a[4]), dim = yfrac(a[2], a[1], b), a_ = yfrac(a[2], a[0], b), dsm = yfrac(a[0], a[1], b); return (100 + dim * r * 100) / (1 + dsm * y) - a_ * r * 100; });
    def("money", "YIELDMAT", "YIELDMAT(settlement, maturity, issue, rate, price, [basis])", "Yearly yield of a security that pays interest at maturity.", function (a) { var b = chkBasis(a[5]), r = n1(a[3]), p = n1(a[4]), dim = yfrac(a[2], a[1], b), a_ = yfrac(a[2], a[0], b), dsm = yfrac(a[0], a[1], b); return ((1 + dim * r) / (p / 100 + a_ * r) - 1) / dsm; });
    function tbillDays(a) { var d = Math.floor(n1(a[1])) - Math.floor(n1(a[0])); if (d <= 0 || d > 366) throw NUM; return d; }
    def("money", "TBILLPRICE", "TBILLPRICE(settlement, maturity, discount)", "Price per 100 of a treasury bill.", function (a) { return 100 * (1 - n1(a[2]) * tbillDays(a) / 360); });
    def("money", "TBILLYIELD", "TBILLYIELD(settlement, maturity, price)", "Yield of a treasury bill.", function (a) { var p = n1(a[2]); return (100 - p) / p * 360 / tbillDays(a); });
    def("money", "TBILLEQ", "TBILLEQ(settlement, maturity, discount)", "Bond-equivalent yield of a treasury bill.", function (a) { var d = tbillDays(a), r = n1(a[2]); return 365 * r / (360 - r * d); });
    def("money", "DOLLARDE", "DOLLARDE(fractional_price, fraction)", "Turns a price written as a fraction (1.02 meaning 1 and 2/16) into a decimal.", function (a) { var x = n1(a[0]), f = int(a[1]); if (f < 1) throw DIV0; var i = Math.trunc(x), digits = Math.ceil(Math.log(f) / Math.LN10); return i + (x - i) * Math.pow(10, digits) / f; });
    def("money", "DOLLARFR", "DOLLARFR(decimal_price, fraction)", "Turns a decimal price into the fraction form.", function (a) { var x = n1(a[0]), f = int(a[1]); if (f < 1) throw DIV0; var i = Math.trunc(x), digits = Math.ceil(Math.log(f) / Math.LN10); return i + (x - i) * f / Math.pow(10, digits); });
    def("money", "VDB", "VDB(cost, salvage, life, start, end, [factor], [no_switch])", "Declining-balance depreciation for any span of periods, switching to straight line when that is larger.", function (a) {
        var cost = n1(a[0]), salv = n1(a[1]), life = n1(a[2]), st = n1(a[3]), en = n1(a[4]), fac = n1(opt(a, 5, 2)), noSw = a[6] === undefined || a[6] === "" ? false : bool(a[6]);
        if (st < 0 || en < st || en > life) throw NUM;
        var val = cost, total = 0, sl = false;
        for (var p = 0; p < Math.ceil(en); p++) {
            var ddb = Math.min(val * fac / life, Math.max(0, val - salv)), slv = (val - salv) / (life - p), d = !noSw && (sl || slv > ddb) ? (sl = true, slv) : ddb;
            d = Math.max(0, Math.min(d, val - salv));
            var lo = Math.max(st, p), hi = Math.min(en, p + 1); if (hi > lo) total += d * (hi - lo);
            val -= d;
        }
        return total;
    });
    def("money", "AMORLINC", "AMORLINC(cost, purchased, first_period, salvage, period, rate, [basis])", "Straight-line depreciation for each accounting period (French system).", function (a) {
        var cost = n1(a[0]), salv = n1(a[3]), per = int(a[4]), rate = n1(a[5]), b = chkBasis(a[6]), full = cost * rate, first = yfrac(a[1], a[2], b) * full, left = cost - salv;
        if (per === 0) return Math.min(first, left); left -= first;
        for (var i = 1; i < per; i++) { if (left <= 0) return 0; left -= Math.min(full, left); }
        return Math.max(0, Math.min(full, left));
    });
    def("money", "AMORDEGRC", "AMORDEGRC(cost, purchased, first_period, salvage, period, rate, [basis])", "Declining depreciation for each accounting period (French system).", function (a) {
        var cost = n1(a[0]), salv = n1(a[3]), per = int(a[4]), rate = n1(a[5]), b = chkBasis(a[6]), life = 1 / rate, coef = life < 3 ? 1 : life < 5 ? 1.5 : life <= 6 ? 2 : 2.5, r = rate * coef;
        var d = Math.round(yfrac(a[1], a[2], b) * r * cost), val = cost - d; if (per === 0) return d;
        for (var i = 1; i <= per; i++) { var left = Math.ceil(life) - i; d = left === 1 ? Math.round(val * .5) : left === 0 ? val - salv : Math.round(val * r); if (left < 0) return 0; if (i === per) return Math.max(0, d); val -= d; }
        return 0;
    });
    def("money", "ODDLPRICE", "ODDLPRICE(settlement, maturity, last_interest, rate, yield, redemption, frequency, [basis])", "Price per 100 of a bond with a short or long last period.", function (a) {
        var b = chkBasis(a[7]), f = int(a[6]), r = n1(a[3]), y = n1(a[4]), red = n1(a[5]), dc = yfrac(a[2], a[1], b) * f, a_ = yfrac(a[2], a[0], b) * f, dsc = yfrac(a[0], a[1], b) * f;
        return (red + dc * 100 * r / f) / (1 + dsc * y / f) - a_ * 100 * r / f;
    });
    def("money", "ODDLYIELD", "ODDLYIELD(settlement, maturity, last_interest, rate, price, redemption, frequency, [basis])", "Yield of a bond with a short or long last period.", function (a) {
        var b = chkBasis(a[7]), f = int(a[6]), r = n1(a[3]), p = n1(a[4]), red = n1(a[5]), dc = yfrac(a[2], a[1], b) * f, a_ = yfrac(a[2], a[0], b) * f, dsc = yfrac(a[0], a[1], b) * f;
        return ((red + dc * 100 * r / f) - (p + a_ * 100 * r / f)) / (p + a_ * 100 * r / f) * f / dsc;
    });

    // ------------------------------------------------------------ complex numbers ("3+4i")
    function cx(v) {
        v = scalar(v); if (typeof v === "number") return { re: v, im: 0, s: "i" };
        var t = String(v).replace(/\s+/g, ""); if (t === "") return { re: 0, im: 0, s: "i" };
        var suf = /j$/.test(t) ? "j" : "i", m;
        if ((m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)$/.exec(t))) return { re: +m[1], im: 0, s: suf };
        if ((m = /^([-+]?(?:\d+\.?\d*|\.\d+)?(?:[eE][-+]?\d+)?)[ij]$/.exec(t))) return { re: 0, im: m[1] === "" || m[1] === "+" ? 1 : m[1] === "-" ? -1 : +m[1], s: suf };
        if ((m = /^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)([-+](?:\d+\.?\d*|\.\d+)?(?:[eE][-+]?\d+)?)[ij]$/.exec(t))) return { re: +m[1], im: m[2] === "+" ? 1 : m[2] === "-" ? -1 : +m[2], s: suf };
        throw NUM;
    }
    function fmtN(x) { var r = Number(x.toPrecision(15)); return String(Math.abs(r) < 1e-14 ? 0 : r); }
    function cs(z, suf) {
        suf = suf || z.s || "i"; var re = z.re, im = z.im; if (!isFinite(re) || !isFinite(im)) throw NUM;
        if (Math.abs(im) < 1e-14) return fmtN(re);
        var is = Number(Math.abs(im).toPrecision(15)) === 1 ? (im < 0 ? "-" : "") : fmtN(im);
        if (Math.abs(re) < 1e-14) return is + suf;
        return fmtN(re) + (im > 0 ? "+" : "") + is + suf;
    }
    function cmul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re, s: a.s }; }
    function cdiv(a, b) { var d = b.re * b.re + b.im * b.im; if (!d) throw NUM; return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d, s: a.s }; }
    function cexp(z) { var e = Math.exp(z.re); return { re: e * Math.cos(z.im), im: e * Math.sin(z.im), s: z.s }; }
    function cln(z) { var r = Math.hypot(z.re, z.im); if (!r) throw NUM; return { re: Math.log(r), im: Math.atan2(z.im, z.re), s: z.s }; }
    function csin(z) { return { re: Math.sin(z.re) * Math.cosh(z.im), im: Math.cos(z.re) * Math.sinh(z.im), s: z.s }; }
    function ccos(z) { return { re: Math.cos(z.re) * Math.cosh(z.im), im: -Math.sin(z.re) * Math.sinh(z.im), s: z.s }; }
    function csinh(z) { return { re: Math.sinh(z.re) * Math.cos(z.im), im: Math.cosh(z.re) * Math.sin(z.im), s: z.s }; }
    function ccosh(z) { return { re: Math.cosh(z.re) * Math.cos(z.im), im: Math.sinh(z.re) * Math.sin(z.im), s: z.s }; }
    var ONE = { re: 1, im: 0 };
    function im1(name, desc, fn) { def("eng", name, name + "(inumber)", desc, function (a) { var z = cx(a[0]), r = fn(z); return typeof r === "number" ? r : cs(r, z.s); }); }
    def("eng", "COMPLEX", "COMPLEX(real, imaginary, [suffix])", "Builds a complex number like 3+4i.", function (a) { var suf = str(opt(a, 2, "i")); if (suf !== "i" && suf !== "j") throw VALUE; return cs({ re: n1(a[0]), im: n1(a[1]) }, suf); });
    im1("IMREAL", "The real part.", function (z) { return z.re; });
    im1("IMAGINARY", "The imaginary part.", function (z) { return z.im; });
    im1("IMABS", "The size (modulus).", function (z) { return Math.hypot(z.re, z.im); });
    im1("IMARGUMENT", "The angle in radians.", function (z) { if (!z.re && !z.im) throw DIV0; return Math.atan2(z.im, z.re); });
    im1("IMCONJUGATE", "The conjugate (imaginary part flipped).", function (z) { return { re: z.re, im: -z.im }; });
    im1("IMEXP", "e raised to the complex number.", cexp);
    im1("IMLN", "Natural logarithm.", cln);
    im1("IMLOG10", "Logarithm to base 10.", function (z) { var l = cln(z); return { re: l.re / Math.LN10, im: l.im / Math.LN10 }; });
    im1("IMLOG2", "Logarithm to base 2.", function (z) { var l = cln(z); return { re: l.re / Math.LN2, im: l.im / Math.LN2 }; });
    im1("IMSQRT", "Square root.", function (z) { var r = Math.sqrt(Math.hypot(z.re, z.im)), t = Math.atan2(z.im, z.re) / 2; return { re: r * Math.cos(t), im: r * Math.sin(t) }; });
    im1("IMSIN", "Sine.", csin); im1("IMCOS", "Cosine.", ccos);
    im1("IMTAN", "Tangent.", function (z) { return cdiv(csin(z), ccos(z)); });
    im1("IMCOT", "Cotangent.", function (z) { return cdiv(ccos(z), csin(z)); });
    im1("IMSEC", "Secant.", function (z) { return cdiv(ONE, ccos(z)); });
    im1("IMCSC", "Cosecant.", function (z) { return cdiv(ONE, csin(z)); });
    im1("IMSINH", "Hyperbolic sine.", csinh); im1("IMCOSH", "Hyperbolic cosine.", ccosh);
    im1("IMSECH", "Hyperbolic secant.", function (z) { return cdiv(ONE, ccosh(z)); });
    im1("IMCSCH", "Hyperbolic cosecant.", function (z) { return cdiv(ONE, csinh(z)); });
    def("eng", "IMPOWER", "IMPOWER(inumber, number)", "Raises a complex number to a power.", function (a) { var z = cx(a[0]), n = n1(a[1]), r = Math.pow(Math.hypot(z.re, z.im), n), t = Math.atan2(z.im, z.re) * n; return cs({ re: r * Math.cos(t), im: r * Math.sin(t) }, z.s); });
    def("eng", "IMDIV", "IMDIV(inumber1, inumber2)", "Divides two complex numbers.", function (a) { var x = cx(a[0]); return cs(cdiv(x, cx(a[1])), x.s); });
    def("eng", "IMSUB", "IMSUB(inumber1, inumber2)", "Subtracts two complex numbers.", function (a) { var x = cx(a[0]), y = cx(a[1]); return cs({ re: x.re - y.re, im: x.im - y.im }, x.s); });
    def("eng", "IMSUM", "IMSUM(inumber1, …)", "Adds complex numbers.", function (a) { var t = { re: 0, im: 0 }, s = "i"; flat(a).forEach(function (v) { if (v === "") return; var z = cx(v); s = z.s; t.re += z.re; t.im += z.im; }); return cs(t, s); });
    def("eng", "IMPRODUCT", "IMPRODUCT(inumber1, …)", "Multiplies complex numbers.", function (a) { var t = { re: 1, im: 0 }, s = "i"; flat(a).forEach(function (v) { if (v === "") return; var z = cx(v); s = z.s; t = cmul(t, z); }); return cs(t, s); });

    // ------------------------------------------------------------ Bessel functions (series and asymptotic forms)
    function besselJ(x, n) {
        if (Math.abs(x) > 25 + n * n / 2) { var w = x - (n / 2 + .25) * Math.PI; return Math.sqrt(2 / (Math.PI * x)) * Math.cos(w); }
        var s = 0, t = Math.pow(x / 2, n) / gammaFn(n + 1); for (var k = 0; k < 300; k++) { s += t; t *= -(x * x / 4) / ((k + 1) * (k + 1 + n)); if (Math.abs(t) < 1e-17 * Math.abs(s)) break; } return s;
    }
    function besselI(x, n) { var s = 0, t = Math.pow(x / 2, n) / gammaFn(n + 1); for (var k = 0; k < 500; k++) { s += t; t *= (x * x / 4) / ((k + 1) * (k + 1 + n)); if (Math.abs(t) < 1e-17 * Math.abs(s)) break; } return s; }
    // Y and K for whole orders: by the limit formula using a tiny offset in the order
    function besselY(x, n) { if (x <= 0) throw NUM; var e = 1e-6, v = n + e; function J(nu) { return besselJnu(x, nu); } return (J(v) * Math.cos(v * Math.PI) - J(-v)) / Math.sin(v * Math.PI); }
    function besselJnu(x, nu) { var s = 0, t = 1; for (var k = 0; k < 300; k++) { var term = Math.pow(-1, k) * Math.exp(k * 2 * Math.log(x / 2) + nu * Math.log(x / 2) - lgamma(k + 1)) / gammaFn(k + nu + 1); if (!isFinite(term)) break; s += term; if (k > 5 && Math.abs(term) < 1e-17 * Math.abs(s)) break; } return s; }
    function besselInu(x, nu) { var s = 0; for (var k = 0; k < 500; k++) { var term = Math.exp((2 * k + nu) * Math.log(x / 2) - lgamma(k + 1)) / gammaFn(k + nu + 1); if (!isFinite(term)) break; s += term; if (k > 5 && Math.abs(term) < 1e-17 * Math.abs(s)) break; } return s; }
    function besselK(x, n) { if (x <= 0) throw NUM; var v = n + 1e-6; return Math.PI / 2 * (besselInu(x, -v) - besselInu(x, v)) / Math.sin(v * Math.PI); }
    function bes(name, fn, desc) { def("eng", name, name + "(x, n)", desc, function (a) { var x = n1(a[0]), n = int(a[1]); if (n < 0) throw NUM; var v = fn(x, n); if (!isFinite(v)) throw NUM; return v; }); }
    bes("BESSELJ", besselJ, "Bessel function Jn(x)."); bes("BESSELI", besselI, "Modified Bessel function In(x).");
    bes("BESSELY", besselY, "Bessel function Yn(x) (Weber)."); bes("BESSELK", besselK, "Modified Bessel function Kn(x).");
})();

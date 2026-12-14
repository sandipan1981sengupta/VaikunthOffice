/* Hrishikesha Workbook · the big function pack: maths and trigonometry, statistics, text, dates, lookup and dynamic arrays
   (answers that spill into the cells below), money, information and engineering. Every description is our own wording.
   Loaded right after workbook-engine.js, so the Formulas tab menus list these too. ES5 only. */
(function () {
    "use strict";
    var E = window.WBE, H = E.h, def = H.def, num = H.num, str = H.str, nums = H.nums, flat = H.flat, grid = H.grid, crit = H.crit, pairs = H.pairs, matchAll = H.matchAll;
    var int = H.int, n1 = H.n1, s1 = H.s1, errOf = H.errOf, scalar = H.scalar, lookupIn = H.lookupIn, sum = H.sum, cmp = H.cmp;
    var DIV0 = H.DIV0, VALUE = H.VALUE, REF = H.REF, NA = H.NA, NUM = H.NUM;
    E.categories.info = "Information"; E.categories.eng = "Engineering"; E.categories.array = "Dynamic arrays"; E.categories.trig = "Trigonometry";
    function opt(a, i, d) { return a[i] === undefined || a[i] === "" ? d : a[i]; }
    function arr(rows) { return { rows: rows, arr: true }; }
    function col(list) { return arr(list.map(function (v) { return [v]; })); }
    function mean(l) { return l.length ? sum(l) / l.length : 0; }
    function sorted(l) { return l.slice().sort(function (a, b) { return a - b; }); }
    function variance(l, pop) { var m = mean(l), s = 0; l.forEach(function (v) { s += (v - m) * (v - m); }); var d = l.length - (pop ? 0 : 1); if (d <= 0) throw DIV0; return s / d; }
    function pctile(l, p, exc) {
        l = sorted(l); var n = l.length; if (!n) throw NUM;
        var h = exc ? (n + 1) * p - 1 : (n - 1) * p; if (h < 0 || h > n - 1) { if (exc) throw NUM; h = Math.max(0, Math.min(n - 1, h)); }
        var lo = Math.floor(h); return l[lo] + (h - lo) * ((l[lo + 1] === undefined ? l[lo] : l[lo + 1]) - l[lo]);
    }
    function fact(n) { if (n < 0) throw NUM; var f = 1; for (var i = 2; i <= n; i++) f *= i; return f; }
    function combin(n, k) { if (k < 0 || k > n) throw NUM; var r = 1; for (var i = 1; i <= k; i++) r = r * (n - k + i) / i; return Math.round(r); }
    function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = b; b = a % b; a = t; } return a; }
    function pairNums(x, y) { var xs = flat([x]), ys = flat([y]); if (xs.length !== ys.length) throw NA; var X = [], Y = []; xs.forEach(function (v, i) { if (typeof v === "number" && typeof ys[i] === "number") { X.push(v); Y.push(ys[i]); } }); return [X, Y]; }
    function erf(x) { var t = 1 / (1 + .3275911 * Math.abs(x)), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x); return x >= 0 ? y : -y; }
    function normCdf(z) { return .5 * (1 + erf(z / Math.SQRT2)); }
    function normInv(p) {
        if (p <= 0 || p >= 1) throw NUM;
        var a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
            c = [-.007784894002430293, -.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [.007784695709041462, .3224671290700398, 2.445134137142996, 3.754408661907416], q, r;
        if (p < .02425) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
        if (p > 1 - .02425) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
        q = p - .5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
    }
    function lgamma(x) { var g = 7, c = [.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61503916999185, 12.507343278686905, -.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]; if (x < .5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x); x -= 1; var s = c[0]; for (var i = 1; i < g + 2; i++) s += c[i] / (x + i); var t = x + g + .5; return .5 * Math.log(2 * Math.PI) + (x + .5) * Math.log(t) - t + Math.log(s); }
    function trig(name, fn, desc) { def("trig", name, name + "(number)", desc, function (a) { var v = fn(n1(a[0])); if (isNaN(v)) throw NUM; return v; }); }

    // ------------------------------------------------------------ maths and trigonometry
    trig("SIN", Math.sin, "Sine of an angle in radians."); trig("COS", Math.cos, "Cosine of an angle in radians."); trig("TAN", Math.tan, "Tangent of an angle in radians.");
    trig("ASIN", Math.asin, "The angle (radians) whose sine is the number."); trig("ACOS", Math.acos, "The angle (radians) whose cosine is the number."); trig("ATAN", Math.atan, "The angle (radians) whose tangent is the number.");
    trig("SINH", function (x) { return (Math.exp(x) - Math.exp(-x)) / 2; }, "Hyperbolic sine."); trig("COSH", function (x) { return (Math.exp(x) + Math.exp(-x)) / 2; }, "Hyperbolic cosine.");
    trig("TANH", function (x) { var e = Math.exp(2 * x); return (e - 1) / (e + 1); }, "Hyperbolic tangent."); trig("ASINH", function (x) { return Math.log(x + Math.sqrt(x * x + 1)); }, "Inverse hyperbolic sine.");
    trig("ACOSH", function (x) { return Math.log(x + Math.sqrt(x * x - 1)); }, "Inverse hyperbolic cosine."); trig("ATANH", function (x) { return .5 * Math.log((1 + x) / (1 - x)); }, "Inverse hyperbolic tangent.");
    trig("COT", function (x) { return 1 / Math.tan(x); }, "Cotangent."); trig("SEC", function (x) { return 1 / Math.cos(x); }, "Secant."); trig("CSC", function (x) { return 1 / Math.sin(x); }, "Cosecant.");
    trig("ACOT", function (x) { return Math.PI / 2 - Math.atan(x); }, "Inverse cotangent.");
    trig("DEGREES", function (x) { return x * 180 / Math.PI; }, "Radians to degrees."); trig("RADIANS", function (x) { return x * Math.PI / 180; }, "Degrees to radians.");
    def("trig", "ATAN2", "ATAN2(x, y)", "The angle (radians) of the point x, y from the x axis.", function (a) { var x = n1(a[0]), y = n1(a[1]); if (!x && !y) throw DIV0; return Math.atan2(y, x); });
    def("math", "EXP", "EXP(number)", "e raised to the number.", function (a) { return Math.exp(n1(a[0])); });
    def("math", "LN", "LN(number)", "Natural logarithm.", function (a) { var x = n1(a[0]); if (x <= 0) throw NUM; return Math.log(x); });
    def("math", "LOG10", "LOG10(number)", "Logarithm to base 10.", function (a) { var x = n1(a[0]); if (x <= 0) throw NUM; return Math.log10 ? Math.log10(x) : Math.log(x) / Math.LN10; });
    def("math", "LOG", "LOG(number, [base])", "Logarithm to a base (10 when left out).", function (a) { var x = n1(a[0]), b = n1(opt(a, 1, 10)); if (x <= 0 || b <= 0 || b === 1) throw NUM; return Math.log(x) / Math.log(b); });
    def("math", "SIGN", "SIGN(number)", "1 for positive, -1 for negative, 0 for zero.", function (a) { var x = n1(a[0]); return x > 0 ? 1 : x < 0 ? -1 : 0; });
    def("math", "TRUNC", "TRUNC(number, [digits])", "Cuts the number to some decimals without rounding.", function (a) { var f = Math.pow(10, int(opt(a, 1, 0))); return Math.trunc(n1(a[0]) * f) / f; });
    def("math", "EVEN", "EVEN(number)", "Rounds away from zero to an even whole number.", function (a) { var x = n1(a[0]), s = x < 0 ? -1 : 1, v = Math.ceil(Math.abs(x)); return s * (v % 2 ? v + 1 : v); });
    def("math", "ODD", "ODD(number)", "Rounds away from zero to an odd whole number.", function (a) { var x = n1(a[0]), s = x < 0 ? -1 : 1, v = Math.ceil(Math.abs(x)); return s * (v % 2 ? v : v + 1); });
    def("math", "FACT", "FACT(number)", "Factorial: 1 × 2 × … × number.", function (a) { return fact(int(a[0])); });
    def("math", "FACTDOUBLE", "FACTDOUBLE(number)", "Double factorial: n × (n−2) × …", function (a) { var n = int(a[0]), f = 1; for (var i = n; i > 1; i -= 2) f *= i; return f; });
    def("math", "COMBIN", "COMBIN(number, chosen)", "How many ways to choose items when order doesn't matter.", function (a) { return combin(int(a[0]), int(a[1])); });
    def("math", "COMBINA", "COMBINA(number, chosen)", "Ways to choose items, repeats allowed.", function (a) { var n = int(a[0]), k = int(a[1]); return combin(n + k - 1, k); });
    def("math", "PERMUT", "PERMUT(number, chosen)", "How many ordered arrangements of the chosen items.", function (a) { var n = int(a[0]), k = int(a[1]); if (k > n) throw NUM; return fact(n) / fact(n - k); });
    def("math", "GCD", "GCD(number1, …)", "The greatest common divisor.", function (a) { return nums(a).map(Math.trunc).reduce(gcd); });
    def("math", "LCM", "LCM(number1, …)", "The least common multiple.", function (a) { return nums(a).map(Math.trunc).reduce(function (x, y) { return x && y ? Math.abs(x * y) / gcd(x, y) : 0; }); });
    def("math", "MROUND", "MROUND(number, multiple)", "Rounds to the nearest multiple.", function (a) { var m = n1(a[1]); return m === 0 ? 0 : Math.round(n1(a[0]) / m) * m; });
    def("math", "QUOTIENT", "QUOTIENT(numerator, denominator)", "The whole-number part of a division.", function (a) { var d = n1(a[1]); if (!d) throw DIV0; return Math.trunc(n1(a[0]) / d); });
    def("math", "SUMSQ", "SUMSQ(number1, …)", "Adds the squares of the numbers.", function (a) { return nums(a).reduce(function (s, v) { return s + v * v; }, 0); });
    def("math", "SUMX2MY2", "SUMX2MY2(range_x, range_y)", "Sum of x² − y² for matching pairs.", function (a) { var p = pairNums(a[0], a[1]); return p[0].reduce(function (s, x, i) { return s + x * x - p[1][i] * p[1][i]; }, 0); });
    def("math", "SUMX2PY2", "SUMX2PY2(range_x, range_y)", "Sum of x² + y² for matching pairs.", function (a) { var p = pairNums(a[0], a[1]); return p[0].reduce(function (s, x, i) { return s + x * x + p[1][i] * p[1][i]; }, 0); });
    def("math", "SUMXMY2", "SUMXMY2(range_x, range_y)", "Sum of (x − y)² for matching pairs.", function (a) { var p = pairNums(a[0], a[1]); return p[0].reduce(function (s, x, i) { return s + (x - p[1][i]) * (x - p[1][i]); }, 0); });
    def("math", "SQRTPI", "SQRTPI(number)", "Square root of number × π.", function (a) { var x = n1(a[0]); if (x < 0) throw NUM; return Math.sqrt(x * Math.PI); });
    def("math", "MULTINOMIAL", "MULTINOMIAL(number1, …)", "Factorial of the sum over the product of factorials.", function (a) { var l = nums(a).map(Math.trunc), t = fact(sum(l)); l.forEach(function (v) { t /= fact(v); }); return Math.round(t); });
    def("math", "AGGREGATE", "AGGREGATE(function, options, range)", "1 average, 2 count, 3 counta, 4 max, 5 min, 6 product, 9 sum, 12 median, 14 large, 15 small, skipping errors.", function (a) {
        var k = int(a[0]), l = flat([a[2]]).filter(function (v) { return typeof v === "number"; });
        switch (k) { case 1: return mean(l); case 2: return l.length; case 3: return flat([a[2]]).filter(function (v) { return v !== "" && !E.isErr(v); }).length; case 4: return Math.max.apply(null, l); case 5: return Math.min.apply(null, l); case 6: return l.reduce(function (p, v) { return p * v; }, 1); case 9: return sum(l); case 12: return pctile(l, .5); case 14: return sorted(l)[l.length - int(a[3])]; case 15: return sorted(l)[int(a[3]) - 1]; }
        throw VALUE;
    });
    def("math", "SUBTOTAL", "SUBTOTAL(function, range, …)", "1 average, 2 count, 3 counta, 4 max, 5 min, 6 product, 7 stdev, 9 sum, 10 var (101–111 the same).", function (a) {
        var k = int(a[0]) % 100, l = nums(a.slice(1));
        switch (k) { case 1: return mean(l); case 2: return l.length; case 3: return flat(a.slice(1)).filter(function (v) { return v !== ""; }).length; case 4: return l.length ? Math.max.apply(null, l) : 0; case 5: return l.length ? Math.min.apply(null, l) : 0; case 6: return l.reduce(function (p, v) { return p * v; }, 1); case 7: return Math.sqrt(variance(l)); case 8: return Math.sqrt(variance(l, true)); case 9: return sum(l); case 10: return variance(l); case 11: return variance(l, true); }
        throw VALUE;
    });
    def("math", "BASE", "BASE(number, radix, [length])", "The number written in another base (2–36).", function (a) { var s = Math.trunc(n1(a[0])).toString(int(a[1])).toUpperCase(), l = int(opt(a, 2, 0)); while (s.length < l) s = "0" + s; return s; });
    def("math", "DECIMAL", "DECIMAL(text, radix)", "A number written in another base, as a normal number.", function (a) { var v = parseInt(s1(a[0]), int(a[1])); if (isNaN(v)) throw NUM; return v; });
    def("math", "ROMAN", "ROMAN(number)", "The number in Roman numerals.", function (a) { var n = int(a[0]), m = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]], s = ""; if (n < 0 || n > 3999) throw VALUE; m.forEach(function (p) { while (n >= p[0]) { s += p[1]; n -= p[0]; } }); return s; });
    def("math", "ARABIC", "ARABIC(text)", "Roman numerals as a number.", function (a) { var t = s1(a[0]).toUpperCase(), v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }, s = 0; for (var i = 0; i < t.length; i++) { var x = v[t[i]], y = v[t[i + 1]] || 0; if (!x) throw VALUE; s += x < y ? -x : x; } return s; });
    def("math", "RANDARRAY", "RANDARRAY([rows], [columns], [min], [max], [whole])", "A block of random numbers (spills).", function (a) { E.volatile(); var R = int(opt(a, 0, 1)), C = int(opt(a, 1, 1)), lo = n1(opt(a, 2, 0)), hi = n1(opt(a, 3, 1)), w = !!scalar(opt(a, 4, false)), rows = []; for (var r = 0; r < R; r++) { var row = []; for (var c = 0; c < C; c++) { var x = lo + Math.random() * (hi - lo); row.push(w ? Math.floor(lo + Math.random() * (hi - lo + 1)) : x); } rows.push(row); } return arr(rows); });
    def("math", "MMULT", "MMULT(array1, array2)", "Matrix product of two ranges (spills).", function (a) { var A = grid(a[0]), B = grid(a[1]); if (A[0].length !== B.length) throw VALUE; return arr(A.map(function (row) { return B[0].map(function (_, j) { return row.reduce(function (s, v, k) { return s + num(v) * num(B[k][j]); }, 0); }); })); });
    def("math", "MUNIT", "MUNIT(size)", "An identity matrix (spills).", function (a) { var n = int(a[0]), rows = []; for (var i = 0; i < n; i++) { var row = []; for (var j = 0; j < n; j++) row.push(i === j ? 1 : 0); rows.push(row); } return arr(rows); });
    def("math", "MDETERM", "MDETERM(array)", "Determinant of a square range.", function (a) {
        var m = grid(a[0]).map(function (r) { return r.map(num); }), n = m.length, d = 1; if (!n || m[0].length !== n) throw VALUE;
        for (var i = 0; i < n; i++) { var p = i; for (var k = i + 1; k < n; k++) if (Math.abs(m[k][i]) > Math.abs(m[p][i])) p = k; if (!m[p][i]) return 0; if (p !== i) { var t = m[p]; m[p] = m[i]; m[i] = t; d = -d; } d *= m[i][i]; for (k = i + 1; k < n; k++) { var f = m[k][i] / m[i][i]; for (var j = i; j < n; j++) m[k][j] -= f * m[i][j]; } }
        return d;
    });
    def("math", "AVERAGEIFS", "AVERAGEIFS(average_range, range1, criteria1, …)", "Average of the cells where every test matches.", function (a) { var s = grid(a[0]), list = pairs(a, 1), t = 0, n = 0; s.forEach(function (row, r) { row.forEach(function (v, c) { if (typeof v === "number" && matchAll(list, r, c)) { t += v; n++; } }); }); if (!n) throw DIV0; return t / n; });

    // ------------------------------------------------------------ statistics
    function st(name, sig, desc, fn) { def("stats", name, sig, desc, fn); }
    st("STDEV.S", "STDEV.S(number1, …)", "Standard deviation of a sample.", function (a) { return Math.sqrt(variance(nums(a))); });
    st("STDEV.P", "STDEV.P(number1, …)", "Standard deviation of a whole population.", function (a) { return Math.sqrt(variance(nums(a), true)); });
    st("STDEVP", "STDEVP(number1, …)", "Standard deviation of a whole population.", function (a) { return Math.sqrt(variance(nums(a), true)); });
    st("VAR.S", "VAR.S(number1, …)", "Variance of a sample.", function (a) { return variance(nums(a)); });
    st("VAR.P", "VAR.P(number1, …)", "Variance of a whole population.", function (a) { return variance(nums(a), true); });
    st("VARP", "VARP(number1, …)", "Variance of a whole population.", function (a) { return variance(nums(a), true); });
    st("AVERAGEA", "AVERAGEA(value1, …)", "Average counting text as 0 and TRUE as 1.", function (a) { var l = flat(a).filter(function (v) { return v !== ""; }).map(function (v) { return typeof v === "number" ? v : v === true ? 1 : 0; }); if (!l.length) throw DIV0; return mean(l); });
    st("MAXA", "MAXA(value1, …)", "Largest value, counting text as 0.", function (a) { var l = flat(a).filter(function (v) { return v !== ""; }).map(function (v) { return typeof v === "number" ? v : v === true ? 1 : 0; }); return l.length ? Math.max.apply(null, l) : 0; });
    st("MINA", "MINA(value1, …)", "Smallest value, counting text as 0.", function (a) { var l = flat(a).filter(function (v) { return v !== ""; }).map(function (v) { return typeof v === "number" ? v : v === true ? 1 : 0; }); return l.length ? Math.min.apply(null, l) : 0; });
    st("PERCENTILE", "PERCENTILE(range, k)", "The value below which k (0 to 1) of the values fall.", function (a) { return pctile(nums([a[0]]), n1(a[1])); });
    st("PERCENTILE.INC", "PERCENTILE.INC(range, k)", "Percentile, k from 0 to 1 inclusive.", function (a) { return pctile(nums([a[0]]), n1(a[1])); });
    st("PERCENTILE.EXC", "PERCENTILE.EXC(range, k)", "Percentile, k strictly between 0 and 1.", function (a) { return pctile(nums([a[0]]), n1(a[1]), true); });
    st("QUARTILE", "QUARTILE(range, quart)", "Quartile 0 (min) to 4 (max).", function (a) { return pctile(nums([a[0]]), int(a[1]) / 4); });
    st("QUARTILE.INC", "QUARTILE.INC(range, quart)", "Quartile 0 to 4.", function (a) { return pctile(nums([a[0]]), int(a[1]) / 4); });
    st("QUARTILE.EXC", "QUARTILE.EXC(range, quart)", "Quartile 1 to 3, exclusive method.", function (a) { return pctile(nums([a[0]]), int(a[1]) / 4, true); });
    st("PERCENTRANK", "PERCENTRANK(range, x)", "Where x sits in the range, from 0 to 1.", function (a) { var l = sorted(nums([a[0]])), x = n1(a[1]), below = l.filter(function (v) { return v < x; }).length; return l.length > 1 ? Math.floor(below / (l.length - 1) * 1000) / 1000 : 1; });
    st("PERCENTRANK.INC", "PERCENTRANK.INC(range, x)", "Where x sits in the range, from 0 to 1.", function (a) { return E.fns.PERCENTRANK.fn(a); });
    st("RANK.EQ", "RANK.EQ(number, range, [ascending])", "Position of a number in a list (ties share the best rank).", function (a) { var x = n1(a[0]), l = nums([a[1]]), asc = scalar(opt(a, 2, 0)); if (l.indexOf(x) < 0) throw NA; return 1 + l.filter(function (v) { return asc ? v < x : v > x; }).length; });
    st("RANK.AVG", "RANK.AVG(number, range, [ascending])", "Position of a number in a list (ties get the average rank).", function (a) { var x = n1(a[0]), l = nums([a[1]]), asc = scalar(opt(a, 2, 0)), same = l.filter(function (v) { return v === x; }).length; if (!same) throw NA; return 1 + l.filter(function (v) { return asc ? v < x : v > x; }).length + (same - 1) / 2; });
    st("MODE.SNGL", "MODE.SNGL(number1, …)", "The most frequent number.", function (a) { return E.fns.MODE.fn(a); });
    st("MODE.MULT", "MODE.MULT(number1, …)", "Every most-frequent number (spills down).", function (a) { var c = {}, best = 0; nums(a).forEach(function (v) { c[v] = (c[v] || 0) + 1; best = Math.max(best, c[v]); }); if (best < 2) throw NA; return col(Object.keys(c).filter(function (k) { return c[k] === best; }).map(Number)); });
    st("GEOMEAN", "GEOMEAN(number1, …)", "Geometric mean.", function (a) { var l = nums(a); if (!l.length || l.some(function (v) { return v <= 0; })) throw NUM; return Math.exp(l.reduce(function (s, v) { return s + Math.log(v); }, 0) / l.length); });
    st("HARMEAN", "HARMEAN(number1, …)", "Harmonic mean.", function (a) { var l = nums(a); if (!l.length || l.some(function (v) { return v <= 0; })) throw NUM; return l.length / l.reduce(function (s, v) { return s + 1 / v; }, 0); });
    st("TRIMMEAN", "TRIMMEAN(range, percent)", "Average after dropping the top and bottom share.", function (a) { var l = sorted(nums([a[0]])), k = Math.floor(l.length * n1(a[1]) / 2); return mean(l.slice(k, l.length - k)); });
    st("AVEDEV", "AVEDEV(number1, …)", "Average distance from the mean.", function (a) { var l = nums(a), m = mean(l); return mean(l.map(function (v) { return Math.abs(v - m); })); });
    st("DEVSQ", "DEVSQ(number1, …)", "Sum of squared distances from the mean.", function (a) { var l = nums(a), m = mean(l); return l.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0); });
    st("CORREL", "CORREL(range1, range2)", "Correlation between two sets of numbers (−1 to 1).", function (a) { var p = pairNums(a[0], a[1]), X = p[0], Y = p[1], mx = mean(X), my = mean(Y), sxy = 0, sx = 0, sy = 0; X.forEach(function (x, i) { sxy += (x - mx) * (Y[i] - my); sx += (x - mx) * (x - mx); sy += (Y[i] - my) * (Y[i] - my); }); if (!sx || !sy) throw DIV0; return sxy / Math.sqrt(sx * sy); });
    st("PEARSON", "PEARSON(range1, range2)", "Pearson correlation.", function (a) { return E.fns.CORREL.fn(a); });
    st("RSQ", "RSQ(known_y, known_x)", "Square of the correlation.", function (a) { var r = E.fns.CORREL.fn([a[0], a[1]]); return E.isErr(r) ? r : r * r; });
    function fit(ya, xa) { var p = pairNums(xa, ya), X = p[0], Y = p[1], mx = mean(X), my = mean(Y), sxy = 0, sxx = 0; X.forEach(function (x, i) { sxy += (x - mx) * (Y[i] - my); sxx += (x - mx) * (x - mx); }); if (!sxx) throw DIV0; var m = sxy / sxx; return { m: m, b: my - m * mx, X: X, Y: Y }; }
    st("SLOPE", "SLOPE(known_y, known_x)", "Slope of the best straight line.", function (a) { return fit(a[0], a[1]).m; });
    st("INTERCEPT", "INTERCEPT(known_y, known_x)", "Where the best straight line crosses the y axis.", function (a) { return fit(a[0], a[1]).b; });
    st("FORECAST", "FORECAST(x, known_y, known_x)", "A future value on the best straight line.", function (a) { var f = fit(a[1], a[2]); return f.b + f.m * n1(a[0]); });
    st("FORECAST.LINEAR", "FORECAST.LINEAR(x, known_y, known_x)", "A future value on the best straight line.", function (a) { var f = fit(a[1], a[2]); return f.b + f.m * n1(a[0]); });
    st("TREND", "TREND(known_y, [known_x], [new_x])", "Values on the best straight line (spills).", function (a) { var ys = nums([a[0]]), xs = a[1] !== undefined && a[1] !== "" ? a[1] : col(ys.map(function (_, i) { return i + 1; })), f = fit(col(ys), xs), nx = a[2] !== undefined && a[2] !== "" ? nums([a[2]]) : nums([xs]); return col(nx.map(function (x) { return f.b + f.m * x; })); });
    st("GROWTH", "GROWTH(known_y, [known_x], [new_x])", "Values on the best growth curve (spills).", function (a) { var ys = nums([a[0]]), xs = a[1] !== undefined && a[1] !== "" ? a[1] : col(ys.map(function (_, i) { return i + 1; })), f = fit(col(ys.map(Math.log)), xs), nx = a[2] !== undefined && a[2] !== "" ? nums([a[2]]) : nums([xs]); return col(nx.map(function (x) { return Math.exp(f.b + f.m * x); })); });
    st("STEYX", "STEYX(known_y, known_x)", "Standard error of the predicted y.", function (a) { var f = fit(a[0], a[1]), s = 0; f.X.forEach(function (x, i) { var e = f.Y[i] - (f.b + f.m * x); s += e * e; }); return Math.sqrt(s / (f.X.length - 2)); });
    st("LINEST", "LINEST(known_y, [known_x])", "Slope and intercept of the best line (spills across).", function (a) { var ys = nums([a[0]]), xs = a[1] !== undefined && a[1] !== "" ? a[1] : col(ys.map(function (_, i) { return i + 1; })), f = fit(col(ys), xs); return arr([[f.m, f.b]]); });
    st("COVARIANCE.P", "COVARIANCE.P(range1, range2)", "Population covariance.", function (a) { var p = pairNums(a[0], a[1]), mx = mean(p[0]), my = mean(p[1]); return mean(p[0].map(function (x, i) { return (x - mx) * (p[1][i] - my); })); });
    st("COVARIANCE.S", "COVARIANCE.S(range1, range2)", "Sample covariance.", function (a) { var p = pairNums(a[0], a[1]), mx = mean(p[0]), my = mean(p[1]), s = 0; p[0].forEach(function (x, i) { s += (x - mx) * (p[1][i] - my); }); return s / (p[0].length - 1); });
    st("COVAR", "COVAR(range1, range2)", "Population covariance.", function (a) { return E.fns["COVARIANCE.P"].fn(a); });
    st("SKEW", "SKEW(number1, …)", "How lopsided the values are.", function (a) { var l = nums(a), n = l.length, m = mean(l), s = Math.sqrt(variance(l)); if (n < 3 || !s) throw DIV0; return n / ((n - 1) * (n - 2)) * l.reduce(function (t, v) { return t + Math.pow((v - m) / s, 3); }, 0); });
    st("KURT", "KURT(number1, …)", "How peaked or flat the values are.", function (a) { var l = nums(a), n = l.length, m = mean(l), s = Math.sqrt(variance(l)); if (n < 4 || !s) throw DIV0; var q = l.reduce(function (t, v) { return t + Math.pow((v - m) / s, 4); }, 0); return n * (n + 1) / ((n - 1) * (n - 2) * (n - 3)) * q - 3 * (n - 1) * (n - 1) / ((n - 2) * (n - 3)); });
    st("STANDARDIZE", "STANDARDIZE(x, mean, standard_dev)", "How many standard deviations x is from the mean.", function (a) { var sd = n1(a[2]); if (sd <= 0) throw NUM; return (n1(a[0]) - n1(a[1])) / sd; });
    st("NORM.DIST", "NORM.DIST(x, mean, standard_dev, cumulative)", "Normal distribution.", function (a) { var x = n1(a[0]), m = n1(a[1]), s = n1(a[2]); if (s <= 0) throw NUM; return scalar(a[3]) ? normCdf((x - m) / s) : Math.exp(-(x - m) * (x - m) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI)); });
    st("NORMDIST", "NORMDIST(x, mean, standard_dev, cumulative)", "Normal distribution.", function (a) { return E.fns["NORM.DIST"].fn(a); });
    st("NORM.S.DIST", "NORM.S.DIST(z, cumulative)", "Standard normal distribution.", function (a) { var z = n1(a[0]); return scalar(opt(a, 1, true)) ? normCdf(z) : Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI); });
    st("NORM.INV", "NORM.INV(probability, mean, standard_dev)", "The x for a normal probability.", function (a) { return n1(a[1]) + n1(a[2]) * normInv(n1(a[0])); });
    st("NORMINV", "NORMINV(probability, mean, standard_dev)", "The x for a normal probability.", function (a) { return n1(a[1]) + n1(a[2]) * normInv(n1(a[0])); });
    st("NORM.S.INV", "NORM.S.INV(probability)", "The z for a standard normal probability.", function (a) { return normInv(n1(a[0])); });
    st("BINOM.DIST", "BINOM.DIST(successes, trials, probability, cumulative)", "Binomial distribution.", function (a) { var k = int(a[0]), n = int(a[1]), p = n1(a[2]), f = function (i) { return combin(n, i) * Math.pow(p, i) * Math.pow(1 - p, n - i); }; if (!scalar(a[3])) return f(k); var s = 0; for (var i = 0; i <= k; i++) s += f(i); return s; });
    st("POISSON.DIST", "POISSON.DIST(x, mean, cumulative)", "Poisson distribution.", function (a) { var k = int(a[0]), m = n1(a[1]), f = function (i) { return Math.exp(-m + i * Math.log(m) - lgamma(i + 1)); }; if (!scalar(a[2])) return f(k); var s = 0; for (var i = 0; i <= k; i++) s += f(i); return s; });
    st("POISSON", "POISSON(x, mean, cumulative)", "Poisson distribution.", function (a) { return E.fns["POISSON.DIST"].fn(a); });
    st("EXPON.DIST", "EXPON.DIST(x, lambda, cumulative)", "Exponential distribution.", function (a) { var x = n1(a[0]), l = n1(a[1]); return scalar(a[2]) ? 1 - Math.exp(-l * x) : l * Math.exp(-l * x); });
    st("CONFIDENCE.NORM", "CONFIDENCE.NORM(alpha, standard_dev, size)", "Half-width of a confidence interval.", function (a) { return -normInv(n1(a[0]) / 2) * n1(a[1]) / Math.sqrt(n1(a[2])); });
    st("CONFIDENCE", "CONFIDENCE(alpha, standard_dev, size)", "Half-width of a confidence interval.", function (a) { return E.fns["CONFIDENCE.NORM"].fn(a); });
    st("GAMMA", "GAMMA(number)", "The gamma function.", function (a) { return Math.exp(lgamma(n1(a[0]))); });
    st("GAMMALN", "GAMMALN(number)", "Natural log of the gamma function.", function (a) { return lgamma(n1(a[0])); });
    st("FISHER", "FISHER(x)", "Fisher transformation.", function (a) { var x = n1(a[0]); return .5 * Math.log((1 + x) / (1 - x)); });
    st("FISHERINV", "FISHERINV(y)", "Inverse Fisher transformation.", function (a) { var e = Math.exp(2 * n1(a[0])); return (e - 1) / (e + 1); });
    st("FREQUENCY", "FREQUENCY(data, bins)", "How many values fall in each bin (spills down).", function (a) { var d = nums([a[0]]), b = sorted(nums([a[1]])), out = b.map(function () { return 0; }).concat([0]); d.forEach(function (v) { for (var i = 0; i < b.length; i++) if (v <= b[i]) { out[i]++; return; } out[b.length]++; }); return col(out); });
    st("COUNTUNIQUE", "COUNTUNIQUE(value1, …)", "How many different values.", function (a) { var s = {}; flat(a).forEach(function (v) { if (v !== "") s[typeof v + ":" + String(v).toLowerCase()] = 1; }); return Object.keys(s).length; });
    st("PROB", "PROB(x_range, prob_range, lower, [upper])", "Chance that a value falls between two limits.", function (a) { var p = pairNums(a[0], a[1]), lo = n1(a[2]), hi = a[3] === undefined ? lo : n1(a[3]), s = 0; p[0].forEach(function (x, i) { if (x >= lo && x <= hi) s += p[1][i]; }); return s; });

    // ------------------------------------------------------------ text
    function tx(name, sig, desc, fn) { def("text", name, sig, desc, fn); }
    tx("CHAR", "CHAR(number)", "The character with this code.", function (a) { return String.fromCharCode(int(a[0])); });
    tx("CODE", "CODE(text)", "The code of the first character.", function (a) { var s = s1(a[0]); if (!s) throw VALUE; return s.charCodeAt(0); });
    tx("UNICHAR", "UNICHAR(number)", "The Unicode character with this number.", function (a) { return String.fromCodePoint ? String.fromCodePoint(int(a[0])) : String.fromCharCode(int(a[0])); });
    tx("UNICODE", "UNICODE(text)", "The Unicode number of the first character.", function (a) { var s = s1(a[0]); if (!s) throw VALUE; return s.codePointAt ? s.codePointAt(0) : s.charCodeAt(0); });
    tx("CLEAN", "CLEAN(text)", "Removes characters that can't be printed.", function (a) { return s1(a[0]).replace(/[\x00-\x1F\x7F]/g, ""); });
    tx("REPLACE", "REPLACE(text, start, count, new_text)", "Swaps part of the text, by position.", function (a) { var s = s1(a[0]), st0 = int(a[1]) - 1; return s.slice(0, st0) + s1(a[3]) + s.slice(st0 + int(a[2])); });
    tx("FIXED", "FIXED(number, [decimals], [no_commas])", "A number rounded, as text.", function (a) { var d = int(opt(a, 1, 2)), x = n1(a[0]); return scalar(opt(a, 2, false)) ? x.toFixed(Math.max(0, d)) : x.toLocaleString("en-IN", { minimumFractionDigits: Math.max(0, d), maximumFractionDigits: Math.max(0, d) }); });
    tx("DOLLAR", "DOLLAR(number, [decimals])", "A number as money text.", function (a) { var d = int(opt(a, 1, 2)); return "₹" + n1(a[0]).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }); });
    tx("RUPEE", "RUPEE(number, [decimals])", "A number as rupee text.", function (a) { return E.fns.DOLLAR.fn(a); });
    tx("NUMBERVALUE", "NUMBERVALUE(text, [decimal_sep], [group_sep])", "Text as a number, whatever the separators.", function (a) { var s = s1(a[0]), d = s1(opt(a, 1, ".")), g = s1(opt(a, 2, ",")); s = s.split(g).join("").replace(d, ".").replace(/\s/g, ""); var pct = /%$/.test(s), v = parseFloat(s); if (isNaN(v)) throw VALUE; return pct ? v / 100 : v; });
    tx("TEXTBEFORE", "TEXTBEFORE(text, delimiter, [instance])", "The text before a delimiter.", function (a) { var s = s1(a[0]), d = s1(a[1]), n = int(opt(a, 2, 1)), parts = s.split(d); if (parts.length <= Math.abs(n)) throw NA; return n > 0 ? parts.slice(0, n).join(d) : parts.slice(0, parts.length + n).join(d); });
    tx("TEXTAFTER", "TEXTAFTER(text, delimiter, [instance])", "The text after a delimiter.", function (a) { var s = s1(a[0]), d = s1(a[1]), n = int(opt(a, 2, 1)), parts = s.split(d); if (parts.length <= Math.abs(n)) throw NA; return n > 0 ? parts.slice(n).join(d) : parts.slice(parts.length + n).join(d); });
    tx("TEXTSPLIT", "TEXTSPLIT(text, col_delimiter, [row_delimiter])", "Splits text into cells (spills).", function (a) { var s = s1(a[0]), cd = s1(a[1]), rd = a[2] !== undefined && a[2] !== "" ? s1(a[2]) : null, rows = (rd ? s.split(rd) : [s]).map(function (r) { return r.split(cd); }), w = Math.max.apply(null, rows.map(function (r) { return r.length; })); return arr(rows.map(function (r) { while (r.length < w) r.push(NA); return r; })); });
    tx("T", "T(value)", "The value if it is text, else empty.", function (a) { var v = scalar(a[0]); return typeof v === "string" ? v : ""; });
    tx("VALUETOTEXT", "VALUETOTEXT(value)", "Any value as text.", function (a) { return str(a[0]); });
    tx("CONCATX", "CONCATX(separator, range)", "Joins the non-empty cells with a separator.", function (a) { return flat([a[1]]).filter(function (v) { return v !== ""; }).map(str).join(s1(a[0])); });
    tx("REGEXTEST", "REGEXTEST(text, pattern)", "TRUE when the text matches a pattern.", function (a) { try { return new RegExp(s1(a[1])).test(s1(a[0])); } catch (x) { throw VALUE; } });
    tx("REGEXEXTRACT", "REGEXEXTRACT(text, pattern)", "The first part of the text that matches a pattern.", function (a) { try { var m = new RegExp(s1(a[1])).exec(s1(a[0])); if (!m) throw NA; return m[0]; } catch (x) { if (x === NA) throw x; throw VALUE; } });
    tx("REGEXREPLACE", "REGEXREPLACE(text, pattern, replacement)", "Replaces every match of a pattern.", function (a) { try { return s1(a[0]).replace(new RegExp(s1(a[1]), "g"), s1(a[2])); } catch (x) { throw VALUE; } });
    tx("ARRAYTOTEXT", "ARRAYTOTEXT(range)", "The cells of a range as one text.", function (a) { return flat([a[0]]).map(str).join(", "); });
    tx("LENB", "LENB(text)", "Length in bytes.", function (a) { return unescape(encodeURIComponent(s1(a[0]))).length; });

    // ------------------------------------------------------------ logic and information
    def("logic", "XOR", "XOR(logical1, …)", "TRUE when an odd number of tests are TRUE.", function (a) { return flat(a).filter(function (v) { return v === true || (typeof v === "number" && v !== 0); }).length % 2 === 1; });
    def("logic", "TRUE", "TRUE()", "The value TRUE.", function () { return true; });
    def("logic", "FALSE", "FALSE()", "The value FALSE.", function () { return false; });
    def("logic", "LET", "LET(name, value, calculation)", "Shown for compatibility: works out the last argument.", function (a) { return a[a.length - 1]; });
    function inf(name, sig, desc, fn) { def("info", name, sig, desc, fn); }
    inf("ISERR", "ISERR(value)", "TRUE for any error except #N/A.", function (a) { var v = scalar(a[0]); return E.isErr(v) && v.e !== "#N/A"; });
    inf("ISNA", "ISNA(value)", "TRUE for #N/A.", function (a) { var v = scalar(a[0]); return E.isErr(v) && v.e === "#N/A"; });
    inf("ISLOGICAL", "ISLOGICAL(value)", "TRUE for TRUE or FALSE.", function (a) { return typeof scalar(a[0]) === "boolean"; });
    inf("ISNONTEXT", "ISNONTEXT(value)", "TRUE when the value is not text.", function (a) { return typeof scalar(a[0]) !== "string" || scalar(a[0]) === ""; });
    inf("ISEVEN", "ISEVEN(number)", "TRUE for an even number.", function (a) { return Math.trunc(n1(a[0])) % 2 === 0; });
    inf("ISODD", "ISODD(number)", "TRUE for an odd number.", function (a) { return Math.abs(Math.trunc(n1(a[0])) % 2) === 1; });
    inf("ISFORMULA", "ISFORMULA(cell)", "TRUE when the cell holds a formula.", function (a) { var r = a[0]; if (!r || !r.g) throw VALUE; var c = E.host.cell(r.si, E.addr(r.g.c1, r.g.r1)); return !!(c && String(c.input)[0] === "="); });
    inf("FORMULATEXT", "FORMULATEXT(cell)", "The formula of a cell, as text.", function (a) { var r = a[0]; if (!r || !r.g) throw VALUE; var c = E.host.cell(r.si, E.addr(r.g.c1, r.g.r1)); if (!c || String(c.input)[0] !== "=") throw NA; return c.input; });
    inf("NA", "NA()", "The #N/A error (no value).", function () { return NA; });
    inf("N", "N(value)", "The value as a number (text gives 0).", function (a) { var v = scalar(a[0]); return typeof v === "number" ? v : v === true ? 1 : 0; });
    inf("TYPE", "TYPE(value)", "1 number, 2 text, 4 logical, 16 error, 64 range.", function (a) { var v = a[0]; if (v && v.rows && (v.rows.length > 1 || v.rows[0].length > 1)) return 64; v = scalar(v); return typeof v === "number" || v === "" ? 1 : typeof v === "string" ? 2 : typeof v === "boolean" ? 4 : E.isErr(v) ? 16 : 1; });
    inf("ERROR.TYPE", "ERROR.TYPE(error)", "A number for each kind of error.", function (a) { var v = scalar(a[0]); if (!E.isErr(v)) throw NA; return { "#NULL!": 1, "#DIV/0!": 2, "#VALUE!": 3, "#REF!": 4, "#NAME?": 5, "#NUM!": 6, "#N/A": 7, "#SPILL!": 9 }[v.e] || 8; });
    inf("ISREF", "ISREF(value)", "TRUE when the value is a cell reference.", function (a) { return !!(a[0] && a[0].g); });
    inf("SHEET", "SHEET([value])", "The number of the sheet.", function (a, si) { return (a[0] && a[0].si != null ? a[0].si : si) + 1; });
    inf("SHEETS", "SHEETS()", "How many sheets the workbook has.", function () { return E.host.sheetCount ? E.host.sheetCount() : 1; });
    inf("CELL", "CELL(info, [cell])", "Facts about a cell: \"address\", \"row\", \"col\", \"contents\", \"type\".", function (a) { var k = s1(a[0]).toLowerCase(), r = a[1]; if (!r || !r.g) throw VALUE; var ad = E.addr(r.g.c1, r.g.r1), v = r.rows[0][0]; switch (k) { case "address": return "$" + E.colName(r.g.c1) + "$" + r.g.r1; case "row": return r.g.r1; case "col": return r.g.c1 + 1; case "contents": return v; case "type": return v === "" ? "b" : typeof v === "string" ? "l" : "v"; } throw VALUE; });
    inf("INFO", "INFO(type)", "Facts about the app: \"release\", \"system\".", function (a) { var k = s1(a[0]).toLowerCase(); return k === "system" ? "web" : k === "release" ? "Hrishikesha" : k === "numfile" ? (E.host.sheetCount ? E.host.sheetCount() : 1) : ""; });

    // ------------------------------------------------------------ dates and times
    function dt(name, sig, desc, fn) { def("date", name, sig, desc, fn); }
    var DAYMS = 86400000;
    function jsd(n) { var p = E.fromSerial(n); return new Date(Date.UTC(p.y, p.m - 1, p.d)); }
    function weekend(code) { var m = { 1: [0, 6], 2: [0, 1], 3: [1, 2], 4: [2, 3], 5: [3, 4], 6: [4, 5], 7: [5, 6], 11: [0], 12: [1], 13: [2], 14: [3], 15: [4], 16: [5], 17: [6] }; if (typeof code === "string" && /^[01]{7}$/.test(code)) { var l = []; for (var i = 0; i < 7; i++) if (code[i] === "1") l.push((i + 1) % 7); return l; } return m[code || 1] || [0, 6]; }
    function holi(a) { var s = {}; if (a !== undefined && a !== "") nums([a]).forEach(function (v) { s[Math.floor(v)] = 1; }); return s; }
    dt("DAYS", "DAYS(end_date, start_date)", "Days between two dates.", function (a) { return Math.floor(n1(a[0])) - Math.floor(n1(a[1])); });
    dt("DAYS360", "DAYS360(start, end)", "Days between dates on a 360-day year.", function (a) { var s = E.fromSerial(n1(a[0])), e = E.fromSerial(n1(a[1])), d1 = Math.min(30, s.d), d2 = e.d === 31 && d1 >= 30 ? 30 : e.d; return (e.y - s.y) * 360 + (e.m - s.m) * 30 + d2 - d1; });
    dt("TIME", "TIME(hour, minute, second)", "A time from its parts.", function (a) { return ((int(a[0]) * 3600 + int(a[1]) * 60 + int(a[2])) / 86400) % 1; });
    dt("SECOND", "SECOND(time)", "The seconds of a time.", function (a) { var f = n1(a[0]) % 1; return Math.round(f * 86400) % 60; });
    dt("TIMEVALUE", "TIMEVALUE(text)", "A time typed as text, as a fraction of a day.", function (a) { var m = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm)?/i.exec(s1(a[0])); if (!m) throw VALUE; var h = +m[1] % (m[4] ? 12 : 24) + (m[4] && /pm/i.test(m[4]) ? 12 : 0); return (h * 3600 + +m[2] * 60 + +(m[3] || 0)) / 86400; });
    dt("DATEVALUE", "DATEVALUE(text)", "A date typed as text, as a day number.", function (a) { var l = E.literal(s1(a[0])); if (typeof l.v !== "number") throw VALUE; return Math.floor(l.v); });
    dt("WEEKNUM", "WEEKNUM(date, [type])", "The week of the year (weeks start on Sunday, or Monday with type 2).", function (a) { var d = jsd(n1(a[0])), t = int(opt(a, 1, 1)), start = t === 2 || t === 11 ? 1 : 0, j1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1)), off = (j1.getUTCDay() - start + 7) % 7; return Math.floor(((d - j1) / DAYMS + off) / 7) + 1; });
    dt("ISOWEEKNUM", "ISOWEEKNUM(date)", "The ISO week of the year.", function (a) { var d = jsd(n1(a[0])), day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day + 3); var first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return 1 + Math.round(((d - first) / DAYMS - 3 + (first.getUTCDay() + 6) % 7) / 7); });
    dt("WORKDAY", "WORKDAY(start, days, [holidays])", "The date some working days later (weekends and holidays skipped).", function (a) { var d = Math.floor(n1(a[0])), n = int(a[1]), h = holi(a[2]), st0 = n < 0 ? -1 : 1, we = weekend(1); while (n) { d += st0; if (we.indexOf(E.fromSerial(d).wd) < 0 && !h[d]) n -= st0; } return d; });
    dt("WORKDAY.INTL", "WORKDAY.INTL(start, days, [weekend], [holidays])", "Like WORKDAY, with your own weekend days.", function (a) { var d = Math.floor(n1(a[0])), n = int(a[1]), we = weekend(scalar(opt(a, 2, 1))), h = holi(a[3]), st0 = n < 0 ? -1 : 1; while (n) { d += st0; if (we.indexOf(E.fromSerial(d).wd) < 0 && !h[d]) n -= st0; } return d; });
    dt("NETWORKDAYS.INTL", "NETWORKDAYS.INTL(start, end, [weekend], [holidays])", "Working days between two dates, with your own weekend days.", function (a) { var s = Math.floor(n1(a[0])), e = Math.floor(n1(a[1])), we = weekend(scalar(opt(a, 2, 1))), h = holi(a[3]), sg = 1; if (e < s) { var t = s; s = e; e = t; sg = -1; } var n = 0; for (var d = s; d <= e; d++) if (we.indexOf(E.fromSerial(d).wd) < 0 && !h[d]) n++; return n * sg; });
    dt("YEARFRAC", "YEARFRAC(start, end, [basis])", "The share of a year between two dates.", function (a) { var s = Math.floor(n1(a[0])), e = Math.floor(n1(a[1])), b = int(opt(a, 2, 0)); if (e < s) { var t = s; s = e; e = t; } if (b === 1 || b === 3) return (e - s) / (b === 3 ? 365 : 365.25); if (b === 2) return (e - s) / 360; return E.fns.DAYS360.fn([s, e]) / 360; });
    dt("EPOCHTODATE", "EPOCHTODATE(seconds)", "A Unix time (seconds since 1970) as a date and time.", function (a) { return n1(a[0]) / 86400 + 25569; });

    // ------------------------------------------------------------ lookup, reference and dynamic arrays
    function lk(name, sig, desc, fn) { def("lookup", name, sig, desc, fn); }
    function ar(name, sig, desc, fn) { def("array", name, sig, desc, fn); }
    lk("ROW", "ROW([cell])", "The row number of a cell.", function (a, si) { if (a[0] && a[0].g) return a[0].g.r1; return E.current ? E.current().r : 0; });
    lk("COLUMN", "COLUMN([cell])", "The column number of a cell.", function (a) { if (a[0] && a[0].g) return a[0].g.c1 + 1; return E.current ? E.current().c + 1 : 0; });
    lk("ADDRESS", "ADDRESS(row, column, [abs])", "A cell address as text, like $B$3.", function (a) { var r = int(a[0]), c = int(a[1]) - 1, k = int(opt(a, 2, 1)); return (k === 1 || k === 3 ? "$" : "") + E.colName(c) + (k === 1 || k === 2 ? "$" : "") + r; });
    lk("INDIRECT", "INDIRECT(text)", "The cell or range named by some text, like \"B3\" or \"Sheet2!A1:A9\".", function (a, si) { var t = s1(a[0]); try { var v = E.run(t, si); return v; } catch (x) { throw REF; } });
    lk("OFFSET", "OFFSET(cell, rows, cols, [height], [width])", "A range moved from a starting cell.", function (a) { var r = a[0]; if (!r || !r.g) throw VALUE; var r1 = r.g.r1 + int(a[1]), c1 = r.g.c1 + int(a[2]), h = int(opt(a, 3, r.g.r2 - r.g.r1 + 1)), w = int(opt(a, 4, r.g.c2 - r.g.c1 + 1)); if (r1 < 1 || c1 < 0 || h < 1 || w < 1) throw REF; return E.range(r.si, E.addr(c1, r1), E.addr(c1 + w - 1, r1 + h - 1)); });
    lk("LOOKUP", "LOOKUP(value, lookup_range, [result_range])", "Finds a value in a sorted row or column and returns the matching item.", function (a) { var l = flat([a[1]]), i = lookupIn(l, scalar(a[0]), false); if (i < 0) throw NA; var res = a[2] !== undefined ? flat([a[2]]) : l; return res[i]; });
    lk("AREAS", "AREAS(range)", "How many areas (always 1 here).", function () { return 1; });
    lk("HYPERLINK", "HYPERLINK(address, [label])", "Shows the label (the address is kept in the formula).", function (a) { return a[1] !== undefined ? scalar(a[1]) : s1(a[0]); });
    lk("XMATCH", "XMATCH(value, range, [match_mode], [search_mode])", "Where a value comes in a range: 0 exact, -1 next smaller, 1 next larger, 2 wildcard.", function (a) {
        var l = flat([a[1]]), v = scalar(a[0]), m = int(opt(a, 2, 0)), rev = int(opt(a, 3, 1)) < 0, idx = l.map(function (_, i) { return i; }); if (rev) idx.reverse();
        var best = -1; for (var k = 0; k < idx.length; k++) { var i = idx[k], x = l[i]; if (m === 2 ? crit(v)(x) : cmp("=", x, v) === true) return i + 1; if (m === -1 && typeof x === typeof v && cmp("<", x, v) === true && (best < 0 || cmp(">", x, l[best]) === true)) best = i; if (m === 1 && typeof x === typeof v && cmp(">", x, v) === true && (best < 0 || cmp("<", x, l[best]) === true)) best = i; }
        if (best < 0) throw NA; return best + 1;
    });
    function rowsOf(a) { return grid(a).map(function (r) { return r.slice(); }); }
    ar("UNIQUE", "UNIQUE(range, [by_col], [exactly_once])", "The different rows of a range (spills).", function (a) {
        var g = rowsOf(a[0]), once = !!scalar(opt(a, 2, false)), cnt = {}, order = [];
        g.forEach(function (r) { var k = r.map(function (v) { return typeof v + ":" + String(v).toLowerCase(); }).join("\u0001"); if (!(k in cnt)) { cnt[k] = 0; order.push([k, r]); } cnt[k]++; });
        var out = order.filter(function (x) { return !once || cnt[x[0]] === 1; }).map(function (x) { return x[1]; }); if (!out.length) throw H.VALUE; return arr(out);
    });
    ar("SORT", "SORT(range, [sort_column], [order], [by_col])", "The range sorted (spills). Order 1 rising, -1 falling.", function (a) { var g = rowsOf(a[0]), k = int(opt(a, 1, 1)) - 1, o = int(opt(a, 2, 1)); g.sort(function (x, y) { return (cmp("<", x[k], y[k]) === true ? -1 : cmp(">", x[k], y[k]) === true ? 1 : 0) * o; }); return arr(g); });
    ar("SORTBY", "SORTBY(range, by_range, [order], …)", "The range sorted by another range (spills).", function (a) { var g = rowsOf(a[0]), keys = [], i; for (i = 1; i < a.length; i += 2) keys.push([flat([a[i]]), int(opt(a, i + 1, 1))]); var idx = g.map(function (_, j) { return j; }); idx.sort(function (x, y) { for (var k = 0; k < keys.length; k++) { var p = keys[k][0][x], q = keys[k][0][y], c = cmp("<", p, q) === true ? -1 : cmp(">", p, q) === true ? 1 : 0; if (c) return c * keys[k][1]; } return x - y; }); return arr(idx.map(function (j) { return g[j]; })); });
    ar("FILTER", "FILTER(range, include, [if_empty])", "The rows where include is TRUE (spills).", function (a) { var g = rowsOf(a[0]), inc = flat([a[1]]), out = g.filter(function (_, i) { var v = inc[i]; return v === true || (typeof v === "number" && v !== 0); }); if (!out.length) { if (a[2] !== undefined) return scalar(a[2]); throw new E.Err("#CALC!"); } return arr(out); });
    ar("SEQUENCE", "SEQUENCE(rows, [columns], [start], [step])", "A block of numbers counting up (spills).", function (a) { var R = int(a[0]), C = int(opt(a, 1, 1)), s0 = n1(opt(a, 2, 1)), st0 = n1(opt(a, 3, 1)), rows = [], k = 0; for (var r = 0; r < R; r++) { var row = []; for (var c = 0; c < C; c++) row.push(s0 + st0 * k++); rows.push(row); } return arr(rows); });
    ar("TRANSPOSE", "TRANSPOSE(range)", "Rows become columns (spills).", function (a) { var g = grid(a[0]); return arr(g[0].map(function (_, c) { return g.map(function (r) { return r[c]; }); })); });
    ar("VSTACK", "VSTACK(range1, range2, …)", "Ranges one below the other (spills).", function (a) { var out = [], w = 0; a.forEach(function (x) { grid(x).forEach(function (r) { out.push(r.slice()); w = Math.max(w, r.length); }); }); return arr(out.map(function (r) { while (r.length < w) r.push(NA); return r; })); });
    ar("HSTACK", "HSTACK(range1, range2, …)", "Ranges side by side (spills).", function (a) { var gs = a.map(grid), h = Math.max.apply(null, gs.map(function (g) { return g.length; })), out = []; for (var r = 0; r < h; r++) { var row = []; gs.forEach(function (g) { var w = g[0].length; for (var c = 0; c < w; c++) row.push(g[r] ? g[r][c] : NA); }); out.push(row); } return arr(out); });
    ar("TAKE", "TAKE(range, rows, [columns])", "The first (or last, when negative) rows or columns (spills).", function (a) { var g = rowsOf(a[0]), r = int(opt(a, 1, g.length)), c = a[2] === undefined || a[2] === "" ? null : int(a[2]); g = r >= 0 ? g.slice(0, r) : g.slice(r); if (c != null) g = g.map(function (x) { return c >= 0 ? x.slice(0, c) : x.slice(c); }); return arr(g); });
    ar("DROP", "DROP(range, rows, [columns])", "The range without its first (or last) rows or columns (spills).", function (a) { var g = rowsOf(a[0]), r = int(opt(a, 1, 0)), c = a[2] === undefined || a[2] === "" ? 0 : int(a[2]); g = r >= 0 ? g.slice(r) : g.slice(0, r); g = g.map(function (x) { return c >= 0 ? x.slice(c) : x.slice(0, c); }); if (!g.length || !g[0].length) throw new E.Err("#CALC!"); return arr(g); });
    ar("CHOOSECOLS", "CHOOSECOLS(range, col1, …)", "Some columns of a range (spills).", function (a) { var g = grid(a[0]), cs = nums(a.slice(1)); return arr(g.map(function (r) { return cs.map(function (c) { return c > 0 ? r[c - 1] : r[r.length + c]; }); })); });
    ar("CHOOSEROWS", "CHOOSEROWS(range, row1, …)", "Some rows of a range (spills).", function (a) { var g = grid(a[0]), rs = nums(a.slice(1)); return arr(rs.map(function (r) { var x = r > 0 ? g[r - 1] : g[g.length + r]; if (!x) throw VALUE; return x.slice(); })); });
    ar("TOCOL", "TOCOL(range, [ignore_blanks])", "Every cell in one column (spills).", function (a) { var l = flat([a[0]]); if (int(opt(a, 1, 0)) % 2) l = l.filter(function (v) { return v !== ""; }); return col(l); });
    ar("TOROW", "TOROW(range, [ignore_blanks])", "Every cell in one row (spills).", function (a) { var l = flat([a[0]]); if (int(opt(a, 1, 0)) % 2) l = l.filter(function (v) { return v !== ""; }); return arr([l]); });
    ar("WRAPROWS", "WRAPROWS(range, count)", "A list wrapped into rows of a size (spills).", function (a) { var l = flat([a[0]]), n = int(a[1]), out = []; for (var i = 0; i < l.length; i += n) { var r = l.slice(i, i + n); while (r.length < n) r.push(NA); out.push(r); } return arr(out); });
    ar("WRAPCOLS", "WRAPCOLS(range, count)", "A list wrapped into columns of a size (spills).", function (a) { var l = flat([a[0]]), n = int(a[1]), cols = Math.ceil(l.length / n), out = []; for (var r = 0; r < n; r++) { var row = []; for (var c = 0; c < cols; c++) { var v = l[c * n + r]; row.push(v === undefined ? NA : v); } out.push(row); } return arr(out); });
    ar("EXPAND", "EXPAND(range, rows, [columns], [pad_with])", "The range grown to a size (spills).", function (a) { var g = rowsOf(a[0]), R = int(a[1]), C = int(opt(a, 2, g[0].length)), pad = a[3] === undefined ? NA : scalar(a[3]); while (g.length < R) g.push([]); return arr(g.map(function (r) { while (r.length < C) r.push(pad); return r; })); });
    ar("ARRAYJOIN", "ARRAYJOIN(range)", "Alias of TOCOL without blanks (spills).", function (a) { return col(flat([a[0]]).filter(function (v) { return v !== ""; })); });

    // ------------------------------------------------------------ money
    function mo(name, sig, desc, fn) { def("money", name, sig, desc, fn); }
    function pmt(r, n, pv, fv, t) { if (!r) return -(pv + fv) / n; var q = Math.pow(1 + r, n); return -(r * (pv * q + fv)) / ((1 + r * t) * (q - 1)); }
    function fvf(r, n, p, pv, t) { if (!r) return -(pv + p * n); var q = Math.pow(1 + r, n); return -(pv * q + p * (1 + r * t) * (q - 1) / r); }
    function ipmt(r, per, n, pv, fv, t) { var p = pmt(r, n, pv, fv, t), i; if (per === 1) i = t ? 0 : -pv * r; else i = t ? (fvf(r, per - 2, p, pv, 1) - p) * r : fvf(r, per - 1, p, pv, 0) * r; return i; }
    mo("IPMT", "IPMT(rate, period, periods, present, [future], [type])", "The interest part of one payment.", function (a) { return ipmt(n1(a[0]), int(a[1]), n1(a[2]), n1(a[3]), n1(opt(a, 4, 0)), int(opt(a, 5, 0))); });
    mo("PPMT", "PPMT(rate, period, periods, present, [future], [type])", "The principal part of one payment.", function (a) { var r = n1(a[0]), n = n1(a[2]), pv = n1(a[3]), fv = n1(opt(a, 4, 0)), t = int(opt(a, 5, 0)); return pmt(r, n, pv, fv, t) - ipmt(r, int(a[1]), n, pv, fv, t); });
    mo("CUMIPMT", "CUMIPMT(rate, periods, present, start, end, type)", "Interest paid between two periods.", function (a) { var r = n1(a[0]), n = n1(a[1]), pv = n1(a[2]), s = 0; for (var p = int(a[3]); p <= int(a[4]); p++) s += ipmt(r, p, n, pv, 0, int(a[5])); return s; });
    mo("CUMPRINC", "CUMPRINC(rate, periods, present, start, end, type)", "Principal paid between two periods.", function (a) { var r = n1(a[0]), n = n1(a[1]), pv = n1(a[2]), t = int(a[5]), s = 0, pm = pmt(r, n, pv, 0, t); for (var p = int(a[3]); p <= int(a[4]); p++) s += pm - ipmt(r, p, n, pv, 0, t); return s; });
    mo("RATE", "RATE(periods, payment, present, [future], [type], [guess])", "The interest rate per period.", function (a) { var n = n1(a[0]), p = n1(a[1]), pv = n1(a[2]), fv = n1(opt(a, 3, 0)), t = int(opt(a, 4, 0)), r = n1(opt(a, 5, .1)); for (var i = 0; i < 100; i++) { var f = fvf(r, n, p, pv, t) + fv, d = (fvf(r + 1e-6, n, p, pv, t) + fv - f) / 1e-6; if (!d) break; var nr = r + f / d * 1; nr = r - f / d; if (Math.abs(nr - r) < 1e-10) return nr; r = nr; } if (!isFinite(r)) throw NUM; return r; });
    function npv(r, l) { return l.reduce(function (s, v, i) { return s + v / Math.pow(1 + r, i); }, 0); }
    mo("IRR", "IRR(values, [guess])", "The return rate of a series of cash flows.", function (a) { var l = nums([a[0]]), r = n1(opt(a, 1, .1)); for (var i = 0; i < 200; i++) { var f = npv(r, l), d = (npv(r + 1e-7, l) - f) / 1e-7; if (!d) throw NUM; var nr = r - f / d; if (Math.abs(nr - r) < 1e-10) return nr; r = nr; } throw NUM; });
    mo("MIRR", "MIRR(values, finance_rate, reinvest_rate)", "Modified return rate.", function (a) { var l = nums([a[0]]), fr = n1(a[1]), rr = n1(a[2]), n = l.length, pos = 0, neg = 0; l.forEach(function (v, i) { if (v > 0) pos += v * Math.pow(1 + rr, n - 1 - i); else neg += v / Math.pow(1 + fr, i); }); if (!neg || !pos) throw DIV0; return Math.pow(-pos / neg, 1 / (n - 1)) - 1; });
    function xnpv(r, v, d) { return v.reduce(function (s, x, i) { return s + x / Math.pow(1 + r, (d[i] - d[0]) / 365); }, 0); }
    mo("XNPV", "XNPV(rate, values, dates)", "Today's value of cash flows on given dates.", function (a) { return xnpv(n1(a[0]), nums([a[1]]), nums([a[2]])); });
    mo("XIRR", "XIRR(values, dates, [guess])", "Return rate of cash flows on given dates.", function (a) { var v = nums([a[0]]), d = nums([a[1]]), r = n1(opt(a, 2, .1)); for (var i = 0; i < 200; i++) { var f = xnpv(r, v, d), g = (xnpv(r + 1e-7, v, d) - f) / 1e-7; if (!g) throw NUM; var nr = r - f / g; if (Math.abs(nr - r) < 1e-10) return nr; r = nr; } throw NUM; });
    mo("SLN", "SLN(cost, salvage, life)", "Straight-line depreciation per period.", function (a) { var l = n1(a[2]); if (!l) throw DIV0; return (n1(a[0]) - n1(a[1])) / l; });
    mo("SYD", "SYD(cost, salvage, life, period)", "Sum-of-years' digits depreciation.", function (a) { var c = n1(a[0]), s = n1(a[1]), l = n1(a[2]), p = n1(a[3]); return (c - s) * (l - p + 1) * 2 / (l * (l + 1)); });
    mo("DDB", "DDB(cost, salvage, life, period, [factor])", "Double-declining balance depreciation.", function (a) { var c = n1(a[0]), s = n1(a[1]), l = n1(a[2]), p = int(a[3]), f = n1(opt(a, 4, 2)), book = c, d = 0; for (var i = 1; i <= p; i++) { d = Math.min(book * f / l, Math.max(0, book - s)); book -= d; } return d; });
    mo("DB", "DB(cost, salvage, life, period, [month])", "Fixed-declining balance depreciation.", function (a) { var c = n1(a[0]), s = n1(a[1]), l = n1(a[2]), p = int(a[3]), m = n1(opt(a, 4, 12)), rate = Math.round((1 - Math.pow(s / c, 1 / l)) * 1000) / 1000, tot = 0, d = 0; for (var i = 1; i <= p; i++) { d = i === 1 ? c * rate * m / 12 : i === l + 1 ? (c - tot) * rate * (12 - m) / 12 : (c - tot) * rate; tot += d; } return d; });
    mo("EFFECT", "EFFECT(nominal_rate, periods_per_year)", "The yearly rate after compounding.", function (a) { var n = int(a[1]); return Math.pow(1 + n1(a[0]) / n, n) - 1; });
    mo("NOMINAL", "NOMINAL(effect_rate, periods_per_year)", "The yearly rate before compounding.", function (a) { var n = int(a[1]); return (Math.pow(1 + n1(a[0]), 1 / n) - 1) * n; });
    mo("RRI", "RRI(periods, present, future)", "The equal growth rate per period.", function (a) { return Math.pow(n1(a[2]) / n1(a[1]), 1 / n1(a[0])) - 1; });
    mo("PDURATION", "PDURATION(rate, present, future)", "Periods needed to grow to a value.", function (a) { return (Math.log(n1(a[2])) - Math.log(n1(a[1]))) / Math.log(1 + n1(a[0])); });
    mo("FVSCHEDULE", "FVSCHEDULE(principal, rates)", "Future value after a list of rates.", function (a) { return nums([a[1]]).reduce(function (s, r) { return s * (1 + r); }, n1(a[0])); });
    mo("ISPMT", "ISPMT(rate, period, periods, present)", "Interest in one period of an even-principal loan.", function (a) { var r = n1(a[0]), p = n1(a[1]), n = n1(a[2]), pv = n1(a[3]); return pv * r * (p / n - 1); });
    mo("EMI", "EMI(yearly_rate, months, loan)", "The monthly instalment of a loan (a positive number).", function (a) { return -pmt(n1(a[0]) / 12, n1(a[1]), n1(a[2]), 0, 0); });
    mo("GST", "GST(amount, rate)", "The tax on an amount at a rate, like GST(1000, 18%).", function (a) { return n1(a[0]) * n1(a[1]); });

    // ------------------------------------------------------------ engineering
    function en(name, sig, desc, fn) { def("eng", name, sig, desc, fn); }
    function conv(from, to, name) { en(name, name + "(number, [places])", "Converts base " + from + " to base " + to + ".", function (a) { var v = parseInt(String(scalar(a[0])), from); if (isNaN(v)) throw NUM; var s = v.toString(to).toUpperCase(), p = int(opt(a, 1, 0)); while (s.length < p) s = "0" + s; return to === 10 ? v : s; }); }
    conv(10, 2, "DEC2BIN"); conv(10, 16, "DEC2HEX"); conv(10, 8, "DEC2OCT"); conv(2, 10, "BIN2DEC"); conv(16, 10, "HEX2DEC"); conv(8, 10, "OCT2DEC");
    conv(2, 16, "BIN2HEX"); conv(16, 2, "HEX2BIN"); conv(2, 8, "BIN2OCT"); conv(8, 2, "OCT2BIN"); conv(16, 8, "HEX2OCT"); conv(8, 16, "OCT2HEX");
    en("BITAND", "BITAND(a, b)", "Bits set in both numbers.", function (a) { return int(a[0]) & int(a[1]); });
    en("BITOR", "BITOR(a, b)", "Bits set in either number.", function (a) { return int(a[0]) | int(a[1]); });
    en("BITXOR", "BITXOR(a, b)", "Bits set in one number but not both.", function (a) { return int(a[0]) ^ int(a[1]); });
    en("BITLSHIFT", "BITLSHIFT(number, shift)", "Shifts the bits left.", function (a) { return int(a[0]) * Math.pow(2, int(a[1])); });
    en("BITRSHIFT", "BITRSHIFT(number, shift)", "Shifts the bits right.", function (a) { return Math.floor(int(a[0]) / Math.pow(2, int(a[1]))); });
    en("DELTA", "DELTA(a, [b])", "1 when the numbers are equal, else 0.", function (a) { return n1(a[0]) === n1(opt(a, 1, 0)) ? 1 : 0; });
    en("GESTEP", "GESTEP(number, [step])", "1 when the number is at least the step.", function (a) { return n1(a[0]) >= n1(opt(a, 1, 0)) ? 1 : 0; });
    en("ERF", "ERF(lower, [upper])", "The error function.", function (a) { var l = n1(a[0]); return a[1] === undefined ? erf(l) : erf(n1(a[1])) - erf(l); });
    en("ERFC", "ERFC(x)", "The complementary error function.", function (a) { return 1 - erf(n1(a[0])); });
    var UNITS = {
        m: ["len", 1], km: ["len", 1000], cm: ["len", .01], mm: ["len", .001], mi: ["len", 1609.344], yd: ["len", .9144], ft: ["len", .3048], "in": ["len", .0254], nmi: ["len", 1852],
        g: ["mass", 1], kg: ["mass", 1000], mg: ["mass", .001], lbm: ["mass", 453.59237], ozm: ["mass", 28.349523125], ton: ["mass", 907184.74], t: ["mass", 1e6],
        l: ["vol", 1], L: ["vol", 1], ml: ["vol", .001], gal: ["vol", 3.785411784], qt: ["vol", .946352946], pt: ["vol", .473176473], cup: ["vol", .2365882365], tsp: ["vol", .00492892159], tbs: ["vol", .0147867648],
        s: ["time", 1], sec: ["time", 1], mn: ["time", 60], min: ["time", 60], hr: ["time", 3600], day: ["time", 86400], d: ["time", 86400], yr: ["time", 31557600],
        J: ["energy", 1], kJ: ["energy", 1000], cal: ["energy", 4.1868], kcal: ["energy", 4186.8], Wh: ["energy", 3600], kWh: ["energy", 3600000],
        W: ["power", 1], kW: ["power", 1000], HP: ["power", 745.69987], h: ["power", 745.69987],
        Pa: ["press", 1], kPa: ["press", 1000], bar: ["press", 100000], atm: ["press", 101325], psi: ["press", 6894.757], mmHg: ["press", 133.322],
        "m/s": ["speed", 1], "km/h": ["speed", 1 / 3.6], mph: ["speed", .44704], kn: ["speed", .514444],
        m2: ["area", 1], km2: ["area", 1e6], ha: ["area", 1e4], acre: ["area", 4046.8564224], ft2: ["area", .09290304], yd2: ["area", .83612736], bigha: ["area", 2529.29],
        bit: ["info", 1], byte: ["info", 8], kB: ["info", 8000], MB: ["info", 8e6], GB: ["info", 8e9], TB: ["info", 8e12]
    };
    en("CONVERT", "CONVERT(number, from_unit, to_unit)", "Converts between units: m, km, mi, ft, kg, lbm, l, gal, C, F, K, kWh, km/h, acre, GB and more.", function (a) {
        var x = n1(a[0]), f = s1(a[1]), t = s1(a[2]);
        var temp = { C: 1, F: 1, K: 1 }; if (temp[f] && temp[t]) { var c = f === "C" ? x : f === "F" ? (x - 32) * 5 / 9 : x - 273.15; return t === "C" ? c : t === "F" ? c * 9 / 5 + 32 : c + 273.15; }
        var u1 = UNITS[f], u2 = UNITS[t]; if (!u1 || !u2 || u1[0] !== u2[0]) throw NA; return x * u1[1] / u2[1];
    });

    // functions people often type from other spreadsheet apps
    def("math", "CEILING.MATH", "CEILING.MATH(number, [significance])", "Rounds up to a multiple.", function (a) { var s = Math.abs(n1(opt(a, 1, 1))) || 1; return Math.ceil(n1(a[0]) / s) * s; });
    def("math", "FLOOR.MATH", "FLOOR.MATH(number, [significance])", "Rounds down to a multiple.", function (a) { var s = Math.abs(n1(opt(a, 1, 1))) || 1; return Math.floor(n1(a[0]) / s) * s; });
    def("math", "ISO.CEILING", "ISO.CEILING(number, [significance])", "Rounds up to a multiple.", function (a) { var s = Math.abs(n1(opt(a, 1, 1))) || 1; return Math.ceil(n1(a[0]) / s) * s; });
    void errOf; void s1;
})();

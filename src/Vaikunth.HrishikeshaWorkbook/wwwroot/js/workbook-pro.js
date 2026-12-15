/* Hrishikesha Workbook · v53: map charts (world countries and Indian states, shaded by value), a seasonal forecast
   sheet (exponential smoothing that finds the repeating pattern, with a confidence band) plus FORECAST.ETS functions,
   and the accessibility checker's Workbook rules. Map shapes: Natural Earth, public domain, borders as India sees them.
   Own design and wording. ES5 only. */
(function () {
    "use strict";
    var WB = window.WB, E = window.WBE; if (!WB || !E) return;
    var on = VK.on, esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
    function sh() { return WB.sh(); }

    // ================================================================== map charts
    var MAPS = null, loading = false;
    function loadMaps() {
        if (MAPS || loading) return; loading = true;
        fetch((window.VK_BASE || "") + "/_content/Vaikunth.UI/data/vk-maps.json", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (j) { MAPS = j; prep(); if (WB.drawObjects) WB.drawObjects(); }).catch(function () { loading = false; });
    }
    function norm(s) { return String(s == null ? "" : s).toLowerCase().replace(/&/g, " and ").replace(/^the\s+/, "").replace(/[^a-z0-9]/g, ""); }
    var WORLD_ALIAS = { usa: "USA", us: "USA", unitedstates: "USA", unitedstatesofamerica: "USA", america: "USA", uk: "GBR", britain: "GBR", greatbritain: "GBR", england: "GBR", unitedkingdom: "GBR", uae: "ARE", emirates: "ARE", russia: "RUS", southkorea: "KOR", korea: "KOR", northkorea: "PRK", czechia: "CZE", czechrepublic: "CZE", vietnam: "VNM", iran: "IRN", syria: "SYR", laos: "LAO", burma: "MMR", myanmar: "MMR", ivorycoast: "CIV", cotedivoire: "CIV", drc: "COD", drcongo: "COD", congo: "COG", tanzania: "TZA", bolivia: "BOL", venezuela: "VEN", holland: "NLD", netherlands: "NLD", turkey: "TUR", turkiye: "TUR", srilanka: "LKA", ceylon: "LKA", bharat: "IND", hindustan: "IND", taiwan: "TWN", hongkong: "HKG", macedonia: "MKD", northmacedonia: "MKD", eswatini: "SWZ", swaziland: "SWZ", capeverde: "CPV", caboverde: "CPV", timorleste: "TLS", easttimor: "TLS", vatican: "VAT", palestine: "PSE", moldova: "MDA", brunei: "BRN", micronesia: "FSM", bosnia: "BIH", saudi: "SAU", ksa: "SAU" };
    var INDIA_ALIAS = { orissa: "odisha", pondicherry: "puducherry", pondy: "puducherry", nctofdelhi: "delhi", newdelhi: "delhi", nctdelhi: "delhi", jk: "jammuandkashmir", jandk: "jammuandkashmir", andamanandnicobarislands: "andamanandnicobar", andamannicobar: "andamanandnicobar", uttaranchal: "uttarakhand", chattisgarh: "chhattisgarh", chhatisgarh: "chhattisgarh", tamilnadu: "tamilnadu", damananddiu: "dadraandnagarhavelianddamananddiu", dadraandnagarhaveli: "dadraandnagarhavelianddamananddiu", dnhdd: "dadraandnagarhavelianddamananddiu", up: "uttarpradesh", mp: "madhyapradesh", ap: "andhrapradesh", hp: "himachalpradesh", wb: "westbengal", tn: "tamilnadu", ts: "telangana", mh: "maharashtra", ka: "karnataka", kl: "kerala", gj: "gujarat", rj: "rajasthan", pb: "punjab", hr: "haryana", br: "bihar", jh: "jharkhand", od: "odisha", cg: "chhattisgarh", uk: "uttarakhand", ga: "goa", as: "assam" };
    var W_IDX = {}, I_IDX = {};
    function prep() {
        MAPS.world.f.forEach(function (f, i) { [f[0], f[1], f[2], f[3]].forEach(function (k) { if (k) W_IDX[norm(k)] = i; }); });
        Object.keys(WORLD_ALIAS).forEach(function (k) { var iso = WORLD_ALIAS[k]; MAPS.world.f.forEach(function (f, i) { if (f[1] === iso) W_IDX[k] = i; }); });
        MAPS.india.f.forEach(function (f, i) { I_IDX[norm(f[0])] = i; if (f[1]) I_IDX[norm(f[1])] = i; I_IDX["in" + norm(f[1])] = i; });
        Object.keys(INDIA_ALIAS).forEach(function (k) { if (I_IDX[INDIA_ALIAS[k]] != null && I_IDX[k] == null) I_IDX[k] = I_IDX[INDIA_ALIAS[k]]; });
    }
    function regionOf(ch, labels) {
        if (ch.region === "world" || ch.region === "india") return ch.region;
        var w = 0, n = 0; labels.forEach(function (l) { var k = norm(l); if (I_IDX[k] != null) n++; if (W_IDX[k] != null) w++; });
        return n > w ? "india" : "world";
    }
    WB.mapRegion = function (ch) { if (!MAPS) return ch.region || "world"; var d = WB.chartData(ch, WB.si); return regionOf(ch, d ? d.labels : []); };
    function rgb(h) { h = String(h || "").replace("#", ""); if (h.length === 3) h = h.replace(/(.)/g, "$1$1"); var n = parseInt(h, 16); return isNaN(n) ? [0, 0, 0] : [n >> 16, (n >> 8) & 255, n & 255]; }
    function mixHex(a, b, t) { var x = rgb(a), y = rgb(b); return "#" + [0, 1, 2].map(function (i) { return ("0" + Math.round(x[i] + (y[i] - x[i]) * t).toString(16)).slice(-2); }).join(""); }
    function mapSvg(ch, si, W, H) {
        var dark = document.documentElement.getAttribute("data-theme") === "dark", ink = dark ? "#E6E8F5" : "#3B3F5C", fs = ch.fontSize || 11;
        var s = "<svg viewBox='0 0 " + W + " " + H + "' width='" + W + "' height='" + H + "' class='wb-svg wb-svg2 wb-map' style='font:" + fs + "px Inter, sans-serif;fill:" + ink + "'>";
        if (!MAPS) { loadMaps(); return s + "<text x='" + W / 2 + "' y='" + H / 2 + "' text-anchor='middle' opacity='.6'>Drawing the map…</text></svg>"; }
        var d = WB.chartData(ch, ch.srcSheet != null ? ch.srcSheet : si);
        if (!d || !d.series.length) return s + "<text x='" + W / 2 + "' y='" + H / 2 + "' text-anchor='middle' opacity='.6'>Select place names and a column of numbers.</text></svg>";
        var reg = regionOf(ch, d.labels), M = MAPS[reg], IDX = reg === "india" ? I_IDX : W_IDX, vals = {}, lo = Infinity, hi = -Infinity, miss = [];
        var ser = d.series[Math.min(d.series.length - 1, +ch.mapSeries || 0)];
        d.labels.forEach(function (l, i) {
            var v = ser.values[i], k = IDX[norm(l)]; if (typeof v !== "number" || isNaN(v)) return;
            if (k == null && reg === "india" && INDIA_ALIAS[norm(l)]) k = IDX[INDIA_ALIAS[norm(l)]];
            if (k == null) { miss.push(l); return; }
            vals[k] = (vals[k] || 0) + v; lo = Math.min(lo, vals[k]); hi = Math.max(hi, vals[k]);
        });
        var pal = ch.palette && WB.chartPalOf ? WB.chartPalOf(ch) : ["#0E7C66"], base = ch.mapColor || pal[0], light = mixHex(base, dark ? "#1B1C28" : "#FFFFFF", dark ? .5 : .86);
        if (dark) base = mixHex(base, "#FFFFFF", .3);
        var none = dark ? "#34364A" : "#E4E6EE", edge = dark ? "#151626" : "#FFFFFF";
        var top = ch.showTitle ? fs + 22 : 8, bottom = 34, PW = W - 16, PH = H - top - bottom;
        if (ch.showTitle) s += "<text x='" + W / 2 + "' y='" + (fs + 10) + "' text-anchor='middle' style='font-size:" + (fs + 5) + "px;font-weight:700'>" + esc(ch.title || "Map") + "</text>";
        var vb = M.vb, k = Math.min(PW / vb[0], PH / vb[1]), ox = 8 + (PW - vb[0] * k) / 2, oy = top + (PH - vb[1] * k) / 2;
        s += "<g transform='translate(" + ox.toFixed(1) + " " + oy.toFixed(1) + ") scale(" + k.toFixed(4) + ")' stroke='" + edge + "' stroke-width='" + (0.7 / k).toFixed(2) + "' stroke-linejoin='round'>";
        if (M.outline) s += "<path d='" + M.outline + "' fill='" + none + "' stroke='" + (dark ? "#555A7A" : "#B9BCD0") + "'/>";
        M.f.forEach(function (f, i) {
            var v = vals[i], has = v != null, t = has ? (hi > lo ? (v - lo) / (hi - lo) : 1) : 0;
            var col = has ? mixHex(light, base, .12 + .88 * t) : none;
            s += "<path d='" + (reg === "india" ? f[2] : f[4]) + "' fill='" + col + "'><title>" + esc(f[0] + (has ? ": " + WB.shortNum(v) : ": no data")) + "</title></path>";
        });
        s += "</g>";
        // legend: a colour ramp from the smallest to the largest value
        if (lo <= hi && ch.legend !== false) {
            var lw = Math.min(220, W * .5), lx = (W - lw) / 2, ly = H - 24, gid = "mg" + String(ch.id || "x").replace(/\W/g, "");
            s += "<defs><linearGradient id='" + gid + "'><stop offset='0' stop-color='" + mixHex(light, base, .12) + "'/><stop offset='1' stop-color='" + base + "'/></linearGradient></defs>";
            s += "<rect x='" + lx + "' y='" + ly + "' width='" + lw + "' height='8' rx='4' fill='url(#" + gid + ")'/>";
            s += "<text x='" + (lx - 6) + "' y='" + (ly + 8) + "' text-anchor='end' style='font-size:" + (fs - 1) + "px'>" + esc(WB.shortNum(lo)) + "</text><text x='" + (lx + lw + 6) + "' y='" + (ly + 8) + "' style='font-size:" + (fs - 1) + "px'>" + esc(WB.shortNum(hi)) + "</text>";
        }
        if (miss.length && W > 200) s += "<text x='" + (W - 8) + "' y='" + (H - 4) + "' text-anchor='end' style='font-size:" + (fs - 2) + "px' opacity='.6'><title>" + esc("Not found on the map: " + miss.join(", ")) + "</title>" + miss.length + " name" + (miss.length === 1 ? "" : "s") + " not found</text>";
        return s + "</svg>";
    }
    var svg0 = WB.svgChart;
    WB.svgChart = function (ch, si, W, H) { return ch && ch.type === "map" ? mapSvg(ch, si, W, H) : svg0.apply(this, arguments); };
    if (WB.CHART_TYPES && !WB.CHART_TYPES.some(function (x) { return x[0] === "map"; })) WB.CHART_TYPES.push(["map", "Map (countries or Indian states)", "globe"]);
    if ((sh().charts || []).some(function (c) { return c.type === "map"; }) || WB.book.sheets.some(function (s) { return (s.charts || []).some(function (c) { return c.type === "map"; }); })) loadMaps();
    on("wbMap", function (region) {
        loadMaps();
        var n0 = sh().charts.length;
        VK.handlers.chartAdd("map");
        var c = sh().charts[sh().charts.length - 1]; if (!c || sh().charts.length === n0) return;
        if (!WB.mark()) return; c.type = "map"; c.region = region === "india" ? "india" : region === "world" ? "world" : "auto"; c.showTitle = true; c.title = c.title && c.title !== "Chart" ? c.title : region === "india" ? "By state" : "By country"; c.w = Math.max(c.w, 520); c.h = Math.max(c.h, region === "india" ? 460 : 340);
        WB.commit(); if (WB.drawObjects) WB.drawObjects();
        VK.toast("Map chart added. Place names go in the first column, numbers in the next.", "success");
    });
    on("wbMapSample", function (region) {
        if (!WB.mark()) return;
        var s = sh(), c0 = WB.cur(), rows = region === "india" ? [["State", "Sales (₹ lakh)"], ["Maharashtra", 920], ["Karnataka", 640], ["Tamil Nadu", 580], ["Gujarat", 510], ["Uttar Pradesh", 470], ["Delhi", 430], ["West Bengal", 300], ["Telangana", 360], ["Kerala", 250], ["Rajasthan", 220], ["Punjab", 160], ["Odisha", 140], ["Assam", 90]]
            : [["Country", "Customers"], ["India", 5200], ["United States", 3100], ["United Kingdom", 1400], ["Germany", 1100], ["UAE", 900], ["Singapore", 640], ["Australia", 720], ["Canada", 560], ["Japan", 480], ["Brazil", 300], ["South Africa", 260], ["Kenya", 120]];
        rows.forEach(function (r, i) { r.forEach(function (v, j) { s.cells[E.addr(c0.c + j, c0.r + i)] = { input: String(v), bold: i === 0 }; }); });
        WB.commit(true); WB.setRange({ c1: c0.c, r1: c0.r, c2: c0.c + 1, r2: c0.r + rows.length - 1 });
        VK.handlers.wbMap(region);
    });

    // ================================================================== forecasting: exponential smoothing with a repeating pattern
    var memo = {};
    function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : 0; }
    /** How many periods the pattern takes to repeat (0 = none), found from the autocorrelation of the changes. */
    function season(y) {
        var n = y.length; if (n < 8) return 0;
        // take away the straight-line trend, then look for the lag where the shape repeats best
        var xs = 0, xx = 0, xy = 0, my = mean(y), mx = (n - 1) / 2, i;
        for (i = 0; i < n; i++) { xx += (i - mx) * (i - mx); xy += (i - mx) * (y[i] - my); }
        var sl = xx ? xy / xx : 0, d = y.map(function (v, k) { return v - (my + sl * (k - mx)); });
        var v = 0; d.forEach(function (x) { v += x * x; }); if (!v) return 0;
        var max = Math.min(Math.floor(n / 2), 400), acf = [], L, t;
        for (L = 1; L <= max + 1; L++) { var c = 0; for (t = L; t < n; t++) c += d[t] * d[t - L]; acf[L] = c / v; }
        var peaks = [];
        for (L = 2; L <= max; L++) if (acf[L] > .25 && acf[L] > acf[L - 1] && acf[L] >= (acf[L + 1] == null ? -1 : acf[L + 1])) peaks.push(L);
        if (!peaks.length) return 0;
        var top = Math.max.apply(null, peaks.map(function (p) { return acf[p]; }));
        for (i = 0; i < peaks.length; i++) if (acf[peaks[i]] >= top * .85) return peaks[i];
        return 0;
    }
    function run(y, m, a, b, g, keep) {
        var n = y.length, l, tr, S = [], i, sse = 0, sae = 0, errs = [];
        if (m > 1 && n >= 2 * m) { var m1 = mean(y.slice(0, m)), m2 = mean(y.slice(m, 2 * m)); l = m1; tr = (m2 - m1) / m; for (i = 0; i < m; i++) S[i] = y[i] - (m1 + (i - (m - 1) / 2) * tr); }
        else { m = 0; l = y[0]; tr = n > 1 ? y[1] - y[0] : 0; }
        var start = m || 1;
        if (m) { l = m1 + ((m - 1) / 2) * tr; }
        for (var t = start; t < n; t++) {
            var s = m ? S[t - m] : 0, f = l + tr + s, e = y[t] - f;
            sse += e * e; sae += Math.abs(e); if (keep) errs.push({ f: f, y: y[t] });
            var l2 = a * (y[t] - s) + (1 - a) * (l + tr);
            tr = b * (l2 - l) + (1 - b) * tr;
            if (m) S[t] = g * (y[t] - l2) + (1 - g) * s;
            l = l2;
        }
        var cnt = Math.max(1, n - start);
        return { l: l, tr: tr, S: S, m: m, n: n, a: a, b: b, g: g, sse: sse, rmse: Math.sqrt(sse / cnt), mae: sae / cnt, errs: errs };
    }
    /** Fits the smoothing weights by trying a grid and keeping the smallest error. */
    function fit(y, m) {
        var key = m + "|" + y.length + "|" + y.join(","); if (memo[key]) return memo[key];
        if (m == null || m < 0) m = season(y);
        var best = null, A = [.05, .15, .25, .35, .5, .65, .8, .95], B = [.001, .05, .1, .2, .35], G = m > 1 ? [.001, .1, .25, .45, .7] : [0];
        A.forEach(function (a) { B.forEach(function (b) { G.forEach(function (g) { var r = run(y, m, a, b, g); if (!best || r.sse < best.sse) best = r; }); }); });
        best = run(y, best.m, best.a, best.b, best.g, true);
        // accuracy figures, as forecasters report them
        var naive = 0; for (var i = 1; i < y.length; i++) naive += Math.abs(y[i] - y[i - 1]); naive = naive / Math.max(1, y.length - 1);
        best.mase = naive ? best.mae / naive : 0;
        best.smape = best.errs.length ? best.errs.reduce(function (s, e) { var d = Math.abs(e.y) + Math.abs(e.f); return s + (d ? 2 * Math.abs(e.y - e.f) / d : 0); }, 0) / best.errs.length : 0;
        memo[key] = best; var keys = Object.keys(memo); if (keys.length > 40) delete memo[keys[0]];
        return best;
    }
    function ahead(F, h) { var s = F.m ? F.S[F.n - F.m + ((h - 1) % F.m)] : 0; return F.l + h * F.tr + (s || 0); }
    function band(F, h, z) {
        var c = 1; for (var j = 1; j < h; j++) { var x = F.a * (1 + j * F.b) + (F.m && j % F.m === 0 ? F.g : 0); c += x * x; }
        return z * F.rmse * Math.sqrt(c);
    }
    WB.etsFit = fit; WB.etsAhead = ahead; WB.etsBand = band;
    // FORECAST.ETS functions
    if (E.h && E.h.def) {
        var H = E.h, nums = H.nums, n1 = H.n1, NUM = H.NUM, NA = H.NA;
        function prepArgs(vals, tl, seas) {
            var y = nums([vals]), x = nums([tl]); if (y.length < 3 || x.length !== y.length) throw NA;
            var idx = x.map(function (v, i) { return i; }).sort(function (a, b) { return x[a] - x[b]; }); y = idx.map(function (i) { return y[i]; }); x = idx.map(function (i) { return x[i]; });
            var step = (x[x.length - 1] - x[0]) / (x.length - 1); if (!(step > 0)) throw NUM;
            var m = seas === undefined || seas === "" || seas === 1 || seas === true ? -1 : Math.max(0, Math.round(n1(seas)));
            return { y: y, x: x, step: step, F: fit(y, m === 1 ? -1 : m) };
        }
        H.def("stats", "FORECAST.ETS", "FORECAST.ETS(target_date, values, timeline, [seasonality])", "A future value from exponential smoothing that follows the trend and any repeating pattern. Seasonality: 1 or empty finds it, 0 = none, or the number of periods.", function (a) {
            var p = prepArgs(a[1], a[2], a[3]), t = n1(a[0]), h = (t - p.x[p.x.length - 1]) / p.step; if (h <= 0) throw NUM; return ahead(p.F, Math.max(1, Math.round(h)));
        });
        H.def("stats", "FORECAST.ETS.CONFINT", "FORECAST.ETS.CONFINT(target_date, values, timeline, [confidence], [seasonality])", "How far either side of FORECAST.ETS the real value probably falls (confidence 0.95 by default).", function (a) {
            var p = prepArgs(a[1], a[2], a[4]), t = n1(a[0]), h = Math.max(1, Math.round((t - p.x[p.x.length - 1]) / p.step)), cf = a[3] === undefined || a[3] === "" ? .95 : n1(a[3]);
            if (!(cf > 0 && cf < 1)) throw NUM;
            return band(p.F, h, zOf(cf));
        });
        H.def("stats", "FORECAST.ETS.SEASONALITY", "FORECAST.ETS.SEASONALITY(values, timeline)", "The length of the repeating pattern the forecast found (0 = none).", function (a) { var p = prepArgs(a[0], a[1]); return p.F.m || 0; });
        H.def("stats", "FORECAST.ETS.STAT", "FORECAST.ETS.STAT(values, timeline, statistic_type, [seasonality])", "A figure about the forecast: 1 alpha, 2 beta, 3 gamma, 4 MASE, 5 SMAPE, 6 MAE, 7 RMSE, 8 step size.", function (a) {
            var p = prepArgs(a[0], a[1], a[3]), k = Math.round(n1(a[2])), F = p.F; return [null, F.a, F.b, F.g, F.mase, F.smape, F.mae, F.rmse, p.step][k] != null ? [null, F.a, F.b, F.g, F.mase, F.smape, F.mae, F.rmse, p.step][k] : (function () { throw NUM; })();
        });
    }
    function zOf(p) { // two-sided normal quantile
        var q = 1 - (1 - p) / 2, t = Math.sqrt(-2 * Math.log(1 - q));
        return t - (2.515517 + .802853 * t + .010328 * t * t) / (1 + 1.432788 * t + .189269 * t * t + .001308 * t * t * t);
    }
    function region() { return WB.selOrRegion ? WB.selOrRegion() : WB.range(); }
    on("forecast", function () {
        var g = region(); if (g.c2 - g.c1 < 1) { VK.toast("Select two columns: dates (or periods) and values.", "info"); return; }
        var hdr = WB.looksLikeHeader ? WB.looksLikeHeader(g) : isNaN(+WB.val(E.addr(g.c1 + 1, g.r1))), r0 = g.r1 + (hdr ? 1 : 0), xs = [], ys = [];
        for (var r = r0; r <= g.r2; r++) { var x = WB.val(E.addr(g.c1, r)), y = WB.val(E.addr(g.c1 + 1, r)); if (typeof y === "number") { xs.push(typeof x === "number" ? x : xs.length + 1); ys.push(y); } }
        if (ys.length < 4) { VK.toast("Need at least four values to forecast.", "info"); return; }
        var isDate = (sh().cells[E.addr(g.c1, r0)] || {}).format === "date" || (xs[0] > 30000 && xs[0] < 80000);
        var head = hdr ? [String(WB.val(E.addr(g.c1, g.r1)) || "Period"), String(WB.val(E.addr(g.c1 + 1, g.r1)) || "Values")] : ["Period", "Values"];
        var auto = season(ys);
        var body = WB.panel("Forecast sheet", "line-chart",
            "<p class='vk-muted'>Makes a new sheet with your values, a forecast that follows their trend and any repeating pattern, a band showing how sure it is, and a chart. The forecast cells are live formulas.</p>" +
            "<div class='wbf-prev' id='wbfPrev'></div>" +
            "<div class='vk-two'><label class='vk-field'>Periods ahead<input id='fcN' type='number' min='1' max='1000' value='" + Math.max(3, Math.min(24, Math.round(ys.length / 3))) + "'/></label><label class='vk-field'>Confidence<select id='fcConf'><option value='.8'>80%</option><option value='.9'>90%</option><option value='.95' selected>95%</option><option value='.99'>99%</option></select></label>" +
            "<label class='vk-field'>Method<select id='fcM'><option value='ets'>Smart: trend and repeating pattern</option><option value='line'>Straight line</option></select></label>" +
            "<label class='vk-field'>Repeating pattern<select id='fcS'><option value='-1'>Find it (" + (auto ? auto + " periods" : "none found") + ")</option><option value='0'>No pattern</option>" + [4, 7, 12, 52].map(function (n) { return "<option value='" + n + "'>Every " + n + " periods</option>"; }).join("") + "</select></label></div>" +
            "<label class='wbf-ck'><input type='checkbox' id='fcStats' checked/> Add the forecast figures (alpha, beta, gamma, errors)</label>", "Create", function () {
                create(); }, "620px");
        function opts() { return { n: Math.max(1, Math.min(1000, +WB.fval("fcN") || 6)), cf: +WB.fval("fcConf") || .95, method: WB.fval("fcM"), m: +WB.fval("fcS") }; }
        function model(o) {
            if (o.method === "line") {
                var N = xs.length, mx = mean(xs), my = mean(ys), sxy = 0, sxx = 0; xs.forEach(function (x, i) { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) * (x - mx); });
                var m = sxx ? sxy / sxx : 0, b = my - m * mx, se = 0; xs.forEach(function (x, i) { var e = ys[i] - (b + m * x); se += e * e; }); se = Math.sqrt(se / Math.max(1, N - 2));
                var step = (xs[N - 1] - xs[0]) / (N - 1) || 1;
                return { f: function (h) { return b + m * (xs[N - 1] + step * h); }, w: function (h) { var x2 = xs[N - 1] + step * h; return zOf(o.cf) * se * Math.sqrt(1 + 1 / N + (sxx ? (x2 - mx) * (x2 - mx) / sxx : 0)); } };
            }
            var F = fit(ys, o.m < 0 ? -1 : o.m);
            return { F: F, f: function (h) { return ahead(F, h); }, w: function (h) { return band(F, h, zOf(o.cf)); } };
        }
        function preview() {
            var o = opts(), M = model(o), W = 560, Hh = 150, all = ys.slice(), lo2 = [], hi2 = [], i;
            for (i = 1; i <= o.n; i++) { var f = M.f(i), w = M.w(i); all.push(f); lo2.push(f - w); hi2.push(f + w); }
            var mn = Math.min.apply(null, ys.concat(lo2)), mxv = Math.max.apply(null, ys.concat(hi2)), N = all.length, X = function (k) { return 10 + k * (W - 20) / Math.max(1, N - 1); }, Y = function (v) { return Hh - 12 - (v - mn) / ((mxv - mn) || 1) * (Hh - 24); };
            var p1 = ys.map(function (v, k) { return X(k) + "," + Y(v); }).join(" "), p2 = [X(ys.length - 1) + "," + Y(ys[ys.length - 1])].concat(all.slice(ys.length).map(function (v, k) { return X(ys.length + k) + "," + Y(v); })).join(" ");
            var bandPts = hi2.map(function (v, k) { return X(ys.length + k) + "," + Y(v); }).concat(lo2.map(function (v, k) { return X(ys.length + k) + "," + Y(v); }).reverse()).join(" ");
            var stats = M.F ? "<div class='wbf-stats'>" + (M.F.m ? "Pattern: every " + M.F.m + " periods" : "No repeating pattern") + " · error (RMSE) " + WB.shortNum(M.F.rmse) + "</div>" : "<div class='wbf-stats'>Straight line through your values</div>";
            document.getElementById("wbfPrev").innerHTML = "<svg viewBox='0 0 " + W + " " + Hh + "' width='100%' height='" + Hh + "'><polygon points='" + bandPts + "' fill='rgba(242,140,40,.18)'/><polyline points='" + p1 + "' fill='none' stroke='#115C45' stroke-width='2'/><polyline points='" + p2 + "' fill='none' stroke='#F28C28' stroke-width='2' stroke-dasharray='5 3'/></svg>" + stats;
        }
        function create() {
            var o = opts(), M = model(o); if (!WB.mark()) return;
            var ns = WB.norm({ name: WB.uniqueName("Forecast") }), N = xs.length, step = (xs[N - 1] - xs[0]) / (N - 1) || 1;
            function put(a, v, extra) { var c = { input: v === "" ? "" : String(v) }; if (extra) for (var k in extra) c[k] = extra[k]; ns.cells[a] = c; }
            [head[0], head[1], "Forecast", "Lower bound", "Upper bound"].forEach(function (h, i) { put(E.addr(i, 1), h, { bold: true, fill: "#115C45", color: "#FFFFFF" }); });
            xs.forEach(function (x, i) { put("A" + (i + 2), x, isDate ? { format: "date" } : null); put("B" + (i + 2), ys[i]); });
            var last = N + 1, vr = "$B$2:$B$" + last, tr = "$A$2:$A$" + last, seasArg = o.m < 0 ? 1 : o.m;
            put("C" + last, ys[N - 1]); put("D" + last, ys[N - 1]); put("E" + last, ys[N - 1]);
            for (var k = 1; k <= o.n; k++) {
                var row = last + k, x2 = Math.round((xs[N - 1] + step * k) * 1e6) / 1e6;
                put("A" + row, x2, isDate ? { format: "date" } : null);
                if (o.method === "ets") {
                    put("C" + row, "=FORECAST.ETS(A" + row + "," + vr + "," + tr + "," + seasArg + ")", { fill: "#FFF4DC", decimals: 2 });
                    put("D" + row, "=C" + row + "-FORECAST.ETS.CONFINT(A" + row + "," + vr + "," + tr + "," + o.cf + "," + seasArg + ")", { decimals: 2 });
                    put("E" + row, "=C" + row + "+FORECAST.ETS.CONFINT(A" + row + "," + vr + "," + tr + "," + o.cf + "," + seasArg + ")", { decimals: 2 });
                } else {
                    var f = M.f(k), w = M.w(k);
                    put("C" + row, "=FORECAST.LINEAR(A" + row + "," + vr + "," + tr + ")", { fill: "#FFF4DC", decimals: 2 }); put("D" + row, Math.round((f - w) * 100) / 100); put("E" + row, Math.round((f + w) * 100) / 100);
                }
            }
            ns.colW = { 0: 110, 1: 110, 2: 110, 3: 110, 4: 110, 6: 120, 7: 90 };
            if (WB.fval("fcStats") && M.F) {
                var st = [["Forecast figures", ""], ["Alpha (level)", M.F.a], ["Beta (trend)", M.F.b], ["Gamma (pattern)", M.F.g], ["Pattern length", M.F.m || 0], ["MASE", M.F.mase], ["SMAPE", M.F.smape], ["MAE", M.F.mae], ["RMSE", M.F.rmse]];
                st.forEach(function (r2, i) { put("G" + (i + 1), r2[0], i ? null : { bold: true, fill: "#115C45", color: "#FFFFFF" }); if (i) put("H" + (i + 1), Math.round(r2[1] * 1000) / 1000); else put("H1", "", { fill: "#115C45" }); });
            }
            ns.charts.push({ id: "c" + Date.now().toString(36), type: "line", range: "A1:E" + (last + o.n), title: "Forecast of " + head[1], showTitle: true, x: 760, y: 30, w: 600, h: 340, legend: true, legendPos: "bottom", palette: "Peacock" });
            WB.close && WB.close("wbxDialog"); WB.book.sheets.push(ns); WB.goSheet(WB.book.sheets.length - 1); E.clear && E.clear(); WB.commit(true);
            VK.toast(M.F ? "Forecast made" + (M.F.m ? " with a pattern every " + M.F.m + " periods." : ".") : "Forecast made with a straight line.", "success");
        }
        if (body) { preview(); body.addEventListener("change", preview); body.addEventListener("input", function (e) { if (e.target.id === "fcN") preview(); }); }
    });

    // ================================================================== accessibility: the Workbook rules
    if (window.VKA11y) VKA11y.register(function () {
        var out = [], A = VKA11y;
        WB.book.sheets.forEach(function (s, si) {
            var where = "Sheet " + s.name, used = Object.keys(s.cells).some(function (a) { return s.cells[a].input !== ""; });
            if (/^Sheet\s?\d+$/i.test(s.name) && used) out.push({ level: "tip", rule: "sheetname", title: "Sheet has a default name", text: "“" + s.name + "” doesn't say what's on it.", where: where, loc: { si: si }, fix: "rename" });
            if (s.hidden) out.push({ level: "tip", rule: "hidden", title: "Hidden sheet", text: "“" + s.name + "” is hidden. Make sure nothing important is in it.", where: where, loc: { si: si } });
            (s.images || []).forEach(function (im) { if (!(im.alt || "").trim() && !im.deco) out.push({ level: "error", rule: "alt", title: "Missing alt text", text: "A picture has no description.", where: where, loc: { si: si, obj: im.id }, o: im, fix: "alt" }); });
            (s.charts || []).forEach(function (c) { if (!(c.alt || "").trim()) out.push({ level: "error", rule: "alt", title: "Missing alt text", text: "Chart “" + (c.title || "Chart") + "” has no description.", where: where, loc: { si: si, obj: c.id }, o: c, fix: "alt" }); });
            (s.shapes || []).forEach(function (o) { if (!(o.alt || "").trim() && !o.deco && !(o.text || "").trim() && !o.eq) out.push({ level: "warn", rule: "alt", title: "Missing alt text", text: "A shape has no description (or mark it as decoration).", where: where, loc: { si: si, obj: o.id }, o: o, fix: "alt" }); });
            (s.merges || []).forEach(function (m) { out.push({ level: "warn", rule: "merged", title: "Merged cells", text: "Cells " + m + " are merged.", where: where, loc: { si: si, a: m }, key: s.name + m }); });
            (s.tables || []).forEach(function (t) { if (t.header === false || t.noHeader) out.push({ level: "warn", rule: "thead", title: "Table has no header row", text: "Table " + t.name + " has no header row.", where: where, loc: { si: si, a: t.range } }); });
            var low = 0;
            Object.keys(s.cells).forEach(function (a) {
                var c = s.cells[a]; if (!c.input || !(c.fill || c.color) || low > 60) return;
                var r = A.contrast(c.color || "#1F2238", c.fill || "#FFFFFF"), big = (c.size || 11) >= 18 || ((c.size || 11) >= 14 && c.bold);
                if (r < (big ? 3 : 4.5)) { low++; out.push({ level: r < 3 ? "error" : "warn", rule: "contrast", title: "Hard-to-read text colour", text: a + ": contrast " + r.toFixed(1) + ":1.", where: where, loc: { si: si, a: a }, cell: c, fix: "contrast", key: s.name + a }); }
            });
            if ((s.charts || []).some(function (c) { return !c.title && c.showTitle !== false; })) out.push({ level: "tip", rule: "title", title: "Chart without a title", text: "A title says what the chart is about.", where: where, loc: { si: si } });
        });
        return out;
    }, {
        app: "Workbook",
        go: function (x) {
            var l = x.loc; if (!l) return; if (l.si !== WB.si) WB.goSheet(l.si);
            if (l.a) { var g = E.parseRange(l.a) || (function () { var p = E.parseAddr(l.a); return p ? { c1: p.c, r1: p.r, c2: p.c, r2: p.r } : null; })(); if (g) { WB.setRange ? WB.setRange(g) : WB.select(g.c1, g.r1); } }
            if (l.obj && VK.handlers.selPanePick) VK.handlers.selPanePick(l.obj);
        },
        fix: function (x, done) {
            if (x.fix === "alt") { VKA11y.askAlt(x.o.alt || "", function (t, deco) { if (!WB.mark()) return; if (deco) { x.o.deco = true; x.o.alt = ""; } else x.o.alt = t; WB.commit(); done(); }); return; }
            if (x.fix === "rename") { if (VK.handlers.renameSheet) VK.handlers.renameSheet(); done(true); return; }
            if (x.fix === "contrast") { if (!WB.mark()) return; var c = x.cell, bg = c.fill || "#FFFFFF"; c.color = VKA11y.lum(bg) > .35 ? "#1F2238" : "#FFFFFF"; WB.commit(); done(); return; }
            done(true);
        },
        fixLabel: { alt: "Add alt text", rename: "Rename", contrast: "Use readable colour" },
        watch: function (cb) { var c0 = WB.commit; WB.commit = function () { var r = c0.apply(this, arguments); cb(); return r; }; }
    });
})();

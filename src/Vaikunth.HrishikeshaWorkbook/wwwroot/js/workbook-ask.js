/* Hrishikesha Workbook · Ask in plain words: "total sales of Pune in March", "average amount by city", "top 5 customers by sales",
   "how many orders above 5000 last month". Works on the list in the sheet, in the browser: nothing is sent anywhere.
   WB.askTable(q, table) does the thinking (tested on its own); the window is below it. ES5. */
(function () {
    "use strict";
    var WB = window.WB = window.WB || {}, E = window.WBE;
    var MON = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"], MS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var SAME = [["sales", "amount", "revenue", "value", "total", "turnover", "income", "bikri", "बिक्री", "राशि"], ["quantity", "qty", "units", "pieces", "nos", "मात्रा"], ["price", "rate", "cost"], ["customer", "client", "party", "buyer", "ग्राहक"], ["employee", "staff", "person", "worker", "name"], ["city", "town", "place", "location", "शहर"], ["product", "item", "goods", "article"], ["region", "area", "zone", "state"], ["salary", "pay", "wages"], ["expense", "spend", "spent", "cost", "खर्च"]];
    function low(s) { return String(s == null ? "" : s).toLowerCase().replace(/[“”"'’`?!]/g, " ").replace(/\s+/g, " ").trim(); }
    function stem(w) { return w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + "y" : w.length > 4 && /(ses|xes|ches|shes)$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w; }
    function reEsc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    var EDGE = "(^|[\\s,.;:()/-])", END = "(?=$|[\\s,.;:()/-])";
    function ser(y, m, d) { return E.toSerial(y, m, d); }
    function monthEnd(y, m) { return m === 12 ? ser(y + 1, 1, 1) : ser(y, m + 1, 1); }
    function number(t, unit) { var n = parseFloat(String(t).replace(/,/g, "")); unit = low(unit); return n * (unit === "k" || unit === "thousand" ? 1e3 : /^(l|lakhs?|lacs?)$/.test(unit) ? 1e5 : /^(cr|crores?)$/.test(unit) ? 1e7 : /^(m|millions?)$/.test(unit) ? 1e6 : 1); }

    /** table: { cols: [{ name, type: "num" | "date" | "text", vals: [] }], n }  today: a day number. */
    WB.askTable = function (question, table, today) {
        var q = " " + low(question) + " ", cols = table.cols, n = table.n, how = [], filters = [], out = {}, m;
        today = today || E.today(); var now = E.fromSerial(today);
        function take(re) { var x = re.exec(q); if (x) q = q.slice(0, x.index) + (x[1] && /^\s$/.test(x[1]) ? " " : " ") + q.slice(x.index + x[0].length); return x; }
        function colBy(phrase) {   // the column a word means: its name, a word of its name, or a word with the same meaning
            var p = low(phrase).split(" ").map(stem).join(" "), best = -1, score = 0;
            cols.forEach(function (c, i) {
                var name = low(c.name).split(/[\s_/-]+/).map(stem), full = name.join(" "), s = 0;
                if (full === p) s = 10; else if ((" " + p + " ").indexOf(" " + full + " ") >= 0) s = 8 + full.length / 100; else if (name.indexOf(p) >= 0) s = 6; else if (name.some(function (w) { return w.length > 2 && (" " + p + " ").indexOf(" " + w + " ") >= 0; })) s = 5;
                else SAME.forEach(function (g) { var gs = g.map(stem); if (name.some(function (w) { return gs.indexOf(w) >= 0; }) && p.split(" ").some(function (w) { return gs.indexOf(w) >= 0; })) s = Math.max(s, 3); });
                if (s > score) { score = s; best = i; }
            });
            return best;
        }
        var dateCol = -1, i; for (i = 0; i < cols.length; i++) if (cols[i].type === "date") { dateCol = i; break; }

        // ---- 1. how many to show, and which end
        var top = null; m = take(/\s(top|bottom|best|worst|highest|lowest|biggest|smallest|first|last)\s+(\d{1,3})(?=\s)(?!\s+(days?|weeks?|months?|years?))/); if (m) top = { n: +m[2], low: /bottom|worst|lowest|smallest|last/.test(m[1]) };

        // ---- 2. values that stand in the list ("Pune", "paid"), longest first
        var known = []; cols.forEach(function (c, ci) { if (c.type !== "text") return; var seen = {}; c.vals.forEach(function (v) { var k = low(v); if (k.length < 2 || k.length > 60 || seen["$" + k]) return; seen["$" + k] = 1; if (Object.keys(seen).length < 5000) known.push({ c: ci, k: k, v: v }); }); });
        known.sort(function (a, b) { return b.k.length - a.k.length; });
        var names = {}; cols.forEach(function (c) { names["$" + low(c.name)] = 1; });
        var byCol = {}, nots = {};
        known.forEach(function (x) {
            if (names["$" + x.k] || q.indexOf(x.k) < 0 || /^(in|of|by|for|the|and|or|all|total|sum|average|count|top|is|to|at|on|may|per|each)$/.test(x.k)) return;
            var hit = take(new RegExp(EDGE + "((?:not|except|without|excluding)\\s+)?" + reEsc(x.k) + "(?:s)?" + END)); if (!hit) return;
            (hit[2] ? nots : byCol)[x.c] = ((hit[2] ? nots : byCol)[x.c] || []).concat([x.v]);
        });
        Object.keys(byCol).forEach(function (c) { filters.push({ c: +c, op: "in", v: byCol[c] }); how.push(cols[c].name + " is " + byCol[c].join(" or ")); });
        Object.keys(nots).forEach(function (c) { filters.push({ c: +c, op: "out", v: nots[c] }); how.push(cols[c].name + " is not " + nots[c].join(" or ")); });

        // ---- 3. time
        function when(a, b, label) { if (dateCol < 0) { out.error = "This list has no column with dates, so “" + label + "” can't be used."; return; } filters.push({ c: dateCol, op: "date", a: a, b: b }); how.push(cols[dateCol].name + " " + label); }
        var gm = null; if ((m = take(/\s(?:by|per|each|every)\s+(day|week|month|quarter|year)(?=\s)/)) || (m = take(/\s(daily|weekly|monthly|quarterly|yearly|month\s?wise|year\s?wise|day\s?wise|date\s?wise)(?=\s)/))) gm = { daily: "day", weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year" }[m[1]] || m[1].replace(/\s?wise/, "").replace("date", "day");
        if ((m = take(/\s(?:in\s+|for\s+|of\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,4})\s+(day|week|month|year)s?(?=\s)/))) { var k0 = +m[1], a0; if (m[2] === "day") a0 = today - k0 + 1; else if (m[2] === "week") a0 = today - 7 * k0 + 1; else { var back = (now.y * 12 + now.m - 1) - k0 * (m[2] === "year" ? 12 : 1); a0 = ser(Math.floor(back / 12), back % 12 + 1, Math.min(now.d, 28)); } when(a0, today + 1, "in the last " + m[1] + " " + m[2] + (k0 > 1 ? "s" : "")); }
        else if ((m = take(/\s(today|yesterday)(?=\s)/))) { var t0 = m[1] === "today" ? today : today - 1; when(t0, t0 + 1, m[1]); }
        else if ((m = take(/\s(this|last|previous|current)\s+(week|month|quarter|year)(?=\s)/))) {
            var prev = /last|previous/.test(m[1]), y = now.y, mo = now.m, a1, b1;
            if (m[2] === "week") { a1 = today - (now.wd + 6) % 7 - (prev ? 7 : 0); b1 = a1 + 7; } else if (m[2] === "month") { if (prev) { mo--; if (!mo) { mo = 12; y--; } } a1 = ser(y, mo, 1); b1 = monthEnd(y, mo); }
            else if (m[2] === "quarter") { var qn = Math.floor((mo - 1) / 3) - (prev ? 1 : 0); if (qn < 0) { qn = 3; y--; } a1 = ser(y, qn * 3 + 1, 1); b1 = monthEnd(y, qn * 3 + 3); } else { if (prev) y--; a1 = ser(y, 1, 1); b1 = ser(y + 1, 1, 1); }
            when(a1, b1, "in " + (m[2] === "month" ? MS[mo - 1] + " " + y : m[2] === "year" ? y : (prev ? "last " : "this ") + m[2]));
        } else {
            m = take(/\s(?:in\s+|for\s+)?(?:fy|financial year)\s*(\d{4})(?:\s*-\s*\d{2,4})?(?=\s)/); if (m) when(ser(+m[1], 4, 1), ser(+m[1] + 1, 4, 1), "in April " + m[1] + " to March " + (+m[1] + 1));
            else {
                m = take(/\s(?:in\s+|for\s+)?q([1-4])\s*(\d{4})?(?=\s)/); if (m) { var qy = +(m[2] || now.y); when(ser(qy, m[1] * 3 - 2, 1), monthEnd(qy, m[1] * 3), "in Q" + m[1] + " " + qy); }
                else {
                    var mre = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)", mi = function (w) { return MS.map(function (x) { return x.toLowerCase(); }).indexOf(w.slice(0, 3)) + 1; };
                    // a month without a year: the newest year the list has for it
                    var yearOf = function (mm) { var best = 0; if (dateCol >= 0) cols[dateCol].vals.forEach(function (v) { if (typeof v !== "number") return; var d = E.fromSerial(v); if (d.m === mm && d.y > best) best = d.y; }); return best || (mm > now.m ? now.y - 1 : now.y); };
                    m = take(new RegExp("\\s(?:from|between)\\s+" + mre + "\\s*(\\d{4})?\\s+(?:to|and|till|until)\\s+" + mre + "\\s*(\\d{4})?(?=\\s)"));
                    if (m) { var mb = mi(m[3]), yb = +(m[4] || yearOf(mb)), ma = mi(m[1]), ya = +(m[2] || (ma > mb ? yb - 1 : yb)); when(ser(ya, ma, 1), monthEnd(yb, mb), "from " + MS[ma - 1] + " " + ya + " to " + MS[mb - 1] + " " + yb); }
                    else {
                        m = take(new RegExp("\\s(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+" + mre + "\\s*(\\d{4})?(?=\\s)")); if (m) { var dm = mi(m[2]), dy = +(m[3] || yearOf(dm)), ds = ser(dy, dm, +m[1]); when(ds, ds + 1, "on " + m[1] + " " + MS[dm - 1] + " " + dy); }
                        else {
                            m = take(new RegExp("\\s(?:in\\s+|for\\s+|of\\s+)?(?:the\\s+month\\s+of\\s+)?" + mre + "\\s*,?\\s*(\\d{4})?(?=\\s)")); if (m && dateCol >= 0) { var om = mi(m[1]), oy = +(m[2] || yearOf(om)); when(ser(oy, om, 1), monthEnd(oy, om), "in " + MS[om - 1] + " " + oy); }
                            else if ((m = take(/\s(?:in|for|of|during|year)\s+((?:19|20)\d{2})(?=\s)/))) when(ser(+m[1], 1, 1), ser(+m[1] + 1, 1, 1), "in " + m[1]);
                        }
                    }
                }
            }
        }

        // ---- 4. "by city", "city wise", "for each city"
        var group = -1; m = /\s(?:by|per|for each|each|for every|every)\s+([^\d]+?)(?=\s(?:in|for|of|with|where|above|below|over|under|more|less|between|and|sorted|from|to)\s|\s*$)/.exec(q);
        var byText = null;
        if (m) { group = colBy(m[1]); if (group >= 0) { byText = m[0]; } }
        if (group < 0 && (m = /\s([^\s]+)[\s-]?wise(?=\s)/.exec(q))) { group = colBy(m[1]); if (group >= 0) byText = m[0]; }
        if (group < 0 && (m = /\s(?:which|what|who)\s+([^\s]+)/.exec(q)) && /\s(highest|most|maximum|max|best|top|lowest|least|minimum|min|worst|biggest|largest|smallest)\s/.test(q)) { group = colBy(m[1]); if (group < 0 && /\swho\s/.test(q)) group = colBy("customer employee name"); if (group >= 0) { q = q.replace(/\s(highest|most|maximum|max|best|top|lowest|least|minimum|min|worst|biggest|largest|smallest)(?=\s)/, " "); byText = m[0]; top = top || { n: 1, low: /lowest|least|minimum|min\b|worst|smallest/.test(low(question)) }; } }
        if (group >= 0 && cols[group].type === "num" && top) { group = -1; byText = null; }   // "top 5 customers by sales": sales is what is counted
        if (byText) q = q.replace(byText, " ");
        // ---- 5. more than, less than, between
        var U = "\\s*(k|thousand|lakhs?|lacs?|l|crores?|cr|millions?|m)?(?=\\s)", cmp = [], near = function (at) { var c = colBy(q.slice(Math.max(0, at - 30), at)); return c >= 0 && cols[c].type === "num" ? c : -1; };
        if ((m = new RegExp("\\sbetween\\s+(?:rs\\.?|₹|inr)?\\s*([\\d,.]+)" + U.replace("(?=\\s)", "") + "\\s+and\\s+(?:rs\\.?|₹|inr)?\\s*([\\d,.]+)" + U).exec(q))) { cmp.push({ c: near(m.index), op: "between", a: number(m[1], m[2] || m[4]), b: number(m[3], m[4]) }); q = q.replace(m[0], " "); }
        while ((m = new RegExp("\\s(?:is\\s+|are\\s+)?(above|over|more than|greater than|at least|minimum of|>=|>|below|under|less than|at most|up to|<=|<|equal to|exactly|=)\\s*(?:rs\\.?|₹|inr)?\\s*([\\d][\\d,.]*)" + U).exec(q))) {
            cmp.push({ c: near(m.index), op: /at least|minimum of|>=/.test(m[1]) ? ">=" : /above|over|more|greater|>/.test(m[1]) ? ">" : /at most|up to|<=/.test(m[1]) ? "<=" : /below|under|less|</.test(m[1]) ? "<" : "=", a: number(m[2], m[3]) }); q = q.replace(m[0], " ");
        }
        // ---- 6. what to work out
        var agg = null; [["avg", /\s(average|avg|mean|औसत)(?=\s)/], ["count", /\s(how many|number of|count of|count|कितने|कितनी)(?=\s)/], ["max", /\s(maximum|max|highest|largest|biggest|most|सबसे ज़्यादा)(?=\s)/], ["min", /\s(minimum|min|lowest|smallest|least)(?=\s)/], ["sum", /\s(total|sum of|sum|how much|overall|कुल|कितना)(?=\s)/]].forEach(function (a) { if (!agg && a[1].test(q)) { agg = a[0]; q = q.replace(a[1], " "); } });
        var list = !agg && group < 0 && !gm && /\s(show|list|find|give|which|all|display)\s/.test(q);
        var stop = /\s(what|whats|is|are|was|were|the|of|in|for|show|me|give|list|find|all|my|our|do|did|we|have|has|get|got|please|and|with|where|from|to|on|at|a|an|there|than|by|made|by|rows?|records?|entries|which|who|had)(?=\s)/g;
        var rest = (" " + q + " ").replace(stop, " ").replace(stop, " ").replace(/\s+/g, " ").trim(), measure = rest ? colBy(rest) : -1;
        if (top && group < 0 && !gm) {   // "top 5 customers by sales"
            var parts = q.split(/\sby\s/), g1 = colBy(parts[0].replace(stop, " ").trim()); if (g1 >= 0 && cols[g1].type === "text") group = g1; if (parts[1]) { var m2 = colBy(parts[1].replace(stop, " ").trim()); if (m2 >= 0) measure = m2; } else if (group >= 0 && measure === group) measure = -1;
        }
        var nums = cols.map(function (c, i) { return i; }).filter(function (i) { return cols[i].type === "num"; });
        function guessMeasure() { var pref = colBy("amount sales total value revenue"); return pref >= 0 && cols[pref].type === "num" ? pref : nums.length ? nums[nums.length - 1] : -1; }
        if (measure >= 0 && cols[measure].type !== "num") { if (agg !== "count" && !list && agg) { var other = nums.filter(function (i) { return rest.split(" ").map(stem).join(" ").indexOf(low(cols[i].name)) >= 0; })[0]; measure = other == null ? (agg ? guessMeasure() : -1) : other; } else if (!agg && !list) { measure = -1; } }
        if (!agg) agg = list ? null : measure >= 0 || group >= 0 || gm || top ? "sum" : filters.length || cmp.length ? "count" : null;
        if (!agg && !list) return { error: "I couldn't find a column that matches. Try the names at the top of your list: " + cols.map(function (c) { return c.name; }).filter(Boolean).slice(0, 8).join(", ") + "." };
        if (agg && agg !== "count" && measure < 0) measure = guessMeasure();
        if (agg && agg !== "count" && measure < 0) return { error: "This list has no column with numbers to add up." };
        cmp.forEach(function (f) { if (f.c < 0) f.c = measure >= 0 && cols[measure].type === "num" ? measure : guessMeasure(); if (f.c < 0) return; filters.push(f); how.push(cols[f.c].name + " " + (f.op === "between" ? "between " + f.a.toLocaleString("en-IN") + " and " + f.b.toLocaleString("en-IN") : ({ ">": "more than ", ">=": "at least ", "<": "less than ", "<=": "at most ", "=": "equal to " })[f.op] + f.a.toLocaleString("en-IN"))); });
        if (out.error) return out;

        // ---- 7. do it
        function pass(r) {
            return filters.every(function (f) {
                var v = cols[f.c].vals[r]; if (f.op === "in") return f.v.some(function (x) { return low(x) === low(v); }); if (f.op === "out") return !f.v.some(function (x) { return low(x) === low(v); });
                if (typeof v !== "number") return false; if (f.op === "date") return v >= f.a && v < f.b; if (f.op === "between") return v >= Math.min(f.a, f.b) && v <= Math.max(f.a, f.b);
                return f.op === ">" ? v > f.a : f.op === ">=" ? v >= f.a : f.op === "<" ? v < f.a : f.op === "<=" ? v <= f.a : v === f.a;
            });
        }
        var rows = []; for (i = 0; i < n; i++) if (pass(i)) rows.push(i);
        function work(rs) { if (agg === "count") return rs.length; var xs = rs.map(function (r) { return cols[measure].vals[r]; }).filter(function (v) { return typeof v === "number"; }); if (!xs.length) return agg === "sum" ? 0 : null; var s = xs.reduce(function (a, b) { return a + b; }, 0); return agg === "sum" ? s : agg === "avg" ? s / xs.length : agg === "max" ? Math.max.apply(null, xs) : Math.min.apply(null, xs); }
        var W = { sum: "Total", avg: "Average", max: "Highest", min: "Lowest", count: "Number" };
        out.agg = agg; out.measure = measure; out.filters = filters; out.how = how; out.rows = rows; out.label = agg === "count" ? "Number of rows" : agg ? W[agg] + " " + cols[measure].name : "";
        if (list && !(group >= 0)) { out.kind = "list"; if (top) { var by = measure >= 0 ? measure : guessMeasure(); if (by >= 0) rows.sort(function (a, b) { return (top.low ? 1 : -1) * ((cols[by].vals[a] || 0) - (cols[by].vals[b] || 0)); }); out.rows = rows.slice(0, top.n); } return out; }
        if (gm && dateCol < 0) return { error: "This list has no column with dates." };
        if (group >= 0 || gm) {
            var gs = {}, order = []; rows.forEach(function (r) {
                var v = gm ? cols[dateCol].vals[r] : cols[group].vals[r], key, sort; if (gm) { if (typeof v !== "number") return; var d = E.fromSerial(v); if (gm === "day") { key = d.d + " " + MS[d.m - 1] + " " + d.y; sort = Math.floor(v); } else if (gm === "week") { sort = Math.floor(v) - (d.wd + 6) % 7; var w = E.fromSerial(sort); key = "Week of " + w.d + " " + MS[w.m - 1] + " " + w.y; } else if (gm === "month") { key = MS[d.m - 1] + " " + d.y; sort = d.y * 12 + d.m; } else if (gm === "quarter") { var qq = Math.ceil(d.m / 3); key = "Q" + qq + " " + d.y; sort = d.y * 4 + qq; } else { key = String(d.y); sort = d.y; } }
                else { key = v === "" || v == null ? "(empty)" : String(v); sort = key; } var id = "$" + low(key); if (!gs[id]) { gs[id] = { key: key, sort: sort, rows: [] }; order.push(gs[id]); } gs[id].rows.push(r);
            });
            order.forEach(function (g) { g.v = work(g.rows); }); order.sort(gm && !top ? function (a, b) { return a.sort - b.sort; } : function (a, b) { return (top && top.low ? 1 : -1) * ((a.v || 0) - (b.v || 0)); });
            out.kind = "group"; out.by = gm ? gm.charAt(0).toUpperCase() + gm.slice(1) : cols[group].name; out.groups = (top ? order.slice(0, top.n) : order).map(function (g) { return [g.key, g.v]; }); out.time = !!gm; how.push("for each " + (gm || cols[group].name) + (top ? ", the " + (top.low ? "lowest " : "highest ") + top.n : "")); return out;
        }
        if (top && measure >= 0) { rows.sort(function (a, b) { return (top.low ? 1 : -1) * ((cols[measure].vals[a] || 0) - (cols[measure].vals[b] || 0)); }); out.kind = "list"; out.rows = rows.slice(0, top.n); how.push("the " + (top.low ? "lowest " : "highest ") + top.n + " by " + cols[measure].name); return out; }
        out.kind = "one"; out.value = work(rows); return out;
    };
    if (!window.VK || !WB.sh) return;

    // ================================================================== the window
    var VK = window.VK, on = VK.on, last = null, src = null; function $(id) { return document.getElementById(id); } function esc(s) { return VK.suite.esc(s); }
    /** Reads the list where the cursor is; the first filled list of the sheet when the cursor is on an empty cell. */
    function readTable() {
        var c = WB.cur(), g = WB.region(c.c, c.r); if (g.r1 === g.r2) { var u = WB.used(); if (!u.any) return null; var best = null; for (var r = 1; r <= Math.min(u.r2, 40) && !best; r++) for (var x = 0; x <= u.c2; x++) if (WB.val(E.addr(x, r)) !== "") { var t = WB.region(x, r); if (t.r2 > t.r1 && t.c2 > t.c1) { best = t; } break; } g = best || g; }
        if (g.r1 === g.r2) return null; var s = WB.sh(), cols = [];
        for (var cc = g.c1; cc <= g.c2; cc++) {
            var vals = [], num = 0, date = 0, full = 0, name = String(WB.show(WB.val(E.addr(cc, g.r1)), s.cells[E.addr(cc, g.r1)])).trim();
            for (var rr = g.r1 + 1; rr <= g.r2; rr++) { var a = E.addr(cc, rr), v = WB.val(a), cell = s.cells[a]; if (E.isErr(v) || (v && typeof v === "object")) v = ""; vals.push(v); if (v === "" || v == null) continue; full++; if (typeof v === "number") { var k = WB.kindOf(cell); if (/date|longdate|datetime/.test(k || "")) date++; else num++; } }
            cols.push({ name: name || E.colName(cc), col: cc, vals: vals, type: full && date / full > .6 ? "date" : full && num / full > .6 ? "num" : "text" });
        }
        return { cols: cols, n: g.r2 - g.r1, g: g, si: WB.si };
    }
    function fmt(v, m) { if (v == null) return "none"; if (typeof v !== "number") return String(v); var c = m >= 0 && src.cols[m], cell = c && WB.book.sheets[src.si].cells[E.addr(c.col, src.g.r1 + 1)], k = last && last.agg === "count" ? null : WB.kindOf(cell); return (k === "currency" || k === "accounting" ? "₹" : "") + v.toLocaleString("en-IN", { maximumFractionDigits: 2 }); }
    on("askSheet", function () {
        if (WB.big) { VK.toast("This works with normal workbooks, not in the large-file mode.", "info"); return; } src = readTable();
        if (!src) { VK.toast("Click inside a list that has headings on top, then ask.", "info"); return; } last = null;
        var num = src.cols.filter(function (c) { return c.type === "num"; }).slice(-1)[0], txt = src.cols.filter(function (c) { return c.type === "text"; }), dt = src.cols.some(function (c) { return c.type === "date"; }), ideas = [], grp = txt[1] || txt[0];
        if (num) { ideas.push("Total " + num.name.toLowerCase()); if (grp) { ideas.push(num.name + " by " + grp.name.toLowerCase()); ideas.push("Top 5 " + txt[0].name.toLowerCase() + " by " + num.name.toLowerCase()); } if (dt) ideas.push("Total " + num.name.toLowerCase() + " by month"); ideas.push("Average " + num.name.toLowerCase()); }
        if (grp) { var v0 = grp.vals.filter(Boolean)[0]; if (v0) ideas.push("How many " + v0); }
        VK.splitWindow({ id: "wbAsk", cls: "vks-win", icon: "question-circle-o", width: 700, title: "Ask in plain words", sub: "About the list " + E.rangeStr(src.g) + " on " + WB.sh().name + ".", tip: "Your numbers stay on this computer. The answer always shows how it understood you.",
            body: "<div class='vks-link'><input type='text' id='waQ' placeholder='Total sales of Pune in March' aria-label='Your question' autocomplete='off'><button type='button' class='vk-btn vk-btn-primary' data-cmd='askGo'><i class='fa fa-arrow-right'></i> Ask</button></div><div class='pgw-modes wba-ideas'>" + ideas.map(function (i) { return "<button type='button' class='wba-chip' data-idea='" + esc(i) + "'>" + esc(i) + "</button>"; }).join("") + "</div><div id='waOut' class='wba-out' aria-live='polite'></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-light' data-cmd='askChart' id='waChart' hidden><i class='fa fa-bar-chart'></i> Put in with a chart</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='askPut' id='waPut' hidden><i class='fa fa-table'></i> Put it in the sheet</button>" });
        $("waQ").focus(); $("waQ").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); VK.handlers.askGo(); } });
        $("wbAsk").addEventListener("click", function (e) { var b = e.target.closest("[data-idea]"); if (b) { $("waQ").value = b.getAttribute("data-idea"); VK.handlers.askGo(); } });
    });
    function rowTable(rows) { return "<div class='vks-tablewrap'><table class='vks-table'><thead><tr>" + src.cols.map(function (c) { return "<th>" + esc(c.name) + "</th>"; }).join("") + "</tr></thead><tbody>" + rows.slice(0, 200).map(function (r) { return "<tr>" + src.cols.map(function (c) { var a = E.addr(c.col, src.g.r1 + 1 + r); return "<td>" + esc(WB.show(WB.val(a, src.si), WB.book.sheets[src.si].cells[a])) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>"; }
    on("askGo", function () {
        var q = $("waQ").value.trim(); if (!q) { $("waQ").focus(); return; } var r = last = WB.askTable(q, src), h;
        if (r.error) h = "<p class='vks-muted'><i class='fa fa-info-circle'></i> " + esc(r.error) + "</p>";
        else {
            if (r.kind === "one") h = "<p class='wba-big'><small>" + esc(r.label) + "</small><b>" + esc(fmt(r.value, r.measure)) + "</b></p>";
            else if (r.kind === "list") h = "<p class='wba-big'><small>Rows found</small><b>" + r.rows.length.toLocaleString("en-IN") + "</b></p>" + (r.rows.length ? rowTable(r.rows) : "");
            else { var mx = Math.max.apply(null, r.groups.map(function (g) { return Math.abs(g[1] || 0); }).concat([1])); h = r.groups.length ? "<div class='vks-tablewrap'><table class='vks-table'><thead><tr><th>" + esc(r.by) + "</th><th style='text-align:right'>" + esc(r.label) + "</th><th style='width:38%'></th></tr></thead><tbody>" + r.groups.slice(0, 200).map(function (g) { return "<tr><td>" + esc(g[0]) + "</td><td style='text-align:right'>" + esc(fmt(g[1], r.measure)) + "</td><td><i class='wba-bar' style='width:" + Math.round(Math.abs(g[1] || 0) / mx * 100) + "%'></i></td></tr>"; }).join("") + "</tbody></table></div>" : "<p class='vks-muted'>Nothing in the list matches.</p>"; }
            h += "<p class='vks-muted'><b>How I read it:</b> " + esc((r.label || "Rows") + (r.how.length ? ", where " + r.how.join(", and ") : ", for the whole list")) + ". " + r.rows.length.toLocaleString("en-IN") + " of " + src.n.toLocaleString("en-IN") + " rows match.</p>";
        }
        $("waOut").innerHTML = h; $("waPut").hidden = !!r.error || (r.kind !== "one" && !(r.groups || r.rows).length); $("waChart").hidden = r.kind !== "group" || r.groups.length < 2;
    });
    /** A formula that stays right when the list changes. Only used when it gives the same answer. */
    function formula(r) {
        var nm = "'" + WB.book.sheets[src.si].name.replace(/'/g, "''") + "'!", a = src.g.r1 + 1, b = src.g.r2; function rg(c) { var x = E.colName(src.cols[c].col); return nm + "$" + x + "$" + a + ":$" + x + "$" + b; } function dt(n) { var d = E.fromSerial(n); return "DATE(" + d.y + "," + d.m + "," + d.d + ")"; } function tx(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
        var crit = [""]; r.filters.forEach(function (f) { var R = "," + rg(f.c) + ","; if (f.op === "in") { var nx = []; crit.forEach(function (c) { f.v.forEach(function (v) { nx.push(c + R + tx(v)); }); }); crit = nx; } else crit = crit.map(function (c) { return c + (f.op === "out" ? f.v.map(function (v) { return R + tx("<>" + v); }).join("") : f.op === "date" ? R + '">="&' + dt(f.a) + R + '"<"&' + dt(f.b) : f.op === "between" ? R + tx(">=" + Math.min(f.a, f.b)) + R + tx("<=" + Math.max(f.a, f.b)) : R + tx((f.op === "=" ? "" : f.op) + f.a)); }); });
        if (crit.length > 1 && r.agg !== "sum" && r.agg !== "count" || crit.length > 6) return null;
        if (r.agg === "count") return r.filters.length ? "=" + crit.map(function (c) { return "COUNTIFS(" + c.slice(1) + ")"; }).join("+") : "=ROWS(" + rg(0) + ")";
        var F = { sum: ["SUM", "SUMIFS"], avg: ["AVERAGE", "AVERAGEIFS"], max: ["MAX", "MAXIFS"], min: ["MIN", "MINIFS"] }[r.agg]; return "=" + (r.filters.length ? crit.map(function (c) { return F[1] + "(" + rg(r.measure) + c + ")"; }).join("+") : F[0] + "(" + rg(r.measure) + ")");
    }
    function put(chart) {
        var r = last, q = $("waQ").value.trim(); $("wbAsk").close(); var mc = r.measure >= 0 && src.cols[r.measure], mcell = mc && WB.book.sheets[src.si].cells[E.addr(mc.col, src.g.r1 + 1)], mf = r.agg === "count" ? null : WB.kindOf(mcell);
        if (!WB.mark(r.kind !== "one")) return;
        if (r.kind === "one") {
            var u = WB.used(), at = { c: u.c2 + 2, r: src.g.r1 }, f = formula(r), same = false; if (f) { try { var t = E.run(f, WB.si); if (t && t.rows) t = t.rows[0][0]; same = typeof t === "number" && Math.abs(t - r.value) < 1e-6 * Math.max(1, Math.abs(r.value)); } catch (e) { } }
            while (WB.val(E.addr(at.c, at.r)) !== "") at.r++; var s = WB.sh(); if (s.cols < at.c + 4) s.cols = at.c + 4;
            s.cells[E.addr(at.c, at.r)] = { input: q, format: "text" }; s.cells[E.addr(at.c + 1, at.r)] = { input: same ? f : String(r.value == null ? "" : r.value), bold: true, format: mf || undefined, decimals: r.agg === "avg" ? 2 : undefined }; s.colW[at.c] = Math.max(s.colW[at.c] || 0, 220); WB.commit(true); WB.select(at.c + 1, at.r); VK.toast(same ? "Put in as a formula, so it stays up to date." : "Put in as a number.", "success"); return;
        }
        var name = WB.uniqueName("Answer"), sh = WB.norm({ name: name }), tbl = r.kind === "group" ? [[r.by, r.label]].concat(r.groups) : null; sh.cells.A1 = { input: q, bold: true, size: 14, format: "text" };
        if (tbl) { tbl.forEach(function (w, i) { sh.cells["A" + (i + 3)] = { input: String(w[0]), format: "text", bold: !i || undefined, fill: i ? undefined : "#D1FAE5" }; sh.cells["B" + (i + 3)] = i ? { input: String(w[1] == null ? "" : w[1]), format: mf || undefined, decimals: r.agg === "avg" ? 2 : undefined } : { input: w[1], format: "text", bold: true, fill: "#D1FAE5" }; }); sh.colW = { 0: 200, 1: 150 }; if (chart) sh.charts.push({ id: "c" + Date.now().toString(36), type: r.time ? "line" : r.groups.length > 9 ? "bar" : "column", range: "A3:B" + (Math.min(r.groups.length, 40) + 3), title: q, x: 420, y: 60, w: 520, h: 330, legend: false }); }
        else { [-1].concat(r.rows).forEach(function (row, i) { src.cols.forEach(function (c, k) { var old = WB.book.sheets[src.si].cells[E.addr(c.col, src.g.r1 + 1 + row)]; var v = WB.val(E.addr(c.col, src.g.r1 + 1 + row), src.si); if (v === "" || v == null) return; var n = JSON.parse(JSON.stringify(old || {})); if (n.input && n.input.charAt(0) === "=") n.input = E.isErr(v) ? v.e : String(v); sh.cells[E.addr(k, i + 3)] = n; }); }); sh.rows = Math.max(100, r.rows.length + 30); src.cols.forEach(function (c, k) { var w = WB.book.sheets[src.si].colW[c.col]; if (w) sh.colW[k] = w; }); }
        WB.book.sheets.splice(WB.si + 1, 0, sh); E.clear(); WB.goSheet(WB.si + 1); if (WB.drawTabs) WB.drawTabs(); WB.changed(); VK.toast("The answer is on the new sheet " + name + ".", "success");
    }
    on("askPut", function () { put(false); }); on("askChart", function () { put(true); });
})();

/* Vaikunth Desk · Smart tools, the thinking part: finds numbers, dates and codes in any text, says what each one is about,
   and compares them between files. No screen and no server in here, so it can be tested on its own. Everything runs in the
   browser; nothing is sent anywhere. ES5. */
(function () {
    "use strict";
    var S = window.VKSmart = window.VKSmart || {};

    // ================================================================ digits of Indian scripts, one letter for one letter
    var ZERO = [0x0966, 0x09E6, 0x0A66, 0x0AE6, 0x0B66, 0x0BE6, 0x0C66, 0x0CE6, 0x0D66];
    S.ascii = function (t) {
        return String(t == null ? "" : t).replace(/[\u0966-\u096F\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0BE6-\u0BEF\u0C66-\u0C6F\u0CE6-\u0CEF\u0D66-\u0D6F]/g, function (c) {
            var n = c.charCodeAt(0), i; for (i = 0; i < ZERO.length; i++) if (n >= ZERO[i] && n < ZERO[i] + 10) return String(n - ZERO[i]); return c;
        }).replace(/[\u00A0\u2007\u202F]/g, " ").replace(/[\u2010-\u2015\u2212]/g, "-");
    };
    S.pad = function (n) { return (n < 10 ? "0" : "") + n; };
    /** 1240000 → "12,40,000" (dec: decimals, null = only when needed). */
    S.inr = function (v, dec) {
        var neg = v < 0; v = Math.abs(v); var d = dec == null ? (Math.abs(v - Math.round(v)) > 0.004 ? 2 : 0) : dec, p = v.toFixed(d).split("."), a = p[0], tail = a.slice(-3), head = a.slice(0, -3);
        return (neg ? "-" : "") + (head ? head.replace(/\B(?=(\d{2})+$)/g, ",") + "," : "") + tail + (p[1] ? "." + p[1] : "");
    };
    S.rs = function (v, dec) { return "₹" + S.inr(v, dec); };

    // ================================================================ dates (kept as a day number, counted from 1 Jan 1970)
    var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
    var MNAME = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    S.months = MNAME;
    var MW = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
    S.day = function (y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
    S.ymd = function (n) { var d = new Date(n * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay() }; };
    S.iso = function (n) { var t = S.ymd(n); return t.y + "-" + S.pad(t.m) + "-" + S.pad(t.d); };
    S.dmy = function (n) { var t = S.ymd(n); return t.d + " " + MNAME[t.m - 1].slice(0, 3) + " " + t.y; };
    S.today = function () { var t = new Date(); return S.day(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
    function real(y, m, d) { if (y < 100) y += 2000; if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null; var n = S.day(y, m, d), b = S.ymd(n); return b.m === m && b.d === d ? n : null; }
    var DATES = [
        [/\b(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g, function (m) { return real(+m[1], +m[2], +m[3]); }],
        [/\b(\d{1,2})\s?([.\/-])\s?(\d{1,2})\s?\2\s?(\d{4}|\d{2})(?![\d.\/-]\d|\d)/g, function (m) { var d = +m[1], mo = +m[3]; if (mo > 12 && d <= 12) { var q = d; d = mo; mo = q; } return real(+m[4], mo, d); }],
        [new RegExp("\\b(\\d{1,2})(?:st|nd|rd|th)?[\\s.,\\/-]*(?:of\\s+)?" + MW + "\\.?[\\s.,'\\/-]*(\\d{4}|\\d{2})(?!\\d|\\s*[:%])", "gi"), function (m) { return real(+m[3], MON[m[2].toLowerCase().slice(0, 3)], +m[1]); }],
        [new RegExp("\\b" + MW + "\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})(?!\\d)", "gi"), function (m) { return real(+m[3], MON[m[1].toLowerCase().slice(0, 3)], +m[2]); }]
    ];
    var MONTHY = new RegExp("\\b" + MW + "[\\s.,'-]*(\\d{4})(?!\\d)", "gi");
    /** The first date in a text as a day number, or null. */
    S.dateIn = function (t) { var v = S.values(t).filter(function (x) { return x.kind === "date"; })[0]; return v ? v.val : null; };

    // ================================================================ GST numbers and PAN
    var A36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    S.gstOk = function (g) { var s = 0, i, v; if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g)) return false; for (i = 0; i < 14; i++) { v = A36.indexOf(g.charAt(i)) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; } return A36.charAt((36 - s % 36) % 36) === g.charAt(14); };
    S.STATES = { "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "25": "Daman and Diu (old)", "26": "Dadra and Nagar Haveli and Daman and Diu", "27": "Maharashtra", "28": "Andhra Pradesh (old)", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman and Nicobar Islands", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other territory", "99": "Centre" };

    // ================================================================ every value in a text
    // scale words, also in Indian scripts
    var SCALE = [[/^(lakhs?|lacs?|l|लाख|লাখ|লক্ষ|ਲੱਖ|લાખ|ଲକ୍ଷ|லட்சம்|லட்ச|లక్షలు?|లక్ష|ಲಕ್ಷ|ലക്ഷം|लक्ष)$/i, 1e5], [/^(crores?|crs?|करोड़|करोड|কোটি|ਕਰੋੜ|કરોડ|କୋଟି|கோடி|కోట్లు|కోటి|ಕೋಟಿ|കോടി|कोटी)$/i, 1e7], [/^(thousand|k|हज़ार|हजार|হাজার|ਹਜ਼ਾਰ|હજાર|ହଜାର|ஆயிரம்|వేలు|వేయి|ಸಾವಿರ|ആയിരം)$/i, 1e3], [/^(millions?|mn)$/i, 1e6], [/^(billions?|bn)$/i, 1e9]];
    var WORDY = "lakhs?|lacs?|crores?|crs?|thousand|millions?|mn|billions?|bn|[Kk]|L|लाख|लक्ष|करोड़|करोड|कोटी|हज़ार|हजार|লাখ|লক্ষ|কোটি|হাজার|ਲੱਖ|ਕਰੋੜ|ਹਜ਼ਾਰ|લાખ|કરોડ|હજાર|ଲକ୍ଷ|କୋଟି|ହଜାର|லட்சம்|லட்ச|கோடி|ஆயிரம்|లక్షలు|లక్ష|కోట్లు|కోటి|వేలు|వేయి|ಲಕ್ಷ|ಕೋಟಿ|ಸಾವಿರ|ലക്ഷം|കോടി|ആയിരം";
    var NUM = new RegExp("(₹|\\bRs\\.?|\\bINR\\b|रु\\.?|\\$|€)?(\\s*)(-?\\d[\\d,]*(?:\\.\\d+)?)(?:(\\s*)(" + WORDY + ")(?![A-Za-z\\u0900-\\u0D7F]))?(\\s*(?:%|per\\s?cent\\b|percent\\b))?(\\s*/-)?", "gi");
    function scaleOf(w) { for (var i = 0; i < SCALE.length; i++) if (SCALE[i][0].test(w)) return SCALE[i][1]; return 1; }
    /** [{ s, e, raw, kind, val, prec }]: kind is money, pct, date, month, num, gstin, pan, phone or email; prec is how exact it is written. */
    S.values = function (text) {
        var t = S.ascii(text), src = String(text == null ? "" : text), out = [], m, taken = [];
        function free(s, e) { for (var i = 0; i < taken.length; i++) if (s < taken[i][1] && e > taken[i][0]) return false; return true; }
        function add(s, e, kind, val, prec, more) { if (!free(s, e)) return; taken.push([s, e]); var v = { s: s, e: e, raw: src.slice(s, e), kind: kind, val: val, prec: prec || 0 }, k; for (k in more || {}) v[k] = more[k]; out.push(v); }
        function each(re, fn) { re.lastIndex = 0; while ((m = re.exec(t))) { fn(m); if (m.index === re.lastIndex) re.lastIndex++; } }
        each(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, function (m) { add(m.index, m.index + m[0].length, "email", m[0].toLowerCase()); });
        each(/https?:\/\/\S+|www\.\S+/gi, function (m) { taken.push([m.index, m.index + m[0].length]); });
        each(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/gi, function (m) { add(m.index, m.index + 15, "gstin", m[0].toUpperCase()); });
        each(/\b[A-Z]{5}\d{4}[A-Z]\b/g, function (m) { add(m.index, m.index + 10, "pan", m[0]); });
        DATES.forEach(function (d) { each(d[0], function (m) { var v = d[1](m); if (v != null) add(m.index, m.index + m[0].length, "date", v, 0); }); });
        each(MONTHY, function (m) { add(m.index, m.index + m[0].length, "month", (+m[2]) * 12 + MON[m[1].toLowerCase().slice(0, 3)] - 1, 0); });
        each(/(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b(?!\s*(?:lakh|crore|%|\/-|,\d|\.\d))/g, function (m) { if (/[₹]\s*$|Rs\.?\s*$/i.test(t.slice(Math.max(0, m.index - 4), m.index))) return; add(m.index, m.index + m[0].length, "phone", m[0].replace(/\D/g, "").slice(-10)); });
        // codes such as INV/2026/114, HSN-9983 or A-203: their digits are names, not amounts
        each(/[A-Za-z]+[\/-]?\d[\w\/-]*|\d+[\/-]\d+[\w\/-]*|\b\d+[A-Za-z]{2,}\d+\w*/g, function (m) { if (/^(rs|inr)\.?\d/i.test(m[0])) return; if (/^\d+(st|nd|rd|th)$/i.test(m[0])) return; if (/\/-$/.test(m[0]) && !/[A-Za-z]/.test(m[0])) return; if (free(m.index, m.index + m[0].length)) taken.push([m.index, m.index + m[0].length]); });
        each(NUM, function (m) {
            var s = m.index + (m[1] ? 0 : m[2].length), numAt = m.index + (m[1] || "").length + m[2].length, digits = m[3].replace(/,+$/, ""), cut = m[3].length - digits.length;
            if (!/\d/.test(digits)) return; if (!m[1] && /[A-Za-z\d.]$/.test(t.slice(0, numAt)) && !/\s$/.test(t.slice(0, numAt))) return;
            if (cut) { m[5] = m[6] = m[7] = undefined; }
            var sc = m[5] ? scaleOf(m[5]) : 1; if (m[5] && /^(k|l)$/i.test(m[5]) && m[4] && !m[1]) { sc = 1; m[5] = undefined; }
            var end = m.index + m[0].length; if (cut || !m[5] && !m[6] && !m[7]) end = numAt + digits.length; else if (m[5] && !m[6] && !m[7]) end = numAt + m[3].length + m[4].length + m[5].length;
            var after = t.slice(end, end + 12), dec = (digits.split(".")[1] || "").length, v = parseFloat(digits.replace(/,/g, "")) * sc; if (!isFinite(v)) return;
            var kind = m[6] ? "pct" : m[1] || m[5] || m[7] || /^\s*(rupees|रुपये|रुपए|only\b)/i.test(after) ? "money" : "num";
            if (kind === "num" && /^(st|nd|rd|th)\b/i.test(after)) return;
            if (kind === "num" && !dec && digits.length === 4 && v >= 1990 && v <= 2060) kind = "year";
            // "12 lakh" is a round way of speaking; "₹12,40,000" is exact
            add(s, end, kind, Math.round(v * 1e6) / 1e6, sc > 1 ? sc * Math.pow(10, -dec) / 2 : dec ? Math.pow(10, -dec) / 2 : 0.5 * (kind === "pct" ? 0 : 0), { ns: numAt, ne: numAt + digits.length, scale: sc, dec: dec, cur: m[1] || "" });
        });
        return out.sort(function (a, b) { return a.s - b.s; });
    };

    // ================================================================ writing a value the way another one was written
    function group(v, dec, sample) {
        var s = v.toFixed(dec), p = s.split("."); if (/,/.test(sample) || (!/\d{4}/.test(sample) && v >= 1000)) { var west = /\d{1,3},\d{3},\d{3}/.test(sample) && !/\d,\d{2},/.test(sample); if (west) p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, ","); else return S.inr(v, dec); }
        return p.join(".");
    }
    function native(text, sample) { var i, c, z = 0; for (i = 0; i < sample.length && !z; i++) { c = sample.charCodeAt(i); ZERO.forEach(function (b) { if (c >= b && c < b + 10) z = b; }); } return z ? text.replace(/\d/g, function (d) { return String.fromCharCode(z + +d); }) : text; }
    /** fact: a value from S.values; val: the right value → the text to put in its place. */
    S.writeLike = function (v, val) {
        var raw = v.raw, a = S.ascii(raw), out;
        if (v.kind === "date") {
            var d = S.ymd(val), m;
            if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(a))) out = d.y + "-" + S.pad(d.m) + "-" + S.pad(d.d);
            else if ((m = /^(\d{1,2})(\s?[.\/-]\s?)(\d{1,2})(\s?[.\/-]\s?)(\d{4}|\d{2})$/.exec(a))) { var two = m[1].length === 2 || m[3].length === 2; out = (two ? S.pad(d.d) : d.d) + m[2] + (two ? S.pad(d.m) : d.m) + m[4] + (m[5].length === 2 ? S.pad(d.y % 100) : d.y); }
            else {
                var ord = function (n) { return n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"; }, hasOrd = /\d(st|nd|rd|th)/i.test(a), w = /[A-Za-z]{3,}/.exec(a.replace(/\d(st|nd|rd|th)/i, "0")) || ["Jan"], name = MNAME[d.m - 1];
                if (w[0].length <= 4 && w[0].toLowerCase() !== "june" && w[0].toLowerCase() !== "july") name = name.slice(0, 3); if (w[0] === w[0].toUpperCase()) name = name.toUpperCase();
                var first = true; out = a.replace(/\d(st|nd|rd|th)/i, function (x) { return x.charAt(0); }).replace(/[A-Za-z]{3,}|\d+/g, function (x) { if (/[A-Za-z]/.test(x)) return /^of$/i.test(x) ? x : name; if (x.length === 4) return d.y; if (first) { first = false; return (x.length === 2 && x.charAt(0) === "0" ? S.pad(d.d) : d.d) + (hasOrd ? ord(d.d) : ""); } return S.pad(d.y % 100); });
            }
            return native(out, raw);
        }
        if (v.ns == null) return String(val);
        var sc = v.scale || 1, dec = v.dec || 0, x = val / sc, num = S.ascii(raw).slice(v.ns - v.s, v.ne - v.s);
        if (sc > 1) { while (dec < 2 && Math.abs(+x.toFixed(dec) - x) > Math.abs(x) * 0.004) dec++; } else if (Math.abs(x - +x.toFixed(dec)) > 0.004) dec = 2;
        return raw.slice(0, v.ns - v.s) + native(group(x, dec, num), raw) + raw.slice(v.ne - v.s);
    };

    // ================================================================ what a value is about
    var STOP = {}; ("a an the is are was were be been of for in on at to by with and or as this that it its our your their his her we you they i he she will shall would should can may has have had from up about into over under than then so but not no all any each other which who whom whose there here also only just very more most some such same own too s t us now below above following page table figure item sr sl no. mr mrs ms dear please note inr rs rupees only approx approximately around nearly roughly almost exactly today ka ki ke hai hain ko se me mein aur का की के है हैं को से में और पर यह वह").split(" ").forEach(function (w) { STOP[w] = 1; });
    var SAME = { price: "cost", amount: "cost", value: "cost", charges: "cost", charge: "cost", fee: "cost", fees: "cost", expense: "cost", expenses: "cost", expenditure: "cost", worth: "cost", sum: "total", overall: "total", grand: "total", finish: "end", finishes: "end", completion: "end", complete: "end", completed: "end", completes: "end", deadline: "end", ends: "end", ending: "end", closing: "end", close: "end", closes: "end", begin: "start", begins: "start", starting: "start", starts: "start", commence: "start", commencement: "start", kickoff: "start", client: "customer", buyer: "customer", employees: "staff", employee: "staff", headcount: "staff", manpower: "staff", turnover: "revenue", sales: "revenue", income: "revenue", telephone: "phone", mobile: "phone", contact: "phone", yearly: "annual", year: "annual", months: "month", monthly: "month", duration: "period", term: "period", tenure: "period", validity: "valid", delivered: "delivery", tasks: "task" };
    var WEAK = {}; "total cost date number no name detail details description particular particulars value column row sheet item unit rate annual month period project company list report plan status remark remarks qty quantity new old".split(" ").forEach(function (w) { WEAK[w] = 1; });
    // words that make two alike things different: "start date" is not "end date"
    var SPLIT = {}; "advance balance paid pending actual planned budget budgeted estimate estimated per unit each discount tax gst cgst sgst igst net gross min max minimum maximum last previous next phase stage first second third fourth start end before after inside outside male female north south east west loss profit credit debit opening half quarter q1 q2 q3 q4 jan feb mar apr may jun jul aug sep oct nov dec january february march april june july august september october november december cost revenue annual month retention penalty deposit refund insurance transport labour material included excluding including inclusive exclusive old new target".split(" ").forEach(function (w) { SPLIT[w] = 1; });
    var NOUN = { advance: 1, balance: 1, discount: 1, retention: 1, penalty: 1, deposit: 1, refund: 1, insurance: 1, gst: 1, profit: 1, loss: 1, revenue: 1 };
    function stem(w) { if (SAME[w]) return SAME[w]; if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + "y"; else if (w.length > 4 && /(ses|xes|ches|shes)$/.test(w)) w = w.slice(0, -2); else if (w.length > 3 && /[^s]s$/.test(w)) w = w.slice(0, -1); return SAME[w] || w; }
    S.words = function (t) { return (S.ascii(t).toLowerCase().match(/[a-z\u0900-\u0DFF][a-z0-9\u0900-\u0DFF&]*|\b\d{1,4}\b/g) || []).filter(function (w) { return !STOP[w]; }).map(stem); };
    function uniq(a) { var o = {}; return a.filter(function (x) { return own(o, x) ? false : (o[x] = 1); }); }
    function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    S.uniq = uniq;

    /** One line of text → its facts. ctx: { head: words of the row or column it stands in, file, place, … } copied onto each fact. */
    S.factsOf = function (text, ctx) {
        var vals = S.values(text), a = S.ascii(text), out = [];
        vals.forEach(function (v, i) {
            if (v.kind === "year") return;
            var from = i ? vals[i - 1].e : 0, to = i < vals.length - 1 ? vals[i + 1].s : a.length, before = a.slice(from, v.s), after = a.slice(v.e, to), k;
            // only the same sentence speaks about it
            k = Math.max(before.lastIndexOf(". "), before.lastIndexOf("; "), before.lastIndexOf("\n"), before.lastIndexOf("? "), before.lastIndexOf("! ")); if (k >= 0) before = before.slice(k + 1);
            k = after.search(/[.;?!](\s|$)|\n/); if (k >= 0) after = after.slice(0, k);
            // "… is ₹5 lakh and the advance is ₹1 lakh": what follows "and" belongs to the next value
            if (i < vals.length - 1) { k = after.search(/,|\band\b|\bwith\b|\bwhile\b|और/i); after = k >= 0 ? after.slice(0, k) : /^\s*(days?|weeks?|months?|years?|hours?|people|persons?|members?|staff|units?|nos|pieces?|kg|km|sq)\b/i.test(after) ? after.split(/\s+/).slice(0, 3).join(" ") : ""; }
            if (i && from) before = before.replace(/^\s*[a-z]+\s*(,|and|और)\s*/i, " ");
            var bw = S.words(before).slice(-7), aw = S.words(after).slice(0, 4), head = S.words(ctx.head || "");
            var unit = ""; if (v.kind === "num") { var u = /^\s*(days?|weeks?|months?|years?|hours?|people|persons?|members?|staff|employees|units?|nos|pieces?|kg|km|sq\.?\s?(?:ft|m)|users?|copies|pages?)\b/i.exec(after); unit = u ? stem(u[1].toLowerCase()) : ""; }
            var strongBefore = bw.concat(head).some(function (w) { return !WEAK[w]; }), keys = uniq(head.concat(bw, v.kind === "num" || !strongBefore ? aw : []));
            // a word that splits ("advance") right after the amount counts too: "₹2 lakh advance"
            aw.slice(0, 2).forEach(function (w) { if (SPLIT[w] && keys.indexOf(w) < 0 && strongBefore) keys.push(w); });
            var f = { kind: v.kind, val: v.val, prec: v.prec, raw: v.raw, v: v, keys: keys, unit: unit, label: ((ctx.head ? ctx.head + " " : "") + before.trim()).replace(/\s+/g, " ").replace(/[\s:=–-]+$/, "").slice(-90) || after.trim().slice(0, 60), s: v.s, e: v.e, line: text }, q;
            for (q in ctx) if (q !== "head") f[q] = ctx[q];
            out.push(f);
        });
        return out;
    };

    // ================================================================ the same thing, said in two places
    var CODES = { gstin: 1, pan: 1, phone: 1, email: 1 };
    function family(k) { return k === "money" || k === "num" ? "n" : k; }
    /** Do two values say the same? Rounded writing ("₹12.4 lakh") agrees with the exact figure behind it. */
    S.agree = function (a, b) {
        if (a.kind === "date" && b.kind === "month" || a.kind === "month" && b.kind === "date") { var d = a.kind === "date" ? a : b, m = a.kind === "date" ? b : a, t = S.ymd(d.val); return t.y * 12 + t.m - 1 === m.val; }
        if (typeof a.val !== "number") return a.val === b.val;
        return Math.abs(a.val - b.val) <= Math.max(a.prec || 0, b.prec || 0) * 1.0001 + 1e-6 + (a.kind === "money" && b.kind === "money" && Math.abs(a.val) >= 100 ? 0.51 : 0);
    };
    S.compare = function (facts) {
        var df = {}, N = 0, i, j;
        facts = facts.filter(function (f) { return !CODES[f.kind]; });
        facts.forEach(function (f) { N++; f.keys.forEach(function (k) { df[k] = (own(df, k) ? df[k] : 0) + 1; }); });
        function w(k) { return (WEAK[k] ? 0.35 : 1) * (1 + Math.log((N + 1) / df[k]) * 0.25) * (/^\d+$/.test(k) ? 0.8 : 1); }
        function sum(a) { return a.reduce(function (s, k) { return s + w(k); }, 0); }
        function sim(a, b) {
            var fa = family(a.kind), fb = family(b.kind); if (fa !== fb && !(/^(date|month)$/.test(fa) && /^(date|month)$/.test(fb))) return 0;
            if (fa === "n" && a.kind !== b.kind) { var plain = a.kind === "num" ? a : b; if (plain.unit || plain.val < 100) return 0; }
            if (a.unit && b.unit && a.unit !== b.unit) return 0;
            var com = a.keys.filter(function (k) { return b.keys.indexOf(k) >= 0; }); if (!com.length) return 0;
            var oa = a.keys.filter(function (k) { return com.indexOf(k) < 0; }), ob = b.keys.filter(function (k) { return com.indexOf(k) < 0; });
            function split(k) { return own(SPLIT, k) || /^\d+$/.test(k); }
            // "cost" and "date" say only what kind of value it is
            function hard(k) { return split(k) && k !== "cost" && k !== "month" && k !== "annual"; }
            if (oa.some(hard) || ob.some(hard)) return 0;
            var strong = com.filter(function (k) { return !WEAK[k] && (!split(k) || own(NOUN, k)); }), sc = sum(com), ma = sum(a.keys), mb = sum(b.keys), low = Math.min(ma, mb), high = Math.max(ma, mb);
            if (!strong.length) { if (oa.filter(function (k) { return !WEAK[k]; }).length || ob.filter(function (k) { return !WEAK[k]; }).length || com.length < 2) return 0; return 0.72; }
            return 0.7 * sc / low + 0.3 * sc / high;
        }
        // the workbook speaks first, then the plan, then the texts
        var RANK = { workbook: 0, planner: 1, pages: 2, slides: 3, canvas: 4, reader: 5 };
        var list = facts.slice().sort(function (a, b) { return (RANK[a.app] == null ? 9 : RANK[a.app]) - (RANK[b.app] == null ? 9 : RANK[b.app]) || a.n - b.n; }), groups = [], index = {};
        for (i = 0; i < list.length; i++) {
            var f = list[i], best = 0, at = -1, seen = {};
            f.keys.forEach(function (k) { if (own(index, k)) index[k].forEach(function (g) { seen[g] = 1; }); });
            for (j in seen) { var g = groups[j], s = sim(f, g.items[0]); if (g.items[0].file === f.file && (g.items[0].app === "workbook" || s < 0.97)) s = 0; if (s > best) { best = s; at = +j; } }
            if (best >= 0.72) { groups[at].items.push(f); groups[at].sure = Math.min(groups[at].sure, best); }
            else { at = groups.length; groups.push({ items: [f], sure: 1 }); }
            if (groups[at].items.length === 1) f.keys.forEach(function (k) { (own(index, k) ? index[k] : (index[k] = [])).push(at); });
        }
        var bad = [], good = 0;
        groups.forEach(function (g) {
            if (g.items.length < 2) return; var sets = [];
            g.items.forEach(function (f) { var s = sets.filter(function (x) { return x.every(function (y) { return S.agree(y, f); }); })[0]; if (s) s.push(f); else sets.push([f]); });
            if (sets.length < 2) { good++; return; }
            bad.push({ what: g.items[0].label, kind: g.items[0].kind, sure: g.sure >= 0.86 ? "sure" : "maybe", sets: sets.map(function (s) { return { items: s, best: s.slice().sort(function (a, b) { return (a.prec || 0) - (b.prec || 0); })[0] }; }), right: 0 });
        });
        return { bad: bad, good: good, facts: N };
    };

    /** Letters to change, add or drop to get from one word to the other (stops counting above max). */
    S.far = function (a, b, max) {
        if (Math.abs(a.length - b.length) > max) return max + 1; var p = [], i, j; for (j = 0; j <= b.length; j++) p[j] = j;
        for (i = 1; i <= a.length; i++) { var q = [i], low = i; for (j = 1; j <= b.length; j++) { q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1)); if (i > 1 && j > 1 && a.charAt(i - 1) === b.charAt(j - 2) && a.charAt(i - 2) === b.charAt(j - 1)) q[j] = Math.min(q[j], (S._pp ? S._pp[j - 2] : 9) + 1); low = Math.min(low, q[j]); } if (low > max) { S._pp = null; return max + 1; } S._pp = p; p = q; }
        S._pp = null; return p[b.length];
    };
    var COMMON = {}; "The This That These Those Our Your For From With And Dear Sir Madam Table Page Total Date Name Phase Project Plan Report Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September October November December".split(" ").forEach(function (w) { COMMON[w] = 1; });
    /** Names of people and companies in a line: two to five words that start with a capital. */
    S.namesOf = function (text) {
        var out = [], re = /[A-Z][a-zA-Z.&'’]*(?:[ \u00A0](?:[A-Z][a-zA-Z.&'’]*|&|and(?= [A-Z][a-z]+ (?:Ltd|Pvt|Traders|Associates|Sons|Co\b)))){1,4}/g, m;
        while ((m = re.exec(text))) { var t = m[0], s = m.index, w; while ((w = /^(\S+)[ \u00A0]/.exec(t)) && COMMON[w[1]]) { s += w[0].length; t = t.slice(w[0].length); } t = t.replace(/[.'’\s]+$/, ""); if (t.replace(/[^A-Za-z]/g, "").length >= 8 && /\s/.test(t)) out.push({ s: s, e: s + t.length, raw: t }); }
        return out;
    };
    /** Codes and names that are almost the same, but not quite: a wrong letter in a GST number, a name spelled in two ways. */
    S.nearly = function (list) {
        var by = {}, out = [];
        list.forEach(function (f) { var k = f.kind + "|" + (f.kind === "name" ? f.raw.toLowerCase().replace(/\s+/g, " ") : f.val); (own(by, k) ? by[k] : (by[k] = [])).push(f); });
        var ks = Object.keys(by), used = {}; if (ks.length > 2500) ks = ks.slice(0, 2500);
        ks.forEach(function (a, i) {
            if (used[a]) return; var kind = a.split("|")[0], va = a.slice(kind.length + 1), near = [a];
            for (var j = i + 1; j < ks.length; j++) {
                var b = ks[j]; if (used[b] || b.split("|")[0] !== kind) continue; var vb = b.slice(kind.length + 1), max = kind === "name" ? (va.length > 14 ? 2 : 1) : kind === "email" ? 1 : 2;
                if (kind === "gstin" && S.gstOk(va) && S.gstOk(vb)) continue;     // both are real numbers: two branches or two companies
                if (kind === "name" && (va.charAt(0) !== vb.charAt(0) || va.replace(/s\b/g, "") === vb.replace(/s\b/g, "") && va.split(" ").length !== vb.split(" ").length)) continue;
                if (S.far(va, vb, max) <= max) near.push(b);
            }
            if (near.length < 2) return; near.forEach(function (k) { used[k] = 1; });
            var sets = near.map(function (k) { return { items: by[k], best: by[k][0] }; });
            sets.sort(function (x, y) { if (kind === "gstin") return (S.gstOk(y.best.val) ? 1 : 0) - (S.gstOk(x.best.val) ? 1 : 0); return y.items.length - x.items.length; });
            out.push({ what: { gstin: "GST number", pan: "PAN", phone: "Phone number", email: "Email address", name: "Name" }[kind], kind: kind, sure: kind === "gstin" && S.gstOk(sets[0].best.val) ? "sure" : "maybe", sets: sets, right: 0 });
        });
        return out;
    };
})();

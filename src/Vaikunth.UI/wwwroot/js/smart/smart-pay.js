/* Vaikunth Desk · Payment Chaser, the thinking part: when a bill was due, how late it is, the interest, and which letter fits.
   The rule for micro and small businesses (MSMED Act 2006, sections 15 and 16): pay by the agreed day, at most 45 days after the
   goods or service were accepted; 15 days when nothing was agreed in writing; after that compound interest every month at three
   times the bank rate of the Reserve Bank of India. ES5. */
(function () {
    "use strict";
    var S = window.VKSmart;
    // 6.25% since 4 December 2026. The person can change it on the screen.
    S.BANK_RATE = 6.25; S.BANK_FROM = S.day(2026, 12, 4);
    function addMonths(n, k) { var t = S.ymd(n), m = t.m - 1 + k, y = t.y + Math.floor(m / 12), last; m = ((m % 12) + 12) % 12; last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return S.day(y, m + 1, Math.min(t.d, last)); }
    S.addMonths = addMonths;
    /** b: { date, accepted, days (agreed, null = nothing agreed), due }; set: { msme } → the last day to pay. */
    S.dueOn = function (b, set) {
        var from = b.accepted || b.date; if (from == null) return b.due == null ? null : b.due;
        if (!set.msme) return b.due != null ? b.due : from + (b.days == null ? set.days == null ? 30 : set.days : b.days);
        var agreed = b.due != null ? b.due - from : b.days != null ? b.days : set.days; if (agreed == null || agreed < 0) agreed = set.written === false ? 15 : 45; return from + Math.min(agreed, 45);
    };
    /** Interest on an amount from the day after `due` to `on`. */
    S.interest = function (amount, due, on, set) {
        if (due == null || on <= due || !(amount > 0)) return 0;
        if (!set.msme) return Math.round(amount * (set.rate || 0) / 100 * (on - due) / 365 * 100) / 100;
        var r = (set.bank == null ? S.BANK_RATE : set.bank) * 3 / 100, m = 0; while (addMonths(due, m + 1) <= on) m++;
        var rest = on - addMonths(due, m); return Math.round((amount * Math.pow(1 + r / 12, m) * (1 + r * rest / 365) - amount) * 100) / 100;
    };
    S.billState = function (b, set, today) {
        var left = Math.max(0, Math.round(((b.amount || 0) - (b.paid || 0)) * 100) / 100), due = S.dueOn(b, set), late = due == null ? 0 : Math.max(0, today - due), i = left > 0 ? S.interest(left, due, today, set) : 0;
        return { left: left, due: due, late: left > 0 ? late : 0, interest: i, stage: left <= 0 ? "paid" : due == null ? "nodate" : !late ? (due - today <= 5 ? "soon" : "open") : late < 15 ? "polite" : late < 45 ? "firm" : "final" };
    };
    /** Bills grouped by customer: the latest first. */
    S.byCustomer = function (bills, set, today) {
        var by = {}, out = []; bills.forEach(function (b, i) { var k = String(b.name || "").trim().toLowerCase().replace(/\s+/g, " ") || "?", s = S.billState(b, set, today), g = by[k]; if (!g) { g = by[k] = { key: k, name: b.name || "(no name)", bills: [], left: 0, lateSum: 0, interest: 0, late: 0, phone: "", email: "", lang: "" }; out.push(g); } g.bills.push({ b: b, s: s, i: i }); g.left += s.left; if (s.late) { g.lateSum += s.left; g.interest += s.interest; g.late = Math.max(g.late, s.late); } if (b.phone) g.phone = b.phone; if (b.email) g.email = b.email; });
        out.forEach(function (g) { g.stage = !g.left ? "paid" : !g.late ? "open" : g.late < 15 ? "polite" : g.late < 45 ? "firm" : "final"; }); return out.sort(function (a, b) { return b.late - a.late || b.left - a.left; });
    };
    var HEAD = { name: /\b(customer|client|party|buyer|company|firm|name|debtor)\b|ग्राहक|पार्टी|नाम/i, no: /\b(invoice|inv|bill|voucher|ref)\b.*\b(no|num|number|#)|^\s*(invoice|bill)\s*#?\s*$|बिल/i, date: /^(?!.*\b(due|accept|receiv|paid|pay)).*\bdate\b|दिनांक|तारीख/i, due: /\bdue\b.*\b(date|on|by)\b|\b(last|pay by|payment)\s*(date|day)\b|^due$/i, accepted: /\b(accept|deliver|receiv)\w*\b.*\bdate\b|\bdate\b.*\b(accept|deliver|receipt)/i, amount: /\b(amount|total|value|bill amt|invoice amt|outstanding|receivable)\b|राशि|रकम/i, paid: /\b(paid|received|receipt|collected|advance)\b/i, balance: /\b(balance|outstanding|pending|due amount|amount due)\b|बाकी/i, days: /\b(credit|terms?)\b.*\bdays?\b|\bcredit (period|days)\b/i, phone: /\b(phone|mobile|whatsapp|contact)\b|फ़?ोन|मोबाइल/i, email: /\be-?mail\b/i };
    /** The bills in a workbook: looks for the row of titles. → { bills, sheet, cols } or null. */
    S.readDues = function (content) {
        var E = window.WBE, d = typeof content === "string" ? JSON.parse(content) : content, best = null, sheets = d.sheets || [], names = d.names || {}, old = E.host;
        E.host = { cell: function (si, a) { var s = sheets[si]; return s && s.cells ? s.cells[a] : undefined; }, sheetIndex: function (n) { for (var i = 0; i < sheets.length; i++) if (String(sheets[i].name).toLowerCase() === String(n).toLowerCase()) return i; return -1; }, name: function (n) { return names[n] || null; }, sheetCount: function () { return sheets.length; } }; E.clear();
        try {
            sheets.forEach(function (s, si) {
                var rows = {}; Object.keys(s.cells || {}).forEach(function (a) { var p = E.parseAddr(a), c = s.cells[a]; if (p && c && c.input != null && c.input !== "") (rows[p.r] || (rows[p.r] = {}))[p.c] = a; });
                Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }).slice(0, 25).forEach(function (r) {
                    var cols = {}, n = 0; Object.keys(rows[r]).forEach(function (c) { var t = String(s.cells[rows[r][c]].input); if (t.length > 40 || /^=/.test(t)) return; ["accepted", "due", "date", "no", "days", "balance", "paid", "amount", "phone", "email", "name"].some(function (k) { if (cols[k] == null && HEAD[k].test(t)) { cols[k] = +c; n++; return true; } return false; }); });
                    if (cols.name == null || cols.amount == null && cols.balance == null) return; if (!best || n > best.n) best = { n: n, si: si, r: r, cols: cols, rows: rows, sheet: s.name };
                });
            });
            if (!best) return null; var bills = [];
            Object.keys(best.rows).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) {
                if (r <= best.r) return; var get = function (k) { var a = best.cols[k] == null ? null : best.rows[r][best.cols[k]]; if (!a) return null; var v = E.value(best.si, a); return v && (v.rows || E.isErr(v)) ? null : v; };
                var name = get("name"); if (typeof name !== "string" || !/\S/.test(name) || /^\s*(grand\s*)?total/i.test(name)) return; function day(k) { var v = get(k); if (v == null || v === "") return null; if (typeof v === "number") return v > 20000 && v < 80000 ? Math.floor(v) - 25569 : null; return S.dateIn(v); } function num(k) { var v = get(k); if (v == null || v === "") return null; if (typeof v === "number") return v; var x = S.values(v).filter(function (q) { return q.kind === "money" || q.kind === "num"; })[0]; return x ? x.val : null; }
                var am = num("amount"), pd = num("paid"), bal = num("balance"); if (am == null) am = bal; else if (bal != null && pd == null && best.cols.balance !== best.cols.amount) pd = Math.max(0, am - bal); if (am == null) return;
                bills.push({ name: name.trim().slice(0, 120), no: String(get("no") == null ? "" : get("no")).slice(0, 40), date: day("date"), due: day("due"), accepted: day("accepted"), amount: am, paid: pd || 0, days: num("days"), phone: S.ascii(String(get("phone") || "")).replace(/\D/g, "").slice(-10), email: String(get("email") || "").slice(0, 120) });
            });
            return { bills: bills, sheet: best.sheet, cols: Object.keys(best.cols) };
        } finally { E.clear(); E.host = old; }
    };
    /** kind: polite | firm | final. x: { name, no, amount, days, interest, total, by, upi, company, msme, one } → { subject, dear, paras, end, heads } */
    S.letter = function (kind, lang, x) {
        var L = S.LETTERS[lang] || S.LETTERS.en, F = S.LETTERS.en, paras = []; if (kind === "final" && !L.n1) L = F;
        function put(t) { return t.replace(/\{(\w+)\}/g, function (m, k) { return x[k] == null ? "" : x[k]; }); }
        if (kind === "polite") paras = [L.p1, "[table]", L.p2]; else if (kind === "firm") paras = [L.f1, "[table]"].concat(x.interest ? [x.msme ? L.f2 : L.f2own || F.f2own] : [], [L.f3]); else paras = [L.n1, "[table]"].concat(x.interest ? [x.msme ? L.n2 : L.f2own || F.f2own] : [], [x.msme ? L.n3 : L.n3own]);
        if (x.upi) paras.push(L.upi); return { subject: put(kind === "polite" ? L.sp : kind === "firm" ? L.sf : L.sn), dear: put(L.dear), paras: paras.map(put), end: L.end, heads: L.heads, lang: L === F ? "en" : lang };
    };
})();

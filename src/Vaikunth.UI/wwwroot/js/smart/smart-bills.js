/* Vaikunth Desk · Bill Doctor, the thinking part: what a GST bill says, and what is wrong with it. No screen in here. ES5. */
(function () {
    "use strict";
    var S = window.VKSmart;
    function dateOf(t) { var v = S.values(t).filter(function (x) { return x.kind === "date"; })[0]; return v ? v.val : null; }
    var MONEY = /(?:₹|rs\.?|inr)?\s*(-?\(?\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?\)?|-?\d+\.\d{2}|-?\d{2,9})(?!\s*%|[\d%])/gi;
    function moneys(t) { var out = [], m; t = S.ascii(t).replace(/@?\s*\d+(\.\d+)?\s*%/g, " "); MONEY.lastIndex = 0; while ((m = MONEY.exec(t))) { var v = parseFloat(m[1].replace(/[,()]/g, "")); if (isFinite(v)) out.push(v); } return out; }
    /** Scans mix up 0 and O, 1 and I, 5 and S: each letter is put right for its place, and the check letter must agree. */
    function scanGst(all) {
        var L = { "0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "8": "B" }, N = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", A: "4", S: "5", G: "6", B: "8", T: "7" }, P = "NNLLLLLNNNNLxZx", out = [], re = /GST[A-Z\/ ]*[^A-Z0-9]{0,6}([A-Z0-9][A-Z0-9 ]{13,22})/g, m;
        while ((m = re.exec(all))) { var t = m[1].replace(/ /g, "").slice(0, 15), fix = "", i, c; if (t.length < 15) continue; for (i = 0; i < 15; i++) { c = t.charAt(i); fix += P.charAt(i) === "N" ? N[c] || c : P.charAt(i) === "L" ? L[c] || c : P.charAt(i) === "Z" ? "Z" : c; }
            [fix].concat([12, 14].reduce(function (a, k) { var c = fix.charAt(k), o = L[c] || N[c]; return o ? a.concat([fix.slice(0, k) + o + fix.slice(k + 1)]) : a; }, [])).some(function (g) { if (S.gstOk(g)) { if (out.indexOf(g) < 0) out.push(g); return true; } return false; }); }
        return out;
    }
    /** lines: [{ text, fs, items: [{ str, x, w }] }] of the bill, top to bottom. mine: our own GST number. */
    S.readBill = function (lines, mine) {
        var r = { party: "", gstin: "", buyer: "", number: "", date: null, taxable: null, cgst: null, sgst: null, igst: null, cess: null, total: null, hsn: [], rates: [], pos: "", rcm: false, irn: false }, T0 = lines.map(function (l) { return S.ascii(l.text).replace(/\t/g, "   ").replace(/\s+$/, ""); });
        // a value beside its label, or under it in the same column
        function near(label, test) {
            for (var i = 0; i < lines.length; i++) {
                var m = label.exec(T0[i]); if (!m) continue; var v = test(T0[i].slice(m.index + m[0].length), true); if (v) return v; var L = lines[i], it = null; (L.items || []).forEach(function (x) { if (label.test(x.str) || (!it && m[0].toLowerCase().indexOf(x.str.trim().toLowerCase()) === 0 && x.str.trim().length > 2)) it = it || x; });
                for (var j = i + 1; j <= Math.min(i + 2, lines.length - 1); j++) { var u = it ? (lines[j].items || []).filter(function (x) { return x.x < it.x + Math.max(it.w, 40) && x.x + x.w > it.x - 6; }).map(function (x) { return x.str; }).join(" ") : T0[j]; v = test(u, false); if (v) return v; }
            } return "";
        }
        var g = [], all = T0.join("\n").toUpperCase(), re = /\d{2}\s?[A-Z]{5}\s?\d{4}\s?[A-Z]\s?[A-Z\d]\s?Z\s?[A-Z\d]/g, m; while ((m = re.exec(all))) { var x = m[0].replace(/\s/g, ""); if (g.indexOf(x) < 0) g.push(x); }
        var good = g.filter(S.gstOk); if (!good.length) { good = scanGst(all); if (good.length) g = good; }
        mine = String(mine || "").toUpperCase(); var others = g.filter(function (x) { return x !== mine; }); r.gstin = others[0] || ""; if (mine && g.indexOf(mine) >= 0) r.buyer = mine; else r.buyer = others[1] || ""; r.own = !!mine && g[0] === mine && others.length > 0;
        function num(t) { t = t.replace(/^[\s:.#\-–]+/, "").replace(/^([A-Z]{1,6}) (?=\d)/i, "$1/").replace(/^(\S*\d) (?=\d{1,6}(?:\s{2}|$))/, "$1/"); var q = /^([A-Z0-9][A-Z0-9\/\-_.]{0,28})/i.exec(t); if (!q || !/\d/.test(q[1]) || dateOf(t.slice(0, 11)) != null && !/[a-z]/i.test(q[1].replace(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i, ""))) return ""; return q[1].replace(/[.\-\/]+$/, ""); }
        r.number = near(/\b(?:tax\s+)?(?:invoice|inv|bill)\s*\.?\s*(?:no|num|number|#)\b\s*\.?/i, num) || near(/\b(?:invoice|bill)\s*#/i, num) || near(/\b(?:document|voucher|receipt|memo)\s*(?:no|number)\b\.?/i, num) || near(/बिल\s*(?:नं|नंबर|क्र|संख्या)\.?/, num);
        function dt(t) { var v = dateOf(t); return v == null ? "" : { v: v }; }
        var q = near(/\b(?:tax\s+)?(?:invoice|inv|bill)\s*\.?\s*(?:date|dt)\b\.?|\bdate\s+of\s+(?:invoice|issue)\b/i, dt) || near(/\bdated?\b\s*:?|दिनांक|तारीख/i, dt) || T0.map(dt).filter(Boolean)[0]; r.date = q ? q.v : null;
        function amount(label, not) { var best = null; T0.forEach(function (t, i) { if (!label.test(t) || not && not.test(t)) return; var a = moneys(t.slice(label.exec(t).index)); if (!a.length && T0[i + 1] && !/[a-z]{3}/i.test(T0[i + 1])) a = moneys(T0[i + 1]); if (a.length) best = a[a.length - 1]; }); return best; }
        r.total = amount(/\b(?:grand\s*total|net\s*payable|amount\s*payable|total\s*payable|invoice\s*(?:total|value|amount)|total\s*invoice\s*(?:value|amount)|total\s*amount(?!\s*before)|balance\s*due|amount\s*due|net\s*amount)\b|कुल\s*(?:राशि|रकम)/i, /in\s*words|before\s*tax|taxable/i); if (r.total == null) r.total = amount(/^\s*total\b/i, /in\s*words|before|taxable|qty|quantity|tax\s*amount/i);
        r.taxable = amount(/\b(?:taxable\s*(?:value|amount)|sub\s*-?\s*total|total\s*before\s*tax|amount\s*before\s*tax)\b/i); r.cgst = amount(/\bcgst\b/i, /sgst|gstin/i); r.sgst = amount(/\b(?:sgst|utgst)\b/i, /cgst|gstin/i); r.igst = amount(/\bigst\b/i, /cgst|gstin/i); r.cess = amount(/\bcess\b/i, /in\s*words/i);
        var tax = (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0) + (r.cess || 0);
        if (r.total == null) { var big = [].concat.apply([], T0.map(function (t) { return /gstin|phone|mobile|a\/c|account|ifsc|pin\b/i.test(t) ? [] : moneys(t).filter(function (v) { return /[.,]\d/.test(t) && v < 1e9; }); })); if (big.length) r.total = Math.max.apply(null, big); }
        r.guess = r.taxable == null; if (r.taxable == null && r.total != null) r.taxable = Math.round((r.total - tax) * 100) / 100;
        T0.forEach(function (t) { var m, re = /(\d{1,2}(?:\.\d{1,2})?)\s*%/g; if (/gst|tax/i.test(t) || /%/.test(t)) while ((m = re.exec(t))) { var v = parseFloat(m[1]); if (/cgst|sgst|utgst/i.test(t) && !/igst|\bgst\b/i.test(t)) v *= 2; if (r.rates.indexOf(v) < 0 && !/discount|disc\b|interest|p\.?\s?a\b|per\s*annum/i.test(t)) r.rates.push(v); } });
        var hs = near(/\b(?:hsn|sac)(?:\s*\/\s*(?:sac|hsn))?(?:\s*code)?\b/i, function (t) { var m = /\b(\d{4}|\d{6}|\d{8})\b/.exec(t); return m ? m[1] : ""; }); if (hs) r.hsn = [hs]; else if (/\b(?:hsn|sac)\b/i.test(all)) r.hsn = ["?"];
        var ps = near(/\bplace\s*of\s*supply\b/i, function (t) { t = t.replace(/^[\s:.\-]+/, ""); var c = /\b(\d{2})\b/.exec(t); if (c && S.STATES[c[1]]) return c[1]; for (var k in S.STATES) if (t.toLowerCase().indexOf(S.STATES[k].toLowerCase()) >= 0) return k; return ""; }); r.pos = ps || "";
        r.rcm = /reverse\s*charge[^\n]{0,24}\b(yes|y)\b/i.test(T0.join("\n")); r.irn = /\bIRN\b/.test(all);
        var WORDS = /\b(tax\s*invoice|invoice|original|duplicate|triplicate|recipient|bill\s*of\s*supply|gstin|page\s*\d|e-?way|irn|ack|cash\s*memo|date)\b/i; function clean(t) { return t.replace(/\s{3,}.*/, "").replace(/^(m\/s\.?|messrs)\s*/i, "").replace(/[,;:]+$/, "").trim(); }
        if (r.own) r.party = near(/\b(?:bill(?:ed)?\s*to|buyer|sold\s*to|customer|recipient|consignee)\b[^:]*:?/i, function (t) { t = clean(t.replace(/^[\s:()]+/, "")); return t.length > 2 && /[a-z]{3}/i.test(t) && !WORDS.test(t) ? t : ""; });
        if (!r.party) { var top = lines.slice(0, 14).map(function (l, i) { return { t: clean(T0[i]), fs: l.fs || 0, i: i }; }).filter(function (l) { return l.t.length > 2 && /[a-z\u0900-\u0DFF]{3}/i.test(l.t) && !WORDS.test(l.t) && !/\b(bill(ed)?\s*to|ship\s*to|buyer|phone|mobile|email|address|state)\b|@|www\./i.test(l.t); }).sort(function (a, b) { return Math.round(b.fs) - Math.round(a.fs) || a.i - b.i; }); if (top[0]) r.party = top[0].t; }
        r.party = r.party.slice(0, 120); return r;
    };
    /** 2026-27 for any day of that money year. */
    S.fy = function (n) { var t = S.ymd(n), y = t.m >= 4 ? t.y : t.y - 1; return y + "-" + S.pad((y + 1) % 100); };
    function same(a, b) { return String(a || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, "") === String(b || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^0+/, ""); }
    // "114" and "ST/26-27/114": the same number, once without its front part
    function tail(a, b) { a = String(a).toUpperCase().replace(/[^A-Z0-9]/g, ""); b = String(b).toUpperCase().replace(/[^A-Z0-9]/g, ""); var s = a.length < b.length ? a : b, l = s === a ? b : a; return s.length > 2 && l.slice(-s.length) === s; }
    S.sameBill = function (a, b) {
        if (!a.number || !b.number) return a.total != null && a.total === b.total && a.date != null && a.date === b.date && (a.gstin && a.gstin === b.gstin || S.far(String(a.party).toLowerCase(), String(b.party).toLowerCase(), 2) <= 2) ? "maybe" : "";
        var who = a.gstin && b.gstin ? a.gstin === b.gstin : S.far(String(a.party).toLowerCase(), String(b.party).toLowerCase(), 2) <= 2;
        if (who && same(a.number, b.number) && (a.date == null || b.date == null || S.fy(a.date) === S.fy(b.date))) return "sure";
        if (who && a.total && a.total === b.total && a.date != null && b.date != null && Math.abs(a.date - b.date) <= 3 && tail(a.number, b.number)) return "maybe"; return "";
    };
    var NEW = S.day(2025, 9, 22);
    /** Every problem of a bill: [{ k, bad: true = wrong, false = look at it, t }]. o: { mine, today, before: bills to compare with }. */
    S.checkBill = function (r, o) {
        var w = [], today = o.today || S.today(), t = function (bad, k, text) { w.push({ bad: bad, k: k, t: text }); }, inter = null;
        if (r.bad) { t(true, "file", r.bad); return w; }
        var tax = (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0), cess = r.cess || 0;
        (o.before || []).some(function (b) { if (b === r) return true; var s = S.sameBill(r, b); if (s) { t(s === "sure", "number", s === "sure" ? "Entered twice: the same bill is already in the list" + (b.kept ? " (saved earlier)" : "") + "." : "Looks like a bill that is already in the list: " + (b.number || b.party) + "."); return true; } return false; });
        if (!r.gstin) { if (tax > 0) t(true, "gstin", "Tax is charged, but the seller's GST number is missing."); else t(false, "gstin", "No GST number of the seller."); }
        else if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(r.gstin)) t(true, "gstin", "The seller's GST number has the wrong shape.");
        else if (!S.gstOk(r.gstin)) t(true, "gstin", "The seller's GST number is wrong: its last letter doesn't fit the rest.");
        else if (!S.STATES[r.gstin.slice(0, 2)]) t(true, "gstin", "The seller's GST number starts with a state code that doesn't exist.");
        if (o.mine && r.gstin && r.gstin !== o.mine && !r.own) { if (!r.buyer) t(false, "buyer", "Your own GST number is not on the bill, so you may not get the tax back."); else if (r.buyer !== o.mine) t(true, "buyer", "The bill is made out to another GST number (" + r.buyer + ")."); }
        if (!r.number) t(true, "number", "No bill number found."); else { if (r.number.length > 16) t(true, "number", "The bill number has more than 16 letters."); if (/[^A-Za-z0-9\/-]/.test(r.number)) t(false, "number", "A bill number may have only letters, digits, - and /."); }
        if (r.date == null) t(true, "date", "No date found."); else {
            if (r.date > today) t(true, "date", "The date is in the future."); var fy = S.fy(r.date), last = S.day(+fy.slice(0, 4) + 1, 11, 30);
            if (tax > 0 && today > last) t(true, "date", "Too old: tax credit for this bill had to be taken by " + S.dmy(last) + "."); else if (tax > 0 && last - today < 45) t(false, "date", "Take the tax credit soon: the last day is " + S.dmy(last) + ".");
            else if (tax > 0 && today - r.date > 180) t(false, "date", "More than 180 days old. If it isn't paid yet, the tax credit must be given back until you pay.");
        }
        if (r.total == null) t(true, "total", "No total found."); else {
            var sum = (r.taxable || 0) + tax + cess; if (Math.abs(sum - r.total) > 1.01) t(true, "total", "The sums don't fit: " + S.rs(r.taxable || 0, 2) + " + tax " + S.rs(tax + cess, 2) + " is " + S.rs(sum, 2) + ", but the bill says " + S.rs(r.total, 2) + ".");
        }
        if (r.igst && (r.cgst || r.sgst)) t(true, "igst", "IGST and CGST/SGST are both charged. A sale has only one of them.");
        if ((r.cgst || r.sgst) && Math.abs((r.cgst || 0) - (r.sgst || 0)) > 0.51) t(true, "cgst", "CGST and SGST must be equal.");
        if (r.gstin && S.gstOk(r.gstin)) {
            var pos = r.pos || (S.gstOk(r.buyer) ? r.buyer.slice(0, 2) : ""); inter = pos ? pos !== r.gstin.slice(0, 2) : null;
            if (inter === true && (r.cgst || r.sgst) && !r.igst) t(!!r.pos, "cgst", "Seller is in " + S.STATES[r.gstin.slice(0, 2)] + " and the sale is for " + S.STATES[pos] + ", so it should be IGST.");
            if (inter === false && r.igst) t(false, "igst", "Seller and buyer are in the same state, so CGST and SGST are usual, not IGST.");
        }
        if (tax > 0 && r.taxable > 0) {
            var rate = tax * 100 / r.taxable, list = [0.25, 1.5, 3, 5, 18, 40].concat(r.date != null && r.date < NEW ? [12, 28] : []), fit = list.some(function (x) { return Math.abs(rate - x) <= Math.max(0.06, 102 / r.taxable); }), said = r.rates.filter(function (x) { return x > 0 && x <= 40; });
            r.rate = Math.round(rate * 100) / 100;
            if (!fit && said.length < 2) { if (Math.abs(rate - 12) < 0.1 || Math.abs(rate - 28) < 0.1) t(false, "rate", "The tax is " + Math.round(rate) + "%. That rate ended for most goods on 22 Sep 2025, so ask the seller."); else t(true, "rate", "The tax works out to " + r.rate + "% of the amount, which is not a GST rate."); }
            else if (!fit && (rate < Math.min.apply(null, said) - 0.1 || rate > Math.max.apply(null, said) + 0.1)) t(true, "rate", "The tax works out to " + r.rate + "%, but the bill says " + said.join("%, ") + "%.");
            if (!r.hsn.length) t(false, "hsn", "No HSN or SAC code on the bill.");
        }
        if (r.rcm) t(false, "rcm", "Reverse charge: you pay the tax to the government yourself.");
        return w;
    };
})();

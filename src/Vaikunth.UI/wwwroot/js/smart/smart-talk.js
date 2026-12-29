/* Vaikunth Desk · Speak and it's done, the thinking part: what a spoken (or typed) sentence asks for. Works by word lists in
   English and 15 Indian languages, no AI; the person always sees what will be made before it is made. ES5. */
(function () {
    "use strict";
    var S = window.VKSmart;
    // [letter, sheet or list, task or reminder, open, tomorrow, today]
    var W = S.TALK = {
        en: ["letter|application|write to", "list|sheet|table|expenses?|accounts?|budget", "task|to ?do|remind(?:er)?(?: me)?(?: to)?|plan", "open|show me|find", "tomorrow", "today"],
        hi: ["पत्र|चिट्ठी|लेटर|आवेदन|chitthi|patra|letter", "सूची|लिस्ट|शीट|हिसाब|खर्चा?|खर्च|hisab|kharcha|list", "काम|कार्य|याद दिला(?:ओ|ना|दो)?|टास्क|yaad dila(?:o|na)?|kaam", "खोलो|खोलें|दिखाओ|kholo|dikhao", "कल|kal", "आज|aaj"],
        bn: ["চিঠি|পত্র|আবেদন", "তালিকা|লিস্ট|হিসাব|খরচ", "কাজ|মনে করিয়ে দাও|টাস্ক", "খোলো|খুলুন|দেখাও", "আগামীকাল|কাল", "আজ"], mr: ["पत्र|अर्ज|चिठ्ठी", "यादी|हिशोब|खर्च|शीट", "काम|आठवण करून द्या|आठवण कर", "उघडा|उघड|दाखवा", "उद्या", "आज"],
        te: ["లేఖ|ఉత్తరం|దరఖాస్తు", "జాబితా|లిస్ట్|ఖర్చులు?|లెక్కలు?", "పని|గుర్తు చేయి|గుర్తు చేయండి", "తెరువు|తెరవండి|చూపించు", "రేపు", "ఈ రోజు|నేడు"], ta: ["கடிதம்|விண்ணப்பம்", "பட்டியல்|லிஸ்ட்|செலவு|கணக்கு", "வேலை|பணி|நினைவூட்டு", "திற|திறக்கவும்|காட்டு", "நாளைக்கு|நாளை", "இன்று|இன்னைக்கு"],
        gu: ["પત્ર|ચિઠ્ઠી|અરજી", "યાદી|લિસ્ટ|હિસાબ|ખર્ચ", "કામ|યાદ અપાવો|યાદ અપાવજો", "ખોલો|બતાવો", "આવતીકાલે|કાલે", "આજે"], kn: ["ಪತ್ರ|ಅರ್ಜಿ", "ಪಟ್ಟಿ|ಲೆಕ್ಕ|ಖರ್ಚು", "ಕೆಲಸ|ನೆನಪಿಸು|ನೆನಪಿಸಿ", "ತೆರೆಯಿರಿ|ತೆರೆ|ತೋರಿಸು", "ನಾಳೆ", "ಇಂದು|ಇವತ್ತು"],
        ml: ["കത്ത്|അപേക്ഷ", "പട്ടിക|ലിസ്റ്റ്|കണക്ക്|ചെലവ്", "ജോലി|ഓർമ്മിപ്പിക്കുക|ഓർമ്മിപ്പിക്കൂ", "തുറക്കുക|തുറക്കൂ|കാണിക്കൂ", "നാളെ", "ഇന്ന്"], pa: ["ਚਿੱਠੀ|ਪੱਤਰ|ਅਰਜ਼ੀ", "ਸੂਚੀ|ਲਿਸਟ|ਹਿਸਾਬ|ਖਰਚਾ?", "ਕੰਮ|ਯਾਦ ਕਰਵਾਓ|ਯਾਦ ਕਰਾਓ", "ਖੋਲ੍ਹੋ|ਦਿਖਾਓ", "ਕੱਲ੍ਹ|ਕੱਲ", "ਅੱਜ"],
        or: ["ଚିଠି|ଦରଖାସ୍ତ", "ତାଲିକା|ହିସାବ|ଖର୍ଚ୍ଚ", "କାମ|ମନେ ପକାଅ|ମନେ ପକାଇ ଦିଅ", "ଖୋଲ|ଖୋଲନ୍ତୁ|ଦେଖାଅ", "ଆସନ୍ତାକାଲି|କାଲି", "ଆଜି"], as: ["চিঠি|আবেদন", "তালিকা|হিচাপ|খৰচ", "কাম|মনত পেলাই দিয়ক", "খোলক|খোলা|দেখুৱাওক", "কাইলৈ", "আজি"],
        bho: ["चिट्ठी|पत्र|अरजी", "लिस्ट|सूची|हिसाब|खरचा?", "काम|याद दिआव(?:s|ऽ)?", "खोलs|खोलीं|खोल|देखाव", "काल्ह|काल|बिहान", "आज"], mai: ["पत्र|चिट्ठी|आवेदन", "सूची|हिसाब|खर्च", "काज|मोन पाड़ू|याद दियाउ", "खोलू|देखाउ", "काल्हि", "आइ"],
        kok: ["पत्र|चिटी|अर्ज", "वळेरी|हिशेब|खर्च", "काम|याद कर", "उगड|दाखय", "फाल्यां", "आज|आयज"], ne: ["पत्र|चिठी|निवेदन", "सूची|हिसाब|खर्च", "काम|सम्झाउ(?:नुहोस्)?", "खोल्नुहोस्|खोल|देखाउ", "भोलि", "आज"]
    };
    var WD = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, "रविवार": 0, "इतवार": 0, "सोमवार": 1, "मंगलवार": 2, "मंगळवार": 2, "बुधवार": 3, "गुरुवार": 4, "शुक्रवार": 5, "शनिवार": 6 };
    // number words, English and Hindi (also Hindi in English letters)
    var NW = {}; (function () {
        "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ").forEach(function (w, i) { NW[w] = i; }); "twenty thirty forty fifty sixty seventy eighty ninety".split(" ").forEach(function (w, i) { NW[w] = (i + 2) * 10; });
        var h = "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split(" "); h.forEach(function (w, i) { NW[w] = i; }); NW["पांच"] = 5; NW["छः"] = 6; NW["छे"] = 6;
        var r = { ek: 1, teen: 3, chaar: 4, paanch: 5, panch: 5, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, pandrah: 15, bees: 20, pachees: 25, tees: 30, chaalees: 40, pachaas: 50, pachas: 50, sattar: 70, assi: 80, nabbe: 90 }; for (var k in r) NW[k] = r[k];
    })();
    var MULT = { hundred: 100, sau: 100, "सौ": 100, thousand: 1000, hazaar: 1000, hazar: 1000, hajar: 1000, "हज़ार": 1000, "हजार": 1000, lakh: 1e5, lakhs: 1e5, lac: 1e5, "लाख": 1e5, crore: 1e7, crores: 1e7, karod: 1e7, "करोड़": 1e7, "करोड": 1e7 };
    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    /** "five thousand two hundred" → "5200", "पाँच हज़ार" → "5000", "5 hazaar" → "5000". A single small word such as "one" stays a word. */
    S.digits = function (t) {
        var parts = S.ascii(t).replace(/\bdo(?=\s+(sau|haz?a+r|hajar|lakh|crore|karod)\b)/gi, "2").replace(/\bdhai\s+sau\b|ढाई सौ/gi, "250").replace(/\bdedh\s+sau\b|डेढ़ सौ/gi, "150").split(/(\s+|,|;)/), out = [], run = null, sum = 0, cur = 0, n = 0, text = "";
        function end() { if (!run) return; var v = sum + cur; out.push(n > 1 || v > 10 ? String(v) + (/\s$/.test(text) ? " " : "") : text); run = null; sum = cur = n = 0; text = ""; }
        parts.forEach(function (p) {
            var w = p.toLowerCase().replace(/[.!?]$/, "");
            if (/^\s+$/.test(p)) { if (run) text += p; else out.push(p); return; } if (run && w === "and") { text += p; return; }
            if (has(NW, w)) { if (run && cur % 100 && NW[w] >= 10 && NW[w] < 100 || run && cur % 10 && cur % 100 !== 0 && NW[w] < 10) { end(); } run = true; cur += NW[w]; n++; text += p; return; }
            if (has(MULT, w) && (run || /\d\s*$/.test(out.join("")))) { if (!run) { var m = /(\d[\d,]*(?:\.\d+)?)\s*$/.exec(out.join("")); if (!m) { out.push(p); return; } var all = out.join("").slice(0, m.index); out = [all]; run = true; cur = parseFloat(m[1].replace(/,/g, "")); text = m[0]; n = 1; } if (MULT[w] === 100) cur = (cur || 1) * 100; else { sum += (cur || 1) * MULT[w]; cur = 0; } n++; text += p; return; }
            end(); out.push(p);
        }); end(); return out.join("").replace(/\s{2,}/g, " ");
    };
    function word(re) { return new RegExp("(?:^|[\\s,.;:])(?:" + re + ")(?=$|[\\s,.;:!?।])", "i"); }
    function strip(t, re) { return t.replace(new RegExp("(^|[\\s,.;:])(?:" + re + ")(?=$|[\\s,.;:!?।])", "gi"), "$1 ").replace(/\s{2,}/g, " ").trim(); }
    /** The day a piece of speech speaks of, or null; and the piece without those words. */
    S.when = function (t, lang, today) {
        var L = W[lang] || W.en, d = null, x = t, v = S.values(t).filter(function (q) { return q.kind === "date"; })[0];
        if (v) return { d: v.val, t: (t.slice(0, v.s).replace(/\s*(on|by|before|को|तक|ko|tak)\s*$/i, "") + t.slice(v.e)).trim() };
        if (word("day after tomorrow|परसों|परसो|parson").test(x)) { d = today + 2; x = strip(x, "day after tomorrow|परसों|परसो|parson"); }
        else if (word(L[4]).test(x) || word(W.en[4]).test(x)) { d = today + 1; x = strip(strip(x, L[4]), W.en[4]); }
        else if (word(L[5]).test(x) || word(W.en[5]).test(x)) { d = today; x = strip(strip(x, L[5]), W.en[5]); }
        else { for (var k in WD) if (word(k).test(x)) { d = today + ((WD[k] - S.ymd(today).wd + 7) % 7 || 7); x = strip(x, "(?:on |by |next |this |coming )?" + k + "(?: को| तक| ko| tak)?"); break; } }
        if (d == null) { var m = /\b(?:in|after|within)\s+(\d{1,3})\s+(days?|weeks?|months?)\b|(\d{1,3})\s*(दिन|हफ्ते|महीने|din|hafte|mahine)\s*(?:में|बाद|के बाद|mein|baad)?/i.exec(S.ascii(x)); if (m) { var n = +(m[1] || m[3]), u = (m[2] || m[4]).toLowerCase(); d = /^(w|हफ्|haf)/.test(u) ? today + 7 * n : /^(m|मही|mah)/.test(u) ? S.addMonths(today, n) : today + n; x = (x.slice(0, m.index) + " " + x.slice(m.index + m[0].length)).replace(/\s{2,}/g, " ").trim(); } }
        return { d: d, t: x.replace(/^\s*(on|by)\s+|\s+(on|by)\s*$/gi, " ").trim() };
    };
    function tidy(t) { t = t.replace(/^[\s,.;:।-]+|[\s,;:।-]+$/g, ""); return t.charAt(0).toUpperCase() + t.slice(1); }
    /** → { act: letter | sheet | tasks | open | sum | note, … } */
    S.understand = function (said, lang, today) {
        var L = W[lang] || W.en, t = S.digits(String(said || "").replace(/\s+/g, " ").trim()), m, a = S.ascii(t); today = today == null ? S.today() : today; if (!t) return { act: "none" };
        // a small sum
        m = /(\d[\d,]*(?:\.\d+)?)\s*(?:%|percent|per cent|प्रतिशत|फीसदी|टक्के)\s*(?:gst\s*)?(?:of|on|का|पर|ka|par|च्या|वर)?\s*(?:₹|rs\.?)?\s*(\d[\d,]*(?:\.\d+)?)\s*(lakh|crore|लाख|करोड़)?/i.exec(a); if (m && t.length < 70) { var p = parseFloat(m[1].replace(/,/g, "")), b = parseFloat(m[2].replace(/,/g, "")) * (/lakh|लाख/i.test(m[3] || "") ? 1e5 : m[3] ? 1e7 : 1); return { act: "sum", text: p + "% of " + S.rs(b), val: Math.round(p * b) / 100, plus: /gst|जीएसटी/i.test(a) ? Math.round((b + p * b / 100) * 100) / 100 : null }; }
        m = /^(?:what is |how much is )?((?:\d[\d,.]*\s*(?:\+|-|x|×|\*|\/|plus|minus|times|into|divided by|जोड़|घटा|गुणा)\s*)+\d[\d,.]*)\s*\??$/i.exec(a); if (m) { var toks = m[1].replace(/,/g, "").replace(/plus|जोड़/gi, "+").replace(/minus|घटा/gi, "-").replace(/times|into|x|×|गुणा/gi, "*").replace(/divided by/gi, "/").match(/\d+(?:\.\d+)?|[+\-*\/]/g), st = [parseFloat(toks[0])], i; for (i = 1; i < toks.length; i += 2) { var z = parseFloat(toks[i + 1]); if (toks[i] === "*") st.push(st.pop() * z); else if (toks[i] === "/") st.push(st.pop() / z); else st.push(toks[i] === "-" ? -z : z); } return { act: "sum", text: m[1], val: Math.round(st.reduce(function (x, y) { return x + y; }, 0) * 1e6) / 1e6 }; }
        function hit(k) { var x = word(L[k]).exec(t) || lang !== "en" && word(W.en[k]).exec(t); return x || null; }
        var o = hit(3), le = hit(0), sh = hit(1), ta = hit(2), amounts = S.values(t).filter(function (v) { return v.kind === "money" || v.kind === "num"; });
        if (o && (o.index < 3 || o.index + o[0].length >= t.length - 3) && t.split(" ").length < 9) return { act: "open", name: tidy(strip(strip(t, L[3]), W.en[3] + "|the|my|file|फ़ाइल|फाइल|को")) };
        // whichever kind of word comes first says what is wanted
        var first = [["letter", le], ["sheet", sh], ["tasks", ta]].filter(function (x) { return x[1]; }).sort(function (x, y) { return x[1].index - y[1].index; })[0], act = first ? first[0] : amounts.length > 1 ? "sheet" : null, when;
        if (!act) { when = S.when(t, lang, today); act = when.d != null && t.length < 160 ? "tasks" : "note"; }
        if (act === "letter") {
            var to = "", about = "", body = t; m = /(?:letter|application|write)\s+to\s+(.+?)(?=\s+(?:about|regarding|for|that|saying|to say|asking)\b|[,.:]|$)/i.exec(t) || /^(.+?)\s+(?:को|के लिए|ko)\s+(?:एक\s+|ek\s+)?(?:पत्र|चिट्ठी|लेटर|chitthi|patra|letter)/i.exec(t); if (m) to = m[1].replace(/^(please|a|the)\s+/i, ""); 
            var ab = /\b(?:about|regarding|for)\s+(.+?)(?=[,.:]|\s+(?:that|saying|please)\b|$)/i.exec(t) || /(\S+(?:\s\S+){0,4})\s+के बारे में/.exec(t); if (ab) about = ab[1];
            var cut = Math.max(m ? m.index + m[0].length : 0, ab ? ab.index + ab[0].length : 0); if (!cut) { cut = le.index + le[0].length; } body = t.slice(cut).replace(/^\s*(?:(?:that|saying|to say|लिखो|likho|कि|ki)\s+)+/i, ""); return { act: "letter", to: tidy(to), about: tidy(about), body: tidy(body) };
        }
        if (act === "sheet") {
            var s = strip(t, L[1] + "|" + W.en[1]).replace(/^(please\s+)?(make|create|write|new|add|बनाओ|बनाएँ|लिखो|banao|likho)\b\s*/i, "").replace(/^\s*(?:(?:a|an|the|of|for|my|today'?s?|एक|की|का|के)\s+)+/i, ""), rows = [], last = 0, vs = S.values(s).filter(function (v) { return v.kind === "money" || v.kind === "num"; });
            vs.forEach(function (v, i) { var before = s.slice(last, v.s).replace(/^[\s,;.।]*(and|then|aur|और|आणि|और फिर)?\s+|[\s:=-]+$/gi, " ").replace(/\b(is|for|of|rupees|rs)\s*$/i, "").trim().replace(/^[,;.\s]+/, ""), after = ""; if (!before) { var nx = vs[i + 1] ? vs[i + 1].s : s.length, m = /^\s*(?:rupees\s+|रुपये\s+)?(?:for|on|का|की|के)?\s*([^,;.]+)/i.exec(s.slice(v.e, nx)); after = m ? m[1].trim() : ""; last = v.e + (m ? m[0].length : 0); } else last = v.e; var tail = /^\s*(rupees|rs\.?|रुपये|रुपए|रुपया|টাকা|ரூபாய்|రూపాయలు|ರೂಪಾಯಿ|രൂപ|રૂપિયા|ਰੁਪਏ|ଟଙ୍କା|टका)/i.exec(s.slice(last)); if (tail) last += tail[0].length; rows.push([tidy(before || after || "Item " + (i + 1)), v.val]); });
            if (!rows.length) s.split(/[,;।\n]|\band\b|\baur\b|और/i).forEach(function (x) { if (x.trim()) rows.push([tidy(x), null]); }); return { act: "sheet", rows: rows, title: /expens|kharch|खर्च|খরচ|ખર્ચ|ਖਰਚ|ଖର୍ଚ୍ଚ|খৰচ|ಖರ್ಚು|ఖర్చు|செலவு|ചെലവ്/i.test(t) ? "Expenses" : "List" };
        }
        if (act === "tasks") {
            var rest = strip(t, L[2] + "|" + W.en[2]).replace(/^(please\s+)?(add|make|create|new|बनाओ|जोड़ो)\b\s*(a|an)?\s*/i, "").replace(/^\s*(to|that|for|कि|ki)\s+/i, ""), list = rest.split(/[;।\n]|,|\.\s|\b(?:and then|then|after that)\b|\s(?:and|aur|और|आणि)\s(?=(?:\S+\s+){1,}\S)/i).filter(function (x) { return x && /\S/.test(x); }).slice(0, 60);
            return { act: "tasks", tasks: list.map(function (x) { var w = S.when(x.trim(), lang, today); return { title: tidy(w.t), due: w.d }; }).filter(function (x) { return x.title.length > 1; }) };
        }
        return { act: "note", body: tidy(t) };
    };
})();

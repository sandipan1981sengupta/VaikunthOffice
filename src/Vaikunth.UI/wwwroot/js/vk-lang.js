/* Screens in 15 Indian languages, for the five editors and the workspace.
   The words live in js/lang/{code}.js, one small file per language, fetched only when that language is chosen.
   The choice is kept in this browser ("vk-lang"). Words are swapped on screen only: names, text, dates and numbers a
   person types stay as typed. "#" in the word list stands for a number, so "3 tasks" uses the "# tasks" entry.
   VK.setLang("ta") changes the language, VK.lang() tells which one is on, VK.t("Save") gives one word.
   Put translate="no" on anything that must never be changed. */
(function () {
    "use strict";
    var VK = window.VK = window.VK || {};
    if (VK.setLang) return;
    var LANGS = VK.langs = [
        ["en", "English", "English"], ["hi", "हिन्दी", "Hindi"], ["bn", "বাংলা", "Bengali"], ["mr", "मराठी", "Marathi"],
        ["te", "తెలుగు", "Telugu"], ["ta", "தமிழ்", "Tamil"], ["gu", "ગુજરાતી", "Gujarati"], ["kn", "ಕನ್ನಡ", "Kannada"],
        ["ml", "മലയാളം", "Malayalam"], ["pa", "ਪੰਜਾਬੀ", "Punjabi"], ["or", "ଓଡ଼ିଆ", "Odia"], ["as", "অসমীয়া", "Assamese"],
        ["bho", "भोजपुरी", "Bhojpuri"], ["mai", "मैथिली", "Maithili"], ["kok", "कोंकणी", "Konkani"], ["ne", "नेपाली", "Nepali"]
    ];
    var KEY = "vk-lang", OLDKEY = "vk-planner-lang", BASE = "/_content/Vaikunth.UI/js/lang/";
    var ATTRS = ["title", "placeholder", "aria-label", "data-tooltip"], NUM = /\d+(?:[.,]\d+)*/g;
    // what people write themselves is never touched
    var SKIP = "script,style,textarea,code,pre,svg,canvas,[translate='no'],[contenteditable='true'],[contenteditable='']," +
        ".vk-avatar,.vk-who-text>b,.vk-ws-user-text>b,.vk-file-name,.vk-hub-file-name," +
        "#canvas,#sheetWrap,#sheetTabs,#stageArea,#outline,#sorter,#notesPage,#showStage,#printArea,#presenter .sl-pv-main,#pages,#tocList,#bmList," +
        ".pl-gname,.pl-u-name,.pl-bl-title,.pl-ip-title,.pl-no-hi,.sl-thumb,.cv-view,.cv-tab,.cv-kp,.cv-recent a,.cv-cmt,.cv-nav-map,.pg-nav-list,.pg-cmt-list";
    var cur = "en", words = null, tpl = null, obs = null, busy = false, langBox = {};
    var dates = null;

    function squash(s) { return s.replace(/\s+/g, " ").trim(); }
    function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

    function setWords(list) {
        words = {}; tpl = {};
        for (var i = 0; i < list.length; i++) {
            var d = list[i], k, low;
            for (k in d) if (own(d, k)) {
                low = k.toLowerCase();
                if (!own(words, k)) words[k] = d[k];
                if (!own(words, low)) words[low] = d[k];
                if (/[\d#]/.test(k)) { low = low.replace(NUM, "#"); if (!own(tpl, low)) tpl[low] = d[k].replace(NUM, "#"); }
            }
        }
        dates = dateWords(cur);
    }
    // not every browser knows the days and months of these two (Sunday first, January first)
    var DAYS = {
        or: ["ରବିବାର ସୋମବାର ମଙ୍ଗଳବାର ବୁଧବାର ଗୁରୁବାର ଶୁକ୍ରବାର ଶନିବାର", "ଜାନୁଆରୀ ଫେବୃଆରୀ ମାର୍ଚ୍ଚ ଅପ୍ରେଲ ମଇ ଜୁନ ଜୁଲାଇ ଅଗଷ୍ଟ ସେପ୍ଟେମ୍ବର ଅକ୍ଟୋବର ନଭେମ୍ବର ଡିସେମ୍ବର"],
        as: ["দেওবাৰ সোমবাৰ মঙলবাৰ বুধবাৰ বৃহস্পতিবাৰ শুক্ৰবাৰ শনিবাৰ", "জানুৱাৰী ফেব্ৰুৱাৰী মাৰ্চ এপ্ৰিল মে' জুন জুলাই আগষ্ট ছেপ্টেম্বৰ অক্টোবৰ নৱেম্বৰ ডিচেম্বৰ"]
    };
    /** Names of days and months, from the browser itself. Bhojpuri and Maithili fall back to Hindi names. */
    function dateWords(code) {
        var map = {}, i, l, s, en, d;
        if (own(DAYS, code)) {
            var dn = "Sunday Monday Tuesday Wednesday Thursday Friday Saturday".split(" "), mn = "January February March April May June July August September October November December".split(" ");
            DAYS[code][0].split(" ").forEach(function (w, n) { map[dn[n]] = w; map[dn[n].slice(0, 3)] = w.replace(/(ବାର|বাৰ)$/, ""); });
            DAYS[code][1].split(" ").forEach(function (w, n) { map[mn[n]] = map[mn[n].slice(0, 3)] = w; });
            map.Sept = map.Sep;
            return map;
        }
        try {
            var loc = code;
            if (new Intl.DateTimeFormat(code).resolvedOptions().locale.split("-")[0] !== code) loc = code === "kok" ? "mr" : "hi";
            loc += "-u-nu-latn";
            var kinds = [["weekday", "long"], ["weekday", "short"], ["month", "long"], ["month", "short"]];
            for (var q = 0; q < kinds.length; q++) {
                var o = { timeZone: "UTC" }; o[kinds[q][0]] = kinds[q][1];
                l = new Intl.DateTimeFormat(loc, o); s = new Intl.DateTimeFormat("en-GB", o); en = new Intl.DateTimeFormat("en-US", o);
                for (i = 0; i < 12; i++) {
                    d = new Date(Date.UTC(2024, kinds[q][0] === "month" ? i : 0, kinds[q][0] === "month" ? 15 : 1 + i % 7));
                    map[s.format(d)] = map[en.format(d)] = l.format(d);
                }
            }
        } catch (e) { return {}; }
        return map;
    }
    /** "Mon, 28 Dec 2026": swapped only when every word in it is a day or a month. */
    function asDate(k) {
        var ok = false, bad = false;
        var out = k.replace(/[A-Za-z]+/g, function (w) {
            if (own(dates, w)) { ok = true; return dates[w]; }
            if (!/^(am|pm|AM|PM)$/.test(w)) bad = true;
            return w;
        });
        return ok && !bad ? out : null;
    }

    function look(s, deep) {
        var k = squash(s), low, m, r, i;
        if (!words || !k || k === "No." || k.length > 600 || !/[A-Za-z]/.test(k)) return null;
        if (own(words, k)) return words[k];
        low = k.toLowerCase();
        if (own(words, low)) return words[low];
        var nums = k.match(NUM);
        if (nums) {
            var t = low.replace(NUM, "#");
            if (own(tpl, t)) { i = 0; return tpl[t].replace(/#/g, function () { return nums[i++] || ""; }); }
        }
        if (k.length < 32 && (r = asDate(k)) !== null) return r;
        if (deep > 3) return null;
        deep = (deep || 0) + 1;
        // several sentences: the ones we know are swapped, the rest stay
        var sents = k.replace(/([.;!?])\s+(?=[A-Z])/g, "$1\u0001").split("\u0001");
        if (sents.length > 1) return each(sents, " ", deep);
        if (k.indexOf(" · ") > 0) return each(k.split(" · "), " · ", deep);
        if (k.indexOf(" › ") > 0) return each(k.split(" › "), " › ", deep);
        // "Save (Ctrl+S)" and "Save Ctrl+S"
        m = /^(.{2,60}?)(\s*\((?:Ctrl|Alt|Shift|F\d|Del|Esc|Enter|Home|End)[^)]*\))$/.exec(k) || /^(.{2,60}?)(\s+(?:Ctrl|Alt|Shift)\+\S+)$/.exec(k);
        if (m && (r = look(m[1], deep)) !== null) return r + m[2];
        // "Label: value" and "Label."
        m = /^([^:]{2,40}):\s+(.*)$/.exec(k);
        if (m && (r = look(m[1], deep)) !== null) return r + ": " + (look(m[2], deep) || m[2]);
        m = /^(.*?)\s*([.:!?…▾*]+)$/.exec(k);
        if (m && (r = look(m[1], deep)) !== null) return r + (m[2] === "▾" ? " ▾" : m[2]);
        return null;
    }
    function each(parts, glue, deep) {
        var hit = false;
        for (var p = 0; p < parts.length; p++) { var r = look(parts[p], deep); if (r !== null) { parts[p] = r; hit = true; } }
        return hit ? parts.join(glue) : null;
    }
    VK.t = function (s) { return cur === "en" ? s : look(String(s)) || s; };
    VK.lang = function () { return cur; };

    function skipped(el) { return !!(el && el.closest && el.closest(SKIP)); }
    function doText(n) {
        var v = n.nodeValue;
        if (n.__vkNow !== undefined && v === n.__vkNow) return;
        var r = look(v);
        if (r === null || r === squash(v)) return;
        // an option without a value uses its text as the value, so keep the English one there
        var p = n.parentNode;
        if (p && p.nodeName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", squash(v));
        n.__vkEn = v;
        n.__vkNow = n.nodeValue = /^\s*/.exec(v)[0] + r + /\s*$/.exec(v)[0];
    }
    function doEl(el) {
        for (var i = 0; i < ATTRS.length; i++) {
            var a = ATTRS[i], v = el.getAttribute(a);
            if (!v || v === el.getAttribute("data-vknow-" + a)) continue;
            var r = look(v);
            if (r === null || r === v) continue;
            el.setAttribute("data-vken-" + a, v); el.setAttribute("data-vknow-" + a, r); el.setAttribute(a, r);
        }
    }
    var FILTER = { acceptNode: function (n) {
        if (n.nodeType === 3) return NodeFilter.FILTER_ACCEPT;
        if (n.matches(SKIP)) { if (n.nodeName === "TEXTAREA") doEl(n); return NodeFilter.FILTER_REJECT; }
        return NodeFilter.FILTER_ACCEPT;
    } };
    function walk(root) {
        if (!root) return;
        if (root.nodeType === 3) { if (root.parentNode && !skipped(root.parentNode)) doText(root); return; }
        if (root.nodeType !== 1) return;
        if (root.nodeName === "TEXTAREA") { doEl(root); return; }
        if (skipped(root)) return;
        doEl(root);
        var w = document.createTreeWalker(root, 5, FILTER, false), n;
        while ((n = w.nextNode())) { if (n.nodeType === 1) doEl(n); else doText(n); }
    }
    function restore() {
        var w = document.createTreeWalker(document.body, 5, null, false), n;
        while ((n = w.nextNode())) {
            if (n.nodeType === 3) { if (n.__vkEn !== undefined && n.nodeValue === n.__vkNow) n.nodeValue = n.__vkEn; n.__vkEn = n.__vkNow = undefined; }
            else for (var i = 0; i < ATTRS.length; i++) {
                var a = ATTRS[i], en = n.getAttribute("data-vken-" + a);
                if (en === null) continue;
                if (n.getAttribute(a) === n.getAttribute("data-vknow-" + a)) n.setAttribute(a, en);
                n.removeAttribute("data-vken-" + a); n.removeAttribute("data-vknow-" + a);
            }
        }
    }
    /** The English words of a button that is now in another language (used by the "Tell me" search). */
    VK.enWords = function (el) {
        var out = [], w = document.createTreeWalker(el, 4, null, false), n;
        while ((n = w.nextNode())) if (n.__vkEn) out.push(squash(n.__vkEn));
        for (var i = 0; i < ATTRS.length; i++) { var en = el.getAttribute("data-vken-" + ATTRS[i]); if (en) out.push(en); }
        return out.join(" ");
    };
    function observe() {
        obs = new MutationObserver(function (list) {
            if (busy) return;
            busy = true;
            try {
                for (var i = 0; i < list.length; i++) {
                    var m = list[i];
                    if (m.type === "childList") { if (!skipped(m.target)) for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]); }
                    else if (m.type === "characterData") walk(m.target);
                    else if (!skipped(m.target)) doEl(m.target);
                }
            } finally { busy = false; }
        });
        obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }

    function mark() {
        var h = document.documentElement;
        h.lang = cur;
        h.classList.toggle("vk-local", cur !== "en");
        document.querySelectorAll("[data-vk-lang]").forEach(function (b) {
            var on = b.getAttribute("data-vk-lang") === cur;
            b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
        });
        document.querySelectorAll(".vk-lang-now").forEach(function (b) { b.textContent = name(cur); });
        document.dispatchEvent(new CustomEvent("vk-lang", { detail: cur }));
        // words have other widths now, so bars and ribbons measure themselves again
        setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 60);
    }
    function known(code) { return LANGS.some(function (l) { return l[0] === code; }); }
    function name(code) { return LANGS.filter(function (l) { return l[0] === code; })[0][1]; }
    // a language file calls this with its words
    window.VKLang = function (code, map) { (langBox[code] = langBox[code] || []).push(map); };
    function fetchWords(code, done) {
        if (langBox[code]) return done(true);
        var s = document.createElement("script");
        s.src = BASE + code + ".js?v=1";
        s.onload = function () { done(!!langBox[code]); };
        s.onerror = function () { done(false); };
        document.head.appendChild(s);
    }
    function apply(code) {
        if (obs) { obs.disconnect(); obs = null; }
        if (cur !== "en") restore();
        cur = code;
        if (code !== "en") {
            setWords(langBox[code]);
            busy = true;
            try { walk(document.body); } finally { busy = false; }
            observe();
        }
        mark();
    }
    VK.setLang = function (code, done) {
        if (!known(code)) code = "en";
        try { localStorage.setItem(KEY, code); localStorage.removeItem(OLDKEY); } catch (e) { }
        if (code === "en") { apply(code); if (done) done(true); return; }
        fetchWords(code, function (ok) {
            if (ok) apply(code); else if (VK.toast) VK.toast("Couldn't load that language. Check the connection and try again.", "error");
            if (done) done(ok);
        });
    };

    // toasts are looked up too
    if (VK.toast) VK.toast = (function (orig) {
        return function (text, kind, options) {
            if (cur !== "en" && typeof text === "string") {
                if (!kind) kind = /^(couldn't|can't|not |no |that didn't|error)/i.test(text) ? "error" : "info";
                options = options || {};
                if (!options.title) options.title = VK.t({ success: "Done", info: "Vaikunth Desk", warning: "Please check", error: "Not done" }[kind] || "Vaikunth Desk");
                text = VK.t(text);
            }
            return orig.call(this, text, kind, options);
        };
    })(VK.toast);

    function openPicker() { var d = document.getElementById("langDialog"); if (d && !d.open) d.showModal(); }
    if (VK.on) VK.on("lang", openPicker);
    document.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest("[data-vk-lang]");
        if (!b) return;
        var code = b.getAttribute("data-vk-lang"), d = b.closest("dialog");
        VK.setLang(code, function (ok) { if (ok && d && d.open) d.close(); });
    });
    function start() {
        var saved = null;
        try { saved = localStorage.getItem(KEY) || (localStorage.getItem(OLDKEY) === "hi" ? "hi" : null); } catch (e) { }
        if (saved && saved !== "en" && known(saved)) VK.setLang(saved); else mark();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

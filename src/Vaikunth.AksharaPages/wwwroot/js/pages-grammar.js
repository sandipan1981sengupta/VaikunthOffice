/* Akshara Pages · v53 grammar and style checker. Works offline in the browser with our own English rules: repeated
   words, a/an, spacing, capitals, "could of", "more then", lone "i", doubled punctuation and long sentences.
   Marks are drawn with the browser's highlight layer (nothing is added to the document). Right-click a mark for the
   fix; Review › Grammar opens the list. Own design and wording. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.page) return;
    var page = PG.page, esc = PG.esc, on = VK.on;
    var HL = !!(window.CSS && CSS.highlights && window.Highlight);
    var enabled = true, styleOn = true;
    try { enabled = localStorage.getItem("vk-pg-grammar") !== "0"; styleOn = localStorage.getItem("vk-pg-gstyle") !== "0"; } catch (e) { }
    var ignoredRules = {}, ignoredOnce = {};
    try { ignoredRules = JSON.parse(localStorage.getItem("vk-pg-gignore") || "{}"); } catch (e) { }

    // ------------------------------------------------------------------ the rules
    var AN_WORDS = /^(hour|hours|hourly|honest|honestly|honesty|honour|honor|honourable|honorable|heir|heirloom|herb|herbs|mba|mla|mp|mri|fbi|fyi|hr|html|sms|sql|x-ray|xml|llb|llm|nri|ngo|rbi|sbi|faq|ias|ips|ifs|lpg|lcd|led|mbbs|nda|nsg|nhs|fm|hdfc|icici|irctc|isro|iit|iim|uk|us)$/i;
    var A_WORDS = /^(uni|use|usu|usa|user|users|useful|useless|usual|usually|util|utop|euro|europe|european|eu|ewe|once|one|ones|onetime|one-time|uniform|union|unique|unit|united|units|universal|universe|university|uranium|urine|utensil|ufo|ubiquitous|eucalyptus|eulogy|euphoria|eunuch|ukulele|unicorn|unanimous|unison|upi|usb|url|unesco|unicef|ure)/i;
    function wantsAn(w) {
        var lw = w.toLowerCase();
        if (AN_WORDS.test(lw)) return true;
        if (/^[A-Z]{2,}$/.test(w) || /^[A-Z]\b/.test(w)) return /^[AEFHILMNORSX]/.test(w);   // letters said aloud: an FBI, an LLB, a UN
        if (/^\d/.test(w)) return /^(8|11|18|80|800|8,|8\.)/.test(w);
        if (A_WORDS.test(lw)) return false;
        return /^[aeiou]/i.test(lw);
    }
    var CONFUSE = [
        [/\b(could|should|would|must|might)\s+of\b/gi, function (m, a) { return a + " have"; }, "“" + "of” after could/should/would sounds right but isn't. Use “have”.", "Wrong word"],
        [/\balot\b/gi, function () { return "a lot"; }, "“A lot” is two words.", "Spelling"],
        [/\birregardless\b/gi, function () { return "regardless"; }, "Use “regardless”.", "Wrong word"],
        [/\b(more|less|better|worse|rather|other|greater|smaller|bigger|higher|lower|faster|slower|older|younger|larger)\s+then\b/gi, function (m, a) { return a + " than"; }, "Comparisons use “than”.", "Wrong word"],
        [/\bits\s+(a|an|the|not|been|going|time|very|so|too|true|important|possible|clear|ok|okay)\b/gi, function (m, a) { return "it's " + a; }, "“It's” = it is. “Its” = belonging to it.", "Wrong word"],
        [/\byour\s+(welcome|right|wrong|going|not|being|doing)\b/gi, function (m, a) { return "you're " + a; }, "“You're” = you are.", "Wrong word"],
        [/\bthere\s+(own|car|house|work|team|office|names?)\b/gi, function (m, a) { return "their " + a; }, "“Their” = belonging to them.", "Wrong word"],
        [/\bwho's\s+(car|house|book|turn|idea|name|job)\b/gi, function (m, a) { return "whose " + a; }, "“Whose” = belonging to whom.", "Wrong word"],
        [/\beach\s+others\b/gi, function () { return "each other's"; }, "Use “each other's”.", "Wrong word"],
        [/\bcan\s+not\b/gi, function () { return "cannot"; }, "Usually written as one word.", "Spelling"],
        [/\bprepone\b/gi, function () { return "bring forward"; }, "“Prepone” may puzzle readers outside India.", "Style"],
        [/\bdo the needful\b/gi, function () { return "do what is needed"; }, "Plainer wording reads better to everyone.", "Style"],
        [/\bin regards to\b/gi, function () { return "regarding"; }, "Use “regarding” or “with regard to”.", "Style"],
        [/\bvery unique\b/gi, function () { return "unique"; }, "Unique can't be “very”.", "Style"],
        [/\brevert back\b/gi, function () { return "reply"; }, "“Revert” already means go back; to answer, say “reply”.", "Style"],
        [/\bdiscuss about\b/gi, function () { return "discuss"; }, "“Discuss” doesn't need “about”.", "Style"],
        [/\breturn back\b/gi, function () { return "return"; }, "“Return” already means go back.", "Style"]
    ];
    var STYLE = { Style: 1, "Long sentence": 1 };
    var ABBR = /\b(e\.g|i\.e|etc|vs|mr|mrs|ms|dr|prof|no|fig|approx|inc|ltd|st|jr|sr|pvt|govt|dept|rs)\.$/i;
    /** All issues in one string: [{s, e, kind, msg, fix:[...]}] */
    function check(t) {
        var out = [], m, re;
        function add(s, e, kind, msg, fix) { out.push({ s: s, e: e, kind: kind, msg: msg, fix: fix ? [].concat(fix) : [] }); }
        re = /\b([A-Za-z]+)(\s+)\1\b/gi;
        while ((m = re.exec(t))) { if (/^(had|that|is|do|bye|so|very|ha|no|knock|blah|bla|chop|go)$/i.test(m[1])) continue; add(m.index + m[1].length, m.index + m[0].length, "Repeated word", "“" + m[1] + "” is written twice.", ""); }
        re = /\b(a|an|A|An)(\s+)([A-Za-z0-9][\w-]*)/g;
        while ((m = re.exec(t))) {
            var art = m[1].toLowerCase(), w = m[3], want = wantsAn(w) ? "an" : "a";
            if (art === want || /^(a|an)$/i.test(w)) continue;
            if (art === "a" && /^[A-Z]$/.test(m[1]) && m.index > 0 && /\w/.test(t.charAt(m.index - 1))) continue;
            add(m.index, m.index + m[1].length, "A or an", "Use “" + want + "” before “" + w + "”.", m[1].charAt(0) === "A" ? want.charAt(0).toUpperCase() + want.slice(1) : want);
        }
        re = /(\S)([  ]{2,})(?=\S)/g;
        while ((m = re.exec(t))) add(m.index + 1, m.index + 1 + m[2].length, "Spacing", "More than one space between words.", " ");
        re = /(\w)(\s+)([,.;:!?])(?=\s|$)/g;
        while ((m = re.exec(t))) add(m.index + 1, m.index + 1 + m[2].length, "Spacing", "No space before “" + m[3] + "”.", "");
        re = /([a-z]{2,}[,;])([A-Za-z]{2,})/g;
        while ((m = re.exec(t))) add(m.index + m[1].length - 1, m.index + m[1].length + 1, "Spacing", "Add a space after “" + m[1].slice(-1) + "”.", m[1].slice(-1) + " " + m[2].charAt(0));
        re = /([a-z]{3,})\.([A-Z][a-z]{2,})/g;
        while ((m = re.exec(t))) { if (/\.(com|in|org|net|co|gov|io)\b/i.test(t.slice(m.index, m.index + m[0].length + 4))) continue; add(m.index + m[1].length, m.index + m[1].length + 2, "Spacing", "Add a space after the full stop.", ". " + m[2].charAt(0)); }
        re = /([,;:!?])\1+|(?:[^.]|^)(\.\.)(?!\.)/g;
        while ((m = re.exec(t))) { if (m[1]) add(m.index, m.index + m[0].length, "Punctuation", "Doubled “" + m[1] + "”.", m[1]); else { var i2 = m.index + m[0].length - 2; add(i2, i2 + 2, "Punctuation", "Two full stops. Use one, or three for “…”.", "."); } }
        re = /(^|[.!?]["”’)]?\s+)([a-z])/g;
        while ((m = re.exec(t))) {
            var before = t.slice(0, m.index + m[1].length).trim(); if (before && ABBR.test(before.split(/\s+/).pop())) continue;
            if (!before && t.length < 25) continue;
            if (/^(e\.g|i\.e|etc|vs)\b/.test(t.slice(m.index + m[1].length, m.index + m[1].length + 4))) continue;
            var at = m.index + m[1].length; if (/^[a-z]+\.[a-z]/.test(t.slice(at, at + 20)) || /^(iphone|ipad|ebay|e-)/i.test(t.slice(at, at + 6))) continue;
            add(at, at + 1, "Capital letter", "Start a sentence with a capital letter.", m[2].toUpperCase());
        }
        re = /(^|[\s(“"])(i)(?=[\s,.;:!?'’]|$)/g;
        while ((m = re.exec(t))) { var p = m.index + m[1].length; if (t.slice(p, p + 3) === "i.e") continue; add(p, p + 1, "Capital letter", "“I” is always a capital.", "I"); }
        CONFUSE.forEach(function (c) {
            c[0].lastIndex = 0;
            while ((m = c[0].exec(t))) { var f = c[1].apply(null, m); if (/^[A-Z]/.test(m[0])) f = f.charAt(0).toUpperCase() + f.slice(1); add(m.index, m.index + m[0].length, c[3], c[2], f); }
        });
        if (PG.grammarExtra) PG.grammarExtra(t, add);   // verb forms: pages-verbs.js
        // long sentences (style)
        re = /[^.!?]+[.!?]*/g;
        while ((m = re.exec(t))) { var n = (m[0].match(/\S+/g) || []).length; if (n > 40) { var st = m.index + m[0].search(/\S/); add(st, Math.min(m.index + m[0].length, st + 60), "Long sentence", "This sentence has " + n + " words. Splitting it may help readers.", ""); } if (!m[0]) break; }
        return out;
    }
    PG.grammarCheck = check;

    // ------------------------------------------------------------------ mapping text ↔ the page
    function textMap(block) {
        var parts = [], text = "", w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
            acceptNode: function (n) {
                if (n.nodeType === 1) { if (n !== block && (n.isContentEditable === false || n.getAttribute("contenteditable") === "false" || n.matches(PG.BLOCKS + ",table,.pg-cmt-mark,del,.pg-del,sup.pg-fn,code"))) return NodeFilter.FILTER_REJECT; return NodeFilter.FILTER_SKIP; }
                return NodeFilter.FILTER_ACCEPT;
            }
        }), n;
        while ((n = w.nextNode())) { parts.push([n, text.length]); text += n.data; }
        return { text: text, parts: parts };
    }
    function rangeFor(map, s, e) {
        var r = document.createRange(), i, p, done = 0;
        for (i = 0; i < map.parts.length; i++) {
            p = map.parts[i]; var end = p[1] + p[0].data.length;
            if (!(done & 1) && s >= p[1] && s <= end) { r.setStart(p[0], s - p[1]); done |= 1; }
            if ((done & 1) && e >= p[1] && e <= end) { r.setEnd(p[0], e - p[1]); done |= 2; break; }
        }
        return done === 3 ? r : null;
    }

    // ------------------------------------------------------------------ checking the document
    var issues = new Map(), hl = HL ? new Highlight() : null, hlStyle = HL ? new Highlight() : null;
    if (HL) { CSS.highlights.set("pg-grammar", hl); CSS.highlights.set("pg-gstyle", hlStyle); }
    function key(x, txt) { return x.kind + "|" + txt.slice(x.s, x.e) + "|" + x.msg; }
    function checkBlock(b) {
        var old = issues.get(b); if (old) old.forEach(function (x) { if (x.r) { hl && hl.delete(x.r); hlStyle && hlStyle.delete(x.r); } });
        if (!enabled || !b.isConnected || b.querySelector(PG.BLOCKS) || b.closest(".pg-toc,.pg-tof,.pg-index,pre,code")) { issues.delete(b); return; }
        var map = textMap(b); if (!map.text.trim()) { issues.delete(b); return; }
        var list = check(map.text).filter(function (x) { return !ignoredRules[x.kind] && !ignoredOnce[key(x, map.text)] && (styleOn || !STYLE[x.kind]); });
        list.forEach(function (x) { x.r = rangeFor(map, x.s, x.e); x.text = map.text; x.block = b; x.word = map.text.slice(x.s, x.e); if (x.r && HL) (STYLE[x.kind] ? hlStyle : hl).add(x.r); });
        list = list.filter(function (x) { return x.r; });
        if (list.length) issues.set(b, list); else issues.delete(b);
    }
    function allBlocks() { return [].filter.call(page.querySelectorAll(PG.BLOCKS), function (b) { return !b.querySelector(PG.BLOCKS); }); }
    var job = 0;
    function checkAll() {
        clearTimeout(job); if (hl) { hl.clear(); hlStyle.clear(); } issues = new Map();
        if (!enabled) { paint(); return; }
        var list = allBlocks(), i = 0;
        (function step() { var t0 = Date.now(); while (i < list.length && Date.now() - t0 < 12) checkBlock(list[i++]); if (i < list.length) job = setTimeout(step, 16); else paint(); })();
    }
    PG.grammarAll = checkAll;
    var dirty = [], dt = 0;
    page.addEventListener("input", function () {
        if (!enabled) return;
        var s = window.getSelection(); if (!s.rangeCount) return;
        var n = s.getRangeAt(0).startContainer, el = n.nodeType === 1 ? n : n.parentElement, b = el && el.closest(PG.BLOCKS);
        if (b && dirty.indexOf(b) < 0) dirty.push(b);
        clearTimeout(dt); dt = setTimeout(function () { var d = dirty; dirty = []; d.forEach(checkBlock); issues.forEach(function (v, k) { if (!k.isConnected) issues.delete(k); }); paint(); }, 700);
    });
    setTimeout(checkAll, 1200);

    // ------------------------------------------------------------------ fixing
    function apply(x, fix) {
        if (!x.r || x.r.collapsed && !fix) return;
        if (PG.locked && PG.locked()) { VK.toast("The document is read only.", "info"); return; }
        var r = x.r, s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        page.focus({ preventScroll: true });
        if (fix === "") document.execCommand("delete", false, null); else document.execCommand("insertText", false, fix);
        PG.changed(); setTimeout(function () { checkBlock(x.block); paint(); }, 30);
    }
    function ignore(x, all) {
        if (all) { ignoredRules[x.kind] = 1; try { localStorage.setItem("vk-pg-gignore", JSON.stringify(ignoredRules)); } catch (e) { } checkAll(); return; }
        ignoredOnce[key(x, x.text)] = 1; checkBlock(x.block); paint();
    }
    function at(node, off) {
        var found = null;
        issues.forEach(function (list) { list.forEach(function (x) { if (!found && x.r && x.r.isPointInRange(node, off)) found = x; }); });
        return found;
    }
    var menu = null;
    function closeMenu() { if (menu) { menu.remove(); menu = null; } }
    page.addEventListener("contextmenu", function (e) {
        if (!enabled || !issues.size) return;
        var p = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null; if (!p) return;
        var x = at(p.startContainer, p.startOffset); if (!x) return;
        e.preventDefault(); e.stopImmediatePropagation(); closeMenu();
        menu = document.createElement("div"); menu.className = "pgg-menu vk-no-pdf";
        menu.innerHTML = "<div class='pgg-mh'><i class='fa fa-" + (STYLE[x.kind] ? "magic" : "check-circle-o") + "'></i> " + esc(x.kind) + "</div><p>" + esc(x.msg) + "</p>" +
            (x.fix.length ? x.fix.map(function (f, i) { return "<button type='button' class='pgg-fix' data-f='" + i + "'>" + (f === "" ? "<i>Remove it</i>" : f === " " ? "<i>One space</i>" : esc(f)) + "</button>"; }).join("") : "") +
            "<button type='button' data-ig='1'><i class='fa fa-eye-slash'></i> Ignore once</button><button type='button' data-ig='all'><i class='fa fa-ban'></i> Don't check for " + esc(x.kind.toLowerCase()) + "</button><button type='button' data-pane='1'><i class='fa fa-list'></i> Grammar pane</button>";
        document.body.appendChild(menu);
        var w = menu.offsetWidth, h = menu.offsetHeight;
        menu.style.left = Math.min(e.clientX, innerWidth - w - 8) + "px"; menu.style.top = Math.min(e.clientY + 4, innerHeight - h - 8) + "px";
        menu.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
        menu.addEventListener("click", function (ev) {
            var b = ev.target.closest("button"); if (!b) return; closeMenu();
            if (b.hasAttribute("data-f")) apply(x, x.fix[+b.getAttribute("data-f")]);
            else if (b.getAttribute("data-ig")) ignore(x, b.getAttribute("data-ig") === "all");
            else if (b.hasAttribute("data-pane")) openPane();
        });
    }, true);
    document.addEventListener("mousedown", function (e) { if (menu && !menu.contains(e.target)) closeMenu(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeMenu(); });

    // ------------------------------------------------------------------ the Grammar pane
    var work = document.getElementById("work"), pane = document.createElement("aside");
    pane.className = "pg-comments pgg-pane vk-no-pdf"; pane.id = "grammarPane"; pane.hidden = true;
    pane.innerHTML = "<div class='pg-side-head'><b><i class='fa fa-check-circle-o'></i> Grammar and style</b><button type='button' class='vk-rb vk-rb-icon' data-cmd='grammarPane' data-arg='close' title='Close'><i class='fa fa-times'></i></button></div>" +
        "<div class='pgg-sum'></div><div class='pgg-list'></div><div class='pgg-foot'><label><input type='checkbox' class='pgg-on'" + (enabled ? " checked" : "") + "/> Check as I type</label><label><input type='checkbox' class='pgg-st'" + (styleOn ? " checked" : "") + "/> Style tips</label><button type='button' class='vk-btn vk-btn-light pgg-reset' title='Check for every kind again'>Reset ignored</button></div>";
    if (work) work.appendChild(pane);
    var flat = [];
    function paint() {
        var n = 0; issues.forEach(function (l) { n += l.length; });
        var st = document.getElementById("pgGrammarStat");
        if (!st) { var host = document.querySelector(".vk-status .vk-status-left"); if (host) { st = document.createElement("button"); st.type = "button"; st.id = "pgGrammarStat"; st.className = "pgg-stat"; st.addEventListener("click", openPane); host.appendChild(st); } }
        if (st) { st.hidden = !enabled; st.innerHTML = "<i class='fa fa-" + (n ? "pencil" : "check") + "'></i> " + (n ? n + " grammar" + (n === 1 ? " note" : " notes") : "No grammar notes"); st.classList.toggle("has", !!n); }
        if (pane.hidden) return;
        flat = []; allBlocks().forEach(function (b) { var l = issues.get(b); if (l) l.forEach(function (x) { flat.push(x); }); });
        var kinds = {}; flat.forEach(function (x) { kinds[x.kind] = (kinds[x.kind] || 0) + 1; });
        pane.querySelector(".pgg-sum").innerHTML = flat.length ? Object.keys(kinds).map(function (k) { return "<span class='" + (STYLE[k] ? "st" : "") + "'>" + esc(k) + " <b>" + kinds[k] + "</b></span>"; }).join("") : "";
        pane.querySelector(".pgg-list").innerHTML = !enabled ? "<p class='pgg-empty'>Checking is off. Tick “Check as I type” below.</p>" : flat.length ? flat.slice(0, 300).map(function (x, i) {
            var a = Math.max(0, x.s - 28), b = Math.min(x.text.length, x.e + 28);
            return "<div class='pgg-item" + (STYLE[x.kind] ? " st" : "") + "'><div class='pgg-k'>" + esc(x.kind) + "</div><div class='pgg-ctx'>" + (a ? "…" : "") + esc(x.text.slice(a, x.s)) + "<mark>" + esc(x.text.slice(x.s, x.e)) + "</mark>" + esc(x.text.slice(x.e, b)) + (b < x.text.length ? "…" : "") + "</div><p>" + esc(x.msg) + "</p><div class='pgg-btns'>" +
                x.fix.map(function (f, j) { return "<button type='button' class='pgg-fix' data-i='" + i + "' data-f='" + j + "'>" + (f === "" ? "Remove" : f === " " ? "One space" : esc(f)) + "</button>"; }).join("") +
                "<button type='button' data-i='" + i + "' data-go='1' title='Show me'><i class='fa fa-crosshairs'></i></button><button type='button' data-i='" + i + "' data-ig='1' title='Ignore'><i class='fa fa-eye-slash'></i></button></div></div>";
        }).join("") : "<div class='pgg-ok'><span><i class='fa fa-check'></i></span><b>Nothing to fix</b><p>No grammar or style notes. Spelling is checked by your browser (red underline).</p></div>";
    }
    pane.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-i]"); if (!b) return;
        var x = flat[+b.getAttribute("data-i")]; if (!x) return;
        if (b.hasAttribute("data-f")) apply(x, x.fix[+b.getAttribute("data-f")]);
        else if (b.hasAttribute("data-ig")) ignore(x, false);
        else if (b.hasAttribute("data-go") && x.r) { var s = window.getSelection(); s.removeAllRanges(); s.addRange(x.r); var rc = x.r.getBoundingClientRect(); if (PG.scrollTo) PG.scrollTo(rc); else x.block.scrollIntoView({ block: "center" }); }
    });
    pane.querySelector(".pgg-on").addEventListener("change", function (e) { enabled = e.target.checked; try { localStorage.setItem("vk-pg-grammar", enabled ? "1" : "0"); } catch (er) { } checkAll(); });
    pane.querySelector(".pgg-st").addEventListener("change", function (e) { styleOn = e.target.checked; try { localStorage.setItem("vk-pg-gstyle", styleOn ? "1" : "0"); } catch (er) { } checkAll(); });
    pane.querySelector(".pgg-reset").addEventListener("click", function () { ignoredRules = {}; ignoredOnce = {}; try { localStorage.removeItem("vk-pg-gignore"); } catch (er) { } checkAll(); });
    function openPane() { pane.hidden = false; ["commentsPane", "thesPane"].forEach(function (id) { var p = document.getElementById(id); if (p && p !== pane) p.hidden = true; }); if (!enabled) paint(); else checkAll(); }
    on("grammarPane", function (a) { if (a === "close" || (!pane.hidden && a !== "open")) { pane.hidden = true; return; } openPane(); });
    on("grammarToggle", function () { enabled = !enabled; try { localStorage.setItem("vk-pg-grammar", enabled ? "1" : "0"); } catch (er) { } pane.querySelector(".pgg-on").checked = enabled; checkAll(); VK.toast(enabled ? "Grammar checking is on." : "Grammar checking is off.", "info"); });
    document.addEventListener("keydown", function (e) { if (e.key === "F7" && !e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openPane(); } });
    if (!HL) VK.grammarNoMarks = true;
})();

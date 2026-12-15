/* Akshara Pages · v43 tools: the ruler (margins in grey, first-line / hanging / left / right indent markers you can drag),
   the full emoji picker (every Unicode emoji, categories, search, skin tones, recent) and the Thesaurus pane (Review tab,
   Shift+F7; meanings from WordNet 3.1 through /pages/editor/thesaurus). Own design and wording. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var page = PG.page, doc = PG.doc, CM = PG.CM, esc = PG.esc;
    function zoom() { var z = parseFloat(PG.sheet.style.zoom); return z > 0 ? z : 1; }
    function margins() { return (PG.MARGINS[doc.margins] || PG.MARGINS.normal).slice(); }

    // =================================================================== the ruler
    var ruler = document.getElementById("ruler");
    if (ruler) {
        ruler.classList.add("pgr");
        ruler.innerHTML = "<div class='pgr-box'><div class='pgr-ticks'></div><b class='pgr-gl'></b><b class='pgr-gr'></b>" +
            "<span class='pgr-mh pgr-mhl' data-m='l' title='Left margin: drag to make it wider or narrower'></span><span class='pgr-mh pgr-mhr' data-m='r' title='Right margin: drag to make it wider or narrower'></span>" +
            "<i class='pgr-mk pgr-first' data-k='first' title='First line indent: where the first line starts'></i>" +
            "<i class='pgr-mk pgr-hang' data-k='hang' title='Hanging indent: where the other lines start'></i>" +
            "<i class='pgr-mk pgr-left' data-k='left' title='Left indent: moves the whole paragraph'></i>" +
            "<i class='pgr-mk pgr-right' data-k='right' title='Right indent: where the lines end'></i></div>";
        var box = ruler.querySelector(".pgr-box"), ticks = ruler.querySelector(".pgr-ticks");
        var guide = document.createElement("div"); guide.className = "pgr-guide vk-no-pdf"; guide.hidden = true; document.body.appendChild(guide);
        var badge = document.createElement("div"); badge.className = "pgr-badge vk-no-pdf"; badge.hidden = true; document.body.appendChild(badge);
        var G = null, tickKey = "";
        function block() {
            var s = window.getSelection(); if (!s.rangeCount) return null;
            var n = s.getRangeAt(0).startContainer, el = n.nodeType === 1 ? n : n.parentElement;
            var b = el && el.closest && el.closest(PG.BLOCKS); return b && page.contains(b) ? b : null;
        }
        function geo() {
            var z = zoom(), m = margins(), pr = page.getBoundingClientRect(), rr = ruler.getBoundingClientRect();
            var W = PG.paper()[0] * CM * z, tl = pr.left - rr.left;      // text left edge, inside the ruler
            return { z: z, m: m, W: W, left: tl - m[3] * CM * z, tl: tl, tr: tl + W - (m[1] + m[3]) * CM * z, pr: pr, rr: rr };
        }
        function drawTicks(g) {
            var key = [g.W, g.m.join(), g.z].join("|"); if (key === tickKey) return; tickKey = key;
            var h = "", step = CM * g.z / 4, origin = g.m[3] * CM * g.z, i, x, n;
            for (i = -Math.floor(origin / step); i * step + origin <= g.W + 0.5; i++) {
                x = origin + i * step; if (x < 0) continue;
                if (i % 4 === 0) { n = Math.abs(i / 4); if (n) h += "<em style='left:" + x.toFixed(1) + "px'>" + n + "</em>"; }
                else h += "<s class='" + (i % 2 === 0 ? "h" : "q") + "' style='left:" + x.toFixed(1) + "px'></s>";
            }
            ticks.innerHTML = h;
        }
        function place() {
            if (ruler.hidden || !ruler.offsetParent) return;
            var g = G = geo();
            box.style.left = g.left + "px"; box.style.width = g.W + "px";
            box.style.setProperty("--gl", (g.m[3] * CM * g.z) + "px"); box.style.setProperty("--gr", (g.m[1] * CM * g.z) + "px");
            drawTicks(g);
            var b = block(), mk = box.querySelectorAll(".pgr-mk");
            [].forEach.call(mk, function (e) { e.style.visibility = b ? "" : "hidden"; });
            if (!b) return;
            var br = b.getBoundingClientRect(), cs = getComputedStyle(b), ti = parseFloat(cs.textIndent) || 0;
            var li = (br.left - g.pr.left), ri = (g.pr.right - br.right), base = g.m[3] * CM * g.z;
            box.querySelector(".pgr-first").style.left = (base + li + ti * g.z) + "px";
            box.querySelector(".pgr-hang").style.left = (base + li) + "px";
            box.querySelector(".pgr-left").style.left = (base + li) + "px";
            box.querySelector(".pgr-right").style.left = (g.W - g.m[1] * CM * g.z - ri) + "px";
        }
        var raf = 0; function soon() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; place(); }); }
        PG.rulerPlace = soon;
        document.addEventListener("selectionchange", soon);
        PG.scroller.addEventListener("scroll", soon, { passive: true });
        window.addEventListener("resize", soon);
        ["layout", "flow"].forEach(function (k) { var f = PG[k]; if (typeof f === "function") PG[k] = function () { var r = f.apply(this, arguments); soon(); return r; }; });
        var oz = VK.onZoom; VK.onZoom = function (z) { if (oz) oz.apply(this, arguments); tickKey = ""; soon(); };
        var osr = VK.handlers.showRuler; if (osr) VK.on("showRuler", function (a, b) { osr(a, b); tickKey = ""; setTimeout(place, 30); });
        if (window.ResizeObserver) new ResizeObserver(soon).observe(page);
        setTimeout(place, 200);

        function cmTxt(px) { return (px / CM).toFixed(2).replace(/\.?0+$/, "") + " cm"; }
        function startDrag(e, kind) {
            e.preventDefault(); e.stopPropagation();
            var g = geo(), x0 = e.clientX, blocks = kind.length > 1 ? (function () { PG.restore(); return PG.blocks().filter(function (b) { return page.contains(b); }); })() : [];
            var el = e.target, startLeft = parseFloat(el.style.left) || 0, snap = CM * g.z / 4, dx = 0;
            var srr = PG.scroller.getBoundingClientRect();
            guide.style.top = srr.top + "px"; guide.style.height = srr.height + "px"; guide.hidden = false; badge.hidden = false;
            function mv(ev) {
                dx = ev.clientX - x0; if (!ev.altKey) dx = Math.round(dx / snap) * snap;
                el.style.left = (startLeft + dx) + "px";
                if (kind === "hang") box.querySelector(".pgr-left").style.left = (startLeft + dx) + "px";
                if (kind === "left") { box.querySelector(".pgr-hang").style.left = (startLeft + dx) + "px"; var f = box.querySelector(".pgr-first"); f.style.left = (parseFloat(f.dataset.l || f.style.left) + dx) + "px"; }
                var gx = g.rr.left + g.left + startLeft + dx; guide.style.left = gx + "px";
                var label = kind === "l" ? "Left margin " + cmTxt(g.m[3] * CM + dx / g.z) : kind === "r" ? "Right margin " + cmTxt(g.m[1] * CM - dx / g.z) :
                    ({ first: "First line ", hang: "Hanging ", left: "Left indent ", right: "Right indent " })[kind] + cmTxt((startLeft + dx - (kind === "right" ? g.W - g.m[1] * CM * g.z : g.m[3] * CM * g.z)) / g.z * (kind === "right" ? -1 : 1));
                badge.textContent = label; badge.style.left = (gx + 10) + "px"; badge.style.top = (g.rr.bottom + 6) + "px";
            }
            var f0 = box.querySelector(".pgr-first"); f0.dataset.l = f0.style.left;
            function up() {
                document.removeEventListener("mousemove", mv); document.removeEventListener("mouseup", up);
                guide.hidden = true; badge.hidden = true; delete f0.dataset.l;
                var d = dx / g.z; if (!d) { place(); return; }
                if (kind === "l" || kind === "r") {
                    var m = margins(), i = kind === "l" ? 3 : 1, v = Math.round((m[i] + (kind === "l" ? d : -d) / CM) * 100) / 100;
                    m[i] = Math.max(0.3, Math.min(PG.paper()[0] / 2 - 1.5, v));
                    PG.MARGINS.custom = m; doc.marginsCustom = m; PG.setDoc("margins", "custom");
                } else {
                    blocks.forEach(function (b) {
                        var cs = getComputedStyle(b), ml = parseFloat(cs.marginLeft) || 0, mr = parseFloat(cs.marginRight) || 0, ti = parseFloat(cs.textIndent) || 0;
                        if (kind === "first") b.style.textIndent = Math.round(ti + d) + "px";
                        else if (kind === "hang") { b.style.marginLeft = Math.round(ml + d) + "px"; b.style.textIndent = Math.round(ti - d) + "px"; }
                        else if (kind === "left") b.style.marginLeft = Math.round(ml + d) + "px";
                        else if (kind === "right") b.style.marginRight = Math.max(-200, Math.round(mr - d)) + "px";
                        if (b.style.textIndent === "0px") b.style.textIndent = ""; if (b.style.marginLeft === "0px") b.style.marginLeft = "";
                    });
                    PG.changed();
                }
                setTimeout(place, 30);
            }
            document.addEventListener("mousemove", mv); document.addEventListener("mouseup", up);
        }
        box.addEventListener("mousedown", function (e) {
            var k = e.target.getAttribute("data-k"), m = e.target.getAttribute("data-m");
            if (k) startDrag(e, k); else if (m) startDrag(e, m);
        });
        box.addEventListener("dblclick", function () { if (VK.handlers.paraDialog) VK.handlers.paraDialog(); });
    }

    // =================================================================== emoji: every emoji, with categories and search
    var EMO = null, tone = "", REC = "vk-pg-emoji-recent";
    var TONES = [["", "#FFC83D", "Default"], ["🏻", "#F7DECE", "Light"], ["🏼", "#E0BB95", "Medium light"], ["🏽", "#BF8F68", "Medium"], ["🏾", "#9B643D", "Medium dark"], ["🏿", "#594539", "Dark"]];
    var CAT_ICON = { "Smileys & Emotion": "😀", "People & Body": "👋", "Animals & Nature": "🌿", "Food & Drink": "🍛", "Travel & Places": "🚗", "Activities": "⚽", "Objects": "💡", "Symbols": "❤️", "Flags": "🏳️" };
    try { tone = localStorage.getItem("vk-pg-emoji-tone") || ""; } catch (e) { }
    function recent() { try { return JSON.parse(localStorage.getItem(REC) || "[]"); } catch (e) { return []; } }
    function withTone(e, s) {
        if (!tone || !s) return e;
        var cp = e.codePointAt(0), first = String.fromCodePoint(cp), rest = e.slice(first.length).replace(/^️/, "");
        return first + tone + rest;
    }
    function btn(x) { return "<button type='button' class='pgw-em-b' data-e='" + x[0] + "' data-s='" + x[2] + "' aria-label='" + esc(x[1]) + "'>" + withTone(x[0], x[2]) + "</button>"; }
    function emojiUi(host) {
        host.innerHTML = "<div class='pgw-em-top'><i class='fa fa-search'></i><input type='search' class='pgw-em-q' placeholder='Search all " + EMO.count + " emoji' aria-label='Search emoji' />" +
            "<span class='pgw-em-tones'>" + TONES.map(function (t) { return "<button type='button' data-tone='" + t[0] + "' title='Skin tone: " + t[2] + "' style='background:" + t[1] + "'" + (t[0] === tone ? " class='on'" : "") + "></button>"; }).join("") + "</span></div>" +
            "<div class='pgw-em-cats'><button type='button' data-cat='rec' title='Recently used'><i class='fa fa-clock-o'></i></button>" + EMO.groups.map(function (g, i) { return "<button type='button' data-cat='" + i + "' title='" + esc(g[0]) + "'>" + (CAT_ICON[g[0]] || g[1][0][0]) + "</button>"; }).join("") + "</div>" +
            "<div class='pgw-em-body'></div><div class='pgw-em-foot'><span class='pgw-em-big'>🙂</span><span class='pgw-em-name'>Point to an emoji to see its name. Click to put it in.</span></div>";
        drawEmoji(host, "");
        var q = host.querySelector(".pgw-em-q");
        var qt = 0; q.addEventListener("input", function () { clearTimeout(qt); qt = setTimeout(function () { drawEmoji(host, q.value.trim().toLowerCase()); }, 140); });
        q.addEventListener("keydown", function (e) { if (e.key === "Enter") { var f = host.querySelector(".pgw-em-b"); if (f) f.click(); e.preventDefault(); } e.stopPropagation(); });
        var body = host.querySelector(".pgw-em-body");
        body.setAttribute("data-own-scroll", "1");
        var ticking = false;
        body.addEventListener("scroll", function () {
            if (ticking) return; ticking = true;
            requestAnimationFrame(function () { ticking = false; paint(host); });
        }, { passive: true });
    }
    // The list is virtual: rows have fixed heights and only the few blocks of rows in view exist in the page.
    // Colour emoji glyphs are costly to draw (most of all on Windows), so at most ~200 buttons are ever live.
    var ROWH = 37, HEADH = 30, PER = 10, BLOCK = 6;
    function drawEmoji(host, q) {
        var body = host.querySelector(".pgw-em-body"), rows = [], y = 0;
        function head(label, sec) { rows.push({ h: label, sec: sec, top: y }); y += HEADH; }
        function list(items, sec) { for (var i = 0; i < items.length; i += PER) { rows.push({ it: items.slice(i, i + PER), sec: sec, top: y }); y += ROWH; } }
        if (q) {
            var hits = []; EMO.groups.forEach(function (g) { g[1].forEach(function (x) { if (x[1].indexOf(q) >= 0) hits.push(x); }); });
            head(hits.length + " found", "q");
            if (hits.length) list(hits, "q"); else { rows.push({ none: "No emoji has that name. Try a shorter word, such as \u201ccat\u201d or \u201cheart\u201d.", sec: "q", top: y }); y += ROWH; }
        } else {
            var r = recent().map(function (e) { return EMO.byE[e]; }).filter(Boolean);
            head("Recently used", "rec");
            if (r.length) list(r, "rec"); else { rows.push({ none: "Emoji you use show up here.", sec: "rec", top: y }); y += ROWH; }
            EMO.groups.forEach(function (g, i) { head(g[0], String(i)); list(g[1], String(i)); });
        }
        host._rows = rows; host._blocks = {}; host._cat = null;
        body.innerHTML = "<h6 class='pgw-em-stick'></h6><div class='pgw-em-sp' style='height:" + (y + 6) + "px'></div>";
        body.scrollTop = 0;
        paint(host);
    }
    function blockHtml(rows, from) {
        var h = "";
        for (var i = from; i < Math.min(rows.length, from + BLOCK); i++) {
            var r = rows[i];
            if (r.h != null) h += "<h6 data-sec='" + r.sec + "'>" + esc(r.h) + "</h6>";
            else if (r.none) h += "<p class='pgw-em-none'>" + r.none + "</p>";
            else h += "<div class='pgw-em-grid'>" + r.it.map(btn).join("") + "</div>";
        }
        return h;
    }
    function paint(host) {
        var body = host.querySelector(".pgw-em-body"), sp = body.querySelector(".pgw-em-sp"), rows = host._rows;
        if (!sp || !rows) return;
        var st = body.scrollTop, lo = st - 80, hi = st + (body.clientHeight || 360) + 80, need = {};
        for (var b = 0; b * BLOCK < rows.length; b++) {
            var first = rows[b * BLOCK], last = rows[Math.min(rows.length, (b + 1) * BLOCK) - 1];
            var top = first.top, bot = last.top + (last.h != null ? HEADH : ROWH);
            if (bot < lo) continue; if (top > hi) break;
            need[b] = 1;
            if (!host._blocks[b]) {
                var d = document.createElement("div"); d.className = "pgw-em-blk"; d.style.top = top + "px";
                d.innerHTML = blockHtml(rows, b * BLOCK); sp.appendChild(d); host._blocks[b] = d;
            }
        }
        for (var k in host._blocks) if (!need[k]) { host._blocks[k].remove(); delete host._blocks[k]; }
        // the group under the top edge names the sticky heading and lights its category button
        var cur = rows[0];
        for (var i = 0; i < rows.length && rows[i].top <= st + 2; i++) cur = rows[i];
        var label = ""; for (var j = rows.indexOf(cur); j >= 0; j--) if (rows[j].h != null) { label = rows[j].h; break; }
        var stick = body.querySelector(".pgw-em-stick"); stick.textContent = label; stick.style.visibility = st > 4 ? "visible" : "hidden";
        if (cur.sec === host._cat) return; host._cat = cur.sec;
        [].forEach.call(host.querySelectorAll("[data-cat]"), function (x) { x.classList.toggle("on", x.getAttribute("data-cat") === cur.sec); });
    }
    function loadEmoji(fn) {
        if (EMO) { fn(); return; }
        fetch("/_content/Vaikunth.AksharaPages/data/emoji.json").then(function (r) { return r.json(); }).then(function (g) {
            var byE = {}, n = 0; g.forEach(function (x) { x[1].forEach(function (e) { byE[e[0]] = e; n++; }); });
            EMO = { groups: g, byE: byE, count: n }; fn();
        }).catch(function () { VK.toast("The emoji list could not be loaded.", "warning"); });
    }
    // fetch the list while the editor is idle, so the first open is instant
    (window.requestIdleCallback || function (f) { setTimeout(f, 2500); })(function () { loadEmoji(function () { }); }, { timeout: 5000 });
    function wireEmoji(host) {
        if (host.getAttribute("data-ready")) return; host.setAttribute("data-ready", "1");
        host.innerHTML = "<p class='pgw-em-none'>Loading emoji…</p>";
        loadEmoji(function () { emojiUi(host); });
        host.addEventListener("click", function (e) {
            var t = e.target.closest("[data-tone]");
            if (t) { tone = t.getAttribute("data-tone"); try { localStorage.setItem("vk-pg-emoji-tone", tone); } catch (x) { } [].forEach.call(host.querySelectorAll("[data-tone]"), function (b) { b.classList.toggle("on", b === t); }); var q = host.querySelector(".pgw-em-q"); drawEmoji(host, q ? q.value.trim().toLowerCase() : ""); return; }
            var c = e.target.closest("[data-cat]");
            if (c) { var want = c.getAttribute("data-cat"), rr = host._rows || []; for (var i = 0; i < rr.length; i++) if (rr[i].h != null && rr[i].sec === want) { host.querySelector(".pgw-em-body").scrollTop = rr[i].top; break; } return; }
            var b = e.target.closest(".pgw-em-b"); if (!b) return;
            var em = b.getAttribute("data-e"), out = withTone(em, b.getAttribute("data-s") === "1");
            PG.restore(); document.execCommand("insertText", false, out); PG.changed(); PG.keep();
            var r = recent().filter(function (x) { return x !== em; }); r.unshift(em); try { localStorage.setItem(REC, JSON.stringify(r.slice(0, 32))); } catch (x) { }
        });
        // keep the focus where it is: a click that moves focus out of the page makes the whole editor re-check its state
        host.addEventListener("mousedown", function (e) { if (!e.target.closest("input")) e.preventDefault(); });
        host.addEventListener("mouseover", function (e) {
            var b = e.target.closest(".pgw-em-b"); if (!b) return;
            host.querySelector(".pgw-em-big").textContent = b.textContent;
            var x = EMO && EMO.byE[b.getAttribute("data-e")]; host.querySelector(".pgw-em-name").textContent = x ? x[1].charAt(0).toUpperCase() + x[1].slice(1) : "";
        });
    }
    (function () { var prev = VK.onMenuOpen; VK.onMenuOpen = function (w, p) { var h = p && p.querySelector("[data-pgw-emoji]"); if (h) { PG.keep(); wireEmoji(h); setTimeout(function () { var q = h.querySelector(".pgw-em-q"); if (q) q.focus(); }, 60); } if (prev) return prev.apply(this, arguments); }; })();

    // =================================================================== Thesaurus (Review tab, Shift+F7)
    var work = document.getElementById("work");
    var pane = document.createElement("aside"); pane.className = "pg-comments pgw-thes vk-no-pdf"; pane.id = "thesPane"; pane.hidden = true;
    pane.innerHTML = "<div class='pg-side-head'><b><i class='fa fa-book'></i> Thesaurus</b><button type='button' class='vk-rb vk-rb-icon' data-cmd='thesaurus' data-arg='close' title='Close'><i class='fa fa-times'></i></button></div>" +
        "<form class='pgw-th-find'><button type='button' class='pgw-th-back' title='Back to the last word' disabled><i class='fa fa-arrow-left'></i></button><input type='search' placeholder='Type a word' aria-label='Word to look up' /><button type='submit' title='Look it up'><i class='fa fa-search'></i></button></form>" +
        "<div class='pgw-th-list'></div><p class='pgw-th-src'>Meanings from WordNet 3.1, Princeton University.</p>";
    if (work) work.appendChild(pane);
    var thIn = pane.querySelector("input"), thList = pane.querySelector(".pgw-th-list"), thBack = pane.querySelector(".pgw-th-back"), hist = [], curWord = "", origWord = "";
    function selectedWord() {
        var s = window.getSelection(), t = s.rangeCount && PG.inDoc(s.anchorNode) ? s.toString().trim() : "";
        if (t && t.split(/\s+/).length <= 3) return t;
        var r = PG.range(); if (!r || !r.collapsed || r.startContainer.nodeType !== 3) return t;
        var txt = r.startContainer.data, i = r.startOffset, a = i, b = i;
        while (a > 0 && /[\w'À-ɏ-]/.test(txt.charAt(a - 1))) a--;
        while (b < txt.length && /[\w'À-ɏ-]/.test(txt.charAt(b))) b++;
        return txt.slice(a, b);
    }
    function selectWordAtCaret() {
        PG.restore(); var s = window.getSelection(); if (!s.rangeCount) return;
        var r = s.getRangeAt(0); if (!r.collapsed || r.startContainer.nodeType !== 3) return;
        var txt = r.startContainer.data, i = r.startOffset, a = i, b = i;
        while (a > 0 && /[\w'À-ɏ-]/.test(txt.charAt(a - 1))) a--;
        while (b < txt.length && /[\w'À-ɏ-]/.test(txt.charAt(b))) b++;
        if (a === b) return;
        var nr = document.createRange(); nr.setStart(r.startContainer, a); nr.setEnd(r.startContainer, b); s.removeAllRanges(); s.addRange(nr);
    }
    // the word was looked up in its base form ("brings" → "bring"): give the new word the same ending
    var baseWord = "";
    function inflect(w) {
        var o = (origWord || "").toLowerCase(), b = baseWord.toLowerCase(); if (!o || !b || o === b || / /.test(w)) return w;
        var end = o.indexOf(b) === 0 ? o.slice(b.length) : (/ies$/.test(o) && /y$/.test(b) ? "s" : /ied$/.test(o) && /y$/.test(b) ? "ed" : "");
        if (!end && o.indexOf(b.replace(/e$/, "")) === 0) end = o.slice(b.replace(/e$/, "").length);
        if (!/^(s|es|ed|d|ing|ly|er|est)$/.test(end)) return w;
        if (end === "s" || end === "es") return /(s|x|z|ch|sh)$/.test(w) ? w + "es" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : w + "s";
        if (end === "ed" || end === "d") return /e$/.test(w) ? w + "d" : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ied" : w + "ed";
        if (end === "ing") return /[^e]e$/.test(w) ? w.slice(0, -1) + "ing" : w + "ing";
        return w + end;
    }
    function matchCase(w) {
        if (!origWord) return w;
        if (origWord === origWord.toUpperCase() && origWord.length > 1) return w.toUpperCase();
        if (origWord.charAt(0) === origWord.charAt(0).toUpperCase() && origWord.charAt(0) !== origWord.charAt(0).toLowerCase()) return w.charAt(0).toUpperCase() + w.slice(1);
        return w;
    }
    function wordRow(w) { return "<li><button type='button' class='pgw-th-w' data-look='" + esc(w) + "' title='Look up “" + esc(w) + "”'>" + esc(w) + "</button><span class='pgw-th-acts'><button type='button' data-ins='" + esc(w) + "' title='Insert: put this word in place of the selected one'><i class='fa fa-level-down'></i> Insert</button><button type='button' data-copy='" + esc(w) + "' title='Copy the word'><i class='fa fa-clone'></i></button></span></li>"; }
    function chips(label, list) { return list.length ? "<div class='pgw-th-chips'><small>" + label + "</small>" + list.map(function (w) { return "<button type='button' data-look='" + esc(w) + "' title='Look up “" + esc(w) + "”'>" + esc(w) + "</button>"; }).join("") + "</div>" : ""; }
    function look(w, push) {
        w = String(w || "").trim(); if (!w) { thList.innerHTML = "<p class='pgw-th-empty'>Select a word in the document, or type one above, to see words with the same meaning.</p>"; return; }
        if (push !== false && curWord && curWord !== w) { hist.push(curWord); }
        thBack.disabled = !hist.length; curWord = w; thIn.value = w;
        thList.innerHTML = "<p class='pgw-th-empty'><i class='fa fa-circle-o-notch fa-spin'></i> Looking up “" + esc(w) + "”…</p>";
        fetch("/pages/editor/thesaurus?w=" + encodeURIComponent(w), { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (d) {
            if (thIn.value !== w) return;
            baseWord = d.found && origWord && w.toLowerCase() === origWord.toLowerCase() ? d.found : (origWord && w.toLowerCase() === origWord.toLowerCase() ? w : "");
            if (!d.meanings || !d.meanings.length) {
                thList.innerHTML = "<p class='pgw-th-empty'>No results for “" + esc(w) + "”.</p>" + (d.suggestions && d.suggestions.length ? "<div class='pgw-th-chips'><small>Did you mean</small>" + d.suggestions.map(function (s) { return "<button type='button' data-look='" + esc(s) + "'>" + esc(s) + "</button>"; }).join("") + "</div>" : "");
                return;
            }
            thList.innerHTML = (d.found && d.found !== d.word ? "<p class='pgw-th-base'>Showing “" + esc(d.found) + "”</p>" : "") + d.meanings.map(function (m, i) {
                var syn = m.synonyms || [];
                return "<details class='pgw-th-m'" + (i < 4 ? " open" : "") + "><summary><span class='pgw-th-pos'>" + esc(m.pos) + "</span><span class='pgw-th-gloss'>" + esc(m.gloss) + "</span></summary>" +
                    (syn.length ? "<ul>" + syn.map(wordRow).join("") + "</ul>" : "") + chips("Related", m.related || []) + chips("Opposite", m.opposites || []) + "</details>";
            }).join("");
        }).catch(function () { thList.innerHTML = "<p class='pgw-th-empty'>The thesaurus could not be reached. Check the connection and try again.</p>"; });
    }
    pane.querySelector("form").addEventListener("submit", function (e) { e.preventDefault(); origWord = ""; look(thIn.value); });
    thIn.addEventListener("keydown", function (e) { e.stopPropagation(); });
    thBack.addEventListener("click", function () { if (hist.length) look(hist.pop(), false); });
    pane.addEventListener("mousedown", function (e) { if (e.target.closest("button")) e.preventDefault(); });
    pane.addEventListener("click", function (e) {
        var l = e.target.closest("[data-look]"); if (l) { look(l.getAttribute("data-look")); return; }
        var ins = e.target.closest("[data-ins]");
        if (ins) {
            if (PG.locked && PG.locked()) { VK.toast("This document is read only.", "info"); return; }
            var sel = window.getSelection(), has = sel.rangeCount && PG.inDoc(sel.anchorNode) && !sel.isCollapsed;
            if (!has) selectWordAtCaret();
            var nw = matchCase(inflect(ins.getAttribute("data-ins")));
            document.execCommand("insertText", false, nw); PG.changed(); PG.keep();
            VK.toast("Replaced with “" + nw + "”.", "success"); return;
        }
        var cp = e.target.closest("[data-copy]");
        if (cp && navigator.clipboard) navigator.clipboard.writeText(cp.getAttribute("data-copy")).then(function () { VK.toast("Copied.", "success"); });
    });
    VK.on("thesaurus", function (a) {
        if (a === "close") { pane.hidden = true; PG.refresh && PG.refresh(); return; }
        var w = selectedWord(); PG.keep();
        pane.hidden = false; origWord = w; hist = []; curWord = "";
        look(w, false);
        if (!w) setTimeout(function () { thIn.focus(); }, 30);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "F7" && e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); VK.handlers.thesaurus(); } });
    PG.thesaurusOpen = function () { return !pane.hidden; };
})();

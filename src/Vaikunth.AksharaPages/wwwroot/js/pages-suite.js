/* Akshara Pages · compare two documents, clause library, writing help, and the company letterhead. Uses VK.suite (vk-suite.js) and
   VKDiff (vk-diff.js), which load after this file, so they are only touched inside commands. Server: SuiteFilesController. ES5. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG || !PG.page) return;
    var page = PG.page, on = VK.on, esc = PG.esc;
    function $(id) { return document.getElementById(id); }
    function readOnly() { if (PG.locked && PG.locked()) { VK.toast("The document is read only.", "info"); return true; } return false; }

    // ------------------------------------------------------------------ compare
    var LEAF = "h1,h2,h3,h4,h5,h6,p,li,blockquote,pre,td,th";
    /** The paragraphs of a document, each as its own words. Deleted (tracked) text is left out, so the final text is compared. */
    function paras(html) {
        var d = new DOMParser().parseFromString("<body>" + html + "</body>", "text/html").body;
        [].forEach.call(d.querySelectorAll(".pg-del,.pg-toc,.pg-tof,.pg-index,script,style"), function (x) { x.remove(); });
        [].forEach.call(d.querySelectorAll("br"), function (x) { x.replaceWith("\n"); });
        var out = [];
        (function walk(n) {
            [].forEach.call(n.childNodes, function (c) {
                if (c.nodeType === 3) { if (c.data.trim()) out.push({ tag: "p", t: c.data.replace(/\s+/g, " ").trim() }); return; }
                if (c.nodeType !== 1) return;
                if (c.matches(LEAF) && !c.querySelector(LEAF)) { var t = c.textContent.replace(/[ \t ​]+/g, " ").trim(); if (t) out.push({ tag: c.tagName.toLowerCase(), t: t }); }
                else if (c.querySelector(LEAF)) walk(c);
                else { var u = c.textContent.replace(/\s+/g, " ").trim(); if (u) out.push({ tag: "p", t: u }); }
            });
        })(d);
        return out;
    }
    PG.compareHtml = function (oldHtml, newHtml) {
        var a = paras(oldHtml), b = paras(newHtml), D = window.VKDiff, sum = { add: 0, del: 0, chg: 0, same: 0 };
        var rows = D.blocks(a.map(function (x) { return x.t; }), b.map(function (x) { return x.t; })).map(function (r) {
            if (r.k === "=") { sum.same++; return { k: "=", tag: b[r.b].tag, parts: [{ k: "=", t: b[r.b].t }] }; }
            if (r.k === "+") { sum.add++; return { k: "+", tag: b[r.b].tag, parts: [{ k: "+", t: b[r.b].t }] }; }
            if (r.k === "-") { sum.del++; return { k: "-", tag: a[r.a].tag, parts: [{ k: "-", t: a[r.a].t }] }; }
            sum.chg++; return { k: "~", tag: b[r.b].tag, parts: D.text(a[r.a].t, b[r.b].t) };
        });
        return { rows: rows, sum: sum };
    };
    function partHtml(p, tracked) {
        var t = esc(p.t).replace(/\n/g, "<br>"); if (p.k === "=") return t;
        var by = tracked ? " data-by='Compare' data-at='" + new Date().toISOString() + "'" : "";
        return p.k === "+" ? "<ins class='pg-ins'" + by + ">" + t + "</ins>" : "<del class='pg-del'" + by + ">" + t + "</del>";
    }
    var cmp = null, onlyChanges = false;
    function drawCompare() {
        var box = $("pgcOut"); if (!box || !cmp) return; var skipped = 0, html = "";
        function gap() { if (skipped) html += "<p class='pgc-gap'>" + skipped + (skipped === 1 ? " paragraph" : " paragraphs") + " without changes</p>"; skipped = 0; }
        cmp.rows.forEach(function (r) {
            if (r.k === "=" && onlyChanges) { skipped++; return; } gap();
            html += "<div class='pgcd-row k" + ({ "=": "same", "+": "add", "-": "del", "~": "chg" })[r.k] + (/^h/.test(r.tag) ? " hd" : "") + "'>" + r.parts.map(function (p) { return partHtml(p); }).join("") + "</div>";
        }); gap();
        box.innerHTML = html || "<p class='vks-none'>Both documents have no text.</p>";
        var s = cmp.sum, n = s.add + s.del + s.chg;
        $("pgcSum").innerHTML = n ? "<span class='vks-stat ok'>" + s.add + " added</span><span class='vks-stat bad'>" + s.del + " removed</span><span class='vks-stat'>" + s.chg + " changed</span><span class='vks-stat'>" + s.same + " the same</span>" : "<span class='vks-stat ok'><i class='fa fa-check'></i> No differences in the words</span>";
        $("pgcTools").hidden = !n;
    }
    function runCompare(html, title, theirsIsOld) {
        var mine = PG.clean(page.innerHTML);
        cmp = theirsIsOld ? PG.compareHtml(html, mine) : PG.compareHtml(mine, html); cmp.title = title; drawCompare();
    }
    on("compareDocs", function () {
        cmp = null; onlyChanges = false;
        VK.splitWindow({ id: "pgCompare", cls: "vks-win pgc-win", icon: "columns", width: 820, title: "Compare documents", sub: "See word by word what changed between two documents, or since an earlier version.",
            tip: "Green words were added. Struck-through red words were removed.",
            body: "<div class='vks-cols'><label class='vk-field'>Compare this document with<select id='pgcWith'><option value=''>Loading your files…</option></select></label>" +
                "<label class='vk-field'>The other one is<select id='pgcAge'><option value='old'>The older one</option><option value='new'>The newer one</option></select></label></div>" +
                "<div class='pgc-sum' id='pgcSum'><p class='vks-muted'>Pick a document or an earlier version of this one.</p></div><div class='pgc-out' id='pgcOut' tabindex='0' aria-label='What changed'></div>",
            foot: "<span id='pgcTools' class='pgc-tools' hidden><label class='vk-check'><input type='checkbox' id='pgcOnly'><span class='vk-check-box'></span><span class='vk-check-text'>Only changes</span></label><button type='button' class='vk-btn vk-btn-light' data-cmd='compareSave'><i class='fa fa-pencil-square-o'></i> Open as tracked changes</button></span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button>" });
        var vs = PG.doc.versions || [];
        VK.suite.get("/suite/files?app=Pages").then(function (list) {
            list = list.filter(function (f) { return f.id !== VK.docId; });
            $("pgcWith").innerHTML = "<option value=''>Pick one…</option>" + (vs.length ? "<optgroup label='Earlier versions of this document'>" + vs.map(function (v, i) { return "<option value='v" + i + "'>Version of " + esc(PG.when(v.at)) + "</option>"; }).join("") + "</optgroup>" : "") +
                "<optgroup label='My documents'>" + list.map(function (f) { return "<option value='" + f.id + "'>" + esc(f.title) + " · " + VK.suite.day(f.at) + "</option>"; }).join("") + "</optgroup>";

        }).catch(VK.suite.fail);
        function go() {
            var v = $("pgcWith").value, sel = $("pgcWith"); if (!v) return;
            var name = sel.options[sel.selectedIndex].text;
            if (v.charAt(0) === "v" && v.length < 4) { $("pgcAge").value = "old"; runCompare(vs[+v.slice(1)].html, name, true); return; }
            $("pgcSum").innerHTML = "<p class='vks-muted'><i class='fa fa-refresh fa-spin'></i> Comparing…</p>";
            VK.suite.get("/suite/content/" + v).then(function (d) { var c = {}; try { c = JSON.parse(d.content); } catch (e) { } runCompare(c.html || "", d.title, $("pgcAge").value === "old"); }).catch(VK.suite.fail);
        }
        $("pgcWith").addEventListener("change", go); $("pgcAge").addEventListener("change", go);
        $("pgcOnly").addEventListener("change", function () { onlyChanges = this.checked; drawCompare(); });
    });
    on("compareSave", function () {
        if (!cmp) return; var html = "", list = "";
        function close() { if (list) { html += "<ul>" + list + "</ul>"; list = ""; } }
        cmp.rows.forEach(function (r) {
            var inner = r.parts.map(function (p) { return partHtml(p, true); }).join("");
            if (r.tag === "li") { list += "<li>" + inner + "</li>"; return; } close();
            var tag = /^(h[1-6]|blockquote|pre)$/.test(r.tag) ? r.tag : "p"; html += "<" + tag + ">" + inner + "</" + tag + ">";
        }); close();
        PG.saveNew("Compared: " + (PG.val("docTitle") || "Document"), html).then(function () { VK.toast("A new document opened with every difference marked. Accept or reject each one under Review.", "success"); }).catch(function () { VK.toast("The document couldn't be made. Check your connection.", "error"); });
    });

    // ------------------------------------------------------------------ clause library
    var mineClauses = [], cat = "All", pick = null, brandKit = null, filled = {};
    function allClauses() { return (window.PG_CLAUSES || []).map(function (c, i) { return { id: "b" + i, cat: c[0], title: c[1], text: c[2] }; }).concat(mineClauses.map(function (c) { return { id: c.id, cat: c.cat, title: c.title, text: c.text, by: c.by, mine: c.mine, own: true }; })); }
    function blanks(t) { var o = [], m, re = /\[([^\]\n]{2,40})\]/g; while ((m = re.exec(t))) if (o.indexOf(m[1]) < 0) o.push(m[1]); return o; }
    function drawClauses() {
        var all = allClauses(), cats = ["All"]; all.forEach(function (c) { if (cats.indexOf(c.cat) < 0) cats.push(c.cat); });
        $("pgclCats").innerHTML = cats.map(function (c) { return "<button type='button' class='pg-chip" + (c === cat ? " on" : "") + "' data-ccat='" + esc(c) + "'>" + esc(c) + "</button>"; }).join("");
        var q = $("pgclQ").value.trim().toLowerCase();
        var list = all.filter(function (c) { return (cat === "All" || c.cat === cat) && (!q || q.split(/\s+/).every(function (w) { return (c.title + " " + c.cat + " " + c.text).toLowerCase().indexOf(w) >= 0; })); });
        $("pgclList").innerHTML = list.map(function (c) { return "<button type='button' class='vks-row" + (pick && pick.id === c.id ? " on" : "") + "' data-cl='" + esc(c.id) + "'><i class='fa fa-" + (c.own ? "building-o" : "file-text-o") + "'></i><span><b>" + esc(c.title) + "</b><small>" + esc(c.cat) + (c.by ? " · saved by " + esc(c.by) : "") + "</small></span></button>"; }).join("") || "<p class='vks-none'>No clause matches. Select text in your document and press Save my own to add one.</p>";
    }
    function guess(name) {
        if (filled[name]) return filled[name]; var k = brandKit && brandKit.ready ? brandKit.kit : null;
        if (/^company$/i.test(name)) return k ? k.company : ""; if (/^company address$/i.test(name)) return k ? k.address.replace(/\n/g, ", ") : "";
        if (/^date$/i.test(name)) return new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }); if (/^language$/i.test(name)) return "English"; return "";
    }
    function clauseHtml() {
        return pick.text.split("\n").map(function (l) {
            return "<p>" + (esc(l).replace(/\[([^\]\n]{2,40})\]/g, function (m, n) { var raw = n.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"'); return filled[raw] ? esc(filled[raw]) : "<mark class='pgcl-blank'>[" + n + "]</mark>"; }) || "<br>") + "</p>";
        }).join("");
    }
    function showClause(c) {
        pick = c; drawClauses(); var bl = blanks(c.text); bl.forEach(function (n) { if (!filled[n]) { var g = guess(n); if (g) filled[n] = g; } });
        $("pgclView").innerHTML = "<h4>" + esc(c.title) + "</h4><div class='pgcl-text' id='pgclText'></div>" + (bl.length ? "<div class='vks-cols pgcl-fields'>" + bl.map(function (n) { return "<label class='vk-field'>" + esc(n) + "<input type='text' data-blank='" + esc(n) + "' value='" + esc(filled[n] || "") + "'></label>"; }).join("") + "</div>" : "") + (c.own && c.mine ? "<button type='button' class='vk-link-btn vks-lk' data-cmd='clauseDelete'><i class='fa fa-trash-o'></i> Delete this clause</button>" : "");
        $("pgclText").innerHTML = clauseHtml();
    }
    function loadMine() { return VK.suite.get("/suite/clauses").then(function (l) { mineClauses = l; }).catch(function () { }); }
    on("clauseLibrary", function () {
        PG.keep(); pick = null; cat = "All";
        VK.splitWindow({ id: "pgClauses", cls: "vks-win pgcl-win", icon: "gavel", width: 900, title: "Clause library", sub: "Ready paragraphs for contracts, offer letters, notices and rent. Fill in the blanks and put them in.",
            tip: "These are a starting point. For an important contract, ask your lawyer to read it.",
            body: "<div class='pgcl-top'><label class='vk-field pgcl-q'><input type='search' id='pgclQ' placeholder='Search clauses, e.g. payment' aria-label='Search clauses'></label><div class='pgcl-cats' id='pgclCats'></div></div><div class='pgcl-two'><div class='vks-list pgcl-list' id='pgclList'></div><div class='pgcl-view' id='pgclView'><p class='vks-none'>Pick a clause to read it and fill in its blanks.</p></div></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='clauseSave'><i class='fa fa-plus'></i> Save my own</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='clauseInsert'><i class='fa fa-check'></i> Put it in</button>" });
        drawClauses(); loadMine().then(function () { if ($("pgclList")) drawClauses(); }); VK.suite.brand().then(function (k) { brandKit = k; }).catch(function () { });
        $("pgclQ").addEventListener("input", drawClauses);
        $("pgClauses").addEventListener("click", function (e) {
            var b = e.target.closest("[data-ccat]"); if (b) { cat = b.getAttribute("data-ccat"); drawClauses(); return; }
            b = e.target.closest("[data-cl]"); if (b) { var id = b.getAttribute("data-cl"); showClause(allClauses().filter(function (c) { return c.id === id; })[0]); }
        });
        $("pgClauses").addEventListener("input", function (e) { var n = e.target.getAttribute && e.target.getAttribute("data-blank"); if (n) { filled[n] = e.target.value.trim(); $("pgclText").innerHTML = clauseHtml(); } });
    });
    on("clauseInsert", function () {
        if (!pick) { VK.toast("Pick a clause first.", "info"); return; } if (readOnly()) return;
        var html = clauseHtml(), w = $("pgClauses"); if (w.closeWin) w.closeWin(); else w.close();
        putAfter(html); VK.toast(/pgcl-blank/.test(html) ? "Put in. The blanks still to fill are marked yellow." : "Put in: " + pick.title + ".", "success");
    });
    /** Whole paragraphs go in after the paragraph the cursor is in, never inside it. */
    function putAfter(html) {
        PG.restore(); var r = PG.range(), n = r && r.startContainer, el = n && (n.nodeType === 1 ? n : n.parentElement), b = el && PG.inDoc(el) ? el.closest(PG.BLOCKS) : null;
        while (b && b.parentElement !== page && b.parentElement && page.contains(b.parentElement)) b = b.parentElement;
        var t = document.createElement("template"); t.innerHTML = html; var first = t.content.firstElementChild;
        if (PG.snapshot) PG.snapshot(true);
        if (b && b !== page) { var empty = !b.textContent.trim() && !b.querySelector("img,table"); b.parentNode.insertBefore(t.content, b.nextSibling); if (empty) b.remove(); } else page.appendChild(t.content);
        if (PG.layout) PG.layout(); PG.changed(); if (first) PG.scrollTo(first.getBoundingClientRect());
    }
    PG.putAfter = putAfter;
    on("clauseSave", function () {
        PG.restore(); var r = PG.range(), text = r && !r.collapsed && PG.inDoc(r.startContainer) ? String(window.getSelection()).trim() : "";
        VK.splitWindow({ id: "pgClauseNew", cls: "vks-win", icon: "plus", width: 560, title: "Save my own clause", sub: "Everyone in your company can use it.", tip: "Put a word in [square brackets] to make it a blank to fill in.",
            body: "<div class='vks-cols'><label class='vk-field'>Name<input type='text' id='clNT' maxlength='120' placeholder='e.g. Warranty'></label><label class='vk-field'>Group<input type='text' id='clNC' maxlength='40' value='Company'></label></div><label class='vk-field'>Words<textarea id='clNX' rows='7' maxlength='12000'>" + esc(text) + "</textarea></label>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='clauseSaveGo'><i class='fa fa-check'></i> Save</button>" });
    });
    on("clauseSaveGo", function () {
        VK.suite.post("/suite/clauses", { title: $("clNT").value, cat: $("clNC").value, text: $("clNX").value }).then(function (x) {
            if (!x.ok) { VK.toast(x.error, "warning"); return; } $("pgClauseNew").closeWin(); VK.toast("Saved to the clause library.", "success");
            loadMine().then(function () { if ($("pgclList")) drawClauses(); });
        }).catch(VK.suite.fail);
    });
    on("clauseDelete", function () {
        if (!pick) return; VK.suite.post("/suite/clauses/delete", { id: pick.id }).then(function (x) { if (!x.ok) { VK.toast(x.error, "warning"); return; } pick = null; $("pgclView").innerHTML = "<p class='vks-none'>Deleted.</p>"; loadMine().then(drawClauses); }).catch(VK.suite.fail);
    });

    // ------------------------------------------------------------------ writing help
    var MODES = [["rewrite", "magic", "Rewrite"], ["shorten", "compress", "Shorten"], ["simple", "smile-o", "Simpler words"], ["expand", "expand", "Say more"], ["fix", "check", "Fix mistakes"], ["translate", "language", "Translate"], ["custom", "commenting-o", "Ask for something else"]];
    var LANGS = ["Hindi", "English", "Bengali", "Gujarati", "Kannada", "Malayalam", "Marathi", "Odia", "Punjabi", "Sanskrit", "Tamil", "Telugu", "Urdu", "Arabic", "French", "German", "Spanish"];
    var mode = "rewrite", range = null, whole = null;
    on("writeHelp", function (m) {
        PG.restore(); var r = PG.range();
        if (!r || !PG.inDoc(r.startContainer)) { VK.toast("Click in a paragraph, or select the text to work on.", "info"); return; }
        whole = null;
        if (r.collapsed) { var el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement; whole = el.closest(PG.BLOCKS); if (!whole || !whole.textContent.trim()) { VK.toast("Click in a paragraph that has text, or select some.", "info"); return; } r = document.createRange(); r.selectNodeContents(whole); }
        range = r.cloneRange(); mode = m || "rewrite";
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(range); var text = String(s).trim();
        VK.splitWindow({ id: "pgWrite", cls: "vks-win pgw-win", icon: "magic", width: 720, title: "Writing help", sub: "Rewrite, shorten or translate the text you picked. You see it before anything changes.", tip: "Read what comes back before you use it. Check names, numbers and dates.",
            body: "<div class='pgw-modes' id='pgwModes'></div><div class='vks-cols' id='pgwOpts'></div><div class='vks-cols pgw-two'><label class='vk-field'>Your text<textarea id='pgwIn' rows='9'>" + esc(text) + "</textarea></label><label class='vk-field'>Suggestion<textarea id='pgwOut' rows='9' placeholder='Press Write it'></textarea></label></div><p class='vks-muted' id='pgwNote'></p>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-light' data-cmd='writeGo' id='pgwGo'><i class='fa fa-magic'></i> Write it</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='writeUse' id='pgwUse' disabled><i class='fa fa-check'></i> Use it</button>" });
        drawModes();
        $("pgwModes").addEventListener("click", function (e) { var b = e.target.closest("[data-wm]"); if (b) { mode = b.getAttribute("data-wm"); drawModes(); } });
        $("pgwOut").addEventListener("input", function () { $("pgwUse").disabled = !this.value.trim(); });
        VK.suite.get("/suite/write").then(function (x) { if (!x.on && $("pgwNote")) { $("pgwNote").innerHTML = "<i class='fa fa-info-circle'></i> Writing help needs an AI service. Your admin switches it on in the server's settings (Ai: Url, Model, ApiKey). The grammar checker works without it."; $("pgwGo").disabled = true; } }).catch(function () { });
    });
    function drawModes() {
        $("pgwModes").innerHTML = MODES.map(function (m) { return "<button type='button' class='pg-chip" + (m[0] === mode ? " on" : "") + "' data-wm='" + m[0] + "'><i class='fa fa-" + m[1] + "'></i> " + m[2] + "</button>"; }).join("");
        $("pgwOpts").innerHTML = mode === "translate" ? "<label class='vk-field'>Into<select id='pgwLang'>" + LANGS.map(function (l) { return "<option>" + l + "</option>"; }).join("") + "</select></label>" : mode === "rewrite" ? "<label class='vk-field'>Tone<select id='pgwTone'><option value=''>As it is</option><option value='formal'>Formal</option><option value='friendly'>Friendly</option><option value='confident'>Confident</option><option value='polite'>Polite</option></select></label>" : mode === "custom" ? "<label class='vk-field'>What should change?<input type='text' id='pgwAsk' maxlength='500' placeholder='e.g. Turn it into three points'></label>" : "";
    }
    on("writeGo", function () {
        var b = $("pgwGo"), ask = $("pgwAsk"); if (mode === "custom" && !ask.value.trim()) { VK.toast("Say what should change.", "info"); ask.focus(); return; }
        b.disabled = true; $("pgwNote").textContent = "Writing…";
        VK.suite.post("/suite/write", { mode: mode, text: $("pgwIn").value, tone: $("pgwTone") ? $("pgwTone").value : "", language: $("pgwLang") ? $("pgwLang").value : "", ask: ask ? ask.value : "" }).then(function (x) {
            if (!$("pgwOut")) return; b.disabled = false; if (!x.ok) { $("pgwNote").textContent = x.error; return; }
            $("pgwOut").value = x.text; $("pgwUse").disabled = false; $("pgwNote").textContent = "Read it once before you use it. You can also change the words here.";
        }).catch(function (e) { if ($("pgwNote")) { b.disabled = false; $("pgwNote").textContent = e.message; } });
    });
    on("writeUse", function () {
        var t = $("pgwOut").value.trim(); if (!t || readOnly()) return; $("pgWrite").close();   // at once: nothing can be typed in the page while a window is open
        var s = window.getSelection(); page.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(range);
        var ps = t.split(/\n{1,}/).filter(function (x) { return x.trim(); });
        if (ps.length === 1) document.execCommand("insertText", false, ps[0]);
        else document.execCommand("insertHTML", false, ps.map(function (x) { return "<p>" + esc(x) + "</p>"; }).join(""));
        PG.changed(); VK.toast("Changed. Ctrl+Z brings the old text back.", "success");
    });

    // ------------------------------------------------------------------ company letterhead
    VK.brandInsert = function (k) {
        if (readOnly()) return; var old = page.querySelector(".pg-letterhead"), t = document.createElement("template"); t.innerHTML = k.letterhead;
        if (PG.snapshot) PG.snapshot(true); if (old) old.parentNode.replaceChild(t.content, old); else page.insertBefore(t.content, page.firstChild);
        if (PG.layout) PG.layout(); PG.changed(); VK.toast(old ? "The letterhead is up to date." : "The letterhead is at the top of page 1.", "success");
        var w = document.querySelector(".pg-letterhead"); if (w) PG.scrollTo(w.getBoundingClientRect());
    };

    // ------------------------------------------------------------ this document as slides (the work is done in Slides: slides-suite.js)
    VK.on("makeSlides", function () { VK.suite.saveFirst().then(function () { window.open("/slides/editor/new?fromdoc=" + VK.docId, "_blank"); }).catch(VK.suite.fail); });
})();

/* Akshara Pages · Review: spelling, word count, accessibility check, translate, read aloud, comments,
   tracked edits (typed text is kept as an insertion, deleted text as a deletion until accepted or rejected)
   and read only. Uses window.PG. */
(function () {
    "use strict";
    var PG = window.PG, page = PG.page, doc = PG.doc, changed = PG.changed;
    function initials(n) { var p = String(n || "?").split(/\s+/).filter(Boolean); return ((p[0] || "?").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase(); }

    // ---------------------------------------------------------------- proofing
    VK.on("spell", function () {
        var on = !page.spellcheck;
        page.spellcheck = on;
        page.blur(); page.focus();   // the browser redraws the underlines
        PG.refresh();
        VK.toast(on ? "Spelling mistakes are underlined in red. Right-click one for suggestions." : "Spelling underlines are off.", "info");
    });
    VK.on("wordCount", function () {
        PG.counts();
        var s = PG.stats(), row = function (k, v) { return "<dt>" + k + "</dt><dd>" + v + "</dd>"; };
        var sel = window.getSelection(), selWords = sel.rangeCount && !sel.isCollapsed && PG.inDoc(sel.anchorNode) ? (sel.toString().match(/\S+/g) || []).length : null;
        document.getElementById("countInfo").innerHTML = (selWords != null ? row("Words selected", selWords) : "") +
            row("Pages", s.pages) + row("Words", s.words) + row("Characters (no spaces)", s.charsNoSpace) + row("Characters (with spaces)", s.chars) + row("Paragraphs", s.paras) +
            row("Reading time", Math.max(1, Math.round(s.words / 200)) + " min");
        PG.dialog("countDialog");
    });
    VK.on("a11y", function () {
        var issues = [];
        var add = function (icon, text, el) { issues.push({ icon: icon, text: text, el: el }); };
        page.querySelectorAll("img").forEach(function (img) { if (!img.alt || /^(image|picture|img|drawing)$/i.test(img.alt)) add("picture-o", "A picture has no description (alt text). Click it, then Alt text.", img); });
        var lastLevel = 0;
        page.querySelectorAll("h1,h2,h3,h4").forEach(function (h) {
            var lvl = +h.tagName.charAt(1);
            if (!h.textContent.trim()) add("header", "An empty heading. Type a heading or make it normal text.", h);
            else if (lastLevel && lvl > lastLevel + 1) add("sort-amount-asc", "Heading " + lvl + " comes straight after heading " + lastLevel + ". Screen readers expect no skipped levels.", h);
            lastLevel = lvl;
        });
        page.querySelectorAll("table").forEach(function (t) { if (!t.querySelector("th")) add("table", "A table has no heading row.", t); });
        page.querySelectorAll("a[href]").forEach(function (a) { var t = a.textContent.trim().toLowerCase(); if (/^(click here|here|link|read more)$/.test(t) || /^https?:\/\//.test(t)) add("link", "A link says “" + a.textContent.trim().slice(0, 40) + "”. Words that say where it goes are clearer.", a); });
        page.querySelectorAll("[style*='color']").forEach(function (el) { var c = getComputedStyle(el).color.match(/\d+/g); if (c && (+c[0] + +c[1] + +c[2]) > 600 && !el.closest("[style*='background']")) add("adjust", "Very light text may be hard to read.", el); });
        if (!page.querySelector("h1,h2,h3") && (page.innerText.match(/\S+/g) || []).length > 300) add("list", "A long document without headings is hard to move around in. Use Heading 1 and 2.", null);
        var box = document.getElementById("a11yList");
        box.innerHTML = issues.length ? issues.map(function (x, i) { return '<div class="pg-a11y-row"><i class="fa fa-' + x.icon + '"></i><span>' + PG.esc(x.text) + "</span>" + (x.el ? '<button type="button" class="vk-btn vk-btn-light" data-a11y="' + i + '">Go to</button>' : "") + "</div>"; }).join("")
            : '<div class="pg-a11y-ok"><i class="fa fa-check-circle"></i> No problems found. Pictures have descriptions, headings are in order and tables have headings.</div>';
        box.onclick = function (e) { var b = e.target.closest("[data-a11y]"); if (!b) return; PG.close("a11yDialog"); PG.goto(issues[+b.getAttribute("data-a11y")].el); };
        PG.dialog("a11yDialog");
    });
    VK.on("translate", function () {
        var s = window.getSelection(), t = s.rangeCount && !s.isCollapsed && PG.inDoc(s.anchorNode) ? s.toString() : page.innerText;
        t = t.trim().slice(0, 4500);
        if (!t) { VK.toast("There is nothing to translate yet.", "info"); return; }
        window.open("https://translate.google.com/?sl=auto&tl=hi&op=translate&text=" + encodeURIComponent(t), "_blank", "noopener");
    });
    PG.speaking = false;
    VK.on("readAloud", function () {
        if (!window.speechSynthesis) { VK.toast("This browser can't read aloud.", "warning"); return; }
        if (PG.speaking) { speechSynthesis.cancel(); PG.speaking = false; PG.refresh(); return; }
        var s = window.getSelection(), t = s.rangeCount && !s.isCollapsed && PG.inDoc(s.anchorNode) ? s.toString() : page.innerText;
        var u = new SpeechSynthesisUtterance(t.slice(0, 30000));
        u.lang = "en-IN"; u.rate = 1;
        var v = speechSynthesis.getVoices().find(function (x) { return /en-IN/i.test(x.lang); }); if (v) u.voice = v;
        u.onend = u.onerror = function () { PG.speaking = false; PG.refresh(); };
        speechSynthesis.speak(u); PG.speaking = true; PG.refresh();
    });

    // ---------------------------------------------------------------- wrapping text in marks (comments, tracked deletions)
    /** Wraps every piece of text in the range in its own element made by make(); returns the elements. */
    function wrapRange(r, make) {
        var made = [];
        PG.eachText(r, function (n, s, e) {
            if (n.parentElement && n.parentElement.closest("[contenteditable=false]")) return;   // contents, notes, citations stay as they are
            var mid = n;
            if (s > 0) mid = n.splitText(s);
            if (e - s < mid.nodeValue.length) mid.splitText(e - s);
            var w = make(); mid.before(w); w.appendChild(mid); made.push(w);
        });
        return made;
    }
    function unwrap(el) { el.replaceWith.apply(el, el.childNodes); }

    // ---------------------------------------------------------------- comments
    var pane = document.getElementById("commentsPane"), list = document.getElementById("commentList"), active = null;
    function find(id) { return doc.comments.find(function (c) { return c.id === id; }); }
    function marks(id) { return page.querySelectorAll('.pg-cmt[data-cid="' + id + '"]'); }
    function ordered() {
        var seen = {}, out = [];
        page.querySelectorAll(".pg-cmt[data-cid]").forEach(function (m) { var id = m.getAttribute("data-cid"); if (!seen[id] && find(id)) { seen[id] = 1; out.push(id); } });
        doc.comments.forEach(function (c) { if (!seen[c.id]) out.push(c.id); });
        return out;
    }
    function draw() {
        var ids = ordered();
        list.innerHTML = ids.length ? ids.map(function (id) {
            var c = find(id), quote = Array.prototype.map.call(marks(id), function (m) { return m.textContent; }).join(" ").slice(0, 90);
            return '<div class="pg-cmt-card' + (c.done ? " done" : "") + (id === active ? " on" : "") + '" data-card="' + id + '">' +
                '<div class="pg-cmt-who"><span class="vk-avatar tone-' + ((c.by || "").length % 8) + '">' + PG.esc(initials(c.by)) + "</span><span><b>" + PG.esc(c.by || "Someone") + "</b><small>" + PG.esc(PG.when(c.at)) + "</small></span>" +
                '<button type="button" class="pg-cmt-act" data-cdone="' + id + '" title="' + (c.done ? "Open again" : "Resolve") + '"><i class="fa fa-' + (c.done ? "undo" : "check") + '"></i></button>' +
                '<button type="button" class="pg-cmt-act" data-cdel="' + id + '" title="Delete"><i class="fa fa-trash-o"></i></button></div>' +
                (quote ? '<div class="pg-cmt-quote">' + PG.esc(quote) + "</div>" : "") +
                (c.text ? '<div class="pg-cmt-text">' + PG.esc(c.text) + "</div>" : '<textarea class="pg-cmt-input" data-ctext="' + id + '" placeholder="Type a comment… (Ctrl+Enter to post)"></textarea><div class="pg-cmt-btns"><button type="button" class="vk-btn vk-btn-primary" data-cpost="' + id + '">Post</button><button type="button" class="vk-btn vk-btn-light" data-cdel="' + id + '">Cancel</button></div>') +
                (c.replies || []).map(function (r) { return '<div class="pg-cmt-reply"><b>' + PG.esc(r.by) + "</b> <small>" + PG.esc(PG.when(r.at)) + "</small><div>" + PG.esc(r.text) + "</div></div>"; }).join("") +
                (c.text ? '<input class="pg-cmt-replyin" data-creply="' + id + '" placeholder="Reply…" />' : "") +
                "</div>";
        }).join("") : '<p class="pg-bs-muted pg-cmt-empty"><i class="fa fa-comments-o"></i><br>No comments. Select some text and press New comment.</p>';
        var badge = document.querySelector('[data-cmd="commentsPane"] span'); if (badge) badge.textContent = "Show comments" + (doc.comments.length ? " (" + doc.comments.length + ")" : "");
    }
    PG.drawComments = draw;
    function showPane(on) { pane.hidden = !on; PG.refresh(); if (on) draw(); }
    VK.on("commentsPane", function () { showPane(pane.hidden); });
    function focusComment(id, scroll) {
        active = id;
        page.querySelectorAll(".pg-cmt.on").forEach(function (m) { m.classList.remove("on"); });
        marks(id).forEach(function (m) { m.classList.add("on"); });
        if (pane.hidden) showPane(true); else draw();
        var card = list.querySelector('[data-card="' + id + '"]'); if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
        var m = marks(id)[0]; if (m && scroll) PG.scrollTo(m.getBoundingClientRect());
    }
    VK.on("commentNew", function () {
        var r = PG.range();
        if (!page.contains(r.startContainer)) { VK.toast("Put the cursor in the text first.", "info"); return; }
        if (r.collapsed) {   // no selection: take the word at the cursor
            var s = window.getSelection();
            try { s.modify("move", "backward", "word"); s.modify("extend", "forward", "word"); } catch (x) { }
            r = s.rangeCount ? s.getRangeAt(0) : r;
        }
        if (r.collapsed || !r.toString().trim()) { VK.toast("Select the words to comment on.", "info"); return; }
        var id = PG.uid("c");
        var made = wrapRange(r, function () { var sp = document.createElement("span"); sp.className = "pg-cmt"; sp.setAttribute("data-cid", id); return sp; });
        if (!made.length) { VK.toast("Select the words to comment on.", "info"); return; }
        doc.comments.push({ id: id, by: VK.me || "", at: new Date().toISOString(), text: "", done: false, replies: [] });
        focusComment(id, false);
        setTimeout(function () { var t = list.querySelector('[data-ctext="' + id + '"]'); if (t) t.focus(); }, 80);
    });
    function post(id) {
        var t = list.querySelector('[data-ctext="' + id + '"]'), c = find(id);
        if (!t || !c) return;
        if (!t.value.trim()) { VK.toast("Type the comment first.", "info"); return; }
        c.text = t.value.trim(); draw(); changed();
    }
    function remove(id) {
        marks(id).forEach(unwrap);
        page.normalize();
        doc.comments = PG.doc.comments = doc.comments.filter(function (c) { return c.id !== id; });
        if (active === id) active = null;
        draw(); changed();
    }
    list.addEventListener("click", function (e) {
        var b;
        if ((b = e.target.closest("[data-cpost]"))) post(b.getAttribute("data-cpost"));
        else if ((b = e.target.closest("[data-cdel]"))) remove(b.getAttribute("data-cdel"));
        else if ((b = e.target.closest("[data-cdone]"))) { var c = find(b.getAttribute("data-cdone")); c.done = !c.done; marks(c.id).forEach(function (m) { m.classList.toggle("done", c.done); }); draw(); changed(); }
        else if ((b = e.target.closest("[data-card]")) && !e.target.closest("textarea,input")) focusComment(b.getAttribute("data-card"), true);
    });
    list.addEventListener("keydown", function (e) {
        var t = e.target;
        if (t.matches("[data-ctext]") && e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); post(t.getAttribute("data-ctext")); }
        if (t.matches("[data-creply]") && e.key === "Enter" && t.value.trim()) {
            var c = find(t.getAttribute("data-creply")); c.replies = c.replies || [];
            c.replies.push({ by: VK.me || "", at: new Date().toISOString(), text: t.value.trim() });
            draw(); changed();
            var again = list.querySelector('[data-creply="' + c.id + '"]'); if (again) again.focus();
        }
    });
    page.addEventListener("click", function (e) { var m = e.target.closest(".pg-cmt"); if (m) focusComment(m.getAttribute("data-cid"), false); });
    VK.on("commentGo", function (dir) {
        var ids = ordered(); if (!ids.length) { VK.toast("There are no comments.", "info"); return; }
        var i = ids.indexOf(active); i = i < 0 ? (+dir > 0 ? 0 : ids.length - 1) : (i + (+dir) + ids.length) % ids.length;
        focusComment(ids[i], true);
    });
    VK.on("commentDelete", function () {
        if (!active) { VK.toast("Click a comment first.", "info"); return; }
        remove(active);
    });
    // a comment whose text was deleted from the page goes too (when it has nothing written yet)
    function tidyComments() {
        doc.comments.slice().forEach(function (c) { if (!marks(c.id).length && !c.text) remove(c.id); });
        page.querySelectorAll(".pg-cmt").forEach(function (m) { var c = find(m.getAttribute("data-cid")); m.classList.toggle("done", !!(c && c.done)); });
        if (!pane.hidden) draw();
    }
    if (doc.comments.length) { draw(); }

    // ---------------------------------------------------------------- tracked edits
    PG.tracking = false;
    function stamp(el) { el.setAttribute("data-by", VK.me || ""); el.setAttribute("data-at", new Date().toISOString()); el.title = (el.classList.contains("pg-ins") ? "Added by " : "Deleted by ") + (VK.me || "someone") + ", " + PG.when(el.getAttribute("data-at")); return el; }
    VK.on("track", function () {
        PG.tracking = !PG.tracking;
        document.getElementById("trackState").hidden = !PG.tracking;
        PG.refresh();
        if (PG.tracking) VK.toast("Tracking edits: what you type shows underlined and what you delete shows struck through, until someone accepts or rejects it.", "info");
    });
    function myIns(node) { var el = node && (node.nodeType === 1 ? node : node.parentElement); var ins = el && el.closest(".pg-ins"); return ins && ins.getAttribute("data-by") === (VK.me || "") ? ins : null; }
    function markDeleted(r) {
        // text that this person added while tracking is simply removed; other text is kept and struck through
        var own = myIns(r.startContainer);
        if (own && own.contains(r.endContainer)) { r.deleteContents(); if (!own.textContent) own.remove(); return null; }
        var made = wrapRange(r, function () { var d = document.createElement("del"); d.className = "pg-del"; return stamp(d); });
        return made;
    }
    page.addEventListener("beforeinput", function (e) {
        if (!PG.tracking) return;
        var t = e.inputType, s = window.getSelection();
        if (!s.rangeCount) return;
        var r = s.getRangeAt(0);
        if (t === "insertText" || t === "insertReplacementText") {
            var text = e.data || (e.dataTransfer && e.dataTransfer.getData("text/plain")) || "";
            if (!text) return;
            e.preventDefault();
            if (!r.collapsed) { var made = markDeleted(r); r = s.getRangeAt(0); if (made && made.length) { r = document.createRange(); r.setStartAfter(made[made.length - 1]); r.collapse(true); } }
            var ins = myIns(r.startContainer);
            if (ins && r.startContainer.nodeType === 3) {
                r.startContainer.insertData(r.startOffset, text);
                var off = r.startOffset + text.length, node = r.startContainer;
                r = document.createRange(); r.setStart(node, off); r.collapse(true);
            } else {
                var n = stamp(Object.assign(document.createElement("ins"), { className: "pg-ins" }));
                n.textContent = text;
                r.insertNode(n);
                r = document.createRange(); r.setStart(n.firstChild, text.length); r.collapse(true);
            }
            s.removeAllRanges(); s.addRange(r);
            changed();
        } else if (t === "deleteContentBackward" || t === "deleteContentForward" || t === "deleteWordBackward" || t === "deleteWordForward") {
            e.preventDefault();
            if (r.collapsed) {
                try { s.modify("extend", /Backward/.test(t) ? "backward" : "forward", /Word/.test(t) ? "word" : "character"); } catch (x) { return; }
                r = s.getRangeAt(0);
            }
            if (r.collapsed) return;
            var back = /Backward/.test(t), made2 = markDeleted(r);
            var nr = document.createRange();
            if (made2 && made2.length) { if (back) nr.setStartBefore(made2[0]); else nr.setStartAfter(made2[made2.length - 1]); }
            else nr = s.rangeCount ? s.getRangeAt(0) : nr;
            nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
            changed();
        }
    });
    function changes() { return Array.prototype.slice.call(page.querySelectorAll(".pg-ins,.pg-del")); }
    var current = null;
    function atCaret() {
        var r = PG.range(), el = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
        return (el && el.closest(".pg-ins,.pg-del")) || (current && page.contains(current) ? current : null);
    }
    function select(el) {
        page.querySelectorAll(".pg-chg-on").forEach(function (x) { x.classList.remove("pg-chg-on"); });
        current = el; if (!el) return;
        el.classList.add("pg-chg-on");
        var r = document.createRange(); r.selectNodeContents(el);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); PG.setSaved(r);
        PG.scrollTo(el.getBoundingClientRect());
    }
    VK.on("changeGo", function (dir) {
        var all = changes(); if (!all.length) { VK.toast("There are no tracked changes.", "info"); return; }
        var r = PG.range(), pick;
        var cmp = function (el) { var x = document.createRange(); x.selectNode(el); return x.compareBoundaryPoints(Range.START_TO_END, r); };
        if (+dir > 0) pick = all.find(function (el) { return el !== current && cmp(el) > 0 && !(current && current.contains(el)); }) || all[0];
        else pick = all.slice().reverse().find(function (el) { var x = document.createRange(); x.selectNode(el); return el !== current && x.compareBoundaryPoints(Range.END_TO_START, r) < 0; }) || all[all.length - 1];
        select(pick);
    });
    function settle(el, accept) {
        if (el.classList.contains("pg-ins")) { if (accept) unwrap(el); else el.remove(); }
        else { if (accept) el.remove(); else unwrap(el); }
    }
    VK.on("changeAccept", function () { var el = atCaret(); if (!el) { VK.toast("Go to a change first (Next).", "info"); return; } settle(el, true); page.normalize(); changed(); VK.handlers.changeGo(1); });
    VK.on("changeReject", function () { var el = atCaret(); if (!el) { VK.toast("Go to a change first (Next).", "info"); return; } settle(el, false); page.normalize(); changed(); VK.handlers.changeGo(1); });
    VK.on("changeAcceptAll", function () { var n = changes().length; changes().forEach(function (el) { settle(el, true); }); page.normalize(); changed(); VK.toast(n ? "Accepted " + n + " changes." : "There were no changes.", "success"); });
    VK.on("changeRejectAll", function () { var n = changes().length; changes().forEach(function (el) { settle(el, false); }); page.normalize(); changed(); VK.toast(n ? "Rejected " + n + " changes." : "There were no changes.", "success"); });
    VK.on("markup", function (m) { page.classList.remove("pg-markup-simple", "pg-markup-none", "pg-markup-original"); if (m !== "all") page.classList.add("pg-markup-" + m); });

    VK.on("lock", function () {
        var on = !PG.locked();
        PG.setLocked(on);
        VK.toast(on ? "Read only: the page can't be changed on this screen. Press Read only again to edit." : "You can edit again.", "info");
    });

    var prev = PG.afterChange;
    PG.afterChange = function () { if (prev) prev(); tidyComments(); };
})();

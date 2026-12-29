/* Shashwat Reader · Summary: the panel beside the pages. First the gist, then key points, then chapter by chapter, then questions.
   Free way: the whole PDF is read page by page here and thought about in reader-gist-worker.js, on this computer.
   AI way: the text goes to the server in pieces (PdfGistController), only after the person saw the cost and pressed Start.
   An AI summary was paid for, so it is kept in the Reader file as "gist", and dropped when the PDF itself changes. ES5. */
(function () {
    "use strict";
    var RD = window.RD; if (!RD || !RD.pro || !document.getElementById("gistPanel")) return;
    var P = RD.pro, lib = window.pdfjsLib, PIECE = 48000, DEEP = 140000;
    function $(id) { return document.getElementById(id); }
    var panel = $("gistPanel"), body = $("rdgBody"), esc = RD.esc;
    var tab = "gist", run = 0, reading = false, R = null, failed = "", cfg = null, useAi = true, foot = "", stopAi = null, asked = [], waits = {}, nextId = 1, worker = null, deepBusy = {};

    // ================================================================ the worker
    function send(m) {
        if (!worker) {
            worker = new Worker("/_content/Vaikunth.ShashvataReader/js/reader-gist-worker.js?v=1");
            worker.onmessage = function (e) { var w = waits[e.data.id]; if (!w) return; delete waits[e.data.id]; if (e.data.error) w.no(new Error(e.data.error)); else w.ok(e.data.result); };
            worker.onerror = function () { var all = waits; waits = {}; worker = null; for (var k in all) all[k].no(new Error("the reading helper stopped")); };
        }
        if (m["do"] === "page") { worker.postMessage(m); return null; }
        m.id = nextId++;
        return new Promise(function (ok, no) { waits[m.id] = { ok: ok, no: no }; worker.postMessage(m); });
    }

    // ================================================================ reading the PDF
    /** Reads every page's words and hands them to the worker. Four pages at a time, so the page on screen still draws at once. */
    function read() {
        var my = ++run, pdf = RD.pdf(), n = pdf ? pdf.numPages : 0, at = 0, done = 0, bad = 0, shownAt = 0;
        R = null; failed = ""; reading = true; asked = []; if (stopAi) stopAi(); foot = ""; paint(); bar(0, n);
        send({ "do": "reset" });
        function one() {
            if (my !== run || at >= n) return Promise.resolve();
            var no = ++at;
            return pdf.getPage(no).then(function (page) {
                return page.getTextContent().then(function (tc) {
                    if (my !== run) return;
                    var vp = page.getViewport({ scale: 1 }), items = [];
                    tc.items.forEach(function (it) {
                        if (!it.str || !/\S/.test(it.str)) return;
                        var t = lib.Util.transform(vp.transform, it.transform), h = Math.sqrt(t[2] * t[2] + t[3] * t[3]) || 10;
                        if (Math.abs(t[1]) < 0.01 * h && t[0] > 0) items.push([it.str, t[4], t[5], it.width, h, it.fontName]);
                    });
                    send({ "do": "page", n: no, w: vp.width, h: vp.height, items: items });
                    // free what pdf.js keeps of a page nobody is looking at
                    var el = RD.pageEls()[no - 1]; if (!el || !el.querySelector("canvas")) try { page.cleanup(); } catch (e) { }
                });
            }).then(null, function () { if (my === run) { bad++; send({ "do": "page", n: no, w: 600, h: 800, items: [] }); } }).then(function () {
                if (my !== run) return; done++;
                var now = Date.now(); if (now - shownAt > 120 || done === n) { shownAt = now; bar(done, n); }
                return one();
            });
        }
        return Promise.all([one(), one(), one(), one()]).then(function () { return my === run ? outline(pdf) : null; }).then(function (o) {
            if (my !== run) return; if (bad === n && n) throw new Error("its pages couldn't be read");
            return send({ "do": "finish", outline: o || [] });
        }).then(function (r) { if (my !== run) return; R = r; reading = false; paint(); }).then(null, function (e) { if (my !== run) return; reading = false; failed = P.err(e); paint(); });
    }
    /** The PDF's own contents: [{ title, depth, page }]. */
    function outline(pdf) {
        var flat = [];
        function walk(list, depth) { (list || []).forEach(function (it) { if (flat.length < 1500 && depth < 4) { flat.push({ title: it.title || "", depth: depth, page: 0, dest: it.dest }); walk(it.items, depth + 1); } }); }
        return pdf.getOutline().then(function (o) {
            walk(o, 0);
            return Promise.all(flat.map(function (f) {
                return Promise.resolve(typeof f.dest === "string" ? pdf.getDestination(f.dest) : f.dest).then(function (d) {
                    if (!d || d[0] == null) return; return typeof d[0] === "number" ? d[0] : pdf.getPageIndex(d[0]);
                }).then(function (i) { if (i != null) f.page = i + 1; }, function () { });
            }));
        }).then(function () { return flat.map(function (f) { return { title: f.title, depth: f.depth, page: f.page }; }); }, function () { return []; });
    }
    function bar(done, n) {
        $("rdgRead").hidden = !reading; if (!reading) return;
        $("rdgRead").querySelector("span").textContent = done < n ? "Reading page " + done + " of " + n : "Finding what matters…";
        $("rdgRead").querySelector(".rdg-bar i").style.width = (n ? Math.round(done * 100 / n) : 0) + "%";
    }

    // ================================================================ the AI summary that is kept with the file
    function stamp() { var s = RD.state(); return (s.sizeBytes || 0) + ":" + RD.sizes().length; }
    function kept() { var g = RD.state().gist; return g && g.of === stamp() && g.gist ? g : null; }
    function ai() { return useAi ? kept() : null; }

    // ================================================================ painting
    function pg(n) { return n ? "<button type='button' class='rdg-pg' data-page='" + n + "'>Page " + n + "</button>" : ""; }
    function pages(a, b) { return a === b ? pg(a) : "<button type='button' class='rdg-pg' data-page='" + a + "'>Pages " + a + " to " + b + "</button>"; }
    function li(x) { var t = x.t != null ? x.t : x.text, p = x.p != null ? x.p : x.page; return "<li><span translate='no'>" + esc(t) + "</span> " + pg(p) + "</li>"; }
    function list(a, cls) { return "<ul class='rdg-list" + (cls ? " " + cls : "") + "'>" + a.map(li).join("") + "</ul>"; }
    function facts(title, icon, a) {
        if (!a || !a.length) return "";
        return "<h4><i class='fa fa-" + icon + "' aria-hidden='true'></i> <span>" + title + "</span></h4><ul class='rdg-facts'>" + a.map(function (x) {
            return "<li><b translate='no'>" + esc(x.t) + "</b>" + pg(x.p) + "<small translate='no'>" + esc(x.a) + "</small></li>";
        }).join("") + "</ul>";
    }
    function chips(a) { return a && a.length ? "<div class='rdg-chips' translate='no'>" + a.map(function (w) { return "<span>" + esc(w) + "</span>"; }).join("") + "</div>" : ""; }
    function pane(k) { return body.querySelector('[data-rdg-pane="' + k + '"]'); }

    function paint() {
        if (panel.hidden) return;
        var a = ai(), words = R && R.gist && R.gist.length;
        $("rdgRead").hidden = !reading;
        $("rdgSub").innerHTML = R ? "<span>" + (R.pages === 1 ? "1 page" : R.pages + " pages") + "</span>" + (R.how !== "pages" && R.chapters.length > 1 ? " · <span>" + R.chapters.length + (R.pages > 9 ? " chapters</span>" : " parts</span>") : "") : "";
        note();
        var wait = reading ? "<p class='rdg-wait'>The gist comes as soon as the whole PDF is read.</p>" : failed ? "<p class='rdg-wait'>This PDF couldn't be summarised: <span translate='no'>" + esc(failed) + "</span></p>" : R && !words ? "<p class='rdg-wait'>There's no text here to make a summary from.</p>" : "";

        // ---- the gist
        var h = "";
        if (a) h = "<ul class='rdg-gist' translate='no'>" + a.gist.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
        else if (words) h = "<ul class='rdg-gist'>" + R.gist.map(li).join("") + "</ul>";
        if (h) h += (R && R.about.length ? "<h4><i class='fa fa-tags' aria-hidden='true'></i> <span>Mostly about</span></h4>" + chips(R.about) : "") + next("points", "Key points") + small(a);
        pane("gist").innerHTML = h || wait;

        // ---- key points, things to do, dates, amounts, names
        h = "";
        if (a) h = list(a.points, "big"); else if (words) h = list(R.points.length ? R.points : R.gist, "big");
        if (h && words) h += (R.duties.length ? "<h4><i class='fa fa-check-square-o' aria-hidden='true'></i> <span>Duties and time limits</span></h4>" + list(R.duties) : "") + facts("Dates", "calendar-o", R.dates) + facts("Amounts", "inr", R.amounts) + facts("Names", "user-o", R.names);
        pane("points").innerHTML = h ? h + next("chapters", "In detail") : wait;

        chapters(a, wait); answers(); feet();
    }
    function small(a) { return "<p class='rdg-how'>" + (a ? "Written by the AI from the whole PDF. Check what matters against the pages." : "These are the PDF's own sentences, picked on this computer. Nothing was sent anywhere.") + "</p>"; }
    function next(t, name) { return "<button type='button' class='rdg-next' data-rdg-tab='" + t + "'><span>" + name + "</span> <i class='fa fa-arrow-right' aria-hidden='true'></i></button>"; }

    function note() {
        var n = $("rdgNote"), h = "";
        if (R && !reading) {
            var miss = R.empty, bad = R.bad, half = R.holes;
            if (miss + bad && miss + bad >= Math.max(1, R.pages * 0.03) || half > R.pages * 0.1) {
                h = (miss ? "<span>" + (miss === R.pages ? "This PDF is scanned: its pages are pictures without words." : miss === 1 ? "1 page has no words to read, so it isn't in this summary." : miss + " pages have no words to read, so they aren't in this summary.") + "</span> " : "") +
                    (bad ? "<span>" + (bad === 1 ? "1 page is written with letters that can't be read as text." : bad + " pages are written with letters that can't be read as text.") + "</span> " : "") +
                    (half > R.pages * 0.1 ? "<span>This PDF hides some of its letters, so a few words here look wrong. The page itself is right. Make searchable can read the words from the picture of each page: choose All pages there.</span> " : "") +
                    "<button type='button' class='rds-link' data-cmd='ocr'>Make searchable</button>";
            }
        }
        n.hidden = !h; n.innerHTML = h;
    }

    // ---------------------------------------------------------------- chapter by chapter
    var openCh = {}, more = {};
    function title(c) { return c.title === "Beginning" && c.own ? "<b>Beginning</b>" : c.title ? "<b translate='no'>" + esc(c.title) + "</b>" : "<b>" + (c.p1 === c.p2 ? "Page " + c.p1 : "Pages " + c.p1 + " to " + c.p2) + "</b>"; }
    function chapters(a, wait) {
        var box = pane("chapters");
        if (!R || !R.chapters.length) {
            // the kept AI summary can be read while the PDF itself is still being read
            box.innerHTML = a && a.chapters ? a.chapters.map(function (c) { return "<article class='rdg-ch'><header><div>" + title(c) + pages(c.p1, c.p2) + "</div></header><p translate='no'>" + esc(c.summary) + "</p>" + list(c.points || []) + "</article>"; }).join("") : wait; return;
        }
        box.innerHTML = (R.how === "pages" && R.pages > 1 ? "<p class='rdg-how'>This PDF has no chapter headings, so it is shown in equal parts.</p>" : "") + R.chapters.map(function (c, i) {
            var s = a && (a.chapters || []).filter(function (x) { return x.id === c.id; })[0], on = openCh[c.from + "-" + c.to];
            return "<article class='rdg-ch" + (on ? " on" : "") + "' data-from='" + c.from + "' data-to='" + c.to + "' data-i='" + i + "'><header><div>" + title(c) + pages(c.p1, c.p2) + "</div></header>" +
                (s ? "<p translate='no'>" + esc(s.summary) + "</p>" + list(s.points || []) : on && more[c.from + "-" + c.to] ? "" : list(c.short)) +
                "<button type='button' class='rdg-open' data-rdg-open aria-expanded='" + (on ? "true" : "false") + "'><i class='fa fa-chevron-" + (on ? "up" : "down") + "' aria-hidden='true'></i> <span>" + (on ? "Show less" : "Go deeper") + "</span></button>" +
                "<div class='rdg-deep'>" + (on ? deep(c) : "") + "</div></article>";
        }).join("");
    }
    /** The inside of an opened part: more sentences, its dates and amounts, its own smaller parts, and the AI's explanation. */
    function deep(c) {
        var k = c.from + "-" + c.to, m = more[k], a = kept(), x = a && a.deep && a.deep[k], h = "";
        if (x) h += "<div class='rdg-ai'>" + x.paragraphs.map(function (p) { return "<p translate='no'>" + esc(p) + "</p>"; }).join("") + list(x.points || []) + "</div>";
        else if (deepBusy[k]) h += "<p class='rdg-wait'><i class='fa fa-circle-o-notch fa-spin'></i> <span>The AI is reading this part…</span></p>";
        else if (via()) h += "<button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-rdg-explain='" + k + "'><i class='fa fa-magic'></i> <span>Explain this part with AI</span> <small translate='no'>" + about(cost(m ? m.size : 0, 1, 2600)) + "</small></button>";
        if (!m) return h + "<p class='rdg-wait'>One moment…</p>";
        h += (m.points.length ? list(m.points) : "") + (m.points.length < m.all && m.max < 80 ? "<button type='button' class='rds-link' data-rdg-more='" + k + "'>Show more</button>" : "");
        h += facts("Dates", "calendar-o", m.dates) + facts("Amounts", "inr", m.amounts) + facts("Names", "user-o", m.names);
        if (c.subs && c.subs.length) h += "<h4><i class='fa fa-list-ul' aria-hidden='true'></i> <span>Inside this chapter</span></h4>" + c.subs.map(function (s) {
            var on = openCh[s.from + "-" + s.to];
            return "<article class='rdg-ch sub" + (on ? " on" : "") + "' data-from='" + s.from + "' data-to='" + s.to + "'><header data-rdg-open tabindex='0' role='button' aria-expanded='" + (on ? "true" : "false") + "'><i class='fa fa-caret-" + (on ? "down" : "right") + "' aria-hidden='true'></i><div>" + title(s) + "</div>" + pg(s.p1) + "</header><div class='rdg-deep'>" + (on ? deep(s) : "") + "</div></article>";
        }).join("");
        return h;
    }
    function part(from, to) {
        var hit = null; R.chapters.forEach(function (c) { if (c.from === from && c.to === to) hit = hit || c; (c.subs || []).forEach(function (s) { if (s.from === from && s.to === to) hit = hit || s; }); });
        return hit || { from: from, to: to, title: "", p1: 0, p2: 0 };
    }
    function fetchDeep(c, max) {
        var k = c.from + "-" + c.to, my = run;
        return Promise.all([send({ "do": "deeper", from: c.from, to: c.to, max: max }), send({ "do": "text", from: c.from, to: c.to })]).then(function (r) { if (my !== run) return; more[k] = r[0]; more[k].max = max; more[k].size = tokens(r[1]); chapters(ai(), ""); }, function (e) { VK.toast(P.err(e)); });
    }

    // ---------------------------------------------------------------- questions
    function marked(t, words) {
        var out = "", re = /[^\s.,;:!?()"“”‘’।]+/g, m, at = 0;
        while ((m = re.exec(t))) {
            var w = m[0].toLowerCase(), hit = words.some(function (x) { return x.length > 2 && w.indexOf(x) === 0 && w.length - x.length < 5; });
            out += esc(t.slice(at, m.index)) + (hit ? "<mark>" + esc(m[0]) + "</mark>" : esc(m[0])); at = m.index + m[0].length;
        }
        return out + esc(t.slice(at));
    }
    function answers() {
        var h = "";
        if (reading) h = "<p class='rdg-wait'>You can ask as soon as the whole PDF is read.</p>";
        else asked.forEach(function (q, i) {
            h += "<article class='rdg-qa'><h4 translate='no'>" + esc(q.q) + "</h4>";
            if (q.ai) h += "<div class='rdg-ai'><p translate='no'>" + esc(q.ai.answer) + "</p>" + (q.ai.pages || []).map(pg).join(" ") + "</div>";
            else if (q.busy) h += "<p class='rdg-wait'><i class='fa fa-circle-o-notch fa-spin'></i> <span>The AI is reading the pages that fit…</span></p>";
            if (q.hits.length) h += "<ol class='rdg-hits'>" + q.hits.map(function (x) { return "<li><span translate='no'>" + marked(x.t, q.words) + "</span> " + pg(x.p) + "</li>"; }).join("") + "</ol>";
            else if (!q.ai) h += "<p class='rdg-wait'>Nothing in this PDF answers that in these words. Try other words.</p>";
            if (via() && !q.ai && !q.busy) h += "<button type='button' class='vk-btn vk-btn-light vk-btn-sm' data-rdg-askai='" + i + "'><i class='fa fa-magic'></i> <span>Answer with AI</span> <small translate='no'>" + about(cost(9000, 1, 900)) + "</small></button>";
            h += "</article>";
        });
        $("rdgAnswers").innerHTML = h;
    }
    function ask() {
        var q = $("rdgQ").value.trim(), my = run; if (!q) { VK.toast("Type your question."); $("rdgQ").focus(); return; }
        if (!R) { VK.toast("The PDF is still being read. One moment."); return; }
        send({ "do": "ask", q: q }).then(function (r) { if (my !== run) return; asked.unshift({ q: q, hits: r.hits, words: r.words }); $("rdgQ").value = ""; answers(); body.scrollTop = 0; }, function (e) { VK.toast(P.err(e)); });
    }

    // ================================================================ the AI way
    function via() { return cfg && cfg.via; }
    function tokens(t) { var ind = (t.match(/[\u0600-\u06FF\u0900-\u0DFF]/g) || []).length; return Math.round((t.length - ind) / 3.3 + ind / 1.5); }
    /** Rupees for some text in, a number of calls (each has about 700 tokens of instructions) and what comes out. null = not known. */
    function cost(tin, calls, out) { return cfg && cfg.inPerMillion != null ? ((tin + calls * 700) * cfg.inPerMillion + out * cfg.outPerMillion) / 1e6 : null; }
    function rs(v) { return "₹" + (v < 1 ? Math.max(0.1, Math.ceil(v * 10) / 10).toFixed(1) : Math.ceil(v).toLocaleString("en-IN")); }
    function about(v) { return v == null ? "" : "≈ " + rs(v); }
    var plan = null, asking = false;   // { parts, est } of the whole PDF
    function step(o) {
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        o.documentId = VK.docId || null; o.title = P.title(); o.pages = RD.sizes().length;
        return fetch("/reader/gist/step", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify(o), signal: o.signal })
            .then(function (r) { if (!r.ok) throw new Error("the server answered " + r.status); return r.json(); }).then(function (r) { spent(r.rupees); return r; });
    }
    function okPage(p) { p = p | 0; return p >= 1 && p <= RD.sizes().length ? p : 0; }
    function points(a, p1, p2) { return (Array.isArray(a) ? a : []).filter(function (x) { return x && x.text; }).map(function (x) { var p = okPage(x.page); return { t: String(x.text), p: p && (!p1 || p >= p1 && p <= p2) ? p : p1 && p1 === p2 ? p1 : 0 }; }); }

    function feet() {
        var f = $("rdgFoot"), k = kept(), show = foot;
        if (!show) {
            if (k && (R || reading)) show = "done"; else if (via() && R && R.gist && R.gist.length) show = "offer";
            else if (cfg && !cfg.via && cfg.hasKey && cfg.admin && R) show = "off";
        }
        if (tab === "ask" && show !== "busy" && show !== "sure") show = "";
        f.hidden = !show;
        f.querySelectorAll("[data-rdg-foot]").forEach(function (d) { d.hidden = d.getAttribute("data-rdg-foot") !== show; });
        if (show === "off") f.querySelector('[data-rdg-foot="off"] small').innerHTML = "<span>AI can write this in its own words. It is switched off for your company.</span> <a href='/ai' target='_blank' rel='noopener'>AI help</a>";
        if (show === "offer") { estimate(); $("rdgCost").textContent = plan && plan.est != null ? "Estimated cost: " + rs(plan.est) : ""; }
        if (show === "done") {
            f.querySelector('[data-rdg="free"]').classList.toggle("on", !useAi); f.querySelector('[data-rdg="useAi"]').classList.toggle("on", useAi);
            $("rdgPaid").textContent = k && k.rupees ? "Cost about " + rs(k.rupees) : ""; f.querySelector('[data-rdg="ai"]').hidden = !via() || !R;
        }
    }
    function estimate() {
        if (plan || !R) return; var my = run; plan = {};
        send({ "do": "parts", size: PIECE }).then(function (parts) {
            if (my !== run) return; var tin = 0, out = 0;
            parts.forEach(function (p) { p.tk = tokens(p.text); tin += p.tk; out += 700 + Math.min(p.chapters.length, 12) * 380; });
            // the last step reads the summaries and writes the gist
            plan = { parts: parts, est: cost(tin + out * 0.8, parts.length + 1, out + 2600) }; if (asking) sure(); else feet();
        }, function () { plan = null; });
    }
    function sure() {
        if (!plan || !plan.parts) { asking = true; estimate(); return; }
        asking = false;
        if (plan.est != null && cfg.left != null && plan.est > cfg.left) { VK.toast("This would cost about " + rs(plan.est) + ", and only " + (cfg.left < 1 ? "₹0" : "₹" + Math.floor(cfg.left).toLocaleString("en-IN")) + " is left of your company's limit for this month.", "error"); return; }
        $("rdgSure").innerHTML = "<span>The text of the whole PDF goes to the AI service.</span> " + (plan.est != null ? "<b>Estimated cost: " + rs(plan.est) + "</b>" : "<span>The cost depends on your AI service.</span>");
        foot = "sure"; feet();
    }
    function startAi() {
        var parts = plan.parts, my = run, at = 0, done = 0, paid = 0, chap = {}, stopped = false, first = true, lang = (panel.querySelector('[name="rdgLang"]') || {}).value || "", ctl = window.AbortController ? new AbortController() : null;
        if (lang === "own") lang = "";
        foot = "busy"; feet(); say();
        stopAi = function () { stopped = true; stopAi = null; foot = ""; if (ctl) ctl.abort(); };
        function say() { $("rdgBusy").textContent = done < parts.length ? "AI is reading part " + (done + 1) + " of " + parts.length : "AI is writing the gist…"; }
        function gone() { return stopped || my !== run; }
        /** One step, tried again twice when the service is busy. */
        function call(o, tries) {
            if (gone()) return Promise.reject(new Error("stopped"));
            o.language = lang; o.first = first; first = false; if (ctl) o.signal = ctl.signal;
            return step(o).then(function (r) {
                paid += +r.rupees || 0; if (r.ok) return r.data;
                if (tries < 2 && /busy|problem just now|reached|come out right/i.test(r.error || "")) return new Promise(function (go) { setTimeout(go, 4000 * (tries + 1)); }).then(function () { return call(o, tries + 1); });
                throw new Error(r.error || "The AI didn't answer.");
            });
        }
        function name(id) { return R.chapters.filter(function (c) { return c.id === id; })[0] || { id: id, title: "", p1: 0, p2: 0 }; }
        function one() {
            if (gone() || at >= parts.length) return Promise.resolve();
            var i = at++, p = parts[i];
            return call({ kind: "part", text: p.text }, 0).then(function (d) {
                (d && d.chapters || []).forEach(function (c) {
                    var id = p.chapters.indexOf(c.id) >= 0 ? c.id : p.chapters.length === 1 ? p.chapters[0] : -1; if (id < 0) return;
                    (chap[id] = chap[id] || []).push({ i: i, s: String(c.summary || ""), p: points(c.points, p.p1, p.p2) });
                });
                done++; if (!gone()) say(); return one();
            });
        }
        return Promise.all([one(), one(), one()]).then(function () {
            if (gone()) return;
            var list = Object.keys(chap).map(Number).sort(function (a, b) { return a - b; }).map(function (id) {
                var c = name(id), got = chap[id].sort(function (a, b) { return a.i - b.i; }), pts = []; got.forEach(function (g) { pts = pts.concat(g.p); });
                return { id: id, title: c.title, own: c.own, p1: c.p1, p2: c.p2, summary: got.map(function (g) { return g.s; }).join(" "), points: pts };
            });
            if (!list.length) throw new Error("The AI gave an empty answer. Try again.");
            var most = 8, text;
            do { text = list.map(function (c) { return "## " + (c.title || "Pages " + c.p1 + " to " + c.p2) + " [Page " + c.p1 + "]\n" + c.summary + "\n" + c.points.slice(0, most).map(function (x) { return "- " + x.t + (x.p ? " [Page " + x.p + "]" : ""); }).join("\n"); }).join("\n\n"); most--; } while (text.length > 150000 && most >= 0);
            return call({ kind: "whole", text: text.slice(0, 155000) }, 0).then(function (d) {
                if (gone()) return;
                var g = (d.gist || []).map(String).filter(Boolean); if (!g.length) throw new Error("The AI gave an empty answer. Try again.");
                var s = RD.state(), old = kept();
                s.gist = { v: 1, of: stamp(), gist: g, points: points(d.points), chapters: list, deep: old && old.deep || {}, rupees: Math.round(paid * 100) / 100, by: VK.me || "", at: new Date().toISOString(), lang: lang };
                useAi = true; stopAi = null; foot = ""; RD.changed(); paint(); VK.toast("The AI summary is ready. It is saved with this file.", "success");
            });
        }).then(null, function (e) {
            if (stopped || my !== run) return; if (ctl) { stopped = true; ctl.abort(); } stopAi = null; foot = ""; feet(); VK.toast(P.err(e), "error");
        });
    }
    function explain(k) {
        var ft = k.split("-"), my = run, c = part(+ft[0], +ft[1]); deepBusy[k] = 1; chapters(ai(), "");
        send({ "do": "text", from: c.from, to: c.to }).then(function (text) {
            var bits = []; while (text.length > DEEP) { var cut = text.lastIndexOf("\n[Page ", DEEP); if (cut < DEEP / 2) cut = DEEP; bits.push(text.slice(0, cut)); text = text.slice(cut); } bits.push(text);
            var out = { paragraphs: [], points: [] }, chain = Promise.resolve();
            bits.forEach(function (b, i) { chain = chain.then(function () { return step({ kind: "deep", text: b, first: !i, language: (kept() || {}).lang || "" }); }).then(function (r) { if (!r.ok) throw new Error(r.error); out.paragraphs = out.paragraphs.concat((r.data.paragraphs || []).map(String)); out.points = out.points.concat(points(r.data.points)); }); });
            return chain.then(function () { return out; });
        }).then(function (out) {
            delete deepBusy[k]; if (my !== run) return;
            var s = RD.state(); if (!kept()) { s.gist = { v: 1, of: stamp(), deep: {} }; } s.gist.deep = s.gist.deep || {}; s.gist.deep[k] = out; RD.changed(); chapters(ai(), "");
        }).then(null, function (e) { delete deepBusy[k]; if (my !== run) return; chapters(ai(), ""); VK.toast(P.err(e), "error"); });
    }
    function spent(v) { if (cfg && cfg.left != null) cfg.left = Math.max(0, cfg.left - (+v || 0)); }
    function askAi(i) {
        var q = asked[i], my = run; if (!q) return; q.busy = true; answers();
        send({ "do": "passages", q: q.q, size: 26000 }).then(function (text) { return step({ kind: "ask", text: text, question: q.q, first: true }); }).then(function (r) {
            q.busy = false; if (my !== run) return; if (!r.ok) throw new Error(r.error);
            q.ai = { answer: String(r.data.answer || ""), pages: (r.data.pages || []).map(okPage).filter(function (p, n, a) { return p && a.indexOf(p) === n; }) }; answers();
        }).then(null, function (e) { q.busy = false; if (my !== run) return; answers(); VK.toast(P.err(e), "error"); });
    }

    // ================================================================ out of the panel: copy, a document, the page
    function mayCopy() { if (!cfg || cfg.copy !== false) return true; VK.toast("This file's label doesn't allow copying text out.", "error"); return false; }
    function T(s) { return VK.t ? VK.t(s) : s; }
    function pno(x) { return x.p ? " (" + T("Page " + x.p) + ")" : ""; }
    function asText() {
        var a = ai(), out = [], add = function (h, l) { if (l && l.length) out.push(T(h) + "\n" + l.join("\n")); }, dot = function (x) { return "• " + x.t + pno(x); };
        if (!a && !(R && R.gist && R.gist.length)) return "";
        out.push(P.title());
        add("Gist", a ? a.gist.map(function (t) { return "• " + t; }) : R.gist.map(dot)); add("Key points", (a ? a.points : R.points).map(dot));
        if (R && R.gist && R.gist.length) { add("Duties and time limits", R.duties.map(dot)); ["Dates", "Amounts", "Names"].forEach(function (k) { add(k, R[k.toLowerCase()].map(function (x) { return "• " + x.t + pno(x) + ": " + x.a; })); }); }
        (a ? a.chapters : R.chapters).forEach(function (c) { out.push((c.title ? c.own ? T(c.title) : c.title : T("Pages " + c.p1 + " to " + c.p2)) + "\n" + (a ? c.summary + "\n" + c.points.map(dot).join("\n") : c.short.map(dot).join("\n"))); });
        return out.join("\n\n");
    }
    /** Goes to a page and shows the sentence there for a moment. */
    function go(n, text) {
        if (document.documentElement.classList.contains("vk-phone")) show(false);
        RD.goTo(n, Math.abs(n - RD.cur()) > 3); var want = text ? text.replace(/[\s…]+/g, "").toLowerCase() : "", left = 14; if (want.length < 12) return;
        (function look() {
            var el = RD.pageEls()[n - 1], sp = el ? el.querySelectorAll(".textLayer span") : [];
            if (!sp.length) { if (left-- > 0) setTimeout(look, 250); return; }
            var all = "", at = []; [].forEach.call(sp, function (s) { var t = s.children.length ? "" : s.textContent.replace(/\s+/g, "").toLowerCase(); at.push(all.length); all += t; });
            var i = all.indexOf(want), len = want.length; if (i < 0) { len = Math.min(24, want.length); i = all.indexOf(want.slice(0, len)); len = i < 0 ? 0 : Math.min(want.length, all.length - i); }
            if (i < 0) return; var firstEl = null;
            [].forEach.call(sp, function (s, k) { var a = at[k], b = k + 1 < at.length ? at[k + 1] : all.length; if (b > a && b > i && a < i + len) { s.classList.add("rdg-flash"); firstEl = firstEl || s; setTimeout(function () { s.classList.remove("rdg-flash"); }, 4500); } });
            if (firstEl && firstEl.scrollIntoView) firstEl.scrollIntoView({ block: "center", behavior: "smooth" });
        })();
    }

    // ================================================================ opening, closing, clicks
    var fitted = 0;
    /** The pages get narrower beside the panel: a page that no longer fits is fitted again, and fitted back when the panel closes. */
    function refit() {
        setTimeout(function () {
            if (document.documentElement.classList.contains("vk-phone") || getComputedStyle(panel).position === "absolute") return;
            var v = $("viewer"), el = RD.pageEls()[0]; if (!v || !el) return;
            if (panel.hidden ? fitted && fitted === VK.zoom : fitted && fitted === VK.zoom || el.offsetWidth > v.clientWidth) { RD.fitWidth(); fitted = panel.hidden ? 0 : VK.zoom; }
        }, 40);
    }
    function show(on) { if (panel.hidden === !on) return; panel.hidden = !on; refit(); }
    function pick(t) {
        tab = t; panel.querySelectorAll(".rdg-tabs [data-rdg-tab]").forEach(function (b) { b.setAttribute("aria-selected", b.getAttribute("data-rdg-tab") === t ? "true" : "false"); });
        body.querySelectorAll("[data-rdg-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-rdg-pane") !== t; }); body.scrollTop = 0; feet();
    }
    VK.on("ai", function (which) {
        if (!P.need()) return;
        fetch("/reader/gist/config" + (VK.docId ? "?documentId=" + VK.docId : ""), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (c) { var was = via(); cfg = c && c.ok ? c : cfg; if (via() !== was) plan = null; paint(); }, function () { });
        show(true); pick(which === "ask" ? "ask" : "gist"); if (!R && !reading) read(); else paint();
        if (which === "ask") setTimeout(function () { $("rdgQ").focus(); }, 80);
    });
    RD.on("loaded", function () {
        asking = false;
        // the PDF was opened or changed: an old summary may hold words that were just blacked out, so it goes
        var s = RD.state(); if (s.gist && s.gist.of !== stamp()) delete s.gist;
        run++; R = null; plan = null; reading = false; openCh = {}; more = {}; if (stopAi) stopAi(); foot = "";
        if (!panel.hidden) read(); else if (worker) { worker.terminate(); worker = null; waits = {}; }
    });
    var acts = {
        close: function () { show(false); }, wide: function () { panel.classList.toggle("wide"); refit(); }, ask: ask,
        copy: function () { if (!mayCopy()) return; var t = asText(); if (!t) { VK.toast("The summary isn't ready yet."); return; } navigator.clipboard.writeText(t).then(function () { VK.toast("Copied."); }, function () { VK.toast("Your browser didn't allow copying."); }); },
        pages: function () { if (!mayCopy()) return; var t = asText(); if (!t) { VK.toast("The summary isn't ready yet."); return; } P.textToPages(t, P.title() + " (" + T("Summary") + ")"); },
        ai: sure, aiNo: function () { foot = ""; feet(); }, aiYes: startAi, aiStop: function () { if (stopAi) stopAi(); feet(); VK.toast("Stopped. What the AI already read still counts towards the cost."); },
        free: function () { useAi = false; paint(); }, useAi: function () { useAi = true; paint(); }
    };
    panel.addEventListener("click", function (e) {
        var x;
        if ((x = e.target.closest("[data-page]"))) { var row = x.closest("li"), sp = row && row.querySelector("[translate='no']"); go(+x.getAttribute("data-page"), ai() && !x.closest(".rdg-hits,.rdg-facts") ? "" : row && row.closest(".rdg-facts") ? "" : sp ? sp.textContent : ""); return; }
        if ((x = e.target.closest("[data-rdg-tab]"))) { pick(x.getAttribute("data-rdg-tab")); return; }
        if ((x = e.target.closest("[data-rdg-explain]"))) { explain(x.getAttribute("data-rdg-explain")); return; }
        if ((x = e.target.closest("[data-rdg-askai]"))) { askAi(+x.getAttribute("data-rdg-askai")); return; }
        if ((x = e.target.closest("[data-rdg-more]"))) { var ft = x.getAttribute("data-rdg-more").split("-"), k = ft.join("-"); fetchDeep(part(+ft[0], +ft[1]), more[k].max * 2); return; }
        if ((x = e.target.closest("[data-rdg-open]"))) toggle(x.closest(".rdg-ch"));
        else if ((x = e.target.closest("[data-rdg]"))) acts[x.getAttribute("data-rdg")]();
    });
    function toggle(el) {
        var c = part(+el.getAttribute("data-from"), +el.getAttribute("data-to")), k = c.from + "-" + c.to;
        openCh[k] = !openCh[k]; if (openCh[k] && !more[k]) fetchDeep(c, el.classList.contains("sub") ? 5 : 10); chapters(ai(), "");
    }
    panel.addEventListener("keydown", function (e) {
        if (e.target === $("rdgQ") && e.key === "Enter") { e.preventDefault(); ask(); }
        else if (e.key === "Escape") { e.stopPropagation(); show(false); }
        else if ((e.key === "Enter" || e.key === " ") && e.target.getAttribute && e.target.hasAttribute("data-rdg-open") && e.target.nodeName !== "BUTTON") { e.preventDefault(); toggle(e.target.closest(".rdg-ch")); }
    });
})();

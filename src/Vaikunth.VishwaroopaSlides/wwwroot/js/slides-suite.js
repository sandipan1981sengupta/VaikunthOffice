/* Vishwaroopa Slides · live polls, the phone as a remote, a document made into slides, links that tell who looked, the company's look.
   Server: SlidesSuiteController and RemoteHub. Uses VK.suite, which loads after this file. ES5. */
(function () {
    "use strict";
    var SL = window.SL, VK = window.VK; if (!SL || !VK) return; var on = VK.on;
    function $(id) { return document.getElementById(id); }
    function esc(s) { return VK.suite.esc(s); }
    function deck() { return SL.deck; }
    function win(o) { o.cls = "vks-win " + (o.cls || ""); return VK.splitWindow(o); }
    function shut(id) { var d = $(id); if (d && d.open) d.close(); }
    function loadQr() { return window.qrcode ? Promise.resolve() : VK.loadScript("/_content/Vaikunth.UI/addins/lib/qrcode.js"); }
    function qr(url) { var q = window.qrcode(0, "M"); q.addData(url); q.make(); return q; }
    function qrSvg(url) { return qr(url).createSvgTag({ cellSize: 6, margin: 12, scalable: true }); }
    function qrPng(url) { var q = qr(url), n = q.getModuleCount(), k = Math.ceil(560 / (n + 4)), c = document.createElement("canvas"), x, y; c.width = c.height = k * (n + 4); var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#000"; for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect((x + 2) * k, (y + 2) * k, k, k); return c.toDataURL("image/png"); }
    function copy(id) { var i = $(id); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).catch(function () { document.execCommand("copy"); }).then(function () { VK.toast("Link copied.", "success"); }); }
    function put(slides, at) { SL.stopEdit(); SL.mark(); [].splice.apply(deck().slides, [at, 0].concat(slides)); SL.cur = at; SL.sel = []; SL.draw(); SL.changed(); if (SL.refresh) SL.refresh(); }
    function title(html) { return { kind: "text", role: "title", x: 6, y: 6, w: 88, h: 14, fontSize: 40, html: html }; }
    function make(layout, boxes, notes) { var s = SL.makeSlide(layout); if (boxes) { s.boxes = boxes; boxes.forEach(function (b) { b.id = SL.uid(); b.rot = 0; b.opacity = 1; b.html = b.html || ""; }); } s.notes = notes || ""; return s; }

    // ============================================================ live poll
    var READY = { blank: ["", ["", ""]], yesno: ["Do you agree?", ["Yes", "No", "Not sure"]], rate: ["How useful was this session?", ["Very useful", "Useful", "A little", "Not useful"]], pace: ["How is the speed?", ["Too slow", "Just right", "Too fast"]] };
    on("livePoll", function () {
        VK.suite.saveFirst().then(function () { return VK.suite.get("/slides/suite/polls/" + VK.docId); }).then(function (l) {
            shut("slPoll");
            win({ id: "slPoll", icon: "bar-chart", width: 700, title: "Live poll", sub: "People scan the code on your slide and vote on their phones. The bars grow while you present.", tip: "Nobody has to install or sign in to anything. Votes carry no names.",
                body: (l.length ? "<div class='vks-list'>" + l.map(function (p) { return "<div class='vks-row'><i class='fa fa-bar-chart'></i><span><b>" + esc(p.question) + "</b><small>" + p.people + (p.people === 1 ? " person" : " people") + " voted · " + (p.open ? "voting is open" : "voting is closed") + "</small></span><button type='button' class='vk-btn vk-btn-light' data-cmd='pollOpen' data-arg='" + esc(p.id) + "|" + (p.open ? 0 : 1) + "'>" + (p.open ? "Close" : "Open") + "</button><button type='button' class='vk-btn vk-btn-light' data-cmd='pollClear' data-arg='" + esc(p.id) + "'>Clear votes</button></div>"; }).join("") + "</div>" : "") +
                    "<label class='vk-field'>Question<input type='text' id='plQ' maxlength='300' placeholder='What should we build first?'></label><label class='vk-field'>Answers, one on each line (up to 10)<textarea id='plO' rows='5' placeholder='Mobile app&#10;New website&#10;Better reports'></textarea></label>" +
                    "<label class='vk-check'><input type='checkbox' id='plMany'><span class='vk-check-box'></span><span class='vk-check-text'>People may pick more than one</span></label><div class='sls-ready'><span class='vks-muted'>Ready questions:</span> <button type='button' class='sls-chip' data-cmd='pollReady' data-arg='yesno'>Yes or no</button><button type='button' class='sls-chip' data-cmd='pollReady' data-arg='rate'>Rate the session</button><button type='button' class='sls-chip' data-cmd='pollReady' data-arg='pace'>Speed</button></div>",
                foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='pollMake'><i class='fa fa-plus'></i> Add the poll slide</button>" });
            if (!l.length) $("plQ").focus();
        }).catch(VK.suite.fail);
    });
    on("pollReady", function (k) { $("plQ").value = READY[k][0]; $("plO").value = READY[k][1].join("\n"); });
    on("pollMake", function () {
        Promise.all([loadQr(), VK.suite.post("/slides/suite/polls/save", { documentId: VK.docId, poll: { question: $("plQ").value, options: $("plO").value.split("\n"), many: $("plMany").checked } })]).then(function (a) {
            var r = a[1]; if (!r.ok) { VK.toast(r.error, "warning"); return; }
            var s = make("titleOnly", [title(esc(r.question)),
                { kind: "chart", poll: r.id, x: 6, y: 24, w: 56, h: 64, fontSize: 20, alt: "Votes", chart: { type: "bar", title: "", labels: r.options, series: [{ name: "Votes", values: r.options.map(function () { return 0; }) }], legend: false, opt: { legend: "none", labels: "end", gridH: false, axisY: false } } },
                { kind: "image", src: qrPng(r.url), x: 69, y: 25, w: 24, h: 24 * SL.W() / SL.H, fontSize: 16, alt: "Scan to vote" },
                { kind: "text", x: 64, y: 26 + 24 * SL.W() / SL.H, w: 34, h: 15, fontSize: 18, align: "center", html: "<b>Scan to vote</b>" }]);
            s.boxes[3].pollCount = r.id; put([s], SL.cur + 1); $("slPoll").close(); VK.toast("The poll is on a new slide. Start the show and ask people to scan.", "success");
            if (/\/\/(localhost|127\.)/.test(r.url)) VK.toast("Phones can't open “localhost”. Use your site's address, or set Suite:PublicBaseUrl.", "warning");
        }).catch(VK.suite.fail);
    });
    on("pollOpen", function (a) { a = a.split("|"); VK.suite.post("/slides/suite/polls/open", { documentId: VK.docId, id: a[0], open: a[1] === "1" }).then(function () { VK.handlers.livePoll(); }).catch(VK.suite.fail); });
    on("pollClear", function (id) { SL.confirm("Clear the votes?", "Every vote of this poll is deleted. This can't be undone.", "Clear", function () { VK.suite.post("/slides/suite/polls/clear", { documentId: VK.docId, id: id }).then(function () { return fill(true); }).then(function () { VK.handlers.livePoll(); }).catch(VK.suite.fail); }); });
    function polls(s) { return s.boxes.filter(function (b) { return b.kind === "chart" && b.poll; }); }
    /** Puts the newest votes in the charts. now: also when nobody presents. */
    function fill(now) {
        var all = []; deck().slides.forEach(function (s) { polls(s).forEach(function (b) { all.push({ s: s, b: b }); }); }); if (!all.length || !VK.docId) return Promise.resolve(false);
        return VK.suite.get("/slides/suite/polls/" + VK.docId).then(function (l) {
            var dif = false; all.forEach(function (x) {
                var p = l.filter(function (q) { return q.id === x.b.poll; })[0]; if (!p) return; var se = x.b.chart.series[0]; if (JSON.stringify(se.values) === JSON.stringify(p.votes)) return;
                dif = true; se.values = p.votes; x.s.boxes.forEach(function (c) { if (c.pollCount === p.id) c.html = "<b>Scan to vote</b><br>" + p.people + (p.people === 1 ? " vote" : " votes"); });
                if (SL.showing()) [].forEach.call(document.querySelectorAll("#showStage .sl-box[data-id='" + x.b.id + "'], #pvNow .sl-box[data-id='" + x.b.id + "']"), function (el) { swap(el, x.b, x.s); });
                x.s.boxes.forEach(function (c) { if (c.pollCount === p.id && SL.showing()) [].forEach.call(document.querySelectorAll("#showStage .sl-box[data-id='" + c.id + "']"), function (el) { swap(el, c, x.s); }); });
            });
            if (dif) { SL.changed(); if (!SL.showing() && now) SL.draw(); } return dif;
        });
    }
    function swap(el, b, s) { var t = document.createElement("div"); t.innerHTML = SL.boxHtml(b, s.boxes.indexOf(b), "show", s); var n = t.firstChild; if (n) el.innerHTML = n.innerHTML; }
    SL.pollFill = fill; var pollT = null;
    SL.onShowEnter = (function (prev) { return function (idx) { if (prev) prev.apply(this, arguments); clearInterval(pollT); if (polls(deck().slides[idx]).length) { fill().catch(function () { }); pollT = setInterval(function () { fill().catch(function () { }); }, 1500); } send(); }; })(SL.onShowEnter);
    SL.onShowEnd = (function (prev) { return function () { if (prev) prev.apply(this, arguments); clearInterval(pollT); setTimeout(function () { send(); fill(true).catch(function () { }); }, 60); }; })(SL.onShowEnd);

    // ============================================================ the phone as a remote
    var hub = null, token = null, url = "", phones = 0, t0 = 0;
    function plain(s) { var d = document.createElement("div"); d.innerHTML = s || ""; return (d.textContent || "").trim(); }
    function state() {
        var i = SL.showInfo && SL.showInfo(), name = (document.querySelector("#docTitle,.vk-doc-title,[data-doc-title]") || {}).value || document.title.split(/[|·]/)[0].trim(); if (!i) { t0 = 0; return { on: false, deck: name }; } if (!t0) t0 = Date.now();
        var s = deck().slides[i.idx], nx = null; for (var k = i.idx + 1; k < deck().slides.length && !nx; k++) if (!deck().slides[k].hidden) nx = deck().slides[k];
        return { on: true, deck: name, no: i.pos + 1, of: i.count, ended: i.ended, title: SL.slideTitle(s).slice(0, 300), notes: String(s.notes || "").slice(0, 7000), next: nx && i.pos + 1 < i.count ? SL.slideTitle(nx).slice(0, 200) : "", t0: Date.now() - t0 };
    }
    var sendT = 0; function send() { if (!hub || !token) return; clearTimeout(sendT); sendT = setTimeout(function () { hub.invoke("State", JSON.stringify(state())).catch(function () { }); }, 50); }
    function dot(x, y) {
        var L = document.querySelector("#showStage .sl-layer:last-child"), d = $("slsDot"); if (!L) return; if (!d) { d = document.createElement("div"); d.id = "slsDot"; d.className = "sls-dot"; SL.showEl().appendChild(d); }
        var r = L.getBoundingClientRect(), h = SL.showEl().getBoundingClientRect(); d.hidden = false; d.style.left = r.left - h.left + r.width * x / 100 + "px"; d.style.top = r.top - h.top + r.height * y / 100 + "px";
    }
    function key(k) { document.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); }
    function obey(c) {
        var m; if (!SL.showing()) { if (c === "next" || c === "start") { shut("slRemote"); SL.startShow({ from: "current" }); } return; }
        if ((m = /^pointer:([\d.]+),([\d.]+)$/.exec(c))) { dot(+m[1], +m[2]); return; } if (c === "pointerOff") { if ($("slsDot")) $("slsDot").hidden = true; return; }
        if (c === "next") key("ArrowRight"); else if (c === "prev") key("ArrowLeft"); else if (c === "black") key("b"); else if (c === "end") SL.endShow(); else if (c === "first") key("Home"); send();
    }
    function connect() {
        if (hub) return Promise.resolve();
        return VK.loadScript("/_content/Vaikunth.UI/lib/signalr/signalr.min.js").then(function () {
            var c = new signalR.HubConnectionBuilder().withUrl("/hubs/remote").withAutomaticReconnect([0, 1000, 2000, 5000, 10000, 10000, 30000, 30000]).configureLogging(signalR.LogLevel.None).build();
            c.on("cmd", obey); c.on("phone", function () { phones++; send(); var w = $("slRemoteOn"); if (w) { w.className = "vks-stat ok"; w.textContent = "Phone connected"; } VK.toast("Your phone is connected. Press Next on it to start.", "success"); });
            c.onreconnected(function () { c.invoke("Open", token).then(function (t) { token = t; send(); }); }); c.onclose(function () { hub = null; token = null; phones = 0; });
            return c.start().then(function () { return c.invoke("Open", token); }).then(function (t) { hub = c; token = t; });
        });
    }
    on("phoneRemote", function () {
        Promise.all([loadQr(), connect(), VK.suite.get("/slides/suite/remote")]).then(function (a) {
            url = a[2].url + token; send(); shut("slRemote");
            win({ id: "slRemote", icon: "mobile", width: 620, title: "Your phone as a remote", sub: "Scan the code. Your phone shows the notes and has Next, Back, a black screen and a pointer.", tip: "The phone and the computer don't have to be on the same Wi-Fi. Keep the code to yourself: anyone who has it can move your slides.",
                body: "<div class='vks-qr'>" + qrSvg(url) + "<div style='flex:1;min-width:0'><ol class='sls-steps'><li>Open the camera on your phone and scan the code.</li><li>Press <b>Next</b> on the phone. The show starts here.</li><li>Tap the time on the phone to start it again from zero.</li></ol><div class='vks-link' style='margin:12px 0'><input type='text' id='slRemoteUrl' readonly value='" + esc(url) + "'><button type='button' class='vk-btn vk-btn-light' data-cmd='remoteCopy'><i class='fa fa-copy'></i> Copy</button></div><span id='slRemoteOn' class='vks-stat " + (phones ? "ok'>Phone connected" : "'>Waiting for your phone") + "</span></div></div>" + (/\/\/(localhost|127\.)/.test(url) ? "<p class='vks-muted'><i class='fa fa-info-circle'></i> This address only works on this computer. Open Vaikunth Desk by its real address, or set Suite:PublicBaseUrl.</p>" : ""),
                foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='remoteStop'>Disconnect</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='remoteShow'><i class='fa fa-play'></i> Start the show</button>" });
        }).catch(VK.suite.fail);
    });
    on("remoteCopy", function () { copy("slRemoteUrl"); });
    on("remoteShow", function () { shut("slRemote"); SL.startShow({ from: "current" }); });
    on("remoteStop", function () { var c = hub; hub = null; shut("slRemote"); if (c) c.invoke("Close").catch(function () { }).then(function () { c.stop(); }); token = null; phones = 0; VK.toast("The phone is disconnected.", "success"); });
    // the end screen, black screen and click-by-click steps don't change the slide, so the phone hears of them here
    document.addEventListener("keyup", function () { if (hub && SL.showing()) send(); }); document.addEventListener("click", function () { if (hub && SL.showing()) setTimeout(send, 80); }, true);

    // ============================================================ a document becomes slides
    function words(s) { return s ? s.split(/\s+/).length : 0; }
    /** Shortens a paragraph to its first sentence, and that to about 22 words at a natural stop. */
    function point(t) {
        t = t.replace(/\s+/g, " ").trim(); var m = /^(.{12,}?[.!?।])(?=\s+[^a-z\d]|$)/.exec(t), a = m && !/\b(Mr|Mrs|Ms|Dr|No|Rs|St|vs|etc|e\.g|i\.e)\.$/.test(m[1]) ? m[1] : t; a = a.replace(/[.।]$/, "");
        if (words(a) > 22) { var w = a.split(" ").slice(0, 22).join(" "), cut = Math.max(w.lastIndexOf(","), w.lastIndexOf(";"), w.lastIndexOf(" - "), w.lastIndexOf(":")); a = cut > 40 ? w.slice(0, cut) : w + "…"; } return a;
    }
    /** html of a document → slides. o: { full: keep whole paragraphs, agenda, notes } */
    SL.docSlides = function (html, name, o) {
        o = o || {}; var box = new DOMParser().parseFromString("<body>" + (html || "") + "</body>", "text/html").body; [].forEach.call(box.querySelectorAll("script,style,.pg-toc,[data-toc],.brand-letterhead,[data-letterhead],.pg-comment,del"), function (x) { x.parentNode.removeChild(x); });
        var secs = [], cur = null, docTitle = "", sub = "", parent = "";
        function sec(t, lvl) { cur = { title: t, lvl: lvl, up: lvl > 1 ? parent : "", items: [], notes: [], pics: [], tables: [] }; if (lvl === 1) parent = t; secs.push(cur); }
        function add(t, lvl, whole, head) { if (!t) return; if (!cur) sec(docTitle || name, 1); cur.items.push({ t: t, l: lvl || 0, h: head }); if (whole && whole !== t) cur.notes.push(whole); }
        function txt(el) { return (el.textContent || "").replace(/\s+/g, " ").trim(); }
        function pics(el) { [].forEach.call(el.tagName === "IMG" ? [el] : el.querySelectorAll("img"), function (i) { if (!i.getAttribute("src") || (+i.getAttribute("width") || 999) < 40) return; if (!cur) sec(docTitle || name, 1); cur.pics.push({ src: i.getAttribute("src"), alt: i.alt || "" }); }); }
        function list(ul, l) { [].forEach.call(ul.children, function (li) { if (li.tagName !== "LI") return; var c = li.cloneNode(true); [].forEach.call(c.querySelectorAll("ul,ol"), function (x) { x.parentNode.removeChild(x); }); var t = txt(c); add(o.full ? t : point(t), l, t); [].forEach.call(li.children, function (x) { if (/^(UL|OL)$/.test(x.tagName)) list(x, Math.min(2, l + 1)); }); }); }
        function walk(el) {
            [].forEach.call(el.childNodes, function (n) {
                if (n.nodeType === 3) { var s = n.nodeValue.replace(/\s+/g, " ").trim(); if (s) add(o.full ? s : point(s), 0, s); return; } if (n.nodeType !== 1) return; var g = n.tagName, t = txt(n), cl = " " + n.className + " ";
                if (/^H[1-6]$/.test(g) || / (doc-title|s-title|title) /i.test(cl)) { if (!t) return; if (!docTitle && !secs.length && (g === "H1" || !/^H/.test(g))) { docTitle = t; return; } var lv = /^H/.test(g) ? +g.charAt(1) : 1; if (lv >= 4 || (lv === 3 && cur && cur.items.length < 4)) add(t, 0, "", true); else sec(t, lv); return; }
                if (/^(UL|OL)$/.test(g)) { list(n, 0); return; }
                if (g === "TABLE") { if (!cur) sec(docTitle || name, 1); cur.tables.push([].map.call(n.rows, function (r) { return [].map.call(r.cells, txt); }).filter(function (r) { return r.join("").length; })); return; }
                if (/^(DIV|SECTION|ARTICLE|FIGURE|BLOCKQUOTE|MAIN)$/.test(g) && n.querySelector("p,h1,h2,h3,h4,ul,ol,table,div")) { walk(n); return; }
                pics(n); if (g === "HR" || !t) return; if (docTitle && !sub && !secs.length && t.length < 120) { sub = t; return; }
                add(o.full ? t : point(t), 0, t);
            });
        }
        walk(box);
        var out = [], first = SL.makeSlide("title"); first.boxes[0].html = esc(docTitle || name || "Presentation"); first.boxes[1].html = esc(sub); out.push(first);
        var tops = secs.filter(function (s) { return s.title !== docTitle; }).map(function (s) { return s.lvl <= 1 || !secs.some(function (q) { return q.lvl === 1 && q.title !== docTitle; }) ? s.title : ""; }).filter(Boolean);
        if (o.agenda && tops.length > 2) { var ag = SL.makeSlide("agenda"); ag.boxes[0].html = "What we cover"; ag.boxes[1].html = "<ul>" + tops.slice(0, 9).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"; out.push(ag); }
        /** points as lists: headings stand alone, deeper points sit in a list of their own */
        function bullets(p) { var h = "", lv = -1; p.forEach(function (it) { if (it.h) { while (lv >= 0) { h += "</ul>"; lv--; } h += "<div><b>" + esc(it.t) + "</b></div>"; return; } var l = lv < 0 ? 0 : Math.min(it.l, lv + 1); while (lv > l) { h += "</ul>"; lv--; } while (lv < l) { h += "<ul>"; lv++; } h += "<li>" + esc(it.t) + "</li>"; }); while (lv >= 0) { h += "</ul>"; lv--; } return h; }
        secs.forEach(function (s, si) {
            var empty = !s.items.length && !s.pics.length && !s.tables.length; if (empty) { if (secs[si + 1] && secs[si + 1].lvl > s.lvl) { var x = SL.makeSlide("section"); x.boxes[0].html = esc(s.title); out.push(x); } return; }
            var parts = [], cur2 = [], weight = 0, lim = s.pics.length ? 6 : 8; s.items.forEach(function (it, i) { var w = Math.max(1, Math.ceil(it.t.length / (s.pics.length ? 34 : 68))); if (cur2.length && (weight + w > lim || (it.h && weight > lim - 3))) { parts.push(cur2); cur2 = []; weight = 0; } cur2.push(it); weight += w; }); if (cur2.length) parts.push(cur2);
            if (parts.length > 1 && parts[parts.length - 1].length === 1 && !parts[parts.length - 1][0].h && parts[parts.length - 2].length > 3) parts[parts.length - 1].unshift(parts[parts.length - 2].pop());
            var pics2 = s.pics.slice(), noted = false;
            parts.forEach(function (p, i) { var pic = pics2.shift(), sl = SL.makeSlide(pic ? "picture" : "content"); sl.boxes[0].html = esc(s.title + (i ? " (" + (i + 1) + ")" : "")); sl.boxes[1].html = bullets(p); if (pic) { sl.boxes[2].src = pic.src; sl.boxes[2].alt = pic.alt; sl.boxes[2].fit = "contain"; } if (o.notes !== false && !noted) { sl.notes = s.notes.join("\n\n").slice(0, 6000); noted = true; } out.push(sl); });
            pics2.forEach(function (pic) { var sl = SL.makeSlide("titleOnly"); sl.boxes[0].html = esc(s.title); sl.boxes.push({ id: SL.uid(), kind: "image", src: pic.src, alt: pic.alt, fit: "contain", x: 15, y: 23, w: 70, h: 70, html: "", fontSize: 16, rot: 0, opacity: 1 }); out.push(sl); });
            s.tables.forEach(function (rows) {
                if (!rows.length) return; var head = rows[0].slice(0, 8), body = rows.slice(1), k; if (!body.length) body = [[]];
                for (k = 0; k < body.length; k += 8) { var some = [head].concat(body.slice(k, k + 8)).map(function (r) { return head.map(function (_, c) { return r[c] || ""; }); }), sl = SL.makeSlide("titleOnly"); sl.boxes[0].html = esc(s.title + (k ? " (" + (k / 8 + 1) + ")" : "")); sl.boxes.push({ id: SL.uid(), kind: "table", x: 6, y: 24, w: 88, h: Math.min(68, some.length * 8), fontSize: head.length > 5 ? 14 : 18, tableStyle: "acc", rot: 0, opacity: 1, html: "<table><tbody>" + some.map(function (r, i) { return "<tr>" + r.map(function (c) { return (i ? "<td>" : "<th>") + esc(c) + (i ? "</td>" : "</th>"); }).join("") + "</tr>"; }).join("") + "</tbody></table>" }); out.push(sl); }
            });
        });
        return out;
    };
    function isNew() { var s = deck().slides; return s.length === 1 && s[0].boxes.every(function (b) { return !plain(b.html) && !b.src && !b.chart; }); }
    on("docToDeck", function (id) {
        VK.suite.get("/suite/files?app=Pages").then(function (l) {
            shut("slDoc"); if (!l.length) { VK.toast("You have no Akshara Pages documents yet.", "info"); return; }
            win({ id: "slDoc", icon: "magic", width: 620, title: "Make slides from a document", sub: "Headings become slides, paragraphs become short points, and tables and pictures come along.", tip: "The whole paragraphs go into the speaker notes, so nothing is lost.",
                body: "<label class='vk-field'>Akshara Pages document<select id='sdDoc'>" + l.map(function (d) { return "<option value='" + esc(d.id) + "'" + (d.id === id ? " selected" : "") + ">" + esc(d.title) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Text on the slides<select id='sdText'><option value='short'>Short points (whole text in the notes)</option><option value='full'>The whole text</option></select></label><label class='vk-check'><input type='checkbox' id='sdAgenda' checked><span class='vk-check-box'></span><span class='vk-check-text'>Add a slide that lists the topics</span></label>" + (isNew() ? "" : "<p class='vks-muted'>The new slides go after the slide you are on. Your own slides stay as they are.</p>"),
                foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='docToDeckGo'><i class='fa fa-magic'></i> Make the slides</button>" });
        }).catch(VK.suite.fail);
    });
    on("docToDeckGo", function () {
        VK.suite.get("/suite/content/" + $("sdDoc").value).then(function (d) {
            var c = {}; try { c = JSON.parse(d.content); } catch (e) { } var made = SL.docSlides(c.html || "", d.title, { full: $("sdText").value === "full", agenda: $("sdAgenda").checked }); if (made.length < 2) { VK.toast("That document has no text to make slides from.", "warning"); return; }
            $("slDoc").close(); if (isNew()) { SL.stopEdit(); SL.mark(); deck().slides.splice(0, 1); [].push.apply(deck().slides, made); SL.cur = 0; SL.sel = []; SL.draw(); SL.changed(); if (SL.refresh) SL.refresh(); } else put(made, SL.cur + 1); VK.toast(made.length + " slides are ready. Pick a look under Design.", "success");
        }).catch(VK.suite.fail);
    });
    var from = /[?&]fromdoc=([0-9a-f-]{36})/i.exec(location.search); if (from) setTimeout(function () { VK.handlers.docToDeck(from[1]); }, 900);

    // ============================================================ links that tell who looked
    var links = [];
    function when(d) { return VK.suite.when(d); }
    function span(s) { return s < 60 ? s + " s" : Math.floor(s / 60) + " min " + s % 60 + " s"; }
    function sum(o) { var t = 0; for (var k in o) t += o[k]; return t; }
    on("whoViewed", function () { VK.suite.saveFirst().then(loadLinks).then(listLinks).catch(VK.suite.fail); });
    function loadLinks() { return VK.suite.get("/slides/suite/links/" + VK.docId).then(function (l) { links = l; }); }
    function listLinks() {
        shut("slViews");
        win({ id: "slViews", icon: "eye", width: 760, title: "Share and see who viewed", sub: "Make a link for each client. You see when it was opened, on what, and how long each slide was read.", tip: "The page tells the reader that you can see which slides they open. Visits of your own company are not counted.",
            body: (links.length ? "<div class='vks-list'>" + links.map(function (l, i) { var last = l.visits[0]; return "<button type='button' class='vks-row' data-cmd='viewShow' data-arg='" + i + "'><i class='fa fa-" + (l.visits.length ? "eye" : "eye-slash") + "'></i><span><b>" + esc(l.who) + "</b><small>" + (last ? l.visits.length + (l.visits.length === 1 ? " visit" : " visits") + " · last " + when(last.last) : "Not opened yet") + " · made " + when(l.made) + "</small></span><span class='vks-stat " + (l.open ? "ok'>Open" : "bad'>Closed") + "</span></button>"; }).join("") + "</div>" : "") +
                "<div class='vks-cols'><label class='vk-field'>Who is the new link for?<input type='text' id='vwFor' maxlength='120' placeholder='Mehta Traders'></label><label class='vk-field'>Works until (optional)<input type='date' id='vwUntil'></label></div><label class='vk-check'><input type='checkbox' id='vwTell' checked><span class='vk-check-box'></span><span class='vk-check-text'>Tell me in my Inbox when it is opened</span></label><label class='vk-check'><input type='checkbox' id='vwAsk'><span class='vk-check-box'></span><span class='vk-check-text'>Ask for a name before showing the slides</span></label>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' id='vwMake' data-cmd='viewMake'><i class='fa fa-link'></i> Make the link</button>" });
    }
    on("viewMake", function () {
        var who = $("vwFor").value.trim(); if (!who) { VK.toast("Write who the link is for.", "warning"); $("vwFor").focus(); return; }
        var btn = $("vwMake"), seen = deck().slides.filter(function (s) { return !s.hidden; }); btn.disabled = true; btn.textContent = "Drawing the slides…"; var made = null;
        VK.pdfPages().then(function (pages) {
            return VK.suite.post("/slides/suite/links/save", { documentId: VK.docId, link: { "for": who, until: $("vwUntil").value || null, tell: $("vwTell").checked, askName: $("vwAsk").checked, slides: pages.length, titles: seen.map(function (s) { return SL.slideTitle(s); }) } }).then(function (r) {
                if (!r.ok) throw new Error(r.error); made = r; var n = 0;
                return pages.reduce(function (p, pg) { return p.then(function () { return new Promise(function (ok) { pg.canvas.toBlob(ok, "image/jpeg", .88); }).then(function (blob) { n++; if ($("vwMake")) $("vwMake").textContent = "Saving slide " + n + " of " + pages.length; var f = new FormData(); f.append("file", blob, n + ".jpg"); return fetch("/slides/suite/links/picture?doc=" + VK.docId + "&id=" + encodeURIComponent(made.id) + "&n=" + n, { method: "POST", credentials: "same-origin", headers: { "RequestVerificationToken": VK.suite.token() }, body: f }).then(function (x) { return x.json(); }).then(function (x) { if (!x.ok) throw new Error("A slide couldn't be saved."); }); }); }); }, Promise.resolve());
            });
        }).then(loadLinks).then(function () { links.forEach(function (l, i) { if (l.id === made.id) showLink(i); }); VK.toast("The link is ready. Send it to " + who + ".", "success"); })
            .catch(function (e) { if (made) VK.suite.post("/slides/suite/links/delete", { documentId: VK.docId, id: made.id }); if ($("vwMake")) { btn.disabled = false; btn.textContent = "Make the link"; } VK.suite.fail(e); });
    });
    var at = 0;
    function showLink(i) {
        at = i; var l = links[i], tot = {}, most = 1, k; l.visits.forEach(function (v) { for (k in v.seconds) { tot[k] = (tot[k] || 0) + v.seconds[k]; most = Math.max(most, tot[k]); } });
        var rows = ""; for (k = 1; k <= l.slides; k++) { var opened = l.visits.filter(function (v) { return v.seconds[k] != null; }).length; rows += "<tr><td>" + k + "</td><td>" + esc(l.titles[k - 1] || "") + "</td><td>" + (opened || "<span class='vks-muted'>not opened</span>") + "</td><td>" + (tot[k] ? span(tot[k]) : "") + "</td><td style='width:26%'><i class='sls-bar' style='width:" + Math.round((tot[k] || 0) / most * 100) + "%'></i></td></tr>"; }
        shut("slViews");
        win({ id: "slViews", icon: "eye", width: 820, title: l.who, sub: l.visits.length ? l.visits.length + (l.visits.length === 1 ? " visit" : " visits") + ", " + span(l.visits.reduce(function (a, v) { return a + sum(v.seconds); }, 0)) + " in all." : "Not opened yet.", tip: "The link shows the slides as they were when you made it. Make a new one after big changes.",
            body: "<div class='vks-link'><input type='text' id='vwUrl' readonly value='" + esc(l.url) + "'><button type='button' class='vk-btn vk-btn-light' data-cmd='viewCopy'><i class='fa fa-copy'></i> Copy</button></div>" + (l.visits.length ? "<div class='vks-list'>" + l.visits.slice(0, 30).map(function (v) { var n = Object.keys(v.seconds).length; return "<div class='vks-row'><i class='fa fa-" + (/Phone/.test(v.device) ? "mobile" : "desktop") + "'></i><span><b>" + esc(v.name || l.who) + "</b><small>" + when(v.at) + " · " + esc(v.device) + " · opened " + n + " of " + l.slides + " slides · " + span(sum(v.seconds)) + "</small></span></div>"; }).join("") + "</div>" : "") +
                "<div class='vks-tablewrap'><table class='vks-table'><thead><tr><th>No.</th><th>Slide</th><th>Visits</th><th>Time</th><th></th></tr></thead><tbody>" + rows + "</tbody></table></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='viewDelete'><i class='fa fa-trash-o'></i> Delete</button><button type='button' class='vk-btn vk-btn-light' data-cmd='viewToggle'>" + (l.on ? "Close the link" : "Open the link again") + "</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-cmd='whoViewed'>All links</button><button type='button' class='vk-btn vk-btn-primary' data-x>Done</button>" });
    }
    on("viewShow", function (i) { showLink(+i); }); on("viewCopy", function () { copy("vwUrl"); });
    on("viewToggle", function () { var l = links[at]; VK.suite.post("/slides/suite/links/open", { documentId: VK.docId, id: l.id, open: !l.on }).then(loadLinks).then(function () { showLink(at); }).catch(VK.suite.fail); });
    on("viewDelete", function () { SL.confirm("Delete this link?", "It stops working, and its visits are deleted too.", "Delete", function () { VK.suite.post("/slides/suite/links/delete", { documentId: VK.docId, id: links[at].id }).then(loadLinks).then(listLinks).catch(VK.suite.fail); }, true); });

    // ============================================================ the company's look on a deck that is already there
    VK.brandInsert = function (k) {
        var b = k.kit, d = deck(); SL.stopEdit(); SL.mark(); d.design = d.design || {}; d.design.custom = { acc: b.primary, acc2: b.accent }; d.master = d.master || {}; d.master.boxes = (d.master.boxes || []).filter(function (x) { return x.id !== "brandLogo"; });
        if (b.logo) { var w = Math.min(13, 9 * b.logoRatio * 9 / 16), h = w / Math.max(.1, b.logoRatio) * 16 / 9; d.master.boxes.push({ id: "brandLogo", kind: "image", x: 97 - w, y: 3, w: w, h: h, src: b.logo, alt: b.company, html: "", opacity: 1, rot: 0, fontSize: 16 }); }
        SL.draw(); SL.changed(); if (SL.refresh) SL.refresh(); VK.toast("Your company's colours and logo are on every slide.", "success");
    };
})();

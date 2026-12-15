/* Vaikunth Desk · linked data, shared by Workbook, Pages and Slides.
   Paste a link to a Google Sheet or Doc, a OneDrive / SharePoint share link, or a public .csv / .xlsx / .docx address.
   The server reads the file (GET /links/fetch), the person picks a sheet, and the data goes in:
   Workbook → a sheet of its own, Pages → a table or the document's text, Slides → a table on the slide.
   Each link remembers its address and can refresh by hand or every few minutes while the file is open. ES5 only. */
(function () {
    "use strict";
    var app = (document.body && document.body.dataset.app) || "";
    if (!/^(pages|workbook|slides)$/.test(app) || !window.VK) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    var SRC = { "google-sheet": ["Google Sheet", "#0F9D58", "table"], "google-doc": ["Google Doc", "#4285F4", "file-text-o"], onedrive: ["OneDrive", "#0364B8", "cloud"], sharepoint: ["SharePoint", "#038387", "share-alt"], web: ["Web address", "#64748B", "globe"] };

    function fetchLink(url, sheet) {
        return fetch("/links/fetch?url=" + encodeURIComponent(url) + (sheet ? "&sheet=" + encodeURIComponent(sheet) : ""), { credentials: "same-origin" })
            .then(function (r) { if (!r.ok) throw new Error("The server answered " + r.status + "."); return r.json(); })
            .then(function (j) { if (!j.ok) throw new Error(j.error || "That link couldn't be read."); return j.data; });
    }
    function tableHtml(rows, head) {
        return "<table><tbody>" + rows.map(function (r, i) {
            return "<tr>" + r.map(function (c) { var t = head && i === 0 ? "th" : "td"; return "<" + t + ">" + (c === "" ? "<br>" : esc(c)) + "</" + t + ">"; }).join("") + "</tr>";
        }).join("") + "</tbody></table>";
    }
    function trim(rows, maxR, maxC) {
        var out = rows.slice(0, maxR).map(function (r) { return r.slice(0, maxC); });
        // drop empty columns at the right
        var w = 0; out.forEach(function (r) { for (var j = r.length - 1; j >= 0; j--) if (r[j] !== "") { if (j + 1 > w) w = j + 1; break; } });
        return out.map(function (r) { var x = r.slice(0, w); while (x.length < w) x.push(""); return x; });
    }
    function when(t) { try { return new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }

    // ================================================================== what each app does with the data
    var A = {};
    A.workbook = {
        kinds: [["sheet", "A new sheet, kept up to date"]],
        maxRows: 20000,
        insert: function (data, link) {
            var WB = window.WB, E = window.WBE;
            if (!WB.mark(true)) return false;
            var s = WB.norm({ name: WB.uniqueName(String(link.name || data.sheet || data.name || "Linked").replace(/[:\\\/?*\[\]]/g, "").slice(0, 31) || "Linked") });
            s.link = link; fill(s, data.rows);
            WB.book.sheets.push(s); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
            return true;
        },
        all: function () { return (window.WB && WB.book ? WB.book.sheets : []).filter(function (s) { return s.link; }).map(function (s) { return { link: s.link, name: s.name, obj: s }; }); },
        apply: function (item, data) {
            var s = item.obj; fill(s, data.rows); s.link.at = Date.now();
            WB.commit(true); return true;
        }
    };
    function fill(s, rows) {
        var E = window.WBE, old = s.cells || {}, keep = {};
        // keep each cell's look (bold, colours, number format) and replace only the values
        Object.keys(old).forEach(function (a) { var c = old[a]; var k = {}; Object.keys(c).forEach(function (p) { if (p !== "input" && p !== "format" && p !== "decimals") k[p] = c[p]; }); keep[a] = k; });
        var cells = {}, wide = 0;
        rows.forEach(function (r, i) {
            if (r.length > wide) wide = r.length;
            for (var j = 0; j < r.length && j < 16384; j++) {
                var v = String(r[j]).trim(); if (v === "") continue;
                var a = E.addr(j, i + 1), c = keep[a] || {}; c.input = v;
                if (v[0] === "=") c.input = "'" + v;   // text from outside never runs as a formula here
                else { var k = E.literal(v).kind; if (k) { c.format = k; if (k === "comma" || k === "currency") c.decimals = ((/\.(\d+)/.exec(v) || [, ""])[1]).length; } }
                if (i === 0 && !old[a]) c.bold = true;
                cells[a] = c;
            }
        });
        s.cells = cells;
        s.rows = Math.max(s.rows || 100, rows.length + 20); s.cols = Math.min(16384, Math.max(s.cols || 26, wide + 2));
        if (!s.freezeRows) s.freezeRows = 1;
    }

    A.pages = {
        kinds: [["table", "A table, kept up to date"], ["doc", "The document's text (one time)"]],
        maxRows: 500,
        insert: function (data, link, kind) {
            var PG = window.PG; PG.restore && PG.restore();
            if (data.kind === "doc" || kind === "doc") {
                if (!data.html) { VK.toast("That link is a spreadsheet; it goes in as a table.", "info"); kind = "table"; }
                else { PG.insertHTML(data.html); PG.changed && PG.changed(); return true; }
            }
            var t = tableHtml(trim(data.rows, 500, 30), true).replace("<table>", "<table class='pg-linked' data-link='" + esc(JSON.stringify(link)) + "'>");
            PG.insertHTML(t + "<p><br></p>"); PG.changed && PG.changed();
            return true;
        },
        all: function () {
            return [].map.call(document.querySelectorAll("table.pg-linked[data-link]"), function (t) { var l = {}; try { l = JSON.parse(t.getAttribute("data-link")); } catch (e) { } return { link: l, name: l.name || "Table", obj: t }; });
        },
        apply: function (item, data) {
            if (!data.rows) return false;
            item.link.at = Date.now();
            var holder = document.createElement("div"); holder.innerHTML = tableHtml(trim(data.rows, 500, 30), true);
            var nt = holder.firstChild; nt.className = "pg-linked"; nt.setAttribute("data-link", JSON.stringify(item.link));
            var st = item.obj.getAttribute("style"); if (st) nt.setAttribute("style", st);
            item.obj.parentNode.replaceChild(nt, item.obj); item.obj = nt;
            window.PG && PG.changed && PG.changed();
            return true;
        }
    };

    A.slides = {
        kinds: [["table", "A table on this slide, kept up to date"]],
        maxRows: 12,
        insert: function (data, link) {
            var rows = trim(data.rows, 12, 10), h = Math.min(70, 5.2 * rows.length + 3);
            var i = SL.addBox({ kind: "table", x: 8, y: 26, w: 84, h: h, html: tableHtml(rows, true), fontSize: rows.length > 10 ? 11 : rows.length > 6 ? 13 : 16, tableStyle: "acc" });
            SL.slide().boxes[i].link = link; SL.changed();
            if (data.rows.length > 15) VK.toast("A slide shows the first 12 rows. Link a smaller sheet or range for the rest.", "info");
            return true;
        },
        all: function () {
            var out = [];
            (SL.deck.slides || []).forEach(function (s, si) { s.boxes.forEach(function (b) { if (b.link) out.push({ link: b.link, name: (b.link.name || "Table") + " · slide " + (si + 1), obj: b }); }); });
            return out;
        },
        apply: function (item, data) {
            item.obj.html = tableHtml(trim(data.rows, 12, 10), true); item.link.at = Date.now();
            SL.draw(); SL.changed(); return true;
        }
    };
    var me = A[app];

    // ================================================================== the "Link to a file" window
    var back = null;
    function close() { if (back) { back.remove(); back = null; } }
    function open() {
        close();
        back = document.createElement("div"); back.className = "vkad-back vkln-back";
        back.innerHTML = "<div class='vkad-win vkln-win' role='dialog' aria-label='Link to a file'>" +
            "<div class='vkad-wh'><span class='vkad-logo vkln-logo'><i class='fa fa-link'></i></span><div><b>Link to a file</b><small>Google Sheets and Docs, OneDrive and SharePoint, or any public .csv / .xlsx / .docx address.</small></div><button type='button' class='vkad-x' data-x title='Close'><i class='fa fa-times'></i></button></div>" +
            "<div class='vkln-body'>" +
            "<div class='vkln-row'><input class='vkln-url' type='url' placeholder='https://docs.google.com/spreadsheets/d/…' spellcheck='false'/><button type='button' class='vk-btn vk-btn-grad' data-read><i class='fa fa-download'></i> Read</button></div>" +
            "<p class='vkln-tip'><i class='fa fa-info-circle'></i> The file must be shared as <b>Anyone with the link can view</b>. In Google: Share › General access. In OneDrive or SharePoint: Share › Anyone with the link.</p>" +
            "<div class='vkln-out'></div></div></div>";
        document.body.appendChild(back);
        var url = back.querySelector(".vkln-url"), out = back.querySelector(".vkln-out"), got = null;
        setTimeout(function () { url.focus(); }, 30);
        function read(sheet) {
            var u = url.value.trim(); if (!u) { url.focus(); return; }
            out.innerHTML = "<div class='vkln-wait'><i class='fa fa-circle-o-notch fa-spin'></i> Reading the file…</div>";
            fetchLink(u, sheet).then(function (d) { got = d; show(d); }, function (e) { got = null; out.innerHTML = "<div class='vkln-err'><i class='fa fa-exclamation-triangle'></i> " + esc(e.message) + "</div>"; });
        }
        function show(d) {
            var s = SRC[d.source] || SRC.web, kinds = me.kinds.filter(function (k) { return d.kind === "doc" ? k[0] === "doc" : k[0] !== "doc"; });
            if (!kinds.length) { out.innerHTML = "<div class='vkln-err'><i class='fa fa-exclamation-triangle'></i> " + (d.kind === "doc" ? "That link is a document. Link a spreadsheet here." : "That link is a spreadsheet.") + "</div>"; return; }
            var prev = d.kind === "doc" ? "<div class='vkln-doc'>" + d.html + "</div>" : "<div class='vkln-prev'>" + tableHtml(trim(d.rows, 8, 10), true) + "</div><small class='vkln-count'>" + d.rows.length.toLocaleString("en-IN") + " rows" + (d.cut ? " (cut at the limit)" : "") + (d.rows.length > me.maxRows ? " · " + me.maxRows + " go in here" : "") + "</small>";
            out.innerHTML = "<div class='vkln-src'><span style='background:" + s[1] + "'><i class='fa fa-" + s[2] + "'></i></span><b>" + esc(d.name) + "</b><em>" + s[0] + "</em></div>" +
                (d.sheets && d.sheets.length > 1 ? "<label class='vkln-f'>Sheet<select class='vkln-sheet'>" + d.sheets.map(function (n) { return "<option" + (n === d.sheet ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select></label>" : "") + prev +
                "<div class='vkln-opts'>" + (kinds.length > 1 ? "<label class='vkln-f'>Put it in as<select class='vkln-kind'>" + kinds.map(function (k) { return "<option value='" + k[0] + "'>" + k[1] + "</option>"; }).join("") + "</select></label>" : "<span class='vkln-as'>" + kinds[0][1] + "</span>") +
                (d.kind === "doc" ? "" : "<label class='vkln-f'>Refresh<select class='vkln-every'><option value='0'>By hand</option><option value='5'>Every 5 minutes</option><option value='15'>Every 15 minutes</option><option value='60' selected>Every hour</option></select></label>") +
                "<button type='button' class='vk-btn vk-btn-grad' data-go><i class='fa fa-check'></i> Insert</button></div>";
            var sel = out.querySelector(".vkln-sheet"); if (sel) sel.onchange = function () { read(sel.value); };
        }
        back.addEventListener("click", function (e) {
            if (e.target === back || e.target.closest("[data-x]")) { close(); return; }
            if (e.target.closest("[data-read]")) { read(); return; }
            if (e.target.closest("[data-go]") && got) {
                var k = out.querySelector(".vkln-kind"), ev = out.querySelector(".vkln-every");
                var link = { url: url.value.trim(), sheet: got.sheet || null, name: got.sheet && got.sheets.length > 1 ? got.sheet : got.name, source: got.source, every: ev ? +ev.value : 0, at: Date.now() };
                if (me.insert(got, link, k ? k.value : me.kinds[0][0]) !== false) { close(); VK.toast("Linked " + link.name + ".", "success"); tick(); }
            }
        });
        url.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); read(); } });
    }

    // ================================================================== refresh (by hand, on a timer) and the Links list
    var busy = false;
    function refresh(items, quiet) {
        if (busy || !items.length) return Promise.resolve(0);
        busy = true; var n = 0, bad = [];
        if (!quiet) VK.toast("Refreshing " + items.length + " link" + (items.length > 1 ? "s" : "") + "…", "info");
        return items.reduce(function (p, it) {
            return p.then(function () { return fetchLink(it.link.url, it.link.sheet).then(function (d) { if (me.apply(it, d)) n++; }, function (e) { bad.push(it.name + ": " + e.message); }); });
        }, Promise.resolve()).then(function () {
            busy = false;
            if (bad.length) VK.toast(bad[0], "error"); else if (!quiet) VK.toast("Refreshed " + n + " link" + (n === 1 ? "" : "s") + ".", "success");
            return n;
        });
    }
    function tick() {
        var due = me.all().filter(function (it) { var e = +it.link.every || 0; return e > 0 && Date.now() - (+it.link.at || 0) >= e * 60000; });
        if (due.length && document.visibilityState === "visible") refresh(due, true);
    }
    setInterval(tick, 60000);

    function linksWindow() {
        close();
        var items = me.all();
        back = document.createElement("div"); back.className = "vkad-back vkln-back";
        back.innerHTML = "<div class='vkad-win vkln-win' role='dialog' aria-label='Linked files'><div class='vkad-wh'><span class='vkad-logo vkln-logo'><i class='fa fa-refresh'></i></span><div><b>Linked files</b><small>Where this file's linked data comes from.</small></div><button type='button' class='vkad-x' data-x title='Close'><i class='fa fa-times'></i></button></div>" +
            "<div class='vkln-body'>" + (items.length ? "<div class='vkln-list'>" + items.map(function (it, i) {
                var s = SRC[it.link.source] || SRC.web;
                return "<div class='vkln-item'><span style='background:" + s[1] + "'><i class='fa fa-" + s[2] + "'></i></span><div><b>" + esc(it.name) + "</b><small>" + esc(it.link.url) + "</small><small>" + (it.link.every ? "Every " + it.link.every + " min" : "By hand") + " · last " + when(it.link.at) + "</small></div>" +
                    "<select data-every='" + i + "'><option value='0'>By hand</option><option value='5'>5 min</option><option value='15'>15 min</option><option value='60'>1 hour</option></select>" +
                    "<button type='button' class='vk-btn vk-btn-light' data-one='" + i + "'><i class='fa fa-refresh'></i></button><button type='button' class='vkad-rm' data-cut='" + i + "' title='Stop linking (keeps the data)'><i class='fa fa-chain-broken'></i></button></div>";
            }).join("") + "</div><div class='vkln-opts'><button type='button' class='vk-btn vk-btn-grad' data-allr><i class='fa fa-refresh'></i> Refresh all</button></div>"
                : "<div class='vkad-empty'><i class='fa fa-link'></i> Nothing is linked yet. Use Link to a file.</div>") + "</div></div>";
        document.body.appendChild(back);
        [].forEach.call(back.querySelectorAll("[data-every]"), function (s) { var it = items[+s.getAttribute("data-every")]; s.value = String(it.link.every || 0); s.onchange = function () { it.link.every = +s.value; save(it); }; });
        back.addEventListener("click", function (e) {
            if (e.target === back || e.target.closest("[data-x]")) { close(); return; }
            var b = e.target.closest("[data-one],[data-cut],[data-allr]"); if (!b) return;
            if (b.hasAttribute("data-allr")) { refresh(items).then(linksWindow); return; }
            var it = items[+(b.getAttribute("data-one") || b.getAttribute("data-cut"))];
            if (b.hasAttribute("data-one")) refresh([it]).then(linksWindow);
            else { unlink(it); linksWindow(); VK.toast("Stopped linking " + it.name + ". The data stays.", "info"); }
        });
    }
    function save(it) {
        if (app === "pages") { it.obj.setAttribute("data-link", JSON.stringify(it.link)); PG.changed && PG.changed(); }
        else if (app === "slides") SL.changed(); else WB.commit(false);
    }
    function unlink(it) {
        if (app === "pages") { it.obj.removeAttribute("data-link"); it.obj.classList.remove("pg-linked"); PG.changed && PG.changed(); }
        else { delete it.obj.link; if (app === "slides") SL.changed(); else WB.commit(false); }
    }

    VK.on("vkLinkOpen", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); open(); });
    VK.on("vkLinkRefresh", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); var all = me.all(); if (!all.length) { VK.toast("Nothing is linked yet. Use Link to a file.", "info"); return; } refresh(all); });
    VK.on("vkLinkList", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); linksWindow(); });
    window.VKLinks = { fetch: fetchLink, open: open, refresh: function () { return refresh(me.all()); }, all: function () { return me.all(); } };
})();

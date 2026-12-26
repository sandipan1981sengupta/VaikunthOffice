/* Vaikunth Desk · linked data, shared by Workbook, Pages and Slides.
   Paste a link to a Google Sheet, Doc or Slides, a OneDrive / SharePoint share link (Excel, Word, PowerPoint), or a public
   .csv / .xlsx / .docx / .pptx address. The server reads the file (GET /links/fetch), the person picks a sheet, and it goes in:
   Workbook → a sheet of its own; Pages → a table, a chart or the document's text; Slides → a table, a chart, or the
   presentation's slides.
   Each link remembers its address and can refresh by hand or every few minutes while the file is open. ES5 only. */
(function () {
    "use strict";
    var app = (document.body && document.body.dataset.app) || "";
    if (!/^(pages|workbook|slides)$/.test(app) || !window.VK) return;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    var SRC = { "google-sheet": ["Google Sheet", "#0F9D58", "table"], "google-doc": ["Google Doc", "#4285F4", "file-text-o"], "google-slides": ["Google Slides", "#F4B400", "television"], onedrive: ["OneDrive", "#0364B8", "cloud"], sharepoint: ["SharePoint", "#038387", "share-alt"], web: ["Web address", "#64748B", "globe"] };

    var ALL = "\u0001all";   // the Sheet box's "All sheets" choice
    function fetchLink(url, sheet, all) {
        return fetch("/links/fetch?url=" + encodeURIComponent(url) + (sheet && sheet !== ALL ? "&sheet=" + encodeURIComponent(sheet) : "") + (all ? "&all=true" : ""), { credentials: "same-origin" })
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
            if (data.tabs && data.tabs.length) {
                // every tab of the file: one linked sheet each, all on the same refresh timer
                var first = WB.book.sheets.length;
                data.tabs.forEach(function (t) {
                    var l = { url: link.url, sheet: t.name, name: t.name, source: link.source, every: link.every, at: link.at };
                    var sh = WB.norm({ name: WB.uniqueName(String(t.name || "Linked").replace(/[:\\\/?*\[\]]/g, "").slice(0, 31) || "Linked") });
                    sh.link = l; fill(sh, t.rows, t);
                    WB.book.sheets.push(sh);
                });
                WB.goSheet(first); WB.commit(true);
                VK.toast("Linked " + data.tabs.length + " sheets from " + (data.name || "the file") + ".", "success");
                return true;
            }
            var s = WB.norm({ name: WB.uniqueName(String(link.name || data.sheet || data.name || "Linked").replace(/[:\\\/?*\[\]]/g, "").slice(0, 31) || "Linked") });
            s.link = link; fill(s, data.rows, data);
            WB.book.sheets.push(s); WB.goSheet(WB.book.sheets.length - 1); WB.commit(true);
            return true;
        },
        all: function () { return (window.WB && WB.book ? WB.book.sheets : []).filter(function (s) { return s.link; }).map(function (s) { return { link: s.link, name: s.name, obj: s }; }); },
        apply: function (item, data) {
            var s = item.obj; fill(s, data.rows, data); s.link.at = Date.now();
            WB.commit(true); return true;
        }
    };
    // the cell properties a linked file decides (its colours, fonts, borders, alignment); everything else stays as set here
    var LOOK = ["fill", "color", "bold", "italic", "underline", "strike", "align", "valign", "wrap", "border"];
    function fill(s, rows, src) {
        var E = window.WBE, old = s.cells || {}, keep = {};
        var looks = src && src.looks, styled = (src && src.styled) || {}, fromFile = !!(looks && (looks.length || s.link && s.link.looks));
        if (looks && looks.length && s.link) s.link.looks = true;
        // keep each cell's look (bold, colours, number format) and replace only the values; when the file sends its own
        // look, that look replaces the old one, so colour rules in the file show their current colours after a refresh
        Object.keys(old).forEach(function (a) { var c = old[a]; var k = {}; Object.keys(c).forEach(function (p) { if (p !== "input" && p !== "format" && p !== "decimals" && !(fromFile && LOOK.indexOf(p) >= 0)) k[p] = c[p]; }); keep[a] = k; });
        if (fromFile) Object.keys(styled).forEach(function (a) {
            var lk = looks[styled[a]]; if (!lk) return;
            var c = keep[a] || (keep[a] = {});
            LOOK.forEach(function (p) { if (lk[p] != null) c[p] = lk[p]; });
        });
        var cells = {}, wide = 0;
        rows.forEach(function (r, i) {
            if (r.length > wide) wide = r.length;
            for (var j = 0; j < r.length && j < 16384; j++) {
                var v = String(r[j]).trim(); if (v === "") continue;
                var a = E.addr(j, i + 1), c = keep[a] || {}; c.input = v;
                if (v[0] === "=") c.input = "'" + v;   // text from outside never runs as a formula here
                else { var k = E.literal(v).kind; if (k) { c.format = k; if (k === "comma" || k === "currency") c.decimals = ((/\.(\d+)/.exec(v) || [, ""])[1]).length; } }
                if (i === 0 && !old[a] && !fromFile) c.bold = true;
                cells[a] = c;
            }
        });
        // cells with a look but no value (a coloured empty cell, a border): keep them too
        if (fromFile) Object.keys(styled).forEach(function (a) { if (!cells[a] && keep[a] && Object.keys(keep[a]).length) cells[a] = keep[a]; });
        s.cells = cells;
        s.rows = Math.max(s.rows || 100, rows.length + 20); s.cols = Math.min(16384, Math.max(s.cols || 26, wide + 2));
        if (!s.freezeRows) s.freezeRows = 1;
    }

    // ================================================================== charts from linked rows
    // The first column that isn't numbers names the bars; every column of numbers (up to 8) is a series.
    function num(v) { var s = String(v == null ? "" : v).replace(/[₹$€£¥,%\s]/g, "").replace(/^\((.*)\)$/, "-$1"); return s !== "" && isFinite(+s) ? +s : null; }
    function chartData(rows) {
        rows = trim(rows, 61, 40);
        var head = rows[0] || [], body = rows.slice(1).filter(function (r) { return r.some(function (c) { return c !== ""; }); });
        if (!body.length) return null;
        var w = head.length, isNum = [];
        for (var j = 0; j < w; j++) {
            var filled = 0, nums = 0;
            body.forEach(function (r) { if (r[j] !== "" && r[j] != null) { filled++; if (num(r[j]) !== null) nums++; } });
            isNum.push(filled > 0 && nums / filled >= 0.6);
        }
        var cat = isNum.indexOf(false); if (cat < 0) cat = -1;
        var cols = []; for (var k = 0; k < w && cols.length < 8; k++) if (k !== cat && isNum[k]) cols.push(k);
        if (!cols.length) return null;
        return {
            cats: body.map(function (r, i) { return cat >= 0 ? String(r[cat]) : String(i + 1); }),
            series: cols.map(function (k) { return { name: head[k] || ("Series " + (k + 1)), values: body.map(function (r) { return num(r[k]) || 0; }) }; }),
            cut: rows.length > 60
        };
    }
    var CHART_TYPES = [["column", "Column"], ["bar", "Bar"], ["line", "Line"], ["area", "Area"], ["pie", "Pie"], ["doughnut", "Doughnut"]];
    // Pages keeps a family and a variant; Slides keeps one type name
    var PG_TYPE = { column: ["column", "clustered"], bar: ["bar", "clustered"], line: ["line", "markers"], area: ["area", "plain"], pie: ["pie", "pie"], doughnut: ["pie", "doughnut"] };
    function pgChart(cd, link, old) {
        var c = old ? JSON.parse(JSON.stringify(old)) : { title: link.name || "Chart", colours: "theme", legend: "bottom", labels: false, grid: true };
        if (!old) { var t = PG_TYPE[link.chartType] || PG_TYPE.column; c.type = t[0]; c.variant = t[1]; }
        c.cats = cd.cats; c.series = cd.series.map(function (s) { return s.name; });
        c.data = cd.cats.map(function (_, i) { return cd.series.map(function (s) { return s.values[i]; }); });
        return c;
    }
    function slChart(cd, link, old) {
        var c = old ? JSON.parse(JSON.stringify(old)) : { type: link.chartType || "column", title: link.name || "Chart" };
        c.labels = cd.cats; c.series = cd.series; c.legend = c.legend == null ? cd.series.length > 1 || /pie|doughnut/.test(c.type) : c.legend;
        return c;
    }
    function chartPreview(cd, type) {
        var link = { chartType: type, name: "" };
        if (app === "pages" && window.PG && PG.chartDraw) return PG.chartDraw(pgChart(cd, link), 560, 300);
        if (app === "slides" && window.SL && SL.chartSvg) return SL.chartSvg(slChart(cd, link), 560, 300, 14);
        return "";
    }

    A.pages = {
        kinds: [["table", "A table, kept up to date"], ["chart", "A chart, kept up to date"], ["doc", "The document's text (one time)"]],
        maxRows: 500,
        insert: function (data, link, kind) {
            var PG = window.PG; PG.restore && PG.restore();
            if (data.kind === "doc" || kind === "doc") {
                if (!data.html) { VK.toast("That link is a spreadsheet; it goes in as a table.", "info"); kind = "table"; }
                else { PG.insertHTML(data.html); PG.changed && PG.changed(); return true; }
            }
            if (kind === "chart") {
                var cd = chartData(data.rows); if (!cd) { VK.toast("That sheet has no columns of numbers to chart.", "error"); return false; }
                link.as = "chart"; var c = pgChart(cd, link);
                PG.svgToPng(PG.chartDraw(c, 640, 400), 640, 400).then(function (src) {
                    PG.restore && PG.restore();
                    PG.insertHTML("<img class='pg-chart pg-linked-chart' src='" + src + "' alt='" + esc(c.title || "Chart") + " chart' data-chart='" + esc(JSON.stringify(c)) + "' data-link='" + esc(JSON.stringify(link)) + "' style='width:100%;max-width:640px;height:auto'/><p><br></p>");
                    PG.changed && PG.changed();
                });
                return true;
            }
            var t = tableHtml(trim(data.rows, 500, 30), true).replace("<table>", "<table class='pg-linked' data-link='" + esc(JSON.stringify(link)) + "'>");
            PG.insertHTML(t + "<p><br></p>"); PG.changed && PG.changed();
            return true;
        },
        all: function () {
            return [].map.call(document.querySelectorAll("table.pg-linked[data-link], img.pg-chart[data-link]"), function (t) {
                var l = {}; try { l = JSON.parse(t.getAttribute("data-link")); } catch (e) { }
                return { link: l, name: (l.name || "Table") + (t.tagName === "IMG" ? " (chart)" : ""), obj: t };
            });
        },
        apply: function (item, data) {
            if (!data.rows) return false;
            item.link.at = Date.now();
            if (item.obj.tagName === "IMG") {
                // keep the chart's own look (type, colours, title) as the person last set it; only the numbers change
                var cd = chartData(data.rows); if (!cd) return false;
                var old = null; try { old = JSON.parse(item.obj.getAttribute("data-chart")); } catch (e) { }
                var c = pgChart(cd, item.link, old && old.series ? old : null), img = item.obj;
                PG.svgToPng(PG.chartDraw(c, 640, 400), 640, 400).then(function (src) {
                    img.src = src; img.setAttribute("data-chart", JSON.stringify(c)); img.setAttribute("data-link", JSON.stringify(item.link));
                    PG.changed && PG.changed();
                });
                return true;
            }
            var holder = document.createElement("div"); holder.innerHTML = tableHtml(trim(data.rows, 500, 30), true);
            var nt = holder.firstChild; nt.className = "pg-linked"; nt.setAttribute("data-link", JSON.stringify(item.link));
            var st = item.obj.getAttribute("style"); if (st) nt.setAttribute("style", st);
            item.obj.parentNode.replaceChild(nt, item.obj); item.obj = nt;
            window.PG && PG.changed && PG.changed();
            return true;
        }
    };

    A.slides = {
        kinds: [["table", "A table on this slide, kept up to date"], ["chart", "A chart on this slide, kept up to date"], ["deck", "Its slides, added after this one (one time)"]],
        maxRows: 12,
        insert: function (data, link, kind) {
            var SL = window.SL;
            if (data.kind === "deck") return addDeck(data);
            if (kind === "chart") {
                var cd = chartData(data.rows); if (!cd) { VK.toast("That sheet has no columns of numbers to chart.", "error"); return false; }
                link.as = "chart"; var c = slChart(cd, link);
                var ci = SL.addBox({ kind: "chart", x: 10, y: 22, w: 80, h: 70, chart: c, fontSize: 16, alt: c.title || "Chart" });
                SL.slide().boxes[ci].link = link; SL.changed();
                if (cd.cut) VK.toast("A chart shows the first 60 rows.", "info");
                return true;
            }
            var rows = trim(data.rows, 12, 10), h = Math.min(70, 5.2 * rows.length + 3);
            var i = SL.addBox({ kind: "table", x: 8, y: 26, w: 84, h: h, html: tableHtml(rows, true), fontSize: rows.length > 10 ? 11 : rows.length > 6 ? 13 : 16, tableStyle: "acc" });
            SL.slide().boxes[i].link = link; SL.changed();
            if (data.rows.length > 15) VK.toast("A slide shows the first 12 rows. Link a smaller sheet or range for the rest.", "info");
            return true;
        },
        all: function () {
            var out = [];
            (SL.deck.slides || []).forEach(function (s, si) { s.boxes.forEach(function (b) { if (b.link) out.push({ link: b.link, name: (b.link.name || "Table") + (b.kind === "chart" ? " (chart)" : "") + " · slide " + (si + 1), obj: b }); }); });
            return out;
        },
        apply: function (item, data) {
            if (!data.rows) return false;
            if (item.obj.kind === "chart") {
                var cd = chartData(data.rows); if (!cd) return false;
                item.obj.chart = slChart(cd, item.link, item.obj.chart);
            } else item.obj.html = tableHtml(trim(data.rows, 12, 10), true);
            item.link.at = Date.now();
            SL.draw(); SL.changed(); return true;
        }
    };
    /** A whole PowerPoint / Google Slides file: its slides go in after the current one (or replace a new, empty deck). */
    function addDeck(data) {
        var SL = window.SL, deck = SL.deck;
        var slides = (data.slides || []).map(function (ls) {
            var boxes = (ls.boxes || []).map(function (b) {
                var o = { kind: b.kind, x: b.x, y: b.y, w: b.w, h: b.h, fontSize: b.fontSize || 18, rot: b.rot || 0 };
                if (b.kind === "image") { o.src = b.src; o.alt = ""; }
                else { o.html = b.html || ""; if (b.kind === "table") o.tableStyle = "acc"; }
                ["role", "align", "valign", "fill", "color"].forEach(function (k) { if (b[k]) o[k] = b[k]; });
                return o;
            });
            return SL.norm1({ layout: "blank", boxes: boxes, notes: ls.notes || "" });
        });
        if (!slides.length) { VK.toast("That presentation has no slides.", "error"); return false; }
        SL.stopEdit && SL.stopEdit(true); SL.mark();
        var empty = deck.slides.length === 1 && deck.slides[0].boxes.every(function (b) { return !String(b.html || "").replace(/<[^>]+>/g, "").trim() && !b.src && b.kind !== "chart" && b.kind !== "table"; });
        if (empty) { deck.slides = slides; if (data.aspectRatio) deck.size = data.aspectRatio; SL.cur = 0; }
        else { deck.slides.splice.apply(deck.slides, [SL.cur + 1, 0].concat(slides)); SL.cur++; }
        SL.sel = []; SL.draw(); SL.go(SL.cur); SL.changed();
        VK.toast("Added " + slides.length + " slide" + (slides.length > 1 ? "s" : "") + (data.cut ? ". Some pictures were too big or in a format a browser can't show, so they were left out." : "."), data.cut ? "info" : "success");
        return true;
    }
    var me = A[app];

    // ================================================================== windows, in the app's own style (vk-dialog vk-split)
    function sidePanel(icon, tipHtml) {
        var mine = document.querySelector("dialog.vk-split .vk-dlg-side"), side;
        if (mine) side = mine.cloneNode(true);
        else {
            side = document.createElement("aside"); side.className = "vk-dlg-side"; side.setAttribute("aria-hidden", "true");
            side.innerHTML = "<span class='vk-dlg-side-ic'><img src='/_content/Vaikunth.UI/images/vaikunth-logo.svg' alt=''></span><small class='vk-dlg-side-eb'>Vaikunth Desk</small><b class='vk-dlg-side-name'>Linked data</b><span class='vk-dlg-side-tip'></span>";
        }
        var mark = side.querySelector(".vk-dlg-side-mark");
        if (!mark) { mark = document.createElement("i"); side.insertBefore(mark, side.querySelector(".vk-dlg-side-tip")); }
        mark.className = "vk-dlg-side-mark fa fa-" + icon;
        var tip = side.querySelector(".vk-dlg-side-tip"); if (tip) tip.innerHTML = tipHtml;
        return side.outerHTML;
    }
    var back = null;
    function close() { if (back && back.open) { if (VK.closeDialog) VK.closeDialog(back); else back.close(); } else if (back) { back.remove(); back = null; } }
    function win(id, icon, title, sub, body, foot, tip) {
        var old = document.getElementById(id); if (old) { if (old.open) old.close(); old.remove(); }
        var d = document.createElement("dialog"); d.id = id; d.className = "vk-dialog vk-split vkln-dialog";
        d.setAttribute("aria-labelledby", id + "T");
        d.style.width = "min(calc(760px + 210px), calc(100vw - 32px))";
        var anyDlg = document.querySelector("dialog.vk-dialog[style*='--app']");
        if (anyDlg) { d.style.setProperty("--app", anyDlg.style.getPropertyValue("--app")); d.style.setProperty("--app-tint", anyDlg.style.getPropertyValue("--app-tint")); }
        d.innerHTML = "<span class='vk-dlg-orb vk-dlg-orb1' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb2' aria-hidden='true'></span><span class='vk-dlg-orb vk-dlg-orb3' aria-hidden='true'></span>" +
            "<form method='dialog' class='vk-dialog-inner'>" + sidePanel(icon, tip) + "<div class='vk-dlg-main'>" +
            "<div class='vk-dialog-head'><span class='vk-dialog-ic'><i class='fa fa-" + icon + "'></i></span><div class='vk-dialog-titles'><h3 id='" + id + "T'>" + title + "</h3><p class='vk-dialog-sub'>" + sub + "</p></div>" +
            "<button type='button' class='vk-dialog-x' data-x aria-label='Close' title='Close (Esc)'><i class='fa fa-times'></i></button></div>" +
            "<div class='vk-dialog-body vkln-body'>" + body + "</div>" +
            "<div class='vk-dialog-foot'><span class='vk-dialog-hint'><kbd>Esc</kbd> closes</span>" + foot + "</div></div></form>";
        document.body.appendChild(d);
        d.addEventListener("close", function () { if (d.parentNode) d.remove(); if (back === d) back = null; });
        d.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault(); });   // Enter must not submit the window
        d.showModal(); back = d;
        return d;
    }

    // ================================================================== the "Link to a file" window
    var WHAT = { workbook: "a Google Sheet, an Excel file in OneDrive or SharePoint, or a public .csv / .xlsx", pages: "a Google Sheet or Doc, an Excel or Word file in OneDrive or SharePoint, or a public .csv / .xlsx / .docx", slides: "a Google Sheet or Slides, an Excel or PowerPoint file in OneDrive or SharePoint, or a public .csv / .xlsx / .pptx" };
    // ------------------------------------------------------------ signed-in links: the person's own Google / Microsoft account
    var PROV = { google: ["Google", "google", "#1A73E8"], microsoft: ["Microsoft", "windows", "#0078D4"] };
    function accountsBar(d, onPick) {
        fetch("/links/accounts", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (a) {
            if (!a || !a.ok || (!a.google.configured && !a.microsoft.configured)) return;
            var bar = d.querySelector(".vkln-accts"); if (!bar) { bar = document.createElement("div"); bar.className = "vkln-accts"; var tip = d.querySelector(".vkln-tip"); if (tip) tip.insertAdjacentElement("afterend", bar); else return; }
            bar.innerHTML = ["google", "microsoft"].filter(function (k) { return a[k].configured; }).map(function (k) {
                var p = PROV[k], s = a[k];
                return "<div class='vkln-acct'><i class='fa fa-" + p[1] + "' style='color:" + p[2] + "'></i>" + (s.connected
                    ? "<span><b>" + p[0] + "</b> " + esc(s.email || "connected") + "</span>" + (k === "google" && a.picker ? "<button type='button' class='vk-btn vk-btn-light' data-pick-drive><i class='fa fa-folder-open-o'></i> Pick from Drive</button>" : "") + "<button type='button' class='vk-btn vk-btn-light' data-signout='" + k + "' title='Disconnect'><i class='fa fa-sign-out'></i></button>"
                    : "<span>Files that aren't shared publicly: sign in with your " + p[0] + " account.</span><button type='button' class='vk-btn vk-btn-light' data-signin='" + k + "'>Connect " + p[0] + "</button>") + "</div>";
            }).join("");
            bar.onclick = function (e) {
                var si = e.target.closest("[data-signin]"), so = e.target.closest("[data-signout]"), pk = e.target.closest("[data-pick-drive]");
                if (si) {
                    var w = window.open("/links/signin/" + si.getAttribute("data-signin"), "vklnSignin", "width=520,height=680");
                    var onMsg = function (ev) { if (ev.origin !== location.origin || !ev.data || ev.data.type !== "vk-link-signin") return; window.removeEventListener("message", onMsg); if (ev.data.ok) { VK.toast(PROV[ev.data.provider][0] + " account connected.", "success"); accountsBar(d, onPick); } else VK.toast(ev.data.error || "The sign-in didn't finish.", "error"); };
                    window.addEventListener("message", onMsg);
                    if (!w) VK.toast("Allow pop-ups for this site to sign in.", "info");
                }
                if (so) fetch("/links/signout/" + so.getAttribute("data-signout"), { method: "POST", headers: { "RequestVerificationToken": token() }, credentials: "same-origin" }).then(function () { VK.toast("Disconnected.", "info"); accountsBar(d, onPick); });
                if (pk) drivePicker(a.picker, onPick);
            };
        }).catch(function () { });
    }
    /** Google's own file picker. Picking a file is what lets this app read it (the drive.file permission). */
    function drivePicker(cfg, onPick) {
        var ready = window.google && google.picker ? Promise.resolve() : (VK.loadScript ? VK.loadScript("https://apis.google.com/js/api.js") : Promise.reject()).then(function () { return new Promise(function (ok) { gapi.load("picker", ok); }); });
        Promise.all([ready, fetch("/links/token/google", { credentials: "same-origin" }).then(function (r) { return r.json(); })]).then(function (x) {
            var t = x[1]; if (!t.ok) { VK.toast(t.error || "Connect your Google account first.", "error"); return; }
            var mimes = app === "workbook" ? "application/vnd.google-apps.spreadsheet,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                : app === "pages" ? "application/vnd.google-apps.spreadsheet,application/vnd.google-apps.document,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                : "application/vnd.google-apps.spreadsheet,application/vnd.google-apps.presentation,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            var view = new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes(mimes).setIncludeFolders(true);
            var b = new google.picker.PickerBuilder().addView(view).setOAuthToken(t.token).setDeveloperKey(cfg.apiKey).setOrigin(location.origin)
                .setCallback(function (data) {
                    if (data.action !== google.picker.Action.PICKED || !data.docs || !data.docs[0]) return;
                    var f = data.docs[0], m = f.mimeType || "";
                    var link = m === "application/vnd.google-apps.spreadsheet" ? "https://docs.google.com/spreadsheets/d/" + f.id + "/edit"
                        : m === "application/vnd.google-apps.document" ? "https://docs.google.com/document/d/" + f.id + "/edit"
                        : m === "application/vnd.google-apps.presentation" ? "https://docs.google.com/presentation/d/" + f.id + "/edit"
                        : "https://drive.google.com/file/d/" + f.id + "/view";
                    onPick(link);
                });
            if (cfg.appId) b.setAppId(cfg.appId);
            b.build().setVisible(true);
        }).catch(function () { VK.toast("Google's file picker couldn't load. Check the connection.", "error"); });
    }
    function open() {
        var d = win("vklnDialog", "link", "Link to a file", "Paste a share link to " + WHAT[app] + ".",
            "<div class='vkln-row'><input class='vkln-url' type='url' placeholder='https://docs.google.com/spreadsheets/d/…' spellcheck='false' aria-label='Link'/><button type='button' class='vk-btn vk-btn-grad' data-read><i class='fa fa-download'></i> Read</button></div>" +
            "<p class='vkln-tip'><i class='fa fa-info-circle'></i> The file must be shared as <b>Anyone with the link can view</b>. In Google: Share › General access. In OneDrive or SharePoint: Share › Anyone with the link.</p>" +
            "<div class='vkln-out'></div>",
            "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-grad' data-go disabled><i class='fa fa-check'></i> Insert</button>",
            "<i class='fa fa-lightbulb-o'></i> The server reads the file, not your browser, so none of your own sign-ins go to the other site. Tables and charts can refresh on their own.");
        var url = d.querySelector(".vkln-url"), out = d.querySelector(".vkln-out"), go = d.querySelector("[data-go]"), got = null;
        url.focus({ preventScroll: true });
        accountsBar(d, function (picked) { url.value = picked; read(); });
        function kindsFor(dk) { return me.kinds.filter(function (k) { return dk === "doc" ? k[0] === "doc" : dk === "deck" ? k[0] === "deck" : k[0] !== "doc" && k[0] !== "deck"; }); }
        function read(sheet) {
            var u = url.value.trim(); if (!u) { url.focus(); return; }
            go.disabled = true;
            out.innerHTML = "<div class='vkln-wait'><i class='fa fa-circle-o-notch fa-spin'></i> Reading the file…</div>";
            fetchLink(u, sheet, sheet === ALL).then(function (dd) { got = dd; show(dd); }, function (e) { got = null; out.innerHTML = "<div class='vkln-err'><i class='fa fa-exclamation-triangle'></i> " + esc(e.message) + "</div>"; });
        }
        function preview() {
            var k = out.querySelector(".vkln-kind"), kind = k ? k.value : kindsFor(got.kind)[0][0], pv = out.querySelector(".vkln-pv"), ct = out.querySelector(".vkln-ctype");
            if (ct) ct.parentNode.hidden = kind !== "chart";
            if (!pv || got.kind !== "table" || (got.tabs && got.tabs.length)) return;
            if (kind === "chart") {
                var cd = chartData(got.rows);
                pv.className = "vkln-pv vkln-chart"; pv.innerHTML = cd ? chartPreview(cd, ct ? ct.value : "column").replace("<svg ", "<svg style='width:100%;height:auto' ") : "<div class='vkln-err'><i class='fa fa-exclamation-triangle'></i> That sheet has no columns of numbers to chart.</div>";
                go.disabled = !cd;
            } else { pv.className = "vkln-pv vkln-prev"; pv.innerHTML = tableHtml(trim(got.rows, 8, 10), true); go.disabled = false; }
        }
        function show(dd) {
            var s = SRC[dd.source] || SRC.web, kinds = kindsFor(dd.kind);
            if (!kinds.length) {
                out.innerHTML = "<div class='vkln-err'><i class='fa fa-exclamation-triangle'></i> " + ({ doc: "That link is a document.", deck: "That link is a presentation; open it in Slides.", table: "That link is a spreadsheet." }[dd.kind] || "That link can't go in here.") + (app === "workbook" ? " Link a spreadsheet here." : "") + "</div>";
                return;
            }
            var prev, isAll = !!(dd.tabs && dd.tabs.length);
            if (isAll) prev = "<div class='vkln-deck'>" + dd.tabs.map(function (t, i) { return "<div><b>" + (i + 1) + "</b><span>" + esc(t.name) + "</span><small>" + t.rows.length.toLocaleString("en-IN") + " rows" + (t.cut ? " (cut)" : "") + "</small></div>"; }).join("") + "</div><small class='vkln-count'>Each sheet comes in as a linked sheet of its own" + (dd.cut ? " · very big files are cut at 1,00,000 rows in all" : "") + "</small>";
            else if (dd.kind === "doc") prev = "<div class='vkln-doc'>" + dd.html + "</div>";
            else if (dd.kind === "deck") prev = "<div class='vkln-deck'>" + dd.slides.slice(0, 40).map(function (sl, i) {
                var t = sl.boxes.filter(function (b) { return b.role === "title"; })[0] || sl.boxes.filter(function (b) { return b.html; })[0];
                var tx = t ? String(t.html).replace(/<[^>]+>/g, " ").replace(/&[^;]+;/g, " ").replace(/\s+/g, " ").trim() : "";
                return "<div><b>" + (i + 1) + "</b><span>" + esc(tx || "(no title)") + "</span><small>" + sl.boxes.length + " item" + (sl.boxes.length === 1 ? "" : "s") + "</small></div>";
            }).join("") + "</div><small class='vkln-count'>" + dd.slides.length + " slide" + (dd.slides.length === 1 ? "" : "s") + (dd.aspectRatio ? " · " + dd.aspectRatio : "") + " · text, pictures and tables come in; charts, SmartArt and animations don't</small>";
            else prev = "<div class='vkln-pv vkln-prev'>" + tableHtml(trim(dd.rows, 8, 10), true) + "</div><small class='vkln-count'>" + dd.rows.length.toLocaleString("en-IN") + " rows" + (dd.cut ? " (cut at the limit)" : "") + (dd.rows.length > me.maxRows ? " · " + me.maxRows + " go in as a table" : "") + "</small>";
            out.innerHTML = "<div class='vkln-src'><span style='background:" + s[1] + "'><i class='fa fa-" + s[2] + "'></i></span><b>" + esc(dd.name) + "</b><em>" + s[0] + "</em></div>" +
                (dd.sheets && dd.sheets.length > 1 ? "<label class='vkln-f'>Sheet<select class='vkln-sheet'>" + (app === "workbook" ? "<option value='" + ALL + "'" + (isAll ? " selected" : "") + ">All " + dd.sheets.length + " sheets</option>" : "") + dd.sheets.map(function (n) { return "<option" + (!isAll && n === dd.sheet ? " selected" : "") + ">" + esc(n) + "</option>"; }).join("") + "</select></label>" : "") + prev +
                "<div class='vkln-opts'>" + (kinds.length > 1 ? "<label class='vkln-f'>Put it in as<select class='vkln-kind'>" + kinds.map(function (k) { return "<option value='" + k[0] + "'>" + k[1] + "</option>"; }).join("") + "</select></label>" : "<span class='vkln-as'>" + kinds[0][1] + "</span>") +
                (kinds.some(function (k) { return k[0] === "chart"; }) ? "<label class='vkln-f' hidden>Chart<select class='vkln-ctype'>" + CHART_TYPES.map(function (t) { return "<option value='" + t[0] + "'>" + t[1] + "</option>"; }).join("") + "</select></label>" : "") +
                (dd.kind === "table" ? "<label class='vkln-f'>Refresh<select class='vkln-every'><option value='0'>By hand</option><option value='5'>Every 5 minutes</option><option value='15'>Every 15 minutes</option><option value='60' selected>Every hour</option></select></label>" : "") + "</div>";
            var sel = out.querySelector(".vkln-sheet"); if (sel) sel.onchange = function () { read(sel.value); };
            var kk = out.querySelector(".vkln-kind"); if (kk) kk.onchange = preview;
            var ct = out.querySelector(".vkln-ctype"); if (ct) ct.onchange = preview;
            go.disabled = false; preview();
        }
        d.addEventListener("click", function (e) {
            if (e.target === d || e.target.closest("[data-x]")) { e.preventDefault(); close(); return; }
            if (e.target.closest("[data-read]")) { e.preventDefault(); read(); return; }
            if (e.target.closest("[data-go]") && got) {
                e.preventDefault();
                var k = out.querySelector(".vkln-kind"), ev = out.querySelector(".vkln-every"), ct = out.querySelector(".vkln-ctype");
                var kind = k ? k.value : kindsFor(got.kind)[0][0];
                var link = { url: url.value.trim(), sheet: got.sheet || null, name: got.sheet && got.sheets.length > 1 ? got.sheet : got.name, source: got.source, every: ev ? +ev.value : 0, at: Date.now() };
                if (kind === "chart" && ct) link.chartType = ct.value;
                // the window is modal, so the page can't take the caret until it has closed: insert after that
                var dd = got;
                d.addEventListener("close", function () { if (me.insert(dd, link, kind) !== false) { if (dd.kind === "table" && !(dd.tabs && dd.tabs.length)) VK.toast("Linked " + link.name + ".", "success"); stat(null); tick(); } });
                d.close();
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
        // one read per address and sheet, even when a table and a chart share it; in Workbook, sheets linked to
        // tabs of the same file are read together with one download
        var cache = {}, perUrl = {};
        items.forEach(function (it) { perUrl[it.link.url] = (perUrl[it.link.url] || 0) + 1; });
        return items.reduce(function (p, it) {
            return p.then(function () {
                var together = app === "workbook" && perUrl[it.link.url] > 1;
                var key = it.link.url + "\n" + (together ? ALL : it.link.sheet || "");
                var got = cache[key] || (cache[key] = fetchLink(it.link.url, together ? null : it.link.sheet, together));
                return got.then(function (d) {
                    if (together && d.tabs && d.tabs.length) {
                        var want = String(it.link.sheet || "").toLowerCase(), t = d.tabs.filter(function (x) { return String(x.name).toLowerCase() === want; })[0] || (it.link.sheet ? null : d.tabs[0]);
                        if (!t) { bad.push(it.name + ": the file has no sheet called " + it.link.sheet + " any more."); return; }
                        d = { kind: "table", rows: t.rows, looks: t.looks, styled: t.styled };
                    }
                    if (me.apply(it, d)) n++;
                }, function (e) { bad.push(it.name + ": " + e.message); });
            });
        }, Promise.resolve()).then(function () {
            busy = false;
            stat(bad.length ? bad[0] : null);
            if (bad.length && (!quiet || bad.length === items.length)) VK.toast(bad[0], "error"); else if (!quiet) VK.toast("Refreshed " + n + " link" + (n === 1 ? "" : "s") + ".", "success");
            return n;
        });
    }
    /** A small note in the status bar: when linked data last came in, or why it didn't. */
    function stat(err) {
        var items = me.all(), el = document.getElementById("vklnStat");
        if (!items.length) { if (el) el.hidden = true; return; }
        if (!el) {
            var bar = document.querySelector(".vk-status"); if (!bar) return;
            var host = (bar.querySelector("span") || {}).parentNode || bar;
            el = document.createElement("span"); el.id = "vklnStat"; el.className = "vkln-stat"; el.setAttribute("role", "status");
            el.title = "Linked files: click to see them"; el.style.cursor = "pointer";
            el.addEventListener("click", linksWindow);
            host.appendChild(el);
        }
        var last = 0; items.forEach(function (it) { if (+it.link.at > last) last = +it.link.at; });
        el.hidden = false; el.classList.toggle("bad", !!err);
        el.innerHTML = err ? "<i class='fa fa-exclamation-triangle'></i> Linked data couldn't refresh" : "<i class='fa fa-refresh'></i> Linked data refreshed at " + when(last);
        if (err) el.title = err;
    }
    function tick() {
        var due = me.all().filter(function (it) { var e = +it.link.every || 0; return e > 0 && Date.now() - (+it.link.at || 0) >= e * 60000; });
        if (due.length && document.visibilityState === "visible") refresh(due, true);
    }
    setInterval(tick, 60000);
    setTimeout(function () { stat(null); }, 1500);

    var picked = {};   // ticked links in the Linked files window (kept while it redraws)
    function keyOf(it) { return it.link.url + "\n" + (it.link.sheet || "") + "\n" + it.name; }
    function linksWindow() {
        var items = me.all(), many = items.length > 1;
        var EVERY = "<option value='0'>By hand</option><option value='5'>5 min</option><option value='15'>15 min</option><option value='60'>1 hour</option>";
        var d = win("vklnList", "refresh", "Linked files", "Where this file's linked data comes from. Tick links to change many at once.",
            items.length ? (many ? "<div class='vkln-bulk'><label class='vkln-pickall'><input type='checkbox' data-pickall aria-label='Select all links'/><span data-count></span></label>" +
                "<div class='vkln-bulk-acts'><select data-bulkevery aria-label='How often the ticked links refresh'><option value=''>Set refresh…</option><option value='0'>By hand (no auto refresh)</option><option value='5'>Every 5 minutes</option><option value='15'>Every 15 minutes</option><option value='60'>Every hour</option></select>" +
                "<button type='button' class='vk-btn vk-btn-light' data-bulkr title='Refresh the ticked links now'><i class='fa fa-refresh'></i> Refresh</button>" +
                "<button type='button' class='vk-btn vk-btn-light vkln-danger' data-bulkcut title='Stop linking the ticked links (their data stays)'><i class='fa fa-chain-broken'></i> Stop linking</button></div>" +
                (items.length > 6 ? "<input type='search' class='vkln-find' placeholder='Find a link' aria-label='Find a link'/>" : "") + "</div>" : "") +
                "<div class='vkln-list'>" + items.map(function (it, i) {
                    var s = SRC[it.link.source] || SRC.web;
                    return "<div class='vkln-item' data-i='" + i + "'>" + (many ? "<input type='checkbox' class='vkln-pick' data-pick='" + i + "' aria-label='Select " + esc(it.name) + "'" + (picked[keyOf(it)] ? " checked" : "") + "/>" : "") +
                        "<span style='background:" + s[1] + "'><i class='fa fa-" + s[2] + "'></i></span><div><b>" + esc(it.name) + "</b><small>" + esc(it.link.url) + "</small><small>" + (it.link.every ? "Every " + it.link.every + " min" : "By hand") + " · last " + when(it.link.at) + "</small></div>" +
                        "<select data-every='" + i + "' aria-label='How often'>" + EVERY + "</select>" +
                        "<button type='button' class='vk-btn vk-btn-light' data-one='" + i + "' title='Refresh now'><i class='fa fa-refresh'></i></button><button type='button' class='vkad-rm' data-cut='" + i + "' title='Stop linking (keeps the data)'><i class='fa fa-chain-broken'></i></button></div>";
                }).join("") + "</div>"
                : "<div class='vkad-empty'><i class='fa fa-link'></i> Nothing is linked yet. Use Link to a file.</div>",
            "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button>" + (items.length ? "<button type='button' class='vk-btn vk-btn-grad' data-allr><i class='fa fa-refresh'></i> Refresh all</button>" : ""),
            "<i class='fa fa-lightbulb-o'></i> Tick links (or Select all), then set how often they refresh, refresh them or stop linking them in one go. Stopping a link keeps its data.");
        [].forEach.call(d.querySelectorAll("[data-every]"), function (s) { var it = items[+s.getAttribute("data-every")]; s.value = String(it.link.every || 0); s.onchange = function () { it.link.every = +s.value; save(it); }; });
        // the ticked links that are shown (a search hides the rest, and hidden links are never changed)
        function sel() { return visible().filter(function (it) { return picked[keyOf(it)]; }); }
        function visible() { return [].filter.call(d.querySelectorAll(".vkln-item"), function (r) { return !r.hidden; }).map(function (r) { return items[+r.getAttribute("data-i")]; }); }
        function paint() {
            if (!many) return;
            var n = sel().length, vis = visible(), all = d.querySelector("[data-pickall]");
            var visPicked = vis.filter(function (it) { return picked[keyOf(it)]; }).length;
            all.checked = vis.length > 0 && visPicked === vis.length; all.indeterminate = visPicked > 0 && visPicked < vis.length;
            d.querySelector("[data-count]").textContent = n ? n + " of " + items.length + " selected" : "Select all " + (vis.length < items.length ? vis.length + " shown" : items.length);
            [].forEach.call(d.querySelectorAll(".vkln-bulk-acts select, .vkln-bulk-acts button"), function (b) { b.disabled = !n; var dd = b.parentNode && b.parentNode.classList && b.parentNode.classList.contains("vkx-dd") ? b.parentNode : null; if (dd) dd.classList.toggle("vkx-disabled", !n); });
            var tg = d.querySelector(".vkln-bulk-acts .vkx-dd .vkx-toggle"); if (tg) tg.disabled = !n;
            [].forEach.call(d.querySelectorAll(".vkln-item"), function (r) { r.classList.toggle("on", !!picked[keyOf(items[+r.getAttribute("data-i")])]); });
        }
        d.addEventListener("change", function (e) {
            var t = e.target;
            if (t.hasAttribute("data-pick")) { var it = items[+t.getAttribute("data-pick")]; if (t.checked) picked[keyOf(it)] = 1; else delete picked[keyOf(it)]; paint(); }
            else if (t.hasAttribute("data-pickall")) { var on = t.checked; visible().forEach(function (it) { if (on) picked[keyOf(it)] = 1; else delete picked[keyOf(it)]; }); [].forEach.call(d.querySelectorAll("[data-pick]"), function (c) { c.checked = !!picked[keyOf(items[+c.getAttribute("data-pick")])]; }); paint(); }
            else if (t.hasAttribute("data-bulkevery")) {
                if (t.value === "") return;
                var v = +t.value, list = sel(); if (!list.length) return;
                list.forEach(function (it) { it.link.every = v; save(it); });
                VK.toast(list.length + " link" + (list.length > 1 ? "s" : "") + (v ? " now refresh every " + (v === 60 ? "hour" : v + " minutes") : " now refresh only by hand") + ".", "success");
                linksWindow();
            }
        });
        var find = d.querySelector(".vkln-find");
        if (find) find.addEventListener("input", function () {
            var q = find.value.toLowerCase();
            [].forEach.call(d.querySelectorAll(".vkln-item"), function (r) { var it = items[+r.getAttribute("data-i")]; r.hidden = !!q && (it.name + " " + it.link.url).toLowerCase().indexOf(q) < 0; });
            paint();
        });
        paint();
        d.addEventListener("click", function (e) {
            if (e.target === d || e.target.closest("[data-x]")) { e.preventDefault(); close(); return; }
            var b = e.target.closest("[data-one],[data-cut],[data-allr],[data-bulkr],[data-bulkcut]"); if (!b || b.disabled) return;
            e.preventDefault();
            if (b.hasAttribute("data-allr")) { refresh(items).then(linksWindow); return; }
            if (b.hasAttribute("data-bulkr")) { refresh(sel()).then(linksWindow); return; }
            if (b.hasAttribute("data-bulkcut")) {
                var list = sel(); if (!list.length) return;
                list.forEach(function (x) { unlink(x); delete picked[keyOf(x)]; });
                linksWindow(); stat(null);
                VK.toast("Stopped linking " + list.length + " link" + (list.length > 1 ? "s" : "") + ". The data stays.", "info");
                return;
            }
            var it = items[+(b.getAttribute("data-one") || b.getAttribute("data-cut"))];
            if (b.hasAttribute("data-one")) refresh([it]).then(linksWindow);
            else { unlink(it); delete picked[keyOf(it)]; linksWindow(); stat(null); VK.toast("Stopped linking " + it.name + ". The data stays.", "info"); }
        });
    }
    function save(it) {
        if (app === "pages") { it.obj.setAttribute("data-link", JSON.stringify(it.link)); PG.changed && PG.changed(); }
        else if (app === "slides") SL.changed(); else WB.commit(false);
    }
    function unlink(it) {
        if (app === "pages") { it.obj.removeAttribute("data-link"); it.obj.classList.remove("pg-linked"); it.obj.classList.remove("pg-linked-chart"); PG.changed && PG.changed(); }
        else { delete it.obj.link; if (app === "slides") SL.changed(); else WB.commit(false); }
    }

    // ------------------------------------------------------------ open a Word / PowerPoint file from this computer (read on the server like a link)
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    function openFile() {
        var want = app === "pages" ? ".docx" : app === "slides" ? ".pptx" : null; if (!want) return;
        var inp = document.createElement("input"); inp.type = "file"; inp.accept = want;
        inp.addEventListener("change", function () {
            var f = inp.files && inp.files[0]; if (!f) return;
            if (f.size > 50 * 1024 * 1024) { VK.toast("Pick a file under 50 MB.", "error"); return; }
            if (VK.closeDialog) { var bs = document.querySelector("dialog[open].vk-dialog"); if (bs) try { VK.closeDialog(bs); } catch (e) { bs.close(); } }
            VK.toast("Opening " + f.name + "…", "info");
            fetch("/links/open?name=" + encodeURIComponent(f.name), { method: "POST", headers: { "RequestVerificationToken": token(), "Content-Type": "application/octet-stream" }, body: f, credentials: "same-origin" })
                .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
                .then(function (res) {
                    if (!res.ok) { VK.toast(res.error || "That file couldn't be opened.", "error"); return; }
                    var d = res.data || {};
                    if (app === "pages") openDoc(d, f.name); else if (app === "slides") { if (d.kind !== "deck") { VK.toast("That isn't a PowerPoint presentation.", "error"); return; } addDeck(d); }
                })
                .catch(function () { VK.toast("The file couldn't be sent. Check the connection and try again.", "error"); });
        });
        inp.click();
    }
    /** Pages: an empty document takes the file in place; otherwise the file becomes a new document. */
    function openDoc(d, fileName) {
        var PG = window.PG; if (!PG || d.kind !== "doc" || !d.html) { VK.toast("That isn't a Word document.", "error"); return; }
        var info = d.doc || {}, title = String(fileName || "Document").replace(/\.docx$/i, "");
        var empty = !PG.page.textContent.trim() && !PG.page.querySelector("img,table,hr");
        if (empty) {
            PG.page.innerHTML = d.html;
            if (info.header) PG.header.innerHTML = esc(info.header);
            if (info.footer) PG.footer.innerHTML = esc(info.footer);
            var ti = document.getElementById("docTitle"); if (ti && /^(untitled|document)/i.test(ti.value || "")) { ti.value = title; ti.dispatchEvent(new Event("change", { bubbles: true })); }
            if (PG.changed) PG.changed(); else if (VK.changed) VK.changed(PG.content);
            if (PG.relayout) PG.relayout();
            VK.toast(fileName + " is open.", "success");
            return;
        }
        var o = JSON.parse(PG.content()); o.html = d.html; o.header = info.header ? esc(info.header) : ""; o.footer = info.footer ? esc(info.footer) : ""; o.versions = []; o.comments = []; o.mail = null;
        if (info.orientation) o.orientation = info.orientation;
        fetch("/pages/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: title, content: JSON.stringify(o) }), credentials: "same-origin" })
            .then(function (r) { return r.json(); })
            .then(function (res) { if (!res.ok) throw new Error(res.error || "not saved"); VK.toast(fileName + " opened as a new document.", "success"); setTimeout(function () { location.href = "/pages/editor?id=" + res.id; }, 400); })
            .catch(function (e) { VK.toast("The document couldn't be saved: " + e.message, "error"); });
    }
    VK.on("vkOpenFile", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); openFile(); });
    VK.on("vkLinkOpen", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); open(); });
    VK.on("vkLinkRefresh", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); var all = me.all(); if (!all.length) { VK.toast("Nothing is linked yet. Use Link to a file.", "info"); return; } refresh(all); });
    VK.on("vkLinkList", function () { VK.closeRibbonMenus && VK.closeRibbonMenus(); linksWindow(); });
    window.VKLinks = { fetch: fetchLink, open: open, refresh: function () { return refresh(me.all()); }, all: function () { return me.all(); } };
})();

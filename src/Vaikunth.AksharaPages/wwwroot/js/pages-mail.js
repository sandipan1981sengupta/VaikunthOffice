/* Akshara Pages · Mailings (a recipient list, merge fields, address block and greeting line, preview, merge to a new
   document or the printer, envelopes and labels) and more References (index, table of figures, cross-references).
   Our own wording and layouts. ES5 only. */
(function () {
    "use strict";
    var PG = window.PG; if (!PG) return;
    var on = VK.on, page = PG.page, doc = PG.doc, esc = PG.esc;
    function changed() { PG.changed(); }
    function list() { return doc.mail || (doc.mail = { fields: [], rows: [] }); }

    // ------------------------------------------------------------ the recipient list (pasted from a sheet or typed)
    function parse(text) {
        var lines = String(text || "").replace(/\r/g, "").split("\n").filter(function (l) { return l.trim(); }); if (!lines.length) return null;
        var sep = lines[0].indexOf("\t") >= 0 ? "\t" : ",";
        function split(l) { if (sep === "\t") return l.split("\t"); var out = [], cur = "", q = false; for (var i = 0; i < l.length; i++) { var c = l[i]; if (c === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (c === "," && !q) { out.push(cur); cur = ""; } else cur += c; } out.push(cur); return out; }
        var head = split(lines[0]).map(function (h, i) { return h.trim() || "Field " + (i + 1); });
        return { fields: head, rows: lines.slice(1).map(function (l) { var p = split(l), o = {}; head.forEach(function (h, i) { o[h] = (p[i] || "").trim(); }); return o; }) };
    }
    function toText(m) { return m.fields.join("\t") + "\n" + m.rows.map(function (r) { return m.fields.map(function (f) { return r[f] || ""; }).join("\t"); }).join("\n"); }
    var SAMPLE = "First name\tLast name\tTitle\tCompany\tAddress\tCity\tPIN\tEmail\nAsha\tRao\tMs\tSunrise Schools\t12 Lake Road\tBengaluru\t560001\tasha@example.com\nVikram\tSingh\tMr\tKaveri Foods\t4 Ring Road\tPune\t411001\tvikram@example.com\nMeera\tIyer\tDr\tMetro Clinic\t9 MG Road\tKochi\t682011\tmeera@example.com";
    on("mailRecipients", function () {
        var m = list();
        PG.panel("Recipients", "address-book-o", "<p class='pg-bs-muted'>Paste rows from Hrishikesha Workbook or any sheet (the first row holds the field names), or type them with tabs or commas between the parts.</p><textarea id='mlText' class='pg-chdata' rows='10' placeholder='First name, Last name, Address, City'>" + esc(m.fields.length ? toText(m) : "") + "</textarea><div class='pg-btnrow'><button type='button' class='vk-btn vk-btn-light' id='mlSample'><i class='fa fa-magic'></i> Use a sample list</button><button type='button' class='vk-btn vk-btn-light' id='mlFile'><i class='fa fa-upload'></i> From a .csv file</button></div>", "Use this list", function () {
            var p = parse(PG.fval("mlText")); if (!p || !p.rows.length) { VK.toast("Add a heading row and at least one person.", "info"); return false; }
            doc.mail = { fields: p.fields, rows: p.rows, on: p.rows.map(function () { return true; }) }; changed(); fillFields(); VK.toast(p.rows.length + " recipient" + (p.rows.length === 1 ? "" : "s") + " with " + p.fields.length + " fields. Insert fields where the details should go.", "success");
        }, "620px");
        document.getElementById("mlSample").addEventListener("click", function () { document.getElementById("mlText").value = SAMPLE; });
        document.getElementById("mlFile").addEventListener("click", function () { var i = document.createElement("input"); i.type = "file"; i.accept = ".csv,.txt,.tsv"; i.onchange = function () { var f = i.files[0]; if (!f) return; var rd = new FileReader(); rd.onload = function () { document.getElementById("mlText").value = rd.result; }; rd.readAsText(f); }; i.click(); });
    });
    on("mailEdit", function () {
        var m = list(); if (!m.rows.length) { VK.handlers.mailRecipients(); return; }
        m.on = m.on || m.rows.map(function () { return true; });
        PG.panel("Edit recipient list", "check-square-o", "<p class='pg-bs-muted'>Untick anyone who shouldn't get a copy.</p><div class='pg-mltable'><table><thead><tr><th></th>" + m.fields.map(function (f) { return "<th>" + esc(f) + "</th>"; }).join("") + "</tr></thead><tbody>" + m.rows.map(function (r, i) { return "<tr><td><input type='checkbox' data-ml='" + i + "'" + (m.on[i] !== false ? " checked" : "") + "/></td>" + m.fields.map(function (f) { return "<td>" + esc(r[f]) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>", "Save", function (b) {
            [].forEach.call(b.querySelectorAll("[data-ml]"), function (x) { m.on[+x.getAttribute("data-ml")] = x.checked; }); changed();
        }, "720px");
    });
    function active() { var m = list(); return m.rows.filter(function (r, i) { return !m.on || m.on[i] !== false; }); }

    // ------------------------------------------------------------ merge fields
    function fieldHtml(f) { return "<span class='pg-merge' contenteditable='false' data-merge='" + esc(f) + "'>«" + esc(f) + "»</span>"; }
    on("mailField", function (f) { if (!f) return; PG.restore(); PG.insertHTML(fieldHtml(f) + "&nbsp;"); });
    on("mailAddress", function () {
        var m = list(); if (!m.fields.length) { VK.toast("Pick recipients first (Mailings › Recipients).", "info"); return; }
        var has = function (re) { return m.fields.filter(function (f) { return re.test(f); })[0]; };
        var name = [has(/^title$/i), has(/first/i), has(/last|surname/i)].filter(Boolean), org = has(/company|organi[sz]ation/i), addr = has(/address/i), city = has(/city|town/i), pin = has(/pin|zip|post/i);
        var lines = [name.map(fieldHtml).join(" "), org && fieldHtml(org), addr && fieldHtml(addr), [city && fieldHtml(city), pin && fieldHtml(pin)].filter(Boolean).join(" ")].filter(Boolean);
        PG.restore(); PG.insertHTML("<p class='pg-address'>" + lines.join("<br>") + "</p>");
    });
    on("mailGreeting", function (style) {
        var m = list(); if (!m.fields.length) { VK.toast("Pick recipients first (Mailings › Recipients).", "info"); return; }
        var first = m.fields.filter(function (f) { return /first|name/i.test(f); })[0] || m.fields[0], title = m.fields.filter(function (f) { return /^title$/i.test(f); })[0], last = m.fields.filter(function (f) { return /last|surname/i.test(f); })[0];
        var g = style === "formal" ? "Dear " + (title ? fieldHtml(title) + " " : "") + (last ? fieldHtml(last) : fieldHtml(first)) + "," : "Hello " + fieldHtml(first) + ",";
        PG.restore(); PG.insertHTML("<p>" + g + "</p>");
    });
    function fillFields() {
        var m = list();
        [].forEach.call(document.querySelectorAll("[data-pg-mergefields]"), function (el) { el.innerHTML = m.fields.length ? m.fields.map(function (f) { return "<button type='button' class='vk-rmi' data-cmd='mailField' data-arg='" + esc(f) + "'><i class='fa fa-tag'></i> " + esc(f) + "</button>"; }).join("") : "<p class='pg-bs-muted' style='padding:6px 10px'>Pick recipients first.</p>"; });
        var c = document.getElementById("mailCount"); if (c) c.textContent = m.rows.length ? active().length + " of " + m.rows.length : "";
    }
    on("mailHighlight", function () { document.body.classList.toggle("pg-merge-hl"); });

    // ------------------------------------------------------------ preview the merged copy, one person at a time
    var preview = -1;
    function fill(root, row) { [].forEach.call(root.querySelectorAll("[data-merge]"), function (s) { var f = s.getAttribute("data-merge"); s.textContent = row ? (row[f] != null ? row[f] : "") : "«" + f + "»"; s.classList.toggle("filled", !!row); }); }
    function showPreview() { var rows = active(); if (preview >= rows.length) preview = rows.length - 1; fill(page, preview >= 0 ? rows[preview] : null); fill(PG.header, preview >= 0 ? rows[preview] : null); var n = document.getElementById("mailRec"); if (n) n.textContent = preview >= 0 ? preview + 1 + " / " + rows.length : "–"; VK.handlers && document.querySelectorAll('[data-cmd="mailPreview"]').forEach(function (b) { b.classList.toggle("on", preview >= 0); }); }
    on("mailPreview", function () { if (!active().length) { VK.toast("Pick recipients first.", "info"); return; } preview = preview >= 0 ? -1 : 0; showPreview(); });
    on("mailNav", function (d) { var rows = active(); if (!rows.length) return; if (preview < 0) preview = 0; else if (d === "first") preview = 0; else if (d === "last") preview = rows.length - 1; else preview = Math.max(0, Math.min(rows.length - 1, preview + (+d))); showPreview(); });
    // never save filled-in values: the file keeps the «fields»
    var content0 = PG.content;
    PG.content = function () { if (preview < 0) return content0(); var keep = preview; fill(page, null); fill(PG.header, null); var c = content0(); var rows = active(); fill(page, rows[keep]); fill(PG.header, rows[keep]); return c; };
    VK.getContent = PG.content;
    on("mailCheck", function () {
        var used = [].map.call(page.querySelectorAll("[data-merge]"), function (s) { return s.getAttribute("data-merge"); }), m = list(), miss = used.filter(function (f) { return m.fields.indexOf(f) < 0; }), empty = 0;
        active().forEach(function (r) { used.forEach(function (f) { if (!r[f]) empty++; }); });
        PG.panel("Check for errors", "check-circle-o", "<p>" + (used.length ? used.length + " field" + (used.length === 1 ? "" : "s") + " in the document." : "There are no merge fields in the document yet.") + "</p>" + (miss.length ? "<p class='pg-warn'><i class='fa fa-exclamation-triangle'></i> Not in the list: " + esc(miss.join(", ")) + "</p>" : "<p><i class='fa fa-check' style='color:#2E9E5B'></i> Every field is in the recipient list.</p>") + (empty ? "<p class='pg-bs-muted'>" + empty + " empty value" + (empty === 1 ? "" : "s") + " will leave a blank.</p>" : ""), "OK", function () { }, "440px");
    });

    // ------------------------------------------------------------ finish: one copy per person, as a new document or straight to the printer
    function merged() {
        var rows = active(), base = page.innerHTML;
        return rows.map(function (r) { var box = document.createElement("div"); box.innerHTML = base; fill(box, r); box.querySelectorAll("[data-merge]").forEach(function (s) { s.replaceWith(document.createTextNode(s.textContent)); }); return box.innerHTML; }).join("<hr class='pg-pagebreak'>");
    }
    function saveNew(title, html, extra) {
        var o = JSON.parse(content0()); o.html = html; o.versions = []; o.mail = null; o.comments = []; if (extra) for (var k in extra) o[k] = extra[k];
        var t = document.querySelector('input[name="__RequestVerificationToken"]');
        return fetch("/pages/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": t ? t.value : "" }, body: JSON.stringify({ documentId: null, title: title, content: JSON.stringify(o) }) })
            .then(function (r) { return r.json(); }).then(function (res) { if (!res.ok) throw new Error(res.error || "not saved"); window.open("/pages/editor?id=" + res.id, "_blank"); return res; });
    }
    PG.saveNew = saveNew;
    on("mailFinish", function (how) {
        var rows = active(); if (!rows.length) { VK.toast("Pick recipients first.", "info"); return; }
        if (!page.querySelector("[data-merge]")) { VK.toast("Insert at least one merge field first.", "info"); return; }
        if (how === "print") { var keep = page.innerHTML; page.innerHTML = merged(); setTimeout(function () { window.print(); page.innerHTML = keep; }, 250); return; }
        saveNew((PG.val("docTitle") || "Letter") + " (merged)", merged()).then(function () { VK.toast(rows.length + " copies are in a new document. It opens in a new tab.", "success"); }).catch(function () { VK.toast("The merged document couldn't be made.", "error"); });
    });

    // ------------------------------------------------------------ envelopes and labels
    on("mailEnvelope", function () {
        PG.panel("Envelope", "envelope-o", "<label class='vk-field'>Send to<textarea id='enTo' rows='4' class='pg-chdata' placeholder='Name&#10;Street&#10;City PIN'></textarea></label><label class='vk-field'>From<textarea id='enFrom' rows='3' class='pg-chdata'>" + esc(VK.me || "") + "</textarea></label><label class='vk-check'><input type='checkbox' id='enMerge'/> Use the recipient list instead (one envelope each)</label>", "Make envelopes", function () {
            var to = PG.fval("enTo"), from = PG.fval("enFrom"), many = PG.fval("enMerge") && active().length;
            var one = function (t) { return "<div class='pg-envelope'><p class='pg-env-from'>" + esc(from).replace(/\n/g, "<br>") + "</p><p class='pg-env-to'>" + t + "</p></div>"; };
            var html = many ? active().map(function (r) { return one(esc(addressOf(r)).replace(/\n/g, "<br>")); }).join("<hr class='pg-pagebreak'>") : one(esc(to).replace(/\n/g, "<br>"));
            saveNew("Envelopes", html, { pageSize: "DL", orientation: "landscape", margins: "narrow", header: "", footer: "", pageNumbers: "none" }).then(function () { VK.toast("Envelopes are ready in a new tab (DL size, landscape).", "success"); });
        }, "460px");
    });
    function addressOf(r) { var keys = Object.keys(r); var g = function (re) { var k = keys.filter(function (x) { return re.test(x); })[0]; return k ? r[k] : ""; }; return [[g(/^title$/i), g(/first/i), g(/last|surname/i)].filter(Boolean).join(" ") || g(/name/i), g(/company/i), g(/address/i), [g(/city|town/i), g(/pin|zip|post/i)].filter(Boolean).join(" ")].filter(Boolean).join("\n"); }
    on("mailLabels", function () {
        PG.panel("Labels", "th", "<div class='pg-two'><label class='vk-field'>Across<input id='lbC' type='number' value='3' min='1' max='5'/></label><label class='vk-field'>Down<input id='lbR' type='number' value='8' min='1' max='14'/></label></div><label class='vk-field'>Same text on every label (leave empty to use the recipient list)<textarea id='lbT' rows='3' class='pg-chdata'></textarea></label>", "Make labels", function () {
            var cols = Math.max(1, Math.min(5, +PG.fval("lbC") || 3)), rowsN = Math.max(1, Math.min(14, +PG.fval("lbR") || 8)), t = PG.fval("lbT"), items = []; if (t) { for (var q = 0; q < cols * rowsN; q++) items.push(t); } else items = active().map(addressOf);
            if (!items.length) { VK.toast("Type the label text or pick recipients.", "info"); return false; }
            var per = cols * rowsN, pages = [], h = Math.floor(26 / rowsN * 10) / 10;
            for (var i = 0; i < items.length; i += per) { var chunk = items.slice(i, i + per), html = "<table class='pg-labels'><tbody>"; for (var r = 0; r < rowsN; r++) { html += "<tr>"; for (var c = 0; c < cols; c++) { var it = chunk[r * cols + c]; html += "<td style='height:" + h + "cm;width:" + (100 / cols).toFixed(2) + "%'>" + (it ? esc(it).replace(/\n/g, "<br>") : "") + "</td>"; } html += "</tr>"; } pages.push(html + "</tbody></table>"); }
            saveNew("Labels", pages.join("<hr class='pg-pagebreak'>"), { margins: "narrow", header: "", footer: "", pageNumbers: "none" }).then(function () { VK.toast("Labels are ready in a new tab.", "success"); });
        }, "460px");
    });

    // ------------------------------------------------------------ References: index, table of figures, cross-references
    on("indexMark", function () {
        var r = PG.range(); if (!r || r.collapsed || !PG.inDoc(r.startContainer)) { VK.toast("Select the word or phrase to put in the index.", "info"); return; }
        var t = r.toString().trim(); PG.ask("Mark index entry", "Entry", t, function (v) { if (!v) return; var sp = document.createElement("span"); sp.className = "pg-ixe"; sp.setAttribute("data-ix", v); try { r.surroundContents(sp); } catch (e) { sp.textContent = t; r.deleteContents(); r.insertNode(sp); } changed(); VK.toast("Marked. Insert index lists every marked entry with its page.", "success"); });
    });
    function pageOf(el) { var h = PG.pageHeightPx(), top = el.getBoundingClientRect().top - page.getBoundingClientRect().top + (parseFloat(getComputedStyle(PG.sheet).getPropertyValue("--mt")) || 96); return Math.max(1, Math.floor(top / h) + 1); }
    function indexHtml() {
        var map = {}; page.querySelectorAll("[data-ix]").forEach(function (s) { var k = s.getAttribute("data-ix"); (map[k] = map[k] || []).indexOf(pageOf(s)) < 0 && map[k].push(pageOf(s)); });
        var keys = Object.keys(map).sort(function (a, b) { return a.localeCompare(b); }); if (!keys.length) return "<p><i>No index entries yet. Select a word and use Mark entry.</i></p>";
        var last = "", out = "";
        keys.forEach(function (k) { var L = k.charAt(0).toUpperCase(); if (L !== last) { out += "<p class='pg-ix-letter'><b>" + esc(L) + "</b></p>"; last = L; } out += "<p class='pg-ix-row'>" + esc(k) + ", " + map[k].join(", ") + "</p>"; });
        return out;
    }
    on("indexInsert", function () { var old = page.querySelector(".pg-index"); if (old) { old.innerHTML = "<h2>Index</h2>" + indexHtml(); changed(); return; } PG.restore(); PG.insertHTML("<div class='pg-index' contenteditable='false'><h2>Index</h2>" + indexHtml() + "</div><p><br></p>"); });
    on("indexUpdate", function () { var old = page.querySelector(".pg-index"); if (!old) { VK.toast("There's no index yet.", "info"); return; } old.innerHTML = "<h2>Index</h2>" + indexHtml(); changed(); VK.toast("Index updated.", "success"); });
    function figuresHtml(kind) {
        var caps = [].slice.call(page.querySelectorAll(".pg-caption" + (kind ? "[data-kind='" + kind + "']" : "")));
        if (!caps.length) return "<p><i>No captions yet. Use References › Insert caption under pictures and tables.</i></p>";
        return caps.map(function (c, i) { if (!c.id) c.id = "cap-" + PG.uid(""); return "<p class='pg-tof-row'><a href='#" + c.id + "'>" + esc(c.innerText.trim()) + "</a><span>" + pageOf(c) + "</span></p>"; }).join("");
    }
    on("figuresInsert", function (kind) { var old = page.querySelector(".pg-tof"); var html = "<h2>" + (kind === "Table" ? "Tables" : "Figures") + "</h2>" + figuresHtml(kind); if (old) { old.innerHTML = html; changed(); return; } PG.restore(); PG.insertHTML("<div class='pg-tof' contenteditable='false' data-kind='" + (kind || "") + "'>" + html + "</div><p><br></p>"); });
    on("figuresUpdate", function () { var old = page.querySelector(".pg-tof"); if (!old) { VK.toast("There's no table of figures yet.", "info"); return; } var k = old.getAttribute("data-kind"); old.innerHTML = "<h2>" + (k === "Table" ? "Tables" : "Figures") + "</h2>" + figuresHtml(k); changed(); });
    on("crossRef", function () {
        var targets = [];
        page.querySelectorAll("h1,h2,h3").forEach(function (h) { if (!h.closest(".pg-tof,.pg-index,.pg-toc")) targets.push(["Heading", h]); });
        page.querySelectorAll(".pg-caption").forEach(function (c) { targets.push([c.getAttribute("data-kind") || "Caption", c]); });
        page.querySelectorAll(".pg-bm[id]").forEach(function (b) { targets.push(["Bookmark", b]); });
        if (!targets.length) { VK.toast("Add headings, captions or bookmarks first: they're what a cross-reference points to.", "info"); return; }
        PG.keep();
        PG.panel("Cross-reference", "link", "<label class='vk-field'>Refer to<select id='xrT' class='vk-rsel' size='8'>" + targets.map(function (t, i) { return "<option value='" + i + "'" + (i ? "" : " selected") + ">" + t[0] + ": " + esc((t[1].getAttribute("data-bm") || t[1].innerText).trim().slice(0, 60)) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Insert<select id='xrK' class='vk-rsel'><option value='text'>Its text</option><option value='page'>Its page number</option><option value='both'>Text and \"on page\"</option></select></label>", "Insert", function () {
            var t = targets[+PG.fval("xrT")]; if (!t) return; var el = t[1]; if (!el.id) el.id = "ref-" + PG.uid("");
            var txt = (el.getAttribute("data-bm") || el.innerText).trim(), k = PG.fval("xrK"), show = k === "page" ? String(pageOf(el)) : k === "both" ? txt + " on page " + pageOf(el) : txt;
            PG.close("pgxDialog"); PG.restore(); PG.insertHTML("<a class='pg-xref' href='#" + el.id + "' data-xref='" + k + "'>" + esc(show) + "</a>&nbsp;");
        }, "460px");
    });

    fillFields();
})();

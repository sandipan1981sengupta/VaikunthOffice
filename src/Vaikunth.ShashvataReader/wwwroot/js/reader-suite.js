/* Shashwat Reader · sign with a USB token, sign many PDFs at once, read invoices into a sheet, change a whole paragraph.
   Works on RD.pro (reader-pro.js) and VK.suite. Server: TokenSignController, PdfToolsController. Helper program: Vaikunth.SignHelper. ES5. */
(function () {
    "use strict";
    var RD = window.RD; if (!RD || !RD.pro) return; var T = RD.tools, P = RD.pro, lib = window.pdfjsLib, on = VK.on;
    function $(id) { return document.getElementById(id); }
    function esc(s) { return VK.suite.esc(s); }
    function win(o) { o.cls = "vks-win " + (o.cls || ""); return VK.splitWindow(o); }
    function shut(id) { var d = $(id); if (d && d.open) d.close(); }
    function bytesOf(f) { return f.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }

    // ============================================================ a whole paragraph
    on("editPara", function () { if (!P.need()) return; RD.paraMode = true; T.setTool("edittext", true); VK.toast("Click a paragraph. Your words flow to the next line by themselves. Click outside it when you are done."); });
    var tool0 = VK.handlers.tool; on("tool", function (t) { if (t === "edittext" && RD.paraMode) { RD.paraMode = false; if (T.tool() === "edittext") return; } return tool0.apply(this, arguments); });
    /** Pieces of text side by side without a wide gap: one line of one column. */
    function segments(items) {
        var out = []; P.joinLines(items, 0).forEach(function (l) {
            var cur = null; l.items.forEach(function (it) { if (cur && it.x - cur.right < Math.max(cur.fs, it.fs) * 1.6) { if (it.x - cur.right > it.fs * .18 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += " "; cur.text += it.str; cur.right = it.x + it.w; cur.items.push(it); } else { cur = { x: it.x, right: it.x + it.w, base: it.base, fs: it.fs, text: it.str, items: [it] }; out.push(cur); } });
        });
        out.forEach(function (s) { var big = s.items.slice().sort(function (a, b) { return b.str.length - a.str.length; })[0]; s.fs = big.fs; s.font = big.font; s.bold = big.bold; s.italic = big.italic; s.y = s.base - s.fs * .86; }); return out;
    }
    var MARKED = /^\s*([•▪●◦‣\-–*]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|\(?[ivx]{1,4}[.)])\s/;
    /** The paragraph around a line: same column, same size, even spacing, until a short last line, an indent or a list mark. */
    function paragraph(segs, hit) {
        function next(a, dir) { var best = null, d = 1e9; segs.forEach(function (b) { var g = (b.base - a.base) * dir; if (b === a || g <= a.fs * .5 || g > a.fs * 1.95 || Math.abs(b.fs - a.fs) > a.fs * .12 || b.bold !== a.bold) return; if (Math.min(a.right, b.right) - Math.max(a.x, b.x) < Math.min(a.right - a.x, b.right - b.x) * .4) return; if (g < d) { d = g; best = b; } }); return best; }
        var list = [hit], x; for (x = next(hit, -1); x && list.length < 80; x = next(x, -1)) list.unshift(x); for (x = next(hit, 1); x && list.length < 160; x = next(x, 1)) list.push(x);
        var left = Math.min.apply(null, list.map(function (s) { return s.x; })), right = Math.max.apply(null, list.map(function (s) { return s.right; })), gaps = list.slice(1).map(function (s, i) { return s.base - list[i].base; }), lead = gaps.length ? Math.min.apply(null, gaps) : hit.fs * 1.2, at = list.indexOf(hit);
        function cut(i) { var a = list[i], b = list[i + 1], word = b.text.trim().split(/\s/)[0].length * b.fs * .5; return b.base - a.base > lead * 1.28 || right - a.right > word + a.fs * 1.5 || b.x - left > b.fs * .9 && a.x - left < a.fs * .5 && !MARKED.test(a.text) || MARKED.test(b.text); }
        var from = at, to = at; while (from > 0 && !cut(from - 1)) from--; while (to < list.length - 1 && !cut(to)) to++; return { lines: list.slice(from, to + 1), lead: lead, right: right };
    }
    RD.paragraph = paragraph; RD.segments = segments;
    T.onParaClick = function (n, p) {
        P.textItems(n).then(function (items) {
            var segs = segments(items), hit = segs.filter(function (s) { return p[0] >= s.x - 2 && p[0] <= s.right + 2 && p[1] >= s.y - 2 && p[1] <= s.base + s.fs * .4; })[0];
            if (!hit) { VK.toast("There's no PDF text just there. Click on the words of a paragraph."); return; }
            var g = paragraph(segs, hit), L = g.lines, first = L[0], last = L[L.length - 1], x = Math.min.apply(null, L.map(function (s) { return s.x; })), own = Math.max.apply(null, L.map(function (s) { return s.right; }));
            var src = Math.round(first.x) + ":" + Math.round(first.base) + ":p"; if (T.marks().some(function (m) { return m.kind === "cover" && m.page === n && (m.src0 === src || Math.abs(m.x - x) < 6 && m.y <= hit.base && m.y + m.h >= hit.base); })) { VK.toast("You changed this one already. Choose Select, then double-click your new text to change it again."); return; }
            var text = L.reduce(function (t, s) { var a = s.text.replace(/\s+/g, " ").trim(); if (!t) return a; return /[A-Za-z]-$/.test(t) && /^[a-z]/.test(a) ? t.slice(0, -1) + a : t + " " + a; }, "");
            var wide = Math.max(own, L.length > 1 ? g.right : own) - x + 1.5; if (L.length === 1) { var pageW = RD.sizes()[n - 1].w; wide = Math.max(wide, Math.min(pageW - x - 36, wide * 1.6)); segs.forEach(function (s) { if (s !== hit && s.x > hit.right && Math.abs(s.base - hit.base) < 40) wide = Math.min(wide, Math.max(own - x + 1.5, s.x - x - 6)); }); }
            var below = RD.sizes()[n - 1].h - 24; segs.forEach(function (s) { if (L.indexOf(s) < 0 && s.base > last.base + 2 && s.x < x + wide && s.right > x) below = Math.min(below, s.y); });
            var y = first.y, h = last.base + last.fs * .3 - y, lead = L.length > 1 ? Math.max(1, Math.min(2, (last.base - first.base) / (L.length - 1) / hit.fs)) : 1.2, X = T.num(x - .8), W = T.num(Math.max(own - x + 2, 8));
            var m = { page: n, kind: "cover", x: X, y: T.num(y), w: W, h: T.num(h), w0: W, h0: T.num(h), fill: P.paperColour(n, X, y, W, h), text: text, orig: text, fs: T.num(hit.fs), fs0: T.num(hit.fs), font: hit.font, bold: hit.bold, italic: hit.italic, color: P.inkColour(n, first.x, first.y, first.right - first.x, first.fs), src0: src, wrap: T.num(wide), lead: Math.round(lead * 100) / 100, room: T.num(Math.max(h, below - y - 2)) };
            var el = RD.pageEls()[n - 1], r = el.getBoundingClientRect(), k = RD.scale(); T.editText(n, m, r.left + X * k, r.top + y * k);
        });
    };

    // ============================================================ the helper program and the token
    var HELP = "http://127.0.0.1:47121", certs = [];
    function helper(path, body) {
        return fetch(HELP + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}).then(function (r) { return r.json(); }, function () { throw new Error("nohelper"); }).then(function (r) { if (!r.ok) throw new Error(r.error || "The sign helper said no."); return r; });
    }
    function form(o) { var f = new FormData(); for (var k in o) if (o[k] != null && o[k] !== "") f.append(k, o[k]); return f; }
    /** Signs one PDF: how = { kind: "token" | "pfx" | "company", ... }. Answers the signed bytes. */
    function signOne(bytes, how, o) {
        if (how.kind !== "token") return P.postForm("/reader/tools/dsc", form({ company: how.kind === "company" ? "true" : null, pfx: how.file, password: how.password, reason: o.reason, location: o.place, documentId: o.doc, pdf: P.pdfBlob(bytes) })).then(bad);
        return P.postForm("/reader/token/begin", form({ chain: how.cert.chain.join(","), reason: o.reason, location: o.place, pdf: P.pdfBlob(bytes) })).then(bad).then(function (b) {
            return helper("/sign", { pass: how.pass, hash: b.hash }).then(function (s) { return P.postForm("/reader/token/finish", form({ id: b.id, signature: s.signature, documentId: o.doc })); }).then(bad);
        });
        function bad(r) { if (!r || !r.ok) throw new Error((r && r.error) || "It couldn't be signed."); return r; }
    }
    /** Draws the signature box in a corner of a page, before signing. */
    function stamped(bytes, c, o) {
        if (o.show === "none") return Promise.resolve(bytes);
        return T.pdfLib().then(function (L) {
            return L.PDFDocument.load(bytes, { updateMetadata: false }).then(function (doc) {
                var s = P.stampPng(c, o.reason, o.place), all = doc.getPages(), which = o.show === "all" ? all : [o.show === "first" ? all[0] : all[all.length - 1]];
                return doc.embedPng(s.src).then(function (img) {
                    which.forEach(function (pg) { var b = pg.getCropBox(), turn = ((pg.getRotation().angle % 360) + 360) % 360, W = turn % 180 ? b.height : b.width, H = turn % 180 ? b.width : b.height, w = Math.min(170, W * .36), h = w / s.ratio, x = /l$/.test(o.corner) ? 28 : W - w - 28, y = /^t/.test(o.corner) ? H - h - 28 : 28, at = turn === 90 ? [b.width - y, x] : turn === 180 ? [b.width - x, b.height - y] : turn === 270 ? [y, b.height - x] : [x, y]; pg.drawImage(img, { x: b.x + at[0], y: b.y + at[1], width: w, height: h, rotate: L.degrees(turn) }); });
                    return doc.save({ useObjectStreams: false });
                });
            });
        });
    }
    var files = [], single = false, done = [], busy = false;
    on("tokenSign", function () { if (!P.need()) return; single = true; files = [{ name: P.title() + ".pdf", get: P.finalBytes }]; signWin("token"); });
    on("bulkSign", function () { single = false; files = []; signWin("pfx"); });
    function signWin(kind) {
        shut("rdSign"); done = []; busy = false; var co = P.config().companyCert;
        win({ id: "rdSign", icon: single ? "usb" : "files-o", width: 780, title: single ? "Sign with a USB token" : "Sign many PDFs at once", sub: single ? "Uses the DSC in your token (ePass, ProxKey, mToken and others)." : "Pick the PDFs, pick a certificate, and every one gets its own digital signature.", tip: "The key never leaves your token, and the PIN is typed only in the token's own window.",
            body: (single ? "" : "<div class='rds-drop' id='rsDrop'><i class='fa fa-files-o'></i><div><b>Drop PDFs here</b><br><span class='vks-muted'>or <button type='button' class='rds-link' data-cmd='bulkPick'>pick them from this computer</button>, up to 200 at a time</span></div><input type='file' id='rsFiles' accept='application/pdf,.pdf' multiple hidden></div>") + "<div id='rsList'></div>" +
                "<div class='vks-cols'><label class='vk-field'>Certificate<select id='rsKind'><option value='token'>USB token</option><option value='pfx'>Certificate file (.pfx or .p12)</option>" + (co ? "<option value='company'>Company certificate</option>" : "") + "</select></label><label class='vk-field'>Signature box<select id='rsShow'><option value='last'>On the last page</option><option value='first'>On the first page</option><option value='all'>On every page</option><option value='none'>Don't show one</option></select></label></div><div id='rsCert'></div>" +
                "<div class='vks-cols'><label class='vk-field'>Corner<select id='rsCorner'><option value='br'>Bottom right</option><option value='bl'>Bottom left</option><option value='tr'>Top right</option><option value='tl'>Top left</option></select></label><label class='vk-field'>Reason<input type='text' id='rsReason' maxlength='120' value='I approve this document'></label><label class='vk-field'>Place<input type='text' id='rsPlace' maxlength='80' placeholder='Kolkata'></label></div><div id='rsState' role='status'></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-light' data-cmd='bulkZip' id='rsZip' hidden><i class='fa fa-download'></i> Download all (zip)</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='bulkGo' id='rsGo'><i class='fa fa-shield'></i> Sign</button>" });
        $("rsKind").value = kind; $("rsKind").addEventListener("change", certBox); certBox(); paintFiles();
        if (!single) { var d = $("rsDrop"), f = $("rsFiles"); f.addEventListener("change", function () { add(f.files); f.value = ""; }); d.addEventListener("dragover", function (e) { e.preventDefault(); d.classList.add("on"); }); d.addEventListener("dragleave", function () { d.classList.remove("on"); }); d.addEventListener("drop", function (e) { e.preventDefault(); e.stopPropagation(); d.classList.remove("on"); add(e.dataTransfer.files); }); $("rsList").addEventListener("click", function (e) { var b = e.target.closest("[data-drop]"); if (b && !busy) { files.splice(+b.getAttribute("data-drop"), 1); paintFiles(); } }); }
    }
    on("bulkPick", function () { $("rsFiles").click(); });
    function add(l) { [].forEach.call(l, function (f) { if (/\.pdf$/i.test(f.name) && files.length < 200 && !files.some(function (x) { return x.name === f.name && x.size === f.size; })) files.push({ name: f.name, size: f.size, get: function () { return bytesOf(f); } }); }); done = []; $("rsZip").hidden = true; paintFiles(); }
    function paintFiles() { if (single) { $("rsList").innerHTML = "<p class='vks-muted'><i class='fa fa-file-pdf-o'></i> " + esc(files[0].name) + "</p>"; return; } $("rsList").innerHTML = files.length ? "<div class='vks-list rds-files'>" + files.map(function (f, i) { return "<div class='vks-row'><i class='fa fa-" + (f.ok ? "check-circle" : f.bad ? "exclamation-circle" : f.now ? "spinner fa-spin" : "file-pdf-o") + "'></i><span><b>" + esc(f.name) + "</b>" + (f.bad ? "<small class='rds-bad'>" + esc(f.bad) + "</small>" : f.ok ? "<small>Signed</small>" : "") + "</span>" + (busy || f.ok ? "" : "<button type='button' class='vk-rb vk-rb-icon' data-drop='" + i + "' title='Take it off the list' aria-label='Take it off the list'><i class='fa fa-times'></i></button>") + "</div>"; }).join("") + "</div>" : ""; }
    function certBox() {
        var k = $("rsKind").value, b = $("rsCert");
        if (k === "pfx") b.innerHTML = "<div class='vks-cols'><label class='vk-field'>Certificate file<input type='file' id='rsPfx' accept='.pfx,.p12,application/x-pkcs12'></label><label class='vk-field'>Its password<input type='password' id='rsPw' autocomplete='off'></label></div>";
        else if (k === "company") b.innerHTML = "<p class='vks-muted'>Signs as " + esc(P.config().companyCertName || "the company certificate") + ".</p>";
        else { b.innerHTML = "<p class='vks-muted'><i class='fa fa-spinner fa-spin'></i> Looking for your token…</p>"; findToken(); }
    }
    on("tokenAgain", certBox);
    function findToken() {
        helper("/certs").then(function (r) {
            certs = r.certs; var b = $("rsCert"); if (!b || $("rsKind").value !== "token") return;
            b.innerHTML = certs.length ? "<label class='vk-field'>Certificate in the token<select id='rsTok'>" + certs.map(function (c, i) { return "<option value='" + i + "'>" + esc(c.name + " (" + c.issuer + ", valid to " + c.until + ")") + "</option>"; }).join("") + "</select></label>" : "<div class='rds-note'><b>No certificate was found.</b><p>Put the token in, wait until its light stays on, and check that the token's own software (from the company that sold it) is installed.</p><button type='button' class='vk-btn vk-btn-light' data-cmd='tokenAgain'><i class='fa fa-refresh'></i> Look again</button></div>";
        }).catch(function (e) {
            var b = $("rsCert"); if (!b || $("rsKind").value !== "token") return; if (e.message !== "nohelper") { b.innerHTML = "<div class='rds-note'><b>" + esc(e.message) + "</b><p><button type='button' class='vk-btn vk-btn-light' data-cmd='tokenAgain'><i class='fa fa-refresh'></i> Try again</button></p></div>"; return; }
            VK.suite.get("/reader/token/helper?ask=true").then(function (h) { b.innerHTML = "<div class='rds-note'><b>Start the sign helper on this computer</b><p>A web page can't reach a USB token by itself, so a small program does it. It runs only on your computer and never sees your PDF or your PIN.</p><ol><li>" + (h.there ? "<a href='/reader/token/helper' class='rds-link'>Download the sign helper</a> (once, for Windows)." : "Ask your admin for VaikunthSignHelper.exe. It isn't on this server yet.") + "</li><li>Put the token in and open the program. Keep its window open.</li><li>If the browser asks to reach your local network, choose Allow.</li></ol><button type='button' class='vk-btn vk-btn-light' data-cmd='tokenAgain'><i class='fa fa-refresh'></i> Look again</button></div>"; }).catch(function () { });
        });
    }
    on("bulkGo", function () {
        if (busy) return; var todo = files.filter(function (f) { return !f.ok; }), k = $("rsKind").value; if (!todo.length) { VK.toast(files.length ? "They are all signed." : "Pick the PDFs first.", "warning"); return; }
        var o = { reason: $("rsReason").value.trim(), place: $("rsPlace").value.trim(), show: $("rsShow").value, corner: $("rsCorner").value, doc: single ? VK.docId : null }, how = { kind: k }, ready;
        if (k === "token") { var c = certs[$("rsTok") ? +$("rsTok").value : -1]; if (!c) { VK.toast("Pick the certificate in your token first.", "warning"); return; } how.cert = c; $("rsState").innerHTML = "<p class='vks-muted'>Say yes in the sign helper's window, then type your PIN.</p>"; ready = helper("/begin", { thumb: c.thumb, count: todo.length, names: todo.slice(0, 8).map(function (f) { return f.name; }) }).then(function (r) { how.pass = r.pass; return { name: c.name }; }); }
        else { if (k === "pfx") { how.file = $("rsPfx").files[0]; how.password = $("rsPw").value; if (!how.file) { VK.toast("Pick your certificate file.", "warning"); return; } } ready = P.postForm("/reader/tools/certinfo", form({ company: k === "company" ? "true" : null, pfx: how.file, password: how.password })).then(function (r) { if (!r.ok) throw new Error(r.error); if (r.cert.expired) throw new Error("This certificate has run out. Use a valid one."); return r.cert; }); }
        busy = true; $("rsGo").disabled = true; var n = 0, t0 = Date.now();
        ready.then(function (cert) {
            return todo.reduce(function (p, f) {
                return p.then(function () {
                    if (!$("rdSign").open) throw new Error("stopped"); f.now = true; f.bad = ""; paintFiles(); $("rsState").innerHTML = "<p class='vks-muted'>Signing " + (++n) + " of " + todo.length + "…</p>";
                    return f.get().then(function (b) { return stamped(b, cert, o); }).then(function (b) { return signOne(b, how, o); }).then(function (r) { f.ok = true; done.push({ name: f.name.replace(/\.pdf$/i, "") + " (signed).pdf", bytes: r.bytes }); }, function (e) { f.bad = /encrypt/i.test(e.message) ? "This PDF has a password. Take it off first." : e.message === "nohelper" ? "The sign helper was closed." : e.message; }).then(function () { f.now = false; paintFiles(); });
                });
            }, Promise.resolve()).then(function () { return cert; });
        }).then(function (cert) {
            var good = todo.filter(function (f) { return f.ok; }).length, bad = todo.length - good; busy = false; $("rsGo").disabled = false; paintFiles();
            $("rsState").innerHTML = "<p><span class='vks-stat " + (bad ? "bad" : "ok") + "'>" + good + " signed" + (bad ? ", " + bad + " not" : "") + "</span> <span class='vks-muted'>as " + esc(cert.name) + ", in " + Math.max(1, Math.round((Date.now() - t0) / 1000)) + " s</span></p>";
            if (!good) { if (single && files[0].bad) VK.toast(files[0].bad, "warning"); return; } if (single) { finishOne(cert); return; } $("rsZip").hidden = false; VK.toast(good + (good === 1 ? " PDF is" : " PDFs are") + " signed. Download them as one zip.", "success");
        }).catch(function (e) { busy = false; if ($("rsGo")) { $("rsGo").disabled = false; $("rsState").innerHTML = ""; } if (e.message !== "stopped") VK.toast(e.message === "nohelper" ? "The sign helper isn't running. Open it and try again." : e.message, "warning"); });
    });
    function finishOne(cert) {
        var d = done[0]; VK.download(P.pdfBlob(d.bytes), d.name); var name = P.title() + " (digitally signed)"; shut("rdSign");
        T.newSaveContent({ fileName: name + ".pdf", pdfBytes: d.bytes, pages: 0, lastPage: 1, zoom: 0, bookmarks: [], notes: [], marks: [], dsc: { by: cert.name, at: new Date().toISOString() } }, name).then(function () { VK.toast("Signed as " + cert.name + " and downloaded. A copy is in Recent files as “" + name + "”.", "success"); }).catch(function () { VK.toast("Signed as " + cert.name + " and downloaded.", "success"); });
    }
    // a zip without squeezing: PDFs are squeezed already
    var crcT = null; function crc(b) { var i, k, c; if (!crcT) { crcT = []; for (i = 0; i < 256; i++) { c = i; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[i] = c >>> 0; } } c = 0xFFFFFFFF; for (i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
    RD.zip = function (list) {
        var parts = [], dir = [], at = 0, enc = new TextEncoder(), seen = {}, now = new Date(), t = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, d = (now.getFullYear() - 1980) << 9 | (now.getMonth() + 1) << 5 | now.getDate();
        function head(sig, n) { var a = new Uint8Array(n); new DataView(a.buffer).setUint32(0, sig, true); return a; }
        list.forEach(function (f) {
            var nm = f.name, k = 2; while (seen["$" + nm.toLowerCase()]) nm = f.name.replace(/(\.\w+)?$/, " " + (k++) + "$1"); seen["$" + nm.toLowerCase()] = 1; var n = enc.encode(nm), c = crc(f.bytes), h = head(0x04034b50, 30), v = new DataView(h.buffer);
            v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(10, t, true); v.setUint16(12, d, true); v.setUint32(14, c, true); v.setUint32(18, f.bytes.length, true); v.setUint32(22, f.bytes.length, true); v.setUint16(26, n.length, true); parts.push(h, n, f.bytes);
            var e = head(0x02014b50, 46), w = new DataView(e.buffer); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x800, true); w.setUint16(12, t, true); w.setUint16(14, d, true); w.setUint32(16, c, true); w.setUint32(20, f.bytes.length, true); w.setUint32(24, f.bytes.length, true); w.setUint16(28, n.length, true); w.setUint32(42, at, true); dir.push(e, n); at += 30 + n.length + f.bytes.length;
        });
        var size = dir.reduce(function (a, x) { return a + x.length; }, 0), z = head(0x06054b50, 22), q = new DataView(z.buffer); q.setUint16(8, list.length, true); q.setUint16(10, list.length, true); q.setUint32(12, size, true); q.setUint32(16, at, true); return new Blob(parts.concat(dir, [z]), { type: "application/zip" });
    };
    on("bulkZip", function () { if (done.length === 1) VK.download(P.pdfBlob(done[0].bytes), done[0].name); else VK.download(RD.zip(done), "Signed PDFs.zip"); });

    // ============================================================ invoices into a sheet
    var A = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    /** A GSTIN's last letter is a check on the other fourteen. */
    function gstOk(g) { var s = 0, i, v; if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g)) return false; for (i = 0; i < 14; i++) { v = A.indexOf(g.charAt(i)) * (i % 2 ? 2 : 1); s += Math.floor(v / 36) + v % 36; } return A.charAt((36 - s % 36) % 36) === g.charAt(14); }
    var M = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }, DATE = /(\d{4})-(\d{1,2})-(\d{1,2})|(\d{1,2})[\s.\/-]+(\d{1,2})[\s.\/-]+(\d{4}|\d{2})(?!\d)|(\d{1,2})(?:st|nd|rd|th)?[\s.\/-]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s.,\/-]*(\d{4}|\d{2})(?!\d)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/i;
    function dateOf(t) { var m = DATE.exec(t), d, mo, y; if (!m) return ""; if (m[1]) { y = +m[1]; mo = +m[2]; d = +m[3]; } else if (m[4]) { d = +m[4]; mo = +m[5]; y = +m[6]; if (mo > 12 && d <= 12) { var q = d; d = mo; mo = q; } } else if (m[7]) { d = +m[7]; mo = M[m[8].toLowerCase()]; y = +m[9]; } else { d = +m[11]; mo = M[m[10].toLowerCase()]; y = +m[12]; } if (y < 100) y += 2000; if (!d || d > 31 || !mo || mo > 12 || y < 2000 || y > 2100) return ""; return (d < 10 ? "0" : "") + d + "/" + (mo < 10 ? "0" : "") + mo + "/" + y; }
    var MONEY = /(?:₹|rs\.?|inr)?\s*(-?\(?\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?\)?|-?\d+\.\d{2}|-?\d{2,9})(?!\s*%|[\d%])/gi;
    function moneys(t) { var out = [], m; t = t.replace(/@?\s*\d+(\.\d+)?\s*%/g, " "); MONEY.lastIndex = 0; while ((m = MONEY.exec(t))) { var v = parseFloat(m[1].replace(/[,()]/g, "")); if (isFinite(v)) out.push(v); } return out; }
    /** lines: [{ text, fs, items: [{ str, x, w }] }] of all pages, top to bottom → what the invoice says. mine: the company's own GSTIN. */
    RD.readInvoice = function (lines, mine) {
        var r = { party: "", gstin: "", number: "", date: "", taxable: null, cgst: null, sgst: null, igst: null, total: null }, T0 = lines.map(function (l) { return l.text.replace(/\t/g, "   ").replace(/\s+$/, ""); }), i;
        // a value beside its label, or under it in the same column
        function near(label, test) {
            for (var i = 0; i < lines.length; i++) {
                var m = label.exec(T0[i]); if (!m) continue; var v = test(T0[i].slice(m.index + m[0].length), true); if (v) return v; var L = lines[i], it = null; (L.items || []).forEach(function (x) { if (label.test(x.str) || (!it && m[0].toLowerCase().indexOf(x.str.trim().toLowerCase()) === 0 && x.str.trim().length > 2)) it = it || x; });
                for (var j = i + 1; j <= Math.min(i + 2, lines.length - 1); j++) { var u = it ? (lines[j].items || []).filter(function (x) { return x.x < it.x + Math.max(it.w, 40) && x.x + x.w > it.x - 6; }).map(function (x) { return x.str; }).join(" ") : T0[j]; v = test(u, false); if (v) return v; }
            } return "";
        }
        var g = [], all = T0.join("\n").toUpperCase(), re = /\d{2}\s?[A-Z]{5}\s?\d{4}\s?[A-Z]\s?[A-Z\d]\s?Z\s?[A-Z\d]/g, m; while ((m = re.exec(all))) { var x = m[0].replace(/\s/g, ""); if (g.indexOf(x) < 0) g.push(x); } var good = g.filter(gstOk); if (!good.length) { good = scanGst(all); if (good.length) g = good; } if (good.length) g = good; mine = String(mine || "").toUpperCase();
        var others = g.filter(function (x) { return x !== mine; }); r.gstin = others[0] || ""; var ours = mine && g[0] === mine && others.length > 0;   // our own invoice: the other side is the buyer
        function num(t, side) { t = t.replace(/^[\s:.#\-–]+/, ""); var q = /^([A-Z0-9][A-Z0-9\/\-_.]{0,24})/i.exec(t); if (!q || !/\d/.test(q[1]) || dateOf(t.slice(0, 11)) && !/[a-z]/i.test(q[1].replace(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i, ""))) return ""; return q[1].replace(/[.\-\/]+$/, ""); }
        r.number = near(/\b(?:tax\s+)?(?:invoice|inv|bill)\s*\.?\s*(?:no|num|number|#)\b\s*\.?/i, num) || near(/\b(?:invoice|bill)\s*#/i, num) || near(/\b(?:document|voucher|receipt)\s*(?:no|number)\b\.?/i, num);
        r.date = near(/\b(?:tax\s+)?(?:invoice|inv|bill)\s*\.?\s*(?:date|dt)\b\.?|\bdate\s+of\s+(?:invoice|issue)\b/i, dateOf) || near(/\bdated?\b\s*:?/i, dateOf) || T0.map(dateOf).filter(Boolean)[0] || "";
        function amount(label, not) { var best = null; T0.forEach(function (t, i) { if (!label.test(t) || not && not.test(t)) return; var a = moneys(t.slice(label.exec(t).index)); if (!a.length && T0[i + 1] && !/[a-z]{3}/i.test(T0[i + 1])) a = moneys(T0[i + 1]); if (a.length) best = a[a.length - 1]; }); return best; }
        r.total = amount(/\b(?:grand\s*total|net\s*payable|amount\s*payable|total\s*payable|invoice\s*(?:total|value|amount)|total\s*invoice\s*(?:value|amount)|total\s*amount(?!\s*before)|balance\s*due|amount\s*due|net\s*amount)\b/i, /in\s*words|before\s*tax|taxable/i); var plainTotal = amount(/^\s*total\b/i, /in\s*words|before|taxable|qty|quantity|tax\s*amount/i); if (r.total == null) r.total = plainTotal;
        r.taxable = amount(/\b(?:taxable\s*(?:value|amount)|sub\s*-?\s*total|total\s*before\s*tax|amount\s*before\s*tax)\b/i); r.cgst = amount(/\bcgst\b/i, /sgst|gstin/i); r.sgst = amount(/\b(?:sgst|utgst)\b/i, /cgst|gstin/i); r.igst = amount(/\bigst\b/i, /cgst|gstin/i);
        // the line amounts say it better than a heading row that names several taxes
        var tax = (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0); if (r.total == null) { var big = [].concat.apply([], T0.map(function (t) { return moneys(t).filter(function (v) { return /[.,]/.test(t) && v < 1e9; }); })); if (big.length) r.total = Math.max.apply(null, big); } if (r.taxable == null && r.total != null) r.taxable = Math.round((r.total - tax) * 100) / 100;
        r.fits = r.total != null && Math.abs(r.taxable + tax - r.total) <= 1.01;
        var WORDS = /\b(tax\s*invoice|invoice|original|duplicate|triplicate|recipient|bill\s*of\s*supply|gstin|page\s*\d|e-?way|irn|ack|cash\s*memo|date)\b/i; function clean(t) { return t.replace(/\s{3,}.*/, "").replace(/^(m\/s\.?|messrs)\s*/i, "").replace(/[,;:]+$/, "").trim(); }
        if (ours) r.party = near(/\b(?:bill(?:ed)?\s*to|buyer|sold\s*to|customer|recipient|consignee)\b[^:]*:?/i, function (t) { t = clean(t.replace(/^[\s:()]+/, "")); return t.length > 2 && /[a-z]{3}/i.test(t) && !WORDS.test(t) ? t : ""; });
        if (!r.party) { var top = lines.slice(0, 14).map(function (l, i) { return { t: clean(T0[i]), fs: l.fs || 0, i: i }; }).filter(function (l) { return l.t.length > 2 && /[a-z]{3}/i.test(l.t) && !WORDS.test(l.t) && !/\b(bill(ed)?\s*to|ship\s*to|buyer|phone|mobile|email|address|state)\b|@|www\./i.test(l.t); }).sort(function (a, b) { return Math.round(b.fs) - Math.round(a.fs) || a.i - b.i; }); if (top[0]) r.party = top[0].t; }
        r.party = r.party.slice(0, 120); return r;
    };
    RD.gstOk = gstOk;
    /** Scans mix up 0 and O, 1 and I, 5 and S…: each letter is put right for its place, and the check letter must agree. */
    function scanGst(all) {
        var L = { "0": "O", "1": "I", "2": "Z", "4": "A", "5": "S", "6": "G", "8": "B" }, N = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", A: "4", S: "5", G: "6", B: "8", T: "7" }, P = "NNLLLLLNNNNLxZx", out = [], re = /GST[A-Z\/ ]*[^A-Z0-9]{0,6}([A-Z0-9][A-Z0-9 ]{13,22})/g, m;
        while ((m = re.exec(all))) { var t = m[1].replace(/ /g, "").slice(0, 15), fix = "", i, c; if (t.length < 15) continue; for (i = 0; i < 15; i++) { c = t.charAt(i); fix += P.charAt(i) === "N" ? N[c] || c : P.charAt(i) === "L" ? L[c] || c : P.charAt(i) === "Z" ? "Z" : c; }
            [fix].concat([12, 14].reduce(function (a, k) { var c = fix.charAt(k), o = L[c] || N[c]; return o ? a.concat([fix.slice(0, k) + o + fix.slice(k + 1)]) : a; }, [])).some(function (g) { if (gstOk(g)) { if (out.indexOf(g) < 0) out.push(g); return true; } return false; }); }
        return out;
    }
    var rows = [], reading = false;
    on("invoices", function () {
        shut("rdInv"); rows = [];
        win({ id: "rdInv", cls: "rds-wide", icon: "list-alt", width: 1080, title: "Read invoices", sub: "Finds the GST number, invoice number, date, tax and total, and puts them in a Hrishikesha Workbook.", tip: "Everything is read on this computer. Check the rows marked Check before you use them.",
            body: "<div class='rds-drop' id='riDrop'><i class='fa fa-file-text-o'></i><div><b>Drop invoices here</b> (PDF)<br><span class='vks-muted'>or <button type='button' class='rds-link' data-cmd='invPick'>pick them from this computer</button>" + (RD.pdf() ? ", or <button type='button' class='rds-link' data-cmd='invThis'>read the open PDF</button>" : "") + "</span></div><input type='file' id='riFiles' accept='application/pdf,.pdf' multiple hidden></div><div id='riState' role='status'></div><div id='riOut'></div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-light' data-cmd='invCopy' id='riCopy' hidden><i class='fa fa-copy'></i> Copy the rows</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='invBook' id='riBook' hidden><i class='fa fa-table'></i> Make a workbook</button>" });
        var d = $("riDrop"), f = $("riFiles"); f.addEventListener("change", function () { read([].slice.call(f.files)); f.value = ""; }); d.addEventListener("dragover", function (e) { e.preventDefault(); d.classList.add("on"); }); d.addEventListener("dragleave", function () { d.classList.remove("on"); }); d.addEventListener("drop", function (e) { e.preventDefault(); e.stopPropagation(); d.classList.remove("on"); read([].slice.call(e.dataTransfer.files)); });
        $("riOut").addEventListener("change", function (e) { var k = e.target.getAttribute("data-k"), i = +e.target.getAttribute("data-i"); if (!k) return; var v = e.target.value.trim(); rows[i][k] = /^(taxable|cgst|sgst|igst|total)$/.test(k) ? (v === "" ? null : parseFloat(v.replace(/,/g, "")) || 0) : v; paint(); });
        $("riOut").addEventListener("click", function (e) { var b = e.target.closest("[data-gone]"); if (b) { rows.splice(+b.getAttribute("data-gone"), 1); paint(); } });
    });
    on("invPick", function () { $("riFiles").click(); }); on("invThis", function () { read([{ name: P.title() + ".pdf", arrayBuffer: function () { return P.finalBytes().then(function (b) { return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }); } }]); });
    var worker = null; function ocr(page) {
        var vp = page.getViewport({ scale: 2.6 }), c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
        return page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise.then(function () { return worker || P.tess().then(function (Ts) { return Ts.createWorker("eng", 1, { workerPath: location.origin + P.tessPath + "worker.min.js", corePath: location.origin + P.tessPath, langPath: location.origin + P.tessPath + "lang", gzip: true }); }); }).then(function (w) { worker = w; return w.recognize(c, {}, { text: true, blocks: true }); }).then(function (res) {
            var it = []; (res.data.blocks || []).forEach(function (b) { b.paragraphs.forEach(function (p) { p.lines.forEach(function (l) { l.words.forEach(function (x) { if (x.confidence > 25) it.push({ str: x.text, x: x.bbox.x0 / 2.6, w: (x.bbox.x1 - x.bbox.x0) / 2.6, base: l.bbox.y1 / 2.6, fs: (l.bbox.y1 - l.bbox.y0) / 2.6, flat: true, y: l.bbox.y0 / 2.6, h: 10 }); }); }); }); }); return it; });
    }
    function linesOf(f) {
        return f.arrayBuffer().then(function (b) { return lib.getDocument({ data: new Uint8Array(b) }).promise; }).then(function (pdf) {
            var out = [], n = 0, last = Math.min(pdf.numPages, 5); function step() { if (++n > last) { pdf.destroy(); return out; } return P.itemsOf(pdf, n).then(function (it) { return it.length > 5 ? it : pdf.getPage(n).then(ocr); }).then(function (it) { out = out.concat(P.joinLines(it, n)); }).then(step); } return step();
        });
    }
    function read(list) {
        list = list.filter(function (f) { return /\.pdf$/i.test(f.name); }).slice(0, 300); if (!list.length || reading) return; reading = true; var n = 0;
        VK.suite.brand().then(function (k) { return k && k.kit ? k.kit.gstin : ""; }, function () { return ""; }).then(function (mine) {
            return list.reduce(function (p, f) { return p.then(function () { if (!$("rdInv").open) return; $("riState").innerHTML = "<p class='vks-muted'><i class='fa fa-spinner fa-spin'></i> Reading " + (++n) + " of " + list.length + ": " + esc(f.name) + "</p>"; return linesOf(f).then(function (l) { var r = RD.readInvoice(l, mine); r.file = f.name; rows.push(r); }, function (e) { rows.push({ file: f.name, bad: /password/i.test(e.message) ? "Has a password" : "Couldn't be read", party: "", gstin: "", number: "", date: "", taxable: null, cgst: null, sgst: null, igst: null, total: null }); }).then(paint); }); }, Promise.resolve());
        }).then(function () { reading = false; if (worker) { worker.terminate(); worker = null; } if ($("riState")) $("riState").innerHTML = ""; });
    }
    function check(r, i) { if (r.bad) return r.bad; var w = []; if (rows.some(function (x, k) { return k < i && x.number && x.number === r.number && x.gstin === r.gstin; })) return "Twice in the list"; if (!r.gstin) w.push("GST number"); else if (!gstOk(r.gstin)) w.push("GST number"); if (!r.number) w.push("number"); if (!r.date) w.push("date"); if (r.total == null) w.push("total"); else if (Math.abs((r.taxable || 0) + (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0) - r.total) > 1.01) w.push("sums"); return w.length ? "Check " + w.join(", ") : ""; }
    var COLS = [["party", "Company"], ["gstin", "GST number"], ["number", "Invoice no."], ["date", "Date"], ["taxable", "Taxable"], ["cgst", "CGST"], ["sgst", "SGST"], ["igst", "IGST"], ["total", "Total"]];
    function paint() {
        if (!$("riOut")) return; $("riCopy").hidden = $("riBook").hidden = !rows.length; var sum = rows.reduce(function (a, r) { return a + (r.total || 0); }, 0);
        $("riOut").innerHTML = rows.length ? "<div class='vks-tablewrap rds-inv'><table class='vks-table'><thead><tr>" + COLS.map(function (c) { return "<th>" + c[1] + "</th>"; }).join("") + "<th></th><th></th></tr></thead><tbody>" + rows.map(function (r, i) { var w = check(r, i); return "<tr title='" + esc(r.file) + "'>" + COLS.map(function (c, k) { return "<td><input type='text' aria-label='" + c[1] + " of " + esc(r.file) + "' data-i='" + i + "' data-k='" + c[0] + "' class='" + (k > 3 ? "n" : c[0]) + "' value='" + esc(r[c[0]] == null ? "" : k > 3 ? r[c[0]].toFixed(2) : r[c[0]]) + "'></td>"; }).join("") + "<td><span class='vks-stat " + (w ? "bad'>" + esc(w) : "ok'>Fits") + "</span></td><td><button type='button' class='vk-rb vk-rb-icon' data-gone='" + i + "' title='Remove this row' aria-label='Remove this row'><i class='fa fa-times'></i></button></td></tr>"; }).join("") + "</tbody></table></div><p class='vks-muted'>" + rows.length + (rows.length === 1 ? " invoice" : " invoices") + ", ₹" + sum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " in all.</p>" : "";
    }
    on("invCopy", function () { var t = [COLS.map(function (c) { return c[1]; }).join("\t")].concat(rows.map(function (r) { return COLS.map(function (c) { return r[c[0]] == null ? "" : String(r[c[0]]).replace(/[\t\n]/g, " "); }).join("\t"); })).join("\n"); navigator.clipboard.writeText(t).then(function () { VK.toast("Copied. Paste it into any sheet.", "success"); }, function () { VK.toast("The browser didn't allow copying. Use Make a workbook.", "warning"); }); });
    on("invBook", function () {
        var cells = {}, L = "ABCDEFGHIJK", head = COLS.map(function (c) { return c[1]; }).concat(["Check", "File"]); head.forEach(function (h, i) { cells[L.charAt(i) + 1] = { input: h, bold: true, fill: "#D1FAE5", format: "text" }; });
        rows.forEach(function (r, i) { var n = i + 2; COLS.forEach(function (c, k) { var v = r[c[0]]; if (v == null || v === "") return; cells[L.charAt(k) + n] = k > 3 ? { input: String(v), format: "number", decimals: 2 } : { input: String(v), format: c[0] === "date" ? "date" : "text" }; }); var w = check(r, i); cells["J" + n] = { input: w || "Fits", format: "text", color: w ? "#A33208" : "#17794F" }; cells["K" + n] = { input: r.file, format: "text" }; });
        var e = rows.length + 1, t = e + 1; cells["A" + t] = { input: "Total", bold: true, format: "text" }; "EFGHI".split("").forEach(function (c) { cells[c + t] = { input: "=SUM(" + c + "2:" + c + e + ")", bold: true, format: "number", decimals: 2 }; });
        var w = [220, 160, 130, 100, 110, 100, 100, 100, 120, 170, 220], colW = {}; w.forEach(function (x, i) { colW[i] = x; });
        P.saveAs("workbook", { sheets: [{ name: "Invoices", rows: Math.max(100, t + 40), cols: 26, cells: cells, colW: colW, rowH: {}, hiddenRows: [], hiddenCols: [], merges: [], freezeRows: 1, freezeCols: 0, gridlines: true, headings: true, comments: {}, tables: [], charts: [], images: [], rules: [], validations: [], filterOut: {} }], names: {}, versions: [] }, "Invoices " + new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })).then(function (r) { P.opened("workbook", r, "Workbook made from " + rows.length + (rows.length === 1 ? " invoice." : " invoices.")); }).catch(VK.suite.fail);
    });
})();

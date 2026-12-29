/* Vaikunth Desk · the Smart tools page (/smart): Number Guard, Payment Chaser, Tender Desk, Bill Doctor, Speak.
   The thinking is in smart-core, -files, -bills, -tender, -pay, -letters and -talk; here is only what is shown and pressed. ES5. */
(function () {
    "use strict";
    var S = window.VKSmart, VK = window.VK, ME = {}, page = null;
    function $(id) { return document.getElementById(id); }
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function no(s) { return "<span translate='no'>" + esc(s) + "</span>"; }           // the person's own words are never translated
    function fail(e) { if (e && /invalid pdf|pdf structure|pdf header/i.test(e.message || "")) e = new Error("This file isn't a PDF, or it is damaged."); if (window.console) console.warn(e); VK.toast((e && e.message) || "That didn't work. Try again.", "error"); }
    function btn(cmd, arg, icon, text, cls) { return "<button type='button' class='vk-btn " + (cls || "vk-btn-light") + "' data-cmd='" + cmd + "' data-arg='" + esc(arg) + "'><i class='fa fa-" + icon + "' aria-hidden='true'></i> <span>" + text + "</span></button>"; }
    function mini(cmd, arg, icon, text) { return "<button type='button' class='sm-mini' data-cmd='" + cmd + "' data-arg='" + esc(arg) + "' title='" + text + "' aria-label='" + text + "'><i class='fa fa-" + icon + "' aria-hidden='true'></i></button>"; }
    function val(id) { var e = $(id); return e && "value" in e ? e.value.trim() : ""; }
    function put(id, v) { var e = $(id); if (!e) return; e.value = v == null ? "" : v; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }
    function pick(id) { var h = document.querySelector("#" + id + " input[type=hidden]"); return h ? h.value : ""; }
    function setPick(id, v, items) { items = items || Array.prototype.map.call(document.querySelectorAll("#" + id + " .ddwl-option"), function (o) { return { value: o.getAttribute("data-value"), text: o.textContent.trim() }; }); window.setModernDropdownWithLabelData("#" + id, items, v); }
    function dayIn(id) { return val(id) ? S.dateIn(val(id)) : null; }
    function setDay(id, d) { if (d == null) { window.clearModernDatePickerWithLabel("#" + id); return; } var t = S.ymd(d); window.setModernDatePickerWithLabelValue("#" + id, S.pad(t.d) + "-" + S.pad(t.m) + "-" + t.y); }
    function num(t) { t = S.ascii(String(t || "")).replace(/[₹,\s]|rs\.?/gi, ""); if (t === "") return null; var v = Number(t); return isFinite(v) ? v : NaN; }
    function show(id) { var d = $(id); if (d && !d.open) d.showModal(); }
    function hide(id) { VK.closeDialog($(id)); }
    function ask(title, text, yes, fn) { window.confirmMessageBox({ title: title, message: text, confirmText: yes, danger: true, onConfirm: fn }); }
    function busy(b, on) { if (!b) return; b.disabled = on; b.classList.toggle("sm-busy", on); }
    function url(f) { return "/" + f.app.toLowerCase() + "/editor?id=" + f.id; }
    function made(f, text) { var t = document.createElement("div"); t.className = "sm-made vk-glass-card"; t.innerHTML = "<i class='fa fa-check-circle' aria-hidden='true'></i><span>" + text + " <b translate='no'>" + esc(f.title) + "</b></span><a class='vk-btn sm-go' target='_blank' href='" + esc(f.url) + "'><i class='fa fa-external-link' aria-hidden='true'></i> <span>Open it</span></a><button type='button' class='sm-mini' data-made-x aria-label='Close'><i class='fa fa-times'></i></button>"; Array.prototype.forEach.call(document.querySelectorAll(".sm-made"), function (x) { x.remove(); }); $("smMade").appendChild(t); t.querySelector("[data-made-x]").onclick = function () { t.remove(); }; }

    // A box that is left by pressing a button sends "change" while the button is still down. Drawing the list again in that moment would swallow the press, so it waits.
    var down = false, later = null;
    document.addEventListener("pointerdown", function () { down = true; }, true);
    ["pointerup", "pointercancel"].forEach(function (n) { document.addEventListener(n, function () { down = false; if (later) { var f = later; later = null; setTimeout(f, 0); } }, true); });
    function calm(fn) { if (down) later = fn; else fn(); }

    // ================================================================ lists that are kept on the server, one per person
    function Book(name, empty) { this.name = name; this.rev = 0; this.v = empty; this.queue = Promise.resolve(); }
    Book.prototype.load = function () { var me = this; return S.get("/smart/data/" + this.name).then(function (r) { me.rev = r.rev; if (r.json) { var got = JSON.parse(r.json), k; for (k in got) me.v[k] = got[k]; } me.ready = true; }); };
    Book.prototype.save = function (after) {
        var me = this; if (!me.ready) { VK.toast("Your list isn't loaded yet. Try again in a moment.", "warning"); return; }
        me.queue = me.queue.then(function () { return S.post("/smart/data/" + me.name, { rev: me.rev, json: JSON.stringify(me.v) }); }).then(function (r) {
            if (r.ok) { me.rev = r.rev; return; } VK.toast(r.error, "error"); if (r.stale) return me.load().then(after);
        }).catch(function (e) { fail(new Error("Not saved. " + (e.message || ""))); });
    };
    var dues, bills, papers, jobs;

    // ================================================================ pick files
    var pickDone = null, pickFiles = [], pickOne = false, picked = {};
    function drawPick() { var q = val("smPickFind").toLowerCase(), l = pickFiles.filter(function (f) { return !q || f.title.toLowerCase().indexOf(q) >= 0; }); $("smPickList").innerHTML = l.length ? l.map(function (f) { var a = f.app.toLowerCase(); return "<label class='sm-pick'><input type='" + (pickOne ? "radio" : "checkbox") + "' name='smPickF' value='" + f.id + "'" + (picked[f.id] ? " checked" : "") + "><i class='sm-dot a-" + a + "' aria-hidden='true'></i><span><b translate='no'>" + esc(f.title) + "</b><small>" + esc(S.apps[a]) + "</small></span></label>"; }).join("") : "<p class='vks-empty'>No files found.</p>"; }
    function pickFile(o) {
        pickDone = o.done; pickOne = !!o.one; picked = {}; (o.on || []).forEach(function (f) { picked[f.id] = f; }); $("smPickTitle").textContent = o.title; $("smPickList").innerHTML = "<p class='vks-empty'>Loading…</p>"; put("smPickFind", ""); show("smPick");
        Promise.all(o.apps.map(function (a) { return S.get("/suite/files?app=" + a); })).then(function (r) { pickFiles = [].concat.apply([], r).sort(function (a, b) { return a.at < b.at ? 1 : -1; }); drawPick(); }).catch(function (e) { hide("smPick"); fail(e); });
    }

    // ================================================================ Number Guard
    var G = { files: [], out: null, undo: [], ignore: {}, job: "" };
    var ALL = ["pages", "workbook", "slides", "planner", "canvas", "reader"];
    function drawFiles() {
        $("sgFiles").innerHTML = G.files.map(function (f, i) { return "<span class='sm-chip'><i class='sm-dot a-" + f.app.toLowerCase() + "' aria-hidden='true'></i>" + esc(f.title) + "<button type='button' data-cmd='sgOff' data-arg='" + i + "' aria-label='Remove'><i class='fa fa-times' aria-hidden='true'></i></button></span>"; }).join("");
        $("sgCheck").disabled = !G.files.length;
        $("sgJobs").innerHTML = jobs.v.list.length ? "<span>Kept jobs</span>" + jobs.v.list.map(function (j, i) { return "<span class='sm-chip" + (G.job === j.id ? " on" : "") + "'><button type='button' class='sm-jobgo' data-cmd='sgJob' data-arg='" + i + "' translate='no'>" + esc(j.name) + "</button><button type='button' data-cmd='sgJobOff' data-arg='" + i + "' aria-label='Remove'><i class='fa fa-times' aria-hidden='true'></i></button></span>"; }).join("") : "";
    }
    function keyOf(b) { return b.sets.map(function (s) { return String(s.best.raw).toLowerCase(); }).sort().join("|") + "|" + b.kind; }
    function readAll(note) {
        return G.files.reduce(function (p, f) {
            return p.then(function (list) {
                return S.openFile(f.id).then(function (d) {
                    var x = { id: d.id, app: d.app, title: d.title, content: d.content };
                    if (x.app !== "reader") return x; $("sgOut").innerHTML = wait("Reading the PDF"); return S.readerLines(d, { max: 200, onPage: function (n, of) { var e = $("smWaitN"); if (e) e.textContent = n + " / " + of; } }).then(function (r) { x.lines = S.pdfLines(r); if (r.count > r.pages.length) note("“" + d.title + "”: only the first " + r.pages.length + " pages were read."); return x; });
                }).then(function (x) { list.push(x); return list; }, function (e) { note("“" + f.title + "”: " + e.message); return list; });
            });
        }, Promise.resolve([]));
    }
    function wait(t) { return "<div class='vk-glass-card vks-card sm-wait'><i class='fa fa-circle-o-notch fa-spin' aria-hidden='true'></i> <span>" + t + "</span> <b id='smWaitN' translate='no'></b></div>"; }
    function check() {
        if (!G.files.length) { VK.toast("Add files first.", "warning"); return Promise.resolve(); }
        var notes = [], b = $("sgCheck"); busy(b, true); $("sgOut").innerHTML = wait("Comparing your files");
        return readAll(function (t) { notes.push(t); }).then(function (files) {
            return new Promise(function (ok) { setTimeout(ok, 30); }).then(function () {
                var facts = [], names = [], codes = { gstin: 1, pan: 1, phone: 1, email: 1 };
                files.forEach(function (f, i) { var r = S.factsOfFile(f, i, function (t) { notes.push(t); }); facts = facts.concat(r.facts); names = names.concat(r.names); });
                var r = S.compare(facts), near = S.nearly(names.concat(facts.filter(function (f) { return codes[f.kind]; }))), hit = {};
                var all = r.bad.concat(near); all.forEach(function (b) { b.right = 0; b.key = keyOf(b); b.sets.forEach(function (s) { s.items.forEach(function (f) { hit[f.file] = 1; }); }); });
                var sums = []; files.forEach(function (f) { S.sums(f).forEach(function (x) { sums.push({ file: f, x: x, wait: !!hit[f.id] }); }); });
                G.out = { bad: all, good: r.good, facts: facts.length, sums: sums, notes: notes, files: files.length }; drawGuard();
            });
        }).catch(function (e) { $("sgOut").innerHTML = ""; fail(e); }).then(function () { busy(b, false); });
    }
    function drawGuard() {
        var o = G.out; if (!o) return; var left = o.bad.filter(function (b) { return !G.ignore[b.key]; }), hid = o.bad.length - left.length, sure = left.filter(function (b) { return b.sure !== "maybe"; }), maybe = left.filter(function (b) { return b.sure === "maybe"; }), h = "";
        h += "<div class='vk-glass-card vks-card sm-verdict " + (sure.length || o.sums.length ? "bad" : maybe.length ? "mid" : "good") + "'><i class='fa fa-" + (left.length || o.sums.length ? "exclamation-triangle" : "check-circle") + "' aria-hidden='true'></i><div><b>" + (left.length || o.sums.length ? (left.length + o.sums.length === 1 ? "1 place to look at" : left.length + o.sums.length + " places to look at") : "Everything matches") + "</b><small><span>" + o.facts + " figures and dates read in " + o.files + " files.</span>" + (o.good ? " <span>" + o.good + " facts agree.</span>" : "") + "</small></div>" + (G.undo.length ? btn("sgUndo", "", "undo", "Undo the last correction") : "") + btn("sgCheck", "", "refresh", "Check again") + "</div>";
        function group(title, list) { if (!list.length) return ""; return "<h2 class='sm-h'>" + title + "</h2>" + list.map(one).join(""); }
        function one(b) {
            var n = o.bad.indexOf(b), can = 0; b.sets.forEach(function (s, i) { if (i !== b.right) s.items.forEach(function (f) { if (f.path) can++; }); });
            return "<article class='vk-glass-card sm-issue' data-n='" + n + "'><header><b translate='no'>" + esc(b.what) + "</b><small>Which one is right?</small></header>" + b.sets.map(function (s, i) {
                return "<label class='sm-set" + (i === b.right ? " on" : "") + "'><input type='radio' name='sgR" + n + "' data-sg='" + n + "' value='" + i + "'" + (i === b.right ? " checked" : "") + "><span class='sm-setv' translate='no'>" + esc(s.best.raw) + "</span><span class='sm-where'>" + s.items.slice(0, 8).map(function (f) { return "<span title='" + esc(f.line || f.label || "") + "'><a target='_blank' href='" + url({ app: f.app, id: f.file }) + "' translate='no'>" + esc(f.title) + "</a> · " + esc(f.place) + (!f.path && f.why ? " <em>" + esc(f.why) + "</em>" : "") + "</span>"; }).join("") + (s.items.length > 8 ? "<span>and " + (s.items.length - 8) + " more places</span>" : "") + "</span></label>";
            }).join("") + "<footer>" + (can ? btn("sgFix", n, "check", can === 1 ? "Correct the other one" : "Correct the other " + can, "sm-go") : "<small>Change this one in the file itself.</small>") + btn("sgSkip", n, "eye-slash", "This is fine") + "</footer></article>";
        }
        h += group("These don't match", sure) + group("Maybe a mistake", maybe);
        if (o.sums.length) h += "<h2 class='sm-h'>Totals that don't add up</h2>" + o.sums.map(function (s) { return "<article class='vk-glass-card sm-issue'><header><b translate='no'>" + esc(s.file.title) + "</b><small>" + esc(s.x.place) + "</small></header><p><span translate='no'>" + esc(s.x.col || "") + "</span> <span>The table says</span> <b translate='no'>" + esc(typeof s.x.says === "number" ? S.inr(s.x.says) : s.x.says) + "</b>, <span>but the rows add up to</span> <b translate='no'>" + S.inr(Math.round(s.x.val * 100) / 100) + "</b>.</p>" + (s.wait ? "<p class='sm-note'>Correct the figures above first, then check again.</p>" : "") + "</article>"; }).join("");
        if (hid) h += "<p class='sm-note'><span>" + hid + " hidden because you said they are fine.</span> <button type='button' class='vk-link-btn' data-cmd='sgShow'>Show them again</button></p>";
        if (o.notes.length) h += "<div class='vk-glass-card vks-card'><h2>Not read completely</h2><ul class='vks-ai-list'>" + o.notes.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div>";
        $("sgOut").innerHTML = h;
    }
    function saveFile(d, content) { return S.post("/" + d.app + "/editor/save", { documentId: d.id, title: d.title, content: content }).then(function (r) { if (!r.ok) throw new Error(r.error || "“" + d.title + "” couldn't be saved."); }); }
    function fix(n, b) {
        var x = G.out.bad[n], right = x.sets[x.right].best, by = {}, todo = 0, done = 0, undo = [], bad = []; x.sets.forEach(function (s, i) { if (i !== x.right) s.items.forEach(function (f) { if (f.path) { (by[f.file] || (by[f.file] = [])).push({ f: f, text: S.textFor(f, right) }); todo++; } }); }); busy(b, true);
        Object.keys(by).reduce(function (p, id) {
            return p.then(function () { return S.openFile(id); }).then(function (d) { var c = JSON.parse(d.content || "{}"), k = S.applyFixes(c, by[id]); if (!k) return; var now = JSON.stringify(c); return saveFile(d, now).then(function () { done += k; undo.push({ id: id, was: d.content, now: now }); }); }).catch(function (e) { bad.push(e.message); });
        }, Promise.resolve()).then(function () {
            if (undo.length) G.undo.push(undo); if (bad.length) VK.toast(bad[0], "error"); else if (done < todo) VK.toast(done + " of " + todo + " corrected. The others were changed in the meantime.", "warning"); else VK.toast(done === 1 ? "Corrected in one place." : "Corrected in " + done + " places.", "success"); return check();
        });
    }
    function undo() {
        var u = G.undo.pop(), bad = 0; if (!u) return;
        u.reduce(function (p, x) { return p.then(function () { return S.openFile(x.id); }).then(function (d) { if (norm(d.content) !== norm(x.now)) { bad++; return; } return saveFile(d, x.was); }).catch(function (e) { bad++; fail(e); }); }, Promise.resolve()).then(function () { VK.toast(bad ? "A file was changed after the correction, so it was left as it is. Use its version history." : "The correction is undone.", bad ? "warning" : "success"); return check(); });
    }
    function norm(t) { try { return JSON.stringify(JSON.parse(t)); } catch (e) { return t; } }

    // ================================================================ Payment Chaser
    var STAGE = { soon: "Due soon", open: "Not due yet", polite: "Time for a polite reminder", firm: "Time for a firm letter", final: "Time for a final notice", paid: "Paid", nodate: "Date missing" }, WHAT = { polite: "Polite reminder", firm: "Firm letter", final: "Final notice" }, P = { edit: -1, open: {}, g: null, text: "" };
    function set() { var s = dues.v.set; return { msme: !!s.msme, bank: s.bank == null ? S.BANK_RATE : s.bank, rate: s.rate || 0, days: s.days == null ? null : s.days, upi: s.upi || "" }; }
    function groups() { return S.byCustomer(dues.v.bills, set(), S.today()); }
    function kpi(label, v, cls) { return "<div class='vk-glass-card sm-kpi " + (cls || "") + "'><small>" + label + "</small><b translate='no'>" + v + "</b></div>"; }
    function drawPay() {
        var gs = groups(), t = { left: 0, late: 0, i: 0, n: 0 }, age = [0, 0, 0, 0]; gs.forEach(function (g) { t.left += g.left; t.late += g.lateSum; t.i += g.interest; if (g.late) t.n++; g.bills.forEach(function (b) { if (b.s.late) age[b.s.late <= 30 ? 0 : b.s.late <= 60 ? 1 : b.s.late <= 90 ? 2 : 3] += b.s.left; }); });
        $("spTotals").innerHTML = kpi("To be paid to you", S.rs(t.left)) + kpi("Late", S.rs(t.late), t.late ? "bad" : "") + kpi("Interest up to today", S.rs(Math.round(t.i))) + kpi("Customers who are late", String(t.n));
        var max = Math.max.apply(null, age) || 1, h = t.late ? "<div class='sm-age'>" + ["1 to 30 days late", "31 to 60 days late", "61 to 90 days late", "More than 90 days late"].map(function (l, i) { return "<div><small>" + l + "</small><i style='width:" + Math.round(age[i] / max * 100) + "%'></i><b translate='no'>" + S.rs(age[i]) + "</b></div>"; }).join("") + "</div>" : "";
        if (!gs.length) h = "<p class='vks-empty'>No bills yet. Add one, or take them from a workbook that has the customer, the bill date and the amount.</p>";
        h += gs.map(function (g, n) {
            var last = null, pr = null; g.bills.forEach(function (x) { (x.b.log || []).forEach(function (l) { if (!last || l.d >= last.d) last = l; }); if (x.b.promise) pr = x.b.promise; });
            return "<details class='sm-cust s-" + g.stage + "' data-k='" + esc(g.key) + "'" + (P.open[g.key] ? " open" : "") + "><summary><span class='sm-cname'><b translate='no'>" + esc(g.name) + "</b><small>" + STAGE[g.stage] + "</small></span><span class='sm-cnum'><b translate='no'>" + S.rs(g.left) + "</b><small>" + (g.late ? g.late + " days late" : g.left ? "On time" : "") + "</small></span><span class='sm-cnum'>" + (g.interest ? "<b translate='no'>+ " + S.rs(Math.round(g.interest)) + "</b><small>Interest</small>" : "") + "</span></summary>" +
                "<div class='sm-cbody'><div class='sm-scroll'><table class='sm-table'><thead><tr><th>Bill no.</th><th>Bill date</th><th>Last day to pay</th><th class='n'>To pay</th><th class='n'>Days late</th><th class='n'>Interest</th><th></th></tr></thead><tbody>" + g.bills.map(function (x) { return "<tr" + (x.s.late ? " class='late'" : "") + "><td translate='no'>" + esc(x.b.no || "–") + "</td><td>" + S.dmy(x.b.date) + "</td><td>" + (x.s.due == null ? "–" : S.dmy(x.s.due)) + "</td><td class='n' translate='no'>" + S.rs(x.s.left) + "</td><td class='n'>" + (x.s.late || "") + "</td><td class='n' translate='no'>" + (x.s.interest ? S.rs(Math.round(x.s.interest)) : "") + "</td><td class='sm-acts'>" + (x.s.left ? mini("spPaid", x.i, "check", "Paid in full") : "") + mini("spEdit", x.i, "pencil", "Change") + mini("spDel", x.i, "trash-o", "Delete") + "</td></tr>"; }).join("") + "</tbody></table></div>" +
                (g.left ? "<div class='sm-row'>" + btn("spWrite", n, "envelope-o", g.late ? "Write to them" : "Write a letter", "sm-go") + "<label class='sm-promise'><span>They promised to pay on</span> <input type='date' class='vk-input' data-promise='" + n + "' value='" + (pr ? S.iso(pr) : "") + "'></label></div>" : "") +
                (pr && pr < S.today() && g.left ? "<p class='sm-note sm-red'>The promised day has passed. Call them today.</p>" : "") + (last ? "<p class='sm-note'><span>Last letter:</span> " + S.dmy(last.d) + ", <span>" + WHAT[last.k] + "</span></p>" : "") + "</div></details>";
        }).join("");
        $("spList").innerHTML = h;
    }
    function keepPay() { dues.save(function () { setPay(); drawPay(); }); drawPay(); }
    function setPay() { var s = dues.v.set, c = $("spMsme"); if (c) c.checked = !!s.msme; put("spBank", s.bank == null ? S.BANK_RATE : s.bank); put("spRate", s.rate || ""); put("spDays", s.days == null ? "" : s.days); put("spUpi", s.upi || ""); }
    function editDue(i) { var b = i < 0 ? {} : dues.v.bills[i]; P.edit = i; put("spdName", b.name); put("spdNo", b.no); setDay("spdDate", b.date); setDay("spdGot", b.accepted); put("spdAmount", b.amount); put("spdPaid", b.paid || ""); put("spdDays", b.days); setPick("spdLang", b.lang || "en"); put("spdPhone", b.phone); put("spdEmail", b.email); show("spDialog"); }
    function saveDue() {
        var o = P.edit < 0 ? {} : dues.v.bills[P.edit], am = num(val("spdAmount")), pd = num(val("spdPaid")), dy = num(val("spdDays")), d = dayIn("spdDate"); if (!val("spdName")) { VK.toast("Write the customer's name.", "warning"); return; } if (d == null) { VK.toast("Pick the bill date.", "warning"); return; } if (!(am > 0)) { VK.toast("Write the amount as a number, such as 118000.", "warning"); return; } if (isNaN(pd) && pd !== null || isNaN(dy) && dy !== null) { VK.toast("Use only numbers for the paid amount and the days.", "warning"); return; }
        var ph = S.ascii(val("spdPhone")).replace(/\D/g, ""), sameDay = P.edit >= 0 && o.date === d && (o.days == null ? null : o.days) === dy; o.name = val("spdName"); o.no = val("spdNo"); o.date = d; o.accepted = dayIn("spdGot"); o.amount = am; o.paid = pd || 0; if (!sameDay) o.due = null; o.days = dy; o.lang = pick("spdLang") || "en"; o.phone = ph; o.email = val("spdEmail");
        if (P.edit < 0) dues.v.bills.push(o); P.open[o.name.trim().toLowerCase().replace(/\s+/g, " ")] = true; hide("spDialog"); keepPay();
    }
    function importDues(f) {
        S.openFile(f.id).then(function (d) {
            var r = S.readDues(d.content); if (!r || !r.bills.length) { VK.toast("No list of bills found. The sheet needs a row of titles with the customer and the amount.", "warning"); return; }
            var add = 0, up = 0; r.bills.forEach(function (b) { var old = dues.v.bills.filter(function (x) { return x.name.toLowerCase() === b.name.toLowerCase() && (b.no ? x.no === b.no : x.amount === b.amount && x.date === b.date); })[0]; if (old) { ["amount", "paid", "date", "due", "accepted", "days"].forEach(function (k) { if (b[k] != null) old[k] = b[k]; }); up++; } else { b.lang = "en"; dues.v.bills.push(b); add++; } });
            VK.toast(add + " new bills, " + up + " brought up to date.", "success"); keepPay();
        }).catch(fail);
    }
    function letterFor() {
        var g = P.g, s = set(), kind = pick("splKind") || "polite", lang = pick("splLang") || "en", by = dayIn("splBy"), late = g.bills.filter(function (x) { return x.s.left && (x.s.late || !g.late); }), left = 0, inter = 0, days = 0; if (by == null) by = S.today() + 7; late.forEach(function (x) { left += x.s.left; inter += x.s.interest; days = Math.max(days, x.s.late); });
        var L = S.letter(kind, lang, { name: g.name, amount: S.rs(left, 2), days: days, interest: inter ? S.rs(inter, 2) : "", total: S.rs(left + inter, 2), by: S.dmy(by), upi: s.upi, company: ME.company, msme: s.msme }); L.rows = late.map(function (x) { return [x.b.no || "–", S.dmy(x.b.date), x.s.due == null ? "–" : S.dmy(x.s.due), String(x.s.late), S.rs(x.s.left, 2)]; }); P.L = L; P.kind = kind;
        var lines = [L.subject, "", L.dear, ""]; L.paras.forEach(function (p) { if (p === "[table]") L.rows.forEach(function (r) { lines.push("• " + L.heads[0] + " " + r[0] + ", " + r[1] + ": " + r[4]); }); else lines.push(p); lines.push(""); }); lines.push(L.end, ME.name || "", ME.company || ""); if (ME.phone) lines.push(ME.phone);
        put("splText", lines.join("\n").replace(/\n{3,}/g, "\n\n").trim()); P.auto = val("splText"); $("splWarn").hidden = kind !== "final";
    }
    function openLetter(n) {
        var g = groups()[n]; if (!g) return; P.g = null; var lang = ""; g.bills.forEach(function (x) { if (x.b.lang) lang = x.b.lang; }); setPick("splKind", g.stage === "firm" || g.stage === "final" ? g.stage : "polite"); setPick("splLang", lang || "en"); setDay("splBy", S.today() + (g.stage === "final" ? 15 : 7)); P.g = g; letterFor(); show("spLetter");
    }
    function logLetter() { P.g.bills.forEach(function (x) { if (x.s.left) { var b = dues.v.bills[x.i]; (b.log || (b.log = [])).push({ d: S.today(), k: P.kind }); if (b.log.length > 30) b.log.shift(); } }); keepPay(); }
    function letterPages(b) {
        var L = P.L, text = val("splText"), html; if (text === P.auto) { html = "<p style=\"text-align:right\">" + S.dmy(S.today()) + "</p><p><b>" + esc(P.g.name) + "</b></p><p><b>" + esc(L.subject) + "</b></p><p>" + esc(L.dear) + "</p>" + L.paras.map(function (p) { return p === "[table]" ? "<table style=\"width:100%;border-collapse:collapse\"><tbody><tr>" + L.heads.map(function (x) { return "<th>" + esc(x) + "</th>"; }).join("") + "</tr>" + L.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + esc(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table><p><br></p>" : "<p>" + esc(p) + "</p>"; }).join("") + "<p><br></p><p>" + esc(L.end) + "</p><p>" + esc(ME.name || "") + "<br>" + esc(ME.company || "") + "</p>"; }
        else html = paras(text); busy(b, true); newPages(WHAT[P.kind] + " " + P.g.name, html).then(function (f) { hide("spLetter"); made(f, "The letter is ready:"); logLetter(); }).catch(fail).then(function () { busy(b, false); });
    }
    function paras(t) { return t.split(/\n{2,}/).map(function (p) { return "<p>" + esc(p).replace(/\n/g, "<br>") + "</p>"; }).join(""); }
    /** A new document: the company's letterhead stays, the starter text goes. */
    function newPages(title, html) { return S.makeFile("pages", title, function (c) { var d = new DOMParser().parseFromString(c.html || "", "text/html"), h = d.querySelector(".pg-letterhead"); c.html = (h ? h.outerHTML : "") + html; return c; }); }
    function newBook(title, sheets) { return S.makeFile("workbook", title, function (c) { c.sheets = sheets; c.active = 0; return c; }); }
    function iso(d) { return d == null ? "" : S.iso(d); }
    function dateCell(d) { var t = d == null ? null : S.ymd(d); return t ? { input: S.pad(t.d) + "/" + S.pad(t.m) + "/" + t.y, format: "date" } : ""; }
    function dueSheet(b) {
        var gs = groups(), rows = []; gs.forEach(function (g) { g.bills.forEach(function (x) { rows.push([g.name, x.b.no, dateCell(x.b.date), dateCell(x.s.due), x.b.amount, x.b.paid || 0, "", x.s.late, x.s.interest, g.phone, STAGE[x.s.stage]]); }); }); if (!rows.length) { VK.toast("There are no bills yet.", "warning"); return; }
        rows.forEach(function (r, i) { r[6] = "=E" + (i + 2) + "-F" + (i + 2); }); var n = rows.length + 1, T = function (c) { return { input: "=SUM(" + c + "2:" + c + n + ")", bold: true }; }; rows.push([{ input: "Total", bold: true }, "", "", "", T("E"), T("F"), T("G"), "", T("I"), "", ""]);
        busy(b, true); newBook("Payments due " + S.dmy(S.today()), [S.sheet("Payments due", [{ t: "Customer", w: 210 }, { t: "Bill no." }, { t: "Bill date" }, { t: "Last day to pay" }, { t: "Amount", f: "number" }, { t: "Paid", f: "number" }, { t: "To pay", f: "number" }, { t: "Days late" }, { t: "Interest up to " + S.dmy(S.today()), f: "number", w: 150 }, { t: "Mobile", f: "text" }, { t: "Next step", w: 210 }], rows)]).then(function (f) { made(f, "The workbook is ready:"); }).catch(fail).then(function () { busy(b, false); });
    }

    // ================================================================ Tender Desk
    var T = { t: null, have: {}, stop: 0, name: "" };
    function progress(id, text, n, of) { var e = $(id); e.hidden = false; e.innerHTML = "<span>" + text + "</span> <b translate='no'>" + (of ? n + " / " + of : "") + "</b><i><u style='width:" + (of ? Math.round(n / of * 100) : 5) + "%'></u></i>"; }
    function readTender(src, name) {
        var my = ++T.stop; T.name = name; T.have = {}; $("stOut").innerHTML = ""; progress("stProgress", "Reading the tender", 0, 0);
        src({ max: 400, lang: pick("stLang") || "eng", onPage: function (n, of) { if (my === T.stop && $("stProgress")) progress("stProgress", "Reading the tender", n, of); }, stop: function () { return my !== T.stop || !$("stProgress"); } }).then(function (r) {
            if (my !== T.stop || !$("stProgress")) return; $("stProgress").hidden = true; T.r = r; T.t = S.readTender(r.pages); T.t.must.concat(T.t.risks).forEach(function (x) { if (x.no && x.t.indexOf(x.no) === 0) x.t = x.t.slice(x.no.length).replace(/^[\s.):-]+/, ""); }); T.t.papers.forEach(function (p) { p.on = p.needs; }); drawTender();
        }).catch(function (e) { if (my !== T.stop || !$("stProgress")) return; $("stProgress").hidden = true; fail(/password/i.test((e && e.name || "") + (e && e.message || "")) ? new Error("This PDF has a password. Save it without the password first.") : e); });
    }
    function mine(k) { return papers.v.list.filter(function (p) { return p.k === k; }).sort(function (a, b) { return (b.till || 1e9) - (a.till || 1e9); })[0]; }
    function paperState(p) { var h = mine(p.k), end = T.t.end ? T.t.end.val : S.today(); if (!h) return ["no", "Missing"]; if (h.till != null && h.till < end) return ["no", h.till < S.today() ? "Has run out" : "Runs out before the last date"]; return ["yes", "You have it"]; }
    function pg(n) { return "<em class='sm-pg'>p. " + n + "</em>"; }
    function drawTender() {
        var t = T.t, h = "", today = S.today(); if (!t) return;
        if (!t.dates.length && !t.papers.length && !t.must.length) { $("stOut").innerHTML = "<div class='vk-glass-card vks-card'><p class='vks-empty'>Nothing that looks like a tender was found in this PDF. If the pages are scanned, pick their language and try again.</p></div>"; return; }
        var left = t.end ? t.end.val - today : null, need = t.papers.filter(function (p) { return p.needs; }), more = t.papers.filter(function (p) { return !p.needs; }), miss = need.filter(function (p) { return paperState(p)[0] === "no"; }).length;
        h += "<div class='vk-glass-card vks-card'><h2 translate='no'>" + esc(t.title || T.name) + "</h2><p class='sm-lead' translate='no'>" + esc([t.buyer, t.no].filter(Boolean).join(" · ")) + "</p><div class='sm-kpis'>" + kpi(t.end ? "Last date to submit" : "Last date not found", t.end ? S.dmy(t.end.val) + (t.end.time ? ", " + esc(t.end.time) : "") : "–", left != null && left < 7 ? "bad" : "") + kpi(left != null && left < 0 ? "Days ago" : "Days left", left == null ? "–" : String(Math.abs(left)), left != null && left < 7 ? "bad" : "") + kpi("Papers missing", String(miss), miss ? "bad" : "") + kpi("Conditions to meet", String(t.must.length)) + "</div>" + (t.twoEnds ? "<p class='sm-note sm-red'>The tender names more than one last date. Check it with the buyer.</p>" : "") + (T.r.scans ? "<p class='sm-note'>" + (T.r.scans === 1 ? "1 page is a scan" : T.r.scans + " pages are scans") + ". Words on them can be read wrongly, so compare with the PDF.</p>" : "") + (T.r.count > T.r.pages.length ? "<p class='sm-note'>Only the first " + T.r.pages.length + " pages were read.</p>" : "") + "<div class='sm-row'>" + btn("stSheet", "", "file-excel-o", "Make the checklist workbook", "sm-go") + btn("stPlan", "", "tasks", "Make the work plan") + btn("stBid", "", "file-text-o", "Make the draft bid papers") + "</div></div>";
        function table(title, list) { return list.length ? "<div class='vk-glass-card vks-card'><h2>" + title + "</h2><dl class='sm-dl'>" + list.map(function (x) { return "<div title='" + esc(x.t) + "'><dt>" + x.name + "</dt><dd><b translate='no'>" + esc(x.val != null && x.says == null ? S.dmy(x.val) + (x.time ? ", " + x.time : "") : x.says) + "</b> " + pg(x.n) + "</dd></div>"; }).join("") + "</dl></div>" : ""; }
        h += "<div class='sm-cols'>" + table("Dates", t.dates) + table("Amounts", t.amounts) + table("Terms", t.terms) + "</div>";
        function paper(p) { var s = paperState(p), m = mine(p.k); return "<div class='sm-paper " + s[0] + "'><i class='fa fa-" + (s[0] === "yes" ? "check-circle" : "circle-o") + "' aria-hidden='true'></i><span><b>" + p.name + "</b> " + p.pages.map(pg).join(" ") + "<small translate='no'>" + esc(p.t) + "</small></span><span class='sm-state'>" + s[1] + (m && m.till != null ? "<small>" + S.dmy(m.till) + "</small>" : "") + "</span>" + (s[0] === "no" ? btn("stHave", p.k, "check", "I have it") : "") + "</div>"; }
        if (need.length) h += "<div class='vk-glass-card vks-card'><h2>Papers to send</h2>" + need.map(paper).join("") + "</div>";
        if (more.length) h += "<details class='vk-glass-card vks-card sm-more'><summary>Also named in the tender</summary>" + more.map(paper).join("") + "</details>";
        function lines(title, list, open) { return list.length ? "<details class='vk-glass-card vks-card sm-more'" + (open ? " open" : "") + "><summary>" + title + " <span class='sm-count'>" + list.length + "</span></summary><ol class='sm-lines'>" + list.slice(0, 200).map(function (x) { return "<li><span translate='no'>" + (x.no ? "<b>" + esc(x.no) + "</b> " : "") + esc(x.t) + "</span> " + pg(x.n) + "</li>"; }).join("") + "</ol></details>" : ""; }
        h += lines("Your bid can be rejected for this", t.risks, true) + lines("Relief for small businesses and startups", t.exempt, true) + lines("Everything you must do", t.must, false) + "<p class='sm-note'>Tender Desk finds these lines by their words. It can miss some, so read the tender yourself before you bid.</p>"; $("stOut").innerHTML = h;
    }
    function drawPapers() {
        var l = papers.v.list, t = S.today(); $("stPapers").innerHTML = l.length ? l.map(function (p, i) { var k = S.papers.filter(function (x) { return x[0] === p.k; })[0], bad = p.till != null && p.till < t, soon = p.till != null && !bad && p.till - t < 45; return "<div class='sm-paper " + (bad ? "no" : "yes") + "'><i class='fa fa-certificate' aria-hidden='true'></i><span><b>" + (k ? k[1] : "") + "</b><small translate='no'>" + esc([p.no, p.note].filter(Boolean).join(" · ")) + "</small></span><span class='sm-state" + (soon ? " soon" : "") + "'>" + (p.till == null ? "No end date" : bad ? "Has run out" : soon ? "Runs out soon" : "Valid until") + (p.till == null ? "" : "<small>" + S.dmy(p.till) + "</small>") + "</span>" + mini("stEdit", i, "pencil", "Change") + mini("stDel", i, "trash-o", "Delete") + "</div>"; }).join("") : "<p class='vks-empty'>No papers noted yet.</p>";
    }
    function paperWin(i, k) { var p = i < 0 ? { k: k || "" } : papers.v.list[i]; T.edit = i; setPick("stdKind", p.k, S.papers.map(function (x) { return { value: x[0], text: x[1] }; })); put("stdNo", p.no); setDay("stdTill", p.till); put("stdNote", p.note); show("stDialog"); }
    function tenderName() { return (T.t.no || T.t.title || T.name).slice(0, 80); }
    function tenderSheet(b) {
        var t = T.t, st = [{ t: "Paper", w: 280 }, { t: "Page", w: 70 }, { t: "What the tender says", w: 460, wrap: true }, { t: "Ready?", w: 90 }, { t: "Valid until", w: 110 }, { t: "Who", w: 130 }, { t: "Note", w: 200, wrap: true }], yes = function (c, n) { return [{ range: c + "2:" + c + Math.max(2, n + 1), type: "list", list: "Yes,No", values: "Yes,No" }]; };
        var A = S.sheet("Papers", st, t.papers.map(function (p) { var s = paperState(p), m = mine(p.k); return [p.name, p.pages.join(", "), p.t, s[0] === "yes" ? "Yes" : "No", m && m.till != null ? dateCell(m.till) : "", "", p.needs ? (s[0] === "no" ? s[1] : "") : "Named in the tender, check if it is needed"]; }));
        var B = S.sheet("Compliance", [{ t: "Clause", w: 80, f: "text" }, { t: "Page", w: 60 }, { t: "What the tender asks", w: 560, wrap: true }, { t: "We comply?", w: 110 }, { t: "Our answer", w: 320, wrap: true }], t.must.map(function (m) { return [m.no || "", m.n, m.t, "", ""]; }));
        var C = S.sheet("Dates and amounts", [{ t: "What", w: 240 }, { t: "Value", w: 200, f: "text" }, { t: "Page", w: 60 }, { t: "What the tender says", w: 520, wrap: true }], t.dates.map(function (d) { return [d.name, S.dmy(d.val) + (d.time ? ", " + d.time : ""), d.n, d.t]; }).concat(t.amounts.concat(t.terms).map(function (d) { return [d.name, d.says, d.n, d.t]; })));
        var D = S.sheet("Risks", [{ t: "Page", w: 60 }, { t: "Your bid can be rejected for this", w: 700, wrap: true }], t.risks.map(function (d) { return [d.n, d.t]; })); void yes;
        busy(b, true); newBook("Tender checklist " + tenderName(), [A, B, C, D]).then(function (f) { made(f, "The checklist is ready:"); }).catch(fail).then(function () { busy(b, false); });
    }
    function newPlan(title, tasks, more) {
        return S.makeFile("planner", title, function (c) {
            c.tasks = []; c.sprints = []; var n = 1, first = null, last = null, col = c.columns && c.columns[0] ? c.columns[0].key || c.columns[0].id : "todo";
            tasks.forEach(function (t, i) { var s = t.start == null ? t.end == null ? S.today() : t.end : t.start, e = t.end == null ? s : t.end, d = s, w = 0; for (; d <= e; d++) { var x = S.ymd(d).wd; if (x && x < 6) w++; } first = first == null ? s : Math.min(first, s); last = last == null ? e : Math.max(last, e); c.tasks.push({ id: "t" + Date.now().toString(36) + i, key: (c.key || "PRJ") + "-" + n++, title: t.title.slice(0, 200), type: "task", status: col || "todo", priority: "medium", owner: "", start: S.iso(s), due: S.iso(e), dur: t.milestone ? 0 : Math.max(1, w), progress: 0, milestone: !!t.milestone, notes: t.notes || "", level: 0, sched: "manual", deps: [], labels: "", comments: [], log: [], component: "", custom: {}, links: [] }); });
            c.nextNum = n; if (first != null) { c.start = S.iso(first); c.end = S.iso(last); } if (more) c.description = more; return c;
        });
    }
    function tenderPlan(b) {
        var t = T.t, list = S.tenderPlan(t, S.today()); if (t.end) list.push({ title: "Last date to submit" + (t.end.time ? " (" + t.end.time + ")" : ""), start: t.end.val, end: t.end.val, milestone: true }); t.dates.forEach(function (d) { if (d.k !== "end" && d.k !== "pub" && d.val >= S.today()) list.push({ title: d.name, start: d.val, end: d.val, milestone: true, notes: d.t }); });
        busy(b, true); newPlan("Tender plan " + tenderName(), list, t.title).then(function (f) { made(f, "The work plan is ready:"); }).catch(fail).then(function () { busy(b, false); });
    }
    function tenderBid(b) {
        var t = T.t, co = ME.company || "[your company]", today = S.dmy(S.today()), ref = (t.no ? "Tender no. " + t.no : "Your tender") + (t.title ? ": " + t.title : ""), br = "<div class=\"pg-break\" style=\"page-break-after:always\"></div>", need = t.papers.filter(function (p) { return p.needs; }), sign = "<p><br></p><p>For " + esc(co) + "</p><p><br></p><p>" + esc(ME.name || "") + "<br>Authorised signatory</p>", h;
        function head(x) { return "<h2>" + x + "</h2><p>Date: " + today + "</p><p>To<br>" + esc(t.buyer || "[the buyer]") + "</p><p><b>" + esc(ref) + "</b></p>"; } var has = {}; t.papers.forEach(function (p) { has[p.k] = 1; }); var ld = t.terms.filter(function (x) { return x.k === "valid"; })[0];
        h = head("Covering letter") + "<p>Dear Sir or Madam,</p><p>We have read the tender and all its conditions. We submit our bid for it. " + (ld ? "Our offer stays valid for " + esc(ld.says) + ", as the tender asks." : "Our offer stays valid for the time the tender asks.") + "</p><p>These papers are enclosed:</p><ol>" + need.map(function (p) { return "<li>" + esc(p.name) + "</li>"; }).join("") + "</ol><p>Everything in our bid is true to the best of our knowledge.</p>" + sign;
        if (has.bl) h += br + head("Declaration: not blacklisted") + "<p>We declare that " + esc(co) + " is not blacklisted or barred by any government department, public company or authority in India on the date of this bid.</p>" + sign; if (has.mii) h += br + head("Declaration of local content") + "<p>We declare that the goods or services we offer have [ ]% local content. The value is added at [place].</p>" + sign; if (has.land) h += br + head("Land border declaration") + "<p>We declare that " + esc(co) + " is not from a country that shares a land border with India. [If it is, write the registration details here.]</p>" + sign; if (has.bsd) h += br + head("Bid security declaration") + "<p>We accept that we can be suspended from bidding for the time the tender names, if we withdraw or change our bid while it is valid, or if we don't sign the contract after winning it.</p>" + sign;
        if (t.must.length) h += br + "<h2>Technical compliance</h2><table style=\"width:100%;border-collapse:collapse\"><tbody><tr><th>Clause</th><th>What the tender asks</th><th>Our answer</th></tr>" + t.must.slice(0, 80).map(function (m) { return "<tr><td>" + esc(m.no || "p. " + m.n) + "</td><td>" + esc(m.t) + "</td><td></td></tr>"; }).join("") + "</tbody></table>";
        busy(b, true); newPages("Draft bid " + tenderName(), h).then(function (f) { made(f, "The draft is ready. Read every line before you sign:"); }).catch(fail).then(function () { busy(b, false); });
    }

    // ================================================================ Bill Doctor
    var B = { queue: [], on: false, pics: {}, edit: -1, total: 0, done: 0 };
    function gst() { return val("sbMine").toUpperCase(); }
    function judge() { var l = bills.v.list; l.forEach(function (r, i) { var before = l.slice(0, i); r.marks = S.checkBill(r, { mine: gst(), before: before }); }); }
    function drawBills() {
        judge(); var l = bills.v.list, bad = l.filter(function (r) { return r.marks.some(function (m) { return m.bad; }); }).length, sum = 0, tax = 0; l.forEach(function (r) { sum += r.total || 0; tax += (r.cgst || 0) + (r.sgst || 0) + (r.igst || 0); });
        $("sbList").innerHTML = l.length ? "<div class='sm-kpis'>" + kpi("Bills", String(l.length)) + kpi("With mistakes", String(bad), bad ? "bad" : "") + kpi("Total", S.rs(sum)) + kpi("GST in them", S.rs(tax)) + "</div><div class='sm-bills'>" + l.map(function (r, i) {
            var worst = r.marks.some(function (m) { return m.bad; }) ? "bad" : r.marks.length ? "mid" : "good";
            return "<article class='sm-bill " + worst + "'><header><i class='fa fa-" + (worst === "bad" ? "times-circle" : worst === "mid" ? "exclamation-circle" : "check-circle") + "' aria-hidden='true'></i><span><b translate='no'>" + esc(r.party || r.file || "?") + "</b><small translate='no'>" + esc([r.number, r.date == null ? "" : S.dmy(r.date), r.gstin].filter(Boolean).join(" · ")) + "</small></span><span class='sm-cnum'><b translate='no'>" + (r.total == null ? "–" : S.rs(r.total, 2)) + "</b><small translate='no'>" + S.rs((r.cgst || 0) + (r.sgst || 0) + (r.igst || 0), 2) + " GST</small></span>" + mini("sbEdit", i, "pencil", "Correct") + mini("sbDel", i, "trash-o", "Delete") + "</header>" + (r.marks.length ? "<ul>" + r.marks.map(function (m) { return "<li class='" + (m.bad ? "bad" : "mid") + "'>" + esc(m.t) + "</li>"; }).join("") + "</ul>" : "") + "</article>";
        }).join("") + "</div>" : "<p class='vks-empty'>No bills yet. Pick photos or PDFs above.</p>";
    }
    function keepBills() { bills.save(drawBills); drawBills(); }
    function thumb(file) { return new Promise(function (ok) { if (!/^image/.test(file.type)) { ok(""); return; } ok(URL.createObjectURL(file)); }); }
    function runBills() {
        if (B.on) return; B.on = true; var lang = pick("sbLang") || "eng";
        function next() {
            var f = B.queue.shift(); if (!f || !$("sbProgress")) { B.on = false; B.total = B.done = 0; if ($("sbProgress")) { $("sbProgress").hidden = true; keepBills(); } return; }
            progress("sbProgress", "Reading the bills", B.done, B.total); var pdf = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name);
            (pdf ? S.readPdf(f, { max: 30, lang: lang }) : S.readPicture(f, { lang: lang })).then(function (r) {
                // a PDF can hold several bills: a page that starts with a new bill number is a new bill
                var parts = [], cur = null; r.pages.forEach(function (p) { var b = S.readBill(p.lines, gst()); if (cur && b.number && cur.num && b.number !== cur.num && b.total != null && cur.whole) cur = null; if (!cur) { cur = { lines: [], num: "", whole: false }; parts.push(cur); } cur.lines = cur.lines.concat(p.lines); if (b.number) cur.num = cur.num || b.number; if (b.total != null) cur.whole = true; });
                return thumb(f).then(function (u) { parts.forEach(function (p, i) { var b = S.readBill(p.lines, gst()); b.id = Date.now().toString(36) + B.done + "-" + i; b.file = f.name.slice(0, 120); b.scan = r.scans > 0; if (u) B.pics[b.id] = u; bills.v.list.push(b); }); });
            }).catch(function (e) { bills.v.list.push({ id: Date.now().toString(36) + B.done, file: f.name.slice(0, 120), party: "", gstin: "", buyer: "", number: "", date: null, rates: [], hsn: [], bad: /password/i.test(e && e.name + e.message) ? "This PDF has a password." : "This file couldn't be read. Take the photo again, straight and in good light." }); }).then(function () { B.done++; if ($("sbList")) drawBills(); next(); });
        } next();
    }
    var BF = { Party: "party", Gstin: "gstin", Buyer: "buyer", Number: "number" }, BN = { Taxable: "taxable", Igst: "igst", Cgst: "cgst", Sgst: "sgst", Cess: "cess", Total: "total" };
    function editBill(i) { var r = bills.v.list[i], k; B.edit = i; for (k in BF) put("sbd" + k, r[BF[k]]); for (k in BN) put("sbd" + k, r[BN[k]] || (k === "Total" || k === "Taxable" ? r[BN[k]] : "")); setDay("sbdDate", r.date); put("sbdHsn", (r.hsn || []).filter(function (x) { return x !== "?"; }).join(", ")); $("sbPic").innerHTML = B.pics[r.id] ? "<a href='" + B.pics[r.id] + "' target='_blank'><img alt='' src='" + B.pics[r.id] + "'></a>" : "<p class='sm-note'>The picture isn't kept. Look at the bill itself.</p><p translate='no'>" + esc(r.file || "") + "</p>"; show("sbDialog"); }
    function saveBill() { var r = bills.v.list[B.edit], k, v; for (k in BN) { v = num(val("sbd" + k)); if (v !== null && isNaN(v)) { VK.toast("Use only numbers for the amounts.", "warning"); return; } } for (k in BF) r[BF[k]] = val("sbd" + k); r.gstin = r.gstin.toUpperCase(); r.buyer = r.buyer.toUpperCase(); for (k in BN) r[BN[k]] = num(val("sbd" + k)); r.date = dayIn("sbdDate"); r.hsn = val("sbdHsn").split(/[\s,;]+/).filter(Boolean); r.own = false; r.bad = ""; r.guess = false; hide("sbDialog"); keepBills(); }
    function billSheet(b) {
        judge(); var l = bills.v.list; if (!l.length) { VK.toast("There are no bills yet.", "warning"); return; }
        var rows = l.map(function (r, i) { var n = i + 2, bad = r.marks.some(function (m) { return m.bad; }), c = bad ? "#FDE2E2" : r.marks.length ? "#FEF3C7" : "#DCFCE7", red = {}; r.marks.forEach(function (m) { if (m.bad) red[m.k] = 1; }); function q(k, v) { return red[k] && v !== "" && v != null ? (typeof v === "object" ? (v.fill = "#FDE2E2", v) : { input: v, fill: "#FDE2E2" }) : v; } return [r.party, q("gstin", r.gstin), q("number", r.number), q("date", dateCell(r.date)), (r.hsn || []).filter(function (x) { return x !== "?"; }).join(", "), r.taxable, q("cgst", r.cgst || 0), r.sgst || 0, q("igst", r.igst || 0), r.cess || 0, q("total", r.total), "=ROUND(F" + n + "+G" + n + "+H" + n + "+I" + n + "+J" + n + "-K" + n + ",2)", { input: bad ? "Mistake" : r.marks.length ? "Look at it" : "Fine", fill: c }, r.marks.map(function (m) { return m.t; }).join(" "), r.file]; }), n = rows.length + 1, T = function (c) { return { input: "=SUM(" + c + "2:" + c + n + ")", bold: true }; };
        rows.push([{ input: "Total", bold: true }, "", "", "", "", T("F"), T("G"), T("H"), T("I"), T("J"), T("K"), "", "", "", ""]);
        busy(b, true); newBook("Bills " + S.dmy(S.today()), [S.sheet("Bills", [{ t: "Seller", w: 220 }, { t: "GST number", w: 160, f: "text" }, { t: "Bill no.", f: "text" }, { t: "Bill date" }, { t: "HSN or SAC", f: "text" }, { t: "Before tax", f: "number" }, { t: "CGST", f: "number" }, { t: "SGST", f: "number" }, { t: "IGST", f: "number" }, { t: "Cess", f: "number" }, { t: "Total", f: "number" }, { t: "Difference", f: "number" }, { t: "Result", w: 100 }, { t: "What to look at", w: 420, wrap: true }, { t: "File", w: 180 }], rows)]).then(function (f) { made(f, "The workbook is ready:"); }).catch(fail).then(function () { busy(b, false); });
    }

    // ================================================================ Speak
    var K = { rec: null, on: false, plan: null, timer: 0, base: "" }, CODE = { en: "en-IN", hi: "hi-IN", bn: "bn-IN", mr: "mr-IN", te: "te-IN", ta: "ta-IN", gu: "gu-IN", kn: "kn-IN", ml: "ml-IN", pa: "pa-Guru-IN", or: "or-IN", as: "as-IN", bho: "hi-IN", mai: "hi-IN", kok: "mr-IN", ne: "ne-NP" };
    function lang() { return pick("skLang") || "en"; }
    function state(t) { var e = $("skState"); if (e) e.textContent = t; }
    function micOff() { K.on = false; if (K.rec) { try { K.rec.stop(); } catch (e) { } } var b = $("skMic"); if (b) { b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); } }
    function mic() {
        if (K.on) { micOff(); state("Stopped. Change the text if a word is wrong."); return; }
        var R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) { state("This browser can't listen. Use Chrome or Edge, or type below."); return; }
        var r = K.rec = new R(); r.lang = CODE[lang()]; r.continuous = true; r.interimResults = true; K.on = true; K.base = val("skText"); if (K.base) K.base += " "; $("skMic").classList.add("on"); $("skMic").setAttribute("aria-pressed", "true"); state("Listening. Press again when you are done.");
        r.onresult = function (e) { if (K.rec !== r || !$("skText")) return; var done = "", now = "", i; for (i = 0; i < e.results.length; i++) { if (e.results[i].isFinal) done += e.results[i][0].transcript + " "; else now += e.results[i][0].transcript; } put("skText", (K.base + done + now).replace(/\s{2,}/g, " ")); };
        r.onerror = function (e) { if (K.rec !== r || e.error === "no-speech" || e.error === "aborted") return; micOff(); state(e.error === "not-allowed" || e.error === "service-not-allowed" ? "The browser isn't allowed to use the microphone. Allow it beside the address bar, then press again." : e.error === "network" ? "The voice service can't be reached. Type below, it works the same." : "The microphone doesn't work. Type below, it works the same."); };
        r.onend = function () { if (K.rec !== r) return; if (K.on) { micOff(); state("Stopped. Change the text if a word is wrong."); } };
        try { r.start(); } catch (e) { micOff(); state("The microphone doesn't work. Type below, it works the same."); }
    }
    function think() { var o = $("skOut"); if (!o) return; var p = K.plan = S.understand(val("skText"), lang(), S.today()); drawTalk(p); }
    function drawTalk(p) {
        var o = $("skOut"), h = ""; function row(l, v) { return "<label class='sm-f'><span>" + l + "</span>" + v + "</label>"; } function box(k, v, i) { return "<input class='vk-input' data-sk='" + k + "'" + (i == null ? "" : " data-i='" + i + "'") + " value='" + esc(v) + "'>"; }
        if (p.act === "none") h = "<h2>What will be made</h2><p class='vks-empty'>Say what you need. You see it here first, and nothing is made before you press the button.</p><ul class='vks-ai-list'><li>A letter: say who it is for and what about</li><li>A list with amounts: say the things and the numbers</li><li>Tasks: say what to do and when</li><li>A small sum, or the name of a file to open</li></ul>";
        else if (p.act === "letter") h = "<h2>A letter in Akshara Pages</h2>" + row("To", box("to", p.to)) + row("Subject", box("about", p.about)) + row("Text", "<textarea class='vk-input' rows='6' data-sk='body'>" + esc(p.body) + "</textarea>") + btn("skGo", "", "check", "Make the letter", "sm-go");
        else if (p.act === "sheet") { var sum = 0, any = false; p.rows.forEach(function (r) { if (r[1] != null) { any = true; sum += r[1]; } }); h = "<h2>A sheet in Hrishikesha Workbook</h2>" + row("Name of the list", box("title", p.title)) + "<table class='sm-table'><thead><tr><th>Item</th><th class='n'>Amount</th></tr></thead><tbody>" + p.rows.map(function (r, i) { return "<tr><td>" + box("item", r[0], i) + "</td><td class='n'>" + box("amount", r[1] == null ? "" : r[1], i) + "</td></tr>"; }).join("") + "</tbody>" + (any ? "<tfoot><tr><th>Total</th><th class='n' translate='no'>" + S.rs(sum) + "</th></tr></tfoot>" : "") + "</table>" + btn("skGo", "", "check", "Make the sheet", "sm-go"); }
        else if (p.act === "tasks") h = "<h2>Tasks in Dhruva Planner</h2>" + p.tasks.map(function (t, i) { return "<div class='sm-task'>" + box("task", t.title, i) + "<input type='date' class='vk-input' data-sk='due' data-i='" + i + "' value='" + iso(t.due) + "'></div>"; }).join("") + btn("skGo", "", "check", "Make the task list", "sm-go");
        else if (p.act === "sum") h = "<h2>The answer</h2><p class='sm-sum' translate='no'>" + esc(p.text) + " = <b>" + S.inr(p.val) + "</b></p>" + (p.plus != null ? "<p><span>With the tax:</span> <b translate='no'>" + S.rs(p.plus, 2) + "</b></p>" : "");
        else if (p.act === "open") h = "<h2>Open a file</h2><div id='skFiles'><p class='vks-empty'>Looking for it…</p></div>";
        else h = "<h2>A note in Akshara Pages</h2>" + row("Text", "<textarea class='vk-input' rows='8' data-sk='body'>" + esc(p.body) + "</textarea>") + btn("skGo", "", "check", "Make the note", "sm-go");
        o.innerHTML = h;
        if (p.act === "open") S.get("/suite/files").then(function (l) { if (K.plan !== p || !$("skFiles")) return; var q = p.name.toLowerCase().split(/\s+/); l = l.map(function (f) { var t = f.title.toLowerCase(); return { f: f, n: q.filter(function (w) { return t.indexOf(w) >= 0 || w.length > 4 && t.split(/\s+/).some(function (x) { return S.far(x, w, 2) <= 1; }); }).length }; }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 8); $("skFiles").innerHTML = l.length ? l.map(function (x) { return "<a class='sm-pick' target='_blank' href='" + url(x.f) + "'><i class='sm-dot a-" + x.f.app.toLowerCase() + "'></i><span><b translate='no'>" + esc(x.f.title) + "</b><small>" + S.apps[x.f.app.toLowerCase()] + "</small></span></a>"; }).join("") : "<p class='vks-empty'>No file with this name.</p>"; }).catch(fail);
    }
    function talkEdit(e) { var k = e.getAttribute("data-sk"), i = +e.getAttribute("data-i"), p = K.plan; if (!p) return; if (k === "item") p.rows[i][0] = e.value; else if (k === "amount") p.rows[i][1] = num(e.value); else if (k === "task") p.tasks[i].title = e.value; else if (k === "due") p.tasks[i].due = e.value ? S.dateIn(e.value) : null; else p[k] = e.value; }
    function talkGo(b) {
        var p = K.plan, l = lang(), L = S.LETTERS[l] || S.LETTERS.en, job; if (!p) return;
        if (p.act === "letter") job = newPages("Letter " + (p.to ? "to " + p.to : S.dmy(S.today())), "<p style=\"text-align:right\">" + S.dmy(S.today()) + "</p>" + (p.about ? "<p><b>" + esc(p.about) + "</b></p>" : "") + "<p>" + esc(p.to ? L.dear.replace("{name}", p.to) : "") + "</p>" + paras(p.body || "") + "<p><br></p><p>" + esc(L.end) + "</p><p>" + esc(ME.name || "") + (ME.company ? "<br>" + esc(ME.company) : "") + "</p>");
        else if (p.act === "sheet") { if (p.rows.some(function (r) { return r[1] !== null && isNaN(r[1]); })) { VK.toast("Use only numbers for the amounts.", "warning"); return; } var any = p.rows.some(function (r) { return r[1] != null; }), rows = p.rows.map(function (r) { return [r[0], r[1]]; }); if (any) rows.push([{ input: "Total", bold: true }, { input: "=SUM(B2:B" + (rows.length + 1) + ")", bold: true }]); job = newBook((p.title || "List") + " " + S.dmy(S.today()), [S.sheet((p.title || "List").replace(/[\\\/?*\[\]:]/g, " ").slice(0, 30), [{ t: "Item", w: 260 }, { t: "Amount", f: "number", w: 140 }], rows)]); }
        else if (p.act === "tasks") { var ts = p.tasks.filter(function (t) { return t.title.trim(); }); if (!ts.length) return; job = newPlan("Tasks " + S.dmy(S.today()), ts.map(function (t) { return { title: t.title, start: t.due, end: t.due }; })); }
        else job = newPages("Note " + S.dmy(S.today()), paras(p.body || ""));
        busy(b, true); job.then(function (f) { made(f, "It is ready:"); }).catch(fail).then(function () { busy(b, false); });
    }

    // ================================================================ the page
    var TOOLS = ["guard", "pay", "tender", "bills", "talk"];
    function tab(k) { if (TOOLS.indexOf(k) < 0) k = "guard"; TOOLS.forEach(function (t) { var on = t === k; $("sm_" + t).hidden = !on; $("smTab_" + t).setAttribute("aria-selected", on ? "true" : "false"); $("smTab_" + t).tabIndex = on ? 0 : -1; }); if (k !== "talk") micOff(); var bar = document.querySelector(".sm-tabs"), tb = $("smTab_" + k); if (bar.scrollWidth > bar.clientWidth) bar.scrollLeft = tb.offsetLeft - (bar.clientWidth - tb.offsetWidth) / 2; try { history.replaceState(history.state, "", "/smart#" + k); } catch (e) { } }
    function on(c, f) { VK.on(c, f); }
    S.page = function () {
        page = $("smartPage"); if (!page) return; try { ME = JSON.parse($("smMe").textContent); } catch (e) { ME = {}; }
        dues = new Book("dues", { set: {}, bills: [] }); bills = new Book("bills", { list: [] }); papers = new Book("papers", { list: [] }); jobs = new Book("jobs", { list: [] }); G = { files: [], out: null, undo: [], ignore: {}, job: "" }; T.t = null; K.plan = null; B.queue = [];
        tab(location.hash.slice(1)); drawFiles(); think();
        Promise.all([dues.load(), bills.load(), papers.load(), jobs.load()]).then(function () { if (!$("spList")) return; setPay(); drawPay(); drawBills(); drawPapers(); drawFiles(); }).catch(fail);
        page.addEventListener("change", function (e) {
            var t = e.target, sg = t.getAttribute("data-sg"); if (sg != null) { G.out.bad[+sg].right = +t.value; drawGuard(); return; }
            if (t.hasAttribute("data-promise")) { var g = groups()[+t.getAttribute("data-promise")]; P.open[g.key] = true; g.bills.forEach(function (x) { if (x.s.left) dues.v.bills[x.i].promise = t.value ? S.dateIn(t.value) : null; }); calm(keepPay); return; }
            if (t.hasAttribute("data-sk")) { talkEdit(t); if (t.getAttribute("data-sk") === "amount") calm(function () { drawTalk(K.plan); }); return; }
            if (t.name === "smPickF") { if (pickOne) picked = {}; if (t.checked) picked[t.value] = pickFiles.filter(function (f) { return f.id === t.value; })[0]; else delete picked[t.value]; return; }
            if (t.id === "stFile" && t.files[0]) { var f = t.files[0]; readTender(function (o) { return S.readPdf(f, o); }, f.name.replace(/\.pdf$/i, "")); return; }
            if (t.id === "sbFile" && t.files.length) { if (!bills.ready) { VK.toast("Your list isn't loaded yet. Try again in a moment.", "warning"); return; } Array.prototype.forEach.call(t.files, function (f) { B.queue.push(f); B.total++; }); t.value = ""; if (VK.fileRefresh) VK.fileRefresh(); runBills(); return; }
            if (/^sp(Msme|Bank|Rate|Days|Upi)$/.test(t.id) && dues.ready && document.activeElement === t || t.id === "spMsme") { var s = dues.v.set, b = num(val("spBank")), r = num(val("spRate")), d = num(val("spDays")); if ([b, r, d].some(function (x) { return x !== null && (isNaN(x) || x < 0 || x > 400); })) { VK.toast("Use only numbers here.", "warning"); return; } s.msme = $("spMsme").checked; s.bank = b === null ? null : b; s.rate = r || 0; s.days = d; s.upi = val("spUpi"); calm(keepPay); return; }
            if (t.closest && t.closest("#splKind,#splLang") || t.id === "splBy") { if (P.g) letterFor(); return; }
            if (t.closest && t.closest("#skLang")) { think(); return; }
            if (t.id === "sbMine") calm(drawBills);
        });
        page.addEventListener("input", function (e) { var t = e.target; if (t.hasAttribute("data-sk")) talkEdit(t); else if (t.id === "smPickFind") drawPick(); else if (t.id === "skText") { clearTimeout(K.timer); K.timer = setTimeout(think, 250); } });
        page.addEventListener("toggle", function (e) { var k = e.target.getAttribute && e.target.getAttribute("data-k"); if (k) P.open[k] = e.target.open; }, true);
        page.querySelector(".sm-tabs").addEventListener("keydown", function (e) { var i = TOOLS.indexOf((document.activeElement.id || "").slice(6)); if (i < 0 || !/^Arrow(Left|Right)$/.test(e.key)) return; i = (i + (e.key === "ArrowRight" ? 1 : 4)) % 5; tab(TOOLS[i]); $("smTab_" + TOOLS[i]).focus(); });
        // the drop-downs keep their value in a hidden box and tell jQuery only
        if (window.jQuery) window.jQuery(page).on("dropdown:change", ".modern-dropdown-with-label", function () { if (this.id === "splKind" || this.id === "splLang") { if (P.g) letterFor(); } else if (this.id === "skLang") think(); });
        on("smTab", tab); on("smPickOk", function () { var l = Object.keys(picked).map(function (k) { return picked[k]; }).filter(Boolean); if (!l.length) { VK.toast("Pick a file first.", "warning"); return; } hide("smPick"); pickDone(l); });
        on("sgAdd", function () { pickFile({ title: "Files of one job", apps: ALL, on: G.files, done: function (l) { if (l.length > 20) { VK.toast("Up to 20 files at once.", "warning"); l = l.slice(0, 20); } G.files = l.map(function (f) { return { id: f.id, title: f.title, app: f.app }; }); G.out = null; $("sgOut").innerHTML = ""; drawFiles(); } }); });
        on("sgOff", function (i) { G.files.splice(+i, 1); G.out = null; $("sgOut").innerHTML = ""; drawFiles(); }); on("sgCheck", check); on("sgFix", function (n, b) { fix(+n, b); }); on("sgUndo", undo);
        function keepIgnore() { var j = jobs.v.list.filter(function (x) { return x.id === G.job; })[0]; if (j) { j.ignore = Object.keys(G.ignore); jobs.save(drawFiles); } }
        on("sgSkip", function (n) { G.ignore[G.out.bad[+n].key] = 1; keepIgnore(); drawGuard(); }); on("sgShow", function () { G.ignore = {}; keepIgnore(); drawGuard(); });
        on("sgKeep", function () { if (!G.files.length) { VK.toast("Add files first.", "warning"); return; } var j = jobs.v.list.filter(function (x) { return x.id === G.job; })[0]; if (!j) { if (jobs.v.list.length >= 60) { VK.toast("Up to 60 jobs can be kept. Remove one first.", "warning"); return; } j = { id: Date.now().toString(36) }; jobs.v.list.unshift(j); } j.name = G.files[0].title + (G.files.length > 1 ? " +" + (G.files.length - 1) : ""); j.files = G.files; j.ignore = Object.keys(G.ignore); G.job = j.id; jobs.save(drawFiles); drawFiles(); VK.toast("Kept. Open it any day and check again.", "success"); });
        on("sgJob", function (i) { var j = jobs.v.list[+i]; G.files = j.files.slice(); G.ignore = {}; (j.ignore || []).forEach(function (k) { G.ignore[k] = 1; }); G.job = j.id; G.undo = []; drawFiles(); check(); }); on("sgJobOff", function (i) { jobs.v.list.splice(+i, 1); jobs.save(drawFiles); drawFiles(); });
        on("spNew", function () { editDue(-1); }); on("spEdit", function (i) { editDue(+i); }); on("spSave", saveDue); on("spPaid", function (i) { var b = dues.v.bills[+i]; b.paid = b.amount; keepPay(); VK.toast("Marked as paid.", "success"); });
        on("spDel", function (i) { ask("Delete this bill?", "It goes out of your list. Files are not touched.", "Delete", function () { dues.v.bills.splice(+i, 1); keepPay(); }); }); on("spImport", function () { pickFile({ title: "Workbook with the bills", apps: ["workbook"], one: true, done: function (l) { importDues(l[0]); } }); }); on("spSheet", function (a, b) { dueSheet(b); });
        on("spWrite", function (n) { openLetter(+n); }); on("spPages", function (a, b) { letterPages(b); });
        on("spWa", function () { var p = P.g.phone || ""; if (p.length === 10) p = "91" + p; window.open("https://wa.me/" + p + "?text=" + encodeURIComponent(val("splText")), "_blank", "noopener"); logLetter(); }); on("spMail", function () { var t = val("splText"), s = t.split("\n")[0]; location.href = "mailto:" + encodeURIComponent(P.g.email || "").replace(/%40/g, "@") + "?subject=" + encodeURIComponent(s) + "&body=" + encodeURIComponent(t.slice(s.length).trim().replace(/\n/g, "\r\n")); logLetter(); });
        on("spCopy", function () { var t = $("splText"); (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(t.value) : new Promise(function (ok, bad) { t.select(); if (document.execCommand("copy")) ok(); else bad(new Error("Copy didn't work. Press Ctrl+C.")); })).then(function () { VK.toast("Copied.", "success"); }).catch(fail); });
        on("stReader", function () { pickFile({ title: "The tender", apps: ["reader"], one: true, done: function (l) { S.openFile(l[0].id).then(function (d) { readTender(function (o) { return S.readerLines(d, o); }, d.title); }).catch(fail); } }); });
        on("stPaper", function () { paperWin(-1); }); on("stHave", function (k) { paperWin(-1, k); }); on("stEdit", function (i) { paperWin(+i); }); on("stDel", function (i) { papers.v.list.splice(+i, 1); papers.save(drawPapers); drawPapers(); drawTender(); });
        on("stPaperSave", function () { var p = { k: pick("stdKind"), no: val("stdNo"), till: dayIn("stdTill"), note: val("stdNote") }; if (!p.k) { VK.toast("Pick which paper it is.", "warning"); return; } if (T.edit < 0) papers.v.list.push(p); else papers.v.list[T.edit] = p; hide("stDialog"); papers.save(drawPapers); drawPapers(); drawTender(); });
        on("stSheet", function (a, b) { tenderSheet(b); }); on("stPlan", function (a, b) { tenderPlan(b); }); on("stBid", function (a, b) { tenderBid(b); });
        on("sbEdit", function (i) { editBill(+i); }); on("sbDel", function (i) { bills.v.list.splice(+i, 1); keepBills(); }); on("sbSave", saveBill); on("sbSheet", function (a, b) { billSheet(b); }); on("sbClear", function () { ask("Empty the list?", "All bills go out of this list. Workbooks you made from it stay.", "Empty it", function () { bills.v.list = []; keepBills(); }); });
        on("skMic", mic); on("skTry", function (a, b) { setPick("skLang", "en"); put("skText", b.textContent.trim()); think(); }); on("skGo", function (a, b) { talkGo(b); });
    };
    document.addEventListener("vk:leave", function () { micOff(); if (page) T.stop++; });
})();

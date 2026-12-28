/* Dhruva Planner · round 2, working with the rest of Vaikunth Desk: leave from Vaijayanti Days, mail to issue and
   the daily stand-up in Sudarshana Inbox, the status report in Vishwaroopa Slides, the budget and GST invoice in
   Hrishikesha Workbook, the client page with milestone sign-off, and the portfolio of every project. ES5 only. */
(function () {
    "use strict";
    var PL = window.PL, plan = PL.plan, $ = PL.$, esc = PL.esc, dn = PL.dn, ds = PL.ds, nice = PL.nice;
    function leaves() { return plan.tasks.filter(function (t) { return !t._sum; }); }
    function title() { return (($("docTitle") || {}).value || "Plan").trim() || "Plan"; }
    function headers() { return { "Content-Type": "application/json", "RequestVerificationToken": PL.token() }; }
    function getJson(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    function postJson(url, body) { return fetch(url, { method: "POST", credentials: "same-origin", headers: headers(), body: JSON.stringify(body) }).then(function (r) { return r.json(); }); }
    function needSaved() { if (!VK.docId || /^0{8}/.test(VK.docId)) { VK.toast("Save the plan once first (it saves by itself a moment after a change).", "info"); return false; } return true; }
    /** A tab opened during the click (so pop-up blockers allow it), pointed at the new file once it's made. */
    function newTab() {
        var w = null;
        try { w = window.open("", "_blank"); if (w) { w.opener = null; w.document.title = "Making it…"; w.document.body.innerHTML = "<p style='font:16px system-ui;margin:40px;color:#555'>Making it in Vaikunth Desk…</p>"; } } catch (e) { w = null; }
        return w;
    }
    function openLink(w, url, what) {
        if (w && !w.closed) { w.location.href = url; VK.toast(what + " is ready and open in a new tab. It's also in that app's Recent list.", "success"); }
        else VK.toast(what + " is ready. Find it at the top of that app's Recent list.", "success");
        PL.lastLink = url;
    }
    function fail(w, msg) { if (w && !w.closed) w.close(); VK.toast(msg, "error"); }

    // ================= leave from Vaijayanti Days =================
    function loadLeave(quiet) {
        var from = ds(Math.min(dn(plan.start) || PL.todayN(), PL.todayN()) - 7), to = ds(Math.min(dn(from) + 1990, Math.max(PL.finishN || PL.todayN(), PL.todayN()) + 120));   // the server reads up to 2,000 days
        return getJson("/planner/suite/leave?from=" + from + "&to=" + to).then(function (r) {
            var n = 0, people = 0;
            Object.keys(PL.leave).forEach(function (k) { delete PL.leave[k]; });
            Object.keys(r || {}).forEach(function (name) { var m = {}; r[name].forEach(function (d) { m[d] = 1; n++; }); PL.leave[name] = m; people++; });
            PL.draw();
            if (!quiet) {
                var clash = [];
                leaves().forEach(function (t) { if (!t.owner || PL.isDone(t) || t.milestone || t._s == null) return; for (var d = Math.max(t._s, PL.todayN()); d <= t._f; d++) if (PL.isWork(d) && PL.onLeave(t.owner, d)) { clash.push(t.key + " (" + t.owner + ", " + nice(ds(d)) + ")"); break; } });
                VK.toast(people ? n + " day" + (n === 1 ? "" : "s") + " of leave read for " + people + " " + (people === 1 ? "person" : "people") + "." + (clash.length ? " " + clash.length + " task" + (clash.length === 1 ? " falls" : "s fall") + " on leave: " + clash.slice(0, 3).join(", ") + (clash.length > 3 ? "…" : "") + ". Team planner shows them; Level moves tasks that haven't started." : " No task falls on anyone's leave.")
                    : "Nobody has leave in their Vaijayanti Days calendar for these dates. (Dhruva looks for all-day events named leave, holiday, vacation, PTO, OOO or similar.)", clash.length ? "warning" : "success");
                if (clash.length) PL.setView("usage");
            }
        }).catch(function () { if (!quiet) VK.toast("Couldn't read the calendars just now. Please try again.", "error"); });
    }
    VK.on("leaveSync", function () { loadLeave(false); });
    setTimeout(function () { loadLeave(true); }, 1200);

    // ================= mail to issue =================
    var mails = [], pickedMail = null;
    VK.on("mailToIssue", function () {
        pickedMail = null;
        $("mailList").innerHTML = "<p class='vk-muted'><i class='fa fa-refresh fa-spin'></i> Loading your Inbox…</p>";
        PL.dd2("#mtOwner", [{ value: "", text: "Nobody yet" }].concat(PL.peopleNames().map(function (n) { return { value: n, text: n }; })), "");
        PL.dd("#mtType", "bug"); PL.dd("#mtPriority", "medium");
        $("mailDialog").showModal();
        getJson("/planner/suite/inbox").then(function (list) {
            mails = list || [];
            $("mailList").innerHTML = mails.length ? "<ul class='pl-mail'>" + mails.map(function (m, i) {
                return "<li><button type='button' data-mail='" + i + "'><b>" + esc(m.subject || "(no subject)") + "</b><small>" + esc(m.from || "") + " · " + new Date(m.when).toLocaleString() + "</small><span>" + esc((m.preview || "").slice(0, 140)) + "</span></button></li>";
            }).join("") + "</ul>" : "<p class='vk-empty'>Your Inbox is empty.</p>";
        }).catch(function () { $("mailList").innerHTML = "<p class='vk-empty'>Couldn't open your Inbox just now.</p>"; });
    });
    $("mailList").addEventListener("click", function (e) {
        var b = e.target.closest("[data-mail]"); if (!b) return;
        $("mailList").querySelectorAll("[data-mail]").forEach(function (x) { x.classList.toggle("on", x === b); });
        pickedMail = mails[+b.getAttribute("data-mail")];
        if (/bug|error|crash|fail|broken|issue|not working|problem/i.test(pickedMail.subject + " " + pickedMail.preview)) PL.dd("#mtType", "bug");
        else PL.dd("#mtType", "story");
        if (/urgent|asap|critical|blocker|immediately|p1/i.test(pickedMail.subject + " " + pickedMail.preview)) PL.dd("#mtPriority", "high");
    });
    VK.on("mailGo", function () {
        if (!pickedMail) { VK.toast("Click a message first.", "warning"); return; }
        getJson("/planner/suite/inbox/" + pickedMail.id).then(function (m) {
            PL.remember();
            var subj = String(m.subject || "From mail").replace(/^((re|fwd?|fw)\s*:\s*)+/i, "").slice(0, 200);
            var sp = PL.activeSprint && PL.activeSprint();
            var t = { id: PL.uid(), key: plan.key + "-" + plan.nextNum++, title: subj, type: PL.ddv("#mtType") || "bug", status: plan.columns[0].key, priority: PL.ddv("#mtPriority") || "medium",
                owner: PL.ddv("#mtOwner") || "", deps: [], comments: [], log: [], level: 0, dur: 1, progress: 0, sched: "auto", labels: "from-mail", start: PL.newStart(), sprint: "",
                notes: "From " + (m.from || "") + (m.email ? " <" + m.email + ">" : "") + ", " + new Date(m.when).toLocaleString() + "\n\n" + String(m.text || "").slice(0, 4000) };
            plan.tasks.push(t);
            PL.logOn(t, "made from a mail by " + (m.from || "someone"));
            PL.fire("created", t);
            if (t.owner) PL.fire("assigned", t);
            VK.closeDialog($("mailDialog"));
            PL.changed();
            PL.select([t.id]);
            VK.toast(t.key + " made from “" + subj + "”. It's in the backlog" + (t.owner ? " and " + t.owner + " has been told" : "") + ".", "success");
        }).catch(function () { VK.toast("Couldn't open that message.", "error"); });
    });

    // ================= daily stand-up =================
    VK.on("standup", function () {
        if (!needSaved()) return;
        var today = PL.todayN(), y = today - 1; while (!PL.isWork(y) && y > today - 7) y--;
        var people = {};
        leaves().forEach(function (t) { if (t.owner) people[t.owner] = 1; });
        var items = [];
        Object.keys(people).forEach(function (n) {
            var mine = leaves().filter(function (t) { return t.owner === n && !t.milestone; });
            var did = mine.filter(function (t) { return (t.log || []).some(function (l) { var d = Math.floor((Date.parse(l.at) + 330 * 60000) / 864e5); return d >= y && d < today; }) || (t.worklog || []).some(function (w) { return dn(w.d) === y; }); });
            var now = mine.filter(function (t) { return !PL.isDone(t) && t._s <= today; });
            var stuck = mine.filter(function (t) { return !PL.isDone(t) && (PL.isLate(t) || t.deps.some(function (d) { var p = PL.byId(d.id); return p && !PL.isDone(p) && t._s <= today; })); });
            if (!did.length && !now.length) return;
            function li(list) { return list.length ? "<ul>" + list.slice(0, 8).map(function (t) { return "<li><b>" + esc(t.key) + "</b> " + esc(t.title) + " <small>(" + esc(PL.colName(t.status)) + (t.due ? ", finish " + nice(t.due) : "") + ")</small></li>"; }).join("") + "</ul>" : "<p><small>Nothing.</small></p>"; }
            items.push({ to: [n], subject: "Your stand-up for " + nice(ds(today), true) + " · " + title(),
                html: "<p>Good morning " + esc(n.split(" ")[0]) + ", here is your day in <b>" + esc(title()) + "</b>.</p><h3>Yesterday</h3>" + li(did) + "<h3>Today</h3>" + li(now) + "<h3>Blocked or late</h3>" + li(stuck) +
                    "<p><a href='" + location.origin + "/planner/editor?id=" + VK.docId + "'>Open the plan</a></p>" });
        });
        if (!items.length) { VK.toast("Nobody has work today, so there's no stand-up to send."); return; }
        postJson("/planner/suite/notify", { documentId: VK.docId, items: items }).then(function (r) {
            VK.toast(r && r.sent ? "Stand-up sent to " + r.sent + " " + (r.sent === 1 ? "person's" : "people's") + " Inbox." : "Nobody got it: only people with a Vaikunth Desk account get Inbox messages (and not you).", r && r.sent ? "success" : "warning");
        }).catch(function () { VK.toast("The stand-up couldn't be sent.", "error"); });
    });

    // ================= status report → Slides =================
    VK.on("statusReport", function () {
        if (!needSaved()) return;
        PL.schedule();
        var L = leaves().filter(function (t) { return !t.milestone; }), done = L.filter(PL.isDone).length;
        var bEnd = null; plan.tasks.forEach(function (t) { if (t.bDue) bEnd = bEnd === null ? dn(t.bDue) : Math.max(bEnd, dn(t.bDue)); });
        var slip = bEnd !== null && PL.finishN != null ? (PL.finishN > bEnd ? PL.workBetween(bEnd + 1, PL.finishN) : -PL.workBetween(PL.finishN + 1, bEnd)) : null;
        var verdict = slip === null ? "On plan (no baseline set)" : slip > 0 ? slip + " working days behind the baseline" : slip < 0 ? (-slip) + " days ahead of the baseline" : "Exactly on the baseline";
        var odds = ""; try { var o = PL.lastOdds || PL.odds(300); odds = "80% sure by " + nice(ds(o.p80), true); } catch (e) { }
        var sp = PL.activeSprint(), labels = [], ideal = [], actual = [];
        if (sp) {
            var days = [], d = dn(sp.start); while (d <= dn(sp.end)) { if (PL.isWork(d)) days.push(d); d++; }
            var start = sp.plannedPoints || 0, last = start;
            days.forEach(function (x, i) { var k = ds(x); if (sp.burn && sp.burn[k] != null) last = sp.burn[k]; labels.push(nice(k)); ideal.push(Math.round((start - start * i / Math.max(1, days.length - 1)) * 10) / 10); actual.push(x <= PL.todayN() ? last : 0); });
        }
        var per = {}; L.forEach(function (t) { if (!t.owner) return; per[t.owner] = per[t.owner] || { name: t.owner, done: 0, open: 0 }; per[t.owner][PL.isDone(t) ? "done" : "open"] += Math.round(t._w || 0); });
        var risks = [];
        L.forEach(function (t) { if (!PL.isDone(t) && PL.isLate(t)) risks.push(t.key + " " + t.title + " is late (was due " + nice(t.due) + ")"); });
        L.forEach(function (t) { if (!PL.isDone(t) && t._crit && !t.owner) risks.push(t.key + " " + t.title + " is critical but has no owner"); });
        var hi = [];
        leaves().forEach(function (t) { if (PL.isDone(t) && (t.log || []).some(function (l) { return Date.parse(l.at) > Date.now() - 7 * 864e5; })) hi.push(t.key + " " + t.title + " done"); });
        var next = L.filter(function (t) { return !PL.isDone(t) && t._s <= PL.todayN() + 10; }).sort(function (a, b) { return a._s - b._s; }).slice(0, 6).map(function (t) { return t.key + " " + t.title + (t.owner ? " (" + t.owner + ")" : "") + ", finish " + nice(t.due); });
        var body = {
            title: title(), finish: plan.end ? nice(plan.end, true) : "-", verdict: verdict, donePct: L.length ? Math.round(done / L.length * 100) : 0,
            late: L.filter(PL.isLate).length, critical: L.filter(function (t) { return t._crit; }).length, cost: PL.rupees(PL.cost()), odds: odds,
            highlights: hi.slice(0, 6), risks: risks.slice(0, 6),
            milestones: plan.tasks.filter(function (t) { return t.milestone; }).map(function (t) { return [t.title, nice(t.due, true), PL.isDone(t) ? "Done" : PL.isLate(t) ? "Late" : t.signoff && t.signoff.state === "approved" ? "Signed off" : "Planned"]; }),
            burnLabels: labels, burnIdeal: ideal, burnActual: actual,
            people: Object.keys(per).sort().map(function (n) { return per[n]; }), nextUp: next
        };
        VK.toast("Making the status report…");
        var w = newTab();
        postJson("/planner/suite/report", body).then(function (r) {
            if (!r.ok) { fail(w, r.error || "The report couldn't be made."); return; }
            openLink(w, r.url, "The status report (Vishwaroopa Slides; File › Download makes the PDF)");
        }).catch(function () { fail(w, "The report couldn't be made."); });
    });

    // ================= budget sheet → Workbook =================
    VK.on("budgetBook", function () {
        if (!needSaved()) return;
        var rows = [];
        plan.tasks.forEach(function (t) {
            if (t._sum) return;
            var p = PL.person(t.owner), phase = PL.parent(t);
            var actual = (t.worklog || []).reduce(function (s, w) { return s + (+w.hours || 0); }, 0);
            if (!actual && PL.isDone(t)) actual = t._w || 0;
            else if (!actual && t.progress) actual = (t._w || 0) * t.progress / 100;
            rows.push({ key: t.key, title: t.title, owner: t.owner || "", phase: phase ? phase.title : "", plannedHours: Math.round((t._w || 0) * 10) / 10, actualHours: Math.round(actual * 10) / 10, rate: p ? p.rate || 0 : 0, fixed: t.fixedCost || 0 });
        });
        if (!rows.length) { VK.toast("Add some tasks first."); return; }
        VK.toast("Making the budget sheet…");
        var w = newTab();
        postJson("/planner/suite/budget", { title: title(), rows: rows }).then(function (r) {
            if (!r.ok) { fail(w, r.error || "The budget couldn't be made."); return; }
            openLink(w, r.url, "The budget sheet (Hrishikesha Workbook)");
        }).catch(function () { fail(w, "The budget couldn't be made."); });
    });

    // ================= GST invoice → Workbook =================
    var STATES = { "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh", "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur", "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal", "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh", "24": "Gujarat", "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra", "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu", "34": "Puducherry", "35": "Andaman & Nicobar", "36": "Telangana", "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory" };
    PL.STATES = STATES;
    function invoiceLines() {
        var mode = PL.ddv("#biMode") || "both", from = dn(PL.fromDmy(getModernDatePickerWithLabelValue("#biFrom"))), to = dn(PL.fromDmy(getModernDatePickerWithLabelValue("#biTo")));
        var sac = (getModernInputValue("#biSac") || "998314").trim(), lines = [];
        if (mode !== "hours") plan.tasks.forEach(function (t) {
            if (t.milestone && t.billable && t.fee && PL.isDone(t) && !t.billedOn) lines.push({ text: "Milestone: " + t.title, sac: sac, qty: 1, unit: "Nos", rate: t.fee, _t: t });
        });
        if (mode !== "milestones") {
            var per = {};
            leaves().forEach(function (t) {
                if (!t.billable || t.milestone) return;
                (t.worklog || []).forEach(function (w) {
                    var d = dn(w.d); if ((from !== null && d < from) || (to !== null && d > to) || w.billed) return;
                    var p = PL.person(w.by), rate = p ? p.rate || 0 : 0; if (!rate) return;
                    var k = w.by + "|" + rate; per[k] = per[k] || { text: "Professional services: " + w.by, sac: sac, qty: 0, unit: "Hrs", rate: rate, _w: [] };
                    per[k].qty += +w.hours || 0; per[k]._w.push(w);
                });
            });
            Object.keys(per).sort().forEach(function (k) { per[k].qty = Math.round(per[k].qty * 100) / 100; lines.push(per[k]); });
        }
        return lines;
    }
    function invPreview() {
        var lines = invoiceLines(), sub = lines.reduce(function (s, l) { return s + l.qty * l.rate; }, 0), rate = +(PL.ddv("#biRate") || 18);
        var sg = (getModernInputValue("#biSellerGstin") || "").trim().slice(0, 2), pos = (getModernInputValue("#biPos") || (getModernInputValue("#biClientGstin") || "").trim().slice(0, 2)).trim();
        var intra = sg && pos && sg === pos, tax = sub * rate / 100;
        $("biPreview").innerHTML = "<i class='fa fa-" + (lines.length ? "inr" : "info-circle") + "'></i><div>" + (lines.length ? "<b>" + lines.length + " line" + (lines.length === 1 ? "" : "s") + "</b>: " + lines.slice(0, 4).map(function (l) { return esc(l.text) + " (" + l.qty + " " + l.unit + ")"; }).join(", ") + (lines.length > 4 ? "…" : "") +
            "<br>Taxable " + PL.rupees(sub) + " + " + (intra ? "CGST " + rate / 2 + "% + SGST " + rate / 2 + "%" : "IGST " + rate + "%") + " " + PL.rupees(tax) + " = <b>" + PL.rupees(sub + tax) + "</b>" + (pos && STATES[pos] ? " · place of supply " + esc(STATES[pos]) : "")
            : "Nothing to bill yet. Mark a finished milestone Billable with a fee, or mark tasks Billable and log hours (people need a rate in the Resource sheet).") + "</div>";
    }
    VK.on("invoice", function () {
        var b = plan.billing;
        setModernInputValue("#biSeller", b.sellerName || ""); setModernInputValue("#biSellerGstin", b.sellerGstin || ""); setModernInputValue("#biSellerAddr", b.sellerAddress || "");
        setModernInputValue("#biClient", b.clientName || (plan.portal && plan.portal.clientName) || ""); setModernInputValue("#biClientGstin", b.clientGstin || ""); setModernInputValue("#biClientAddr", b.clientAddress || "");
        PL.dd("#biRate", String(b.gstRate == null ? 18 : b.gstRate)); setModernInputValue("#biSac", b.sac || "998314"); setModernInputValue("#biPos", b.placeOfSupply || "");
        PL.dd("#biMode", "both");
        var first = new Date(PL.todayN() * PL.DAY); first = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1) / PL.DAY;
        setModernDatePickerWithLabelValue("#biFrom", PL.dmy(ds(first))); setModernDatePickerWithLabelValue("#biTo", PL.dmy(ds(PL.todayN())));
        invPreview();
        $("invoiceDialog").showModal();
    });
    ["input", "change"].forEach(function (ev) { $("invoiceDialog").addEventListener(ev, function () { clearTimeout(invPreview.t); invPreview.t = setTimeout(invPreview, 150); }); });
    var GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
    VK.on("invoiceGo", function () {
        if (!needSaved()) return;
        var b = plan.billing;
        var sel = { sellerName: (getModernInputValue("#biSeller") || "").trim(), sellerGstin: (getModernInputValue("#biSellerGstin") || "").trim().toUpperCase(), sellerAddress: (getModernInputValue("#biSellerAddr") || "").trim(),
            clientName: (getModernInputValue("#biClient") || "").trim(), clientGstin: (getModernInputValue("#biClientGstin") || "").trim().toUpperCase(), clientAddress: (getModernInputValue("#biClientAddr") || "").trim(),
            gstRate: +(PL.ddv("#biRate") || 18), sac: (getModernInputValue("#biSac") || "998314").trim(), placeOfSupply: (getModernInputValue("#biPos") || "").trim() };
        if (!sel.sellerName || !sel.clientName) { VK.toast("Type your company and the client's name.", "warning"); return; }
        if (sel.sellerGstin && !GSTIN.test(sel.sellerGstin)) { VK.toast("Your GSTIN doesn't look right: 15 characters, like 29ABCDE1234F1Z5.", "warning"); return; }
        if (sel.clientGstin && !GSTIN.test(sel.clientGstin)) { VK.toast("The client's GSTIN doesn't look right: 15 characters, like 27ABCDE1234F1Z5.", "warning"); return; }
        if (!sel.placeOfSupply) sel.placeOfSupply = sel.clientGstin.slice(0, 2);
        if (sel.placeOfSupply && !STATES[sel.placeOfSupply]) { VK.toast("Place of supply is the 2-digit state code, like 27 for Maharashtra.", "warning"); return; }
        var lines = invoiceLines();
        if (!lines.length) { VK.toast("There's nothing to bill yet.", "info"); return; }
        var no = "INV-" + plan.key + "-" + ("000" + (b.nextInvoice || 1)).slice(-4);
        var from = getModernDatePickerWithLabelValue("#biFrom"), to = getModernDatePickerWithLabelValue("#biTo");
        sel.nextInvoice = b.nextInvoice || 1;
        VK.toast("Making invoice " + no + "…");
        var w = newTab(), total = 0;
        lines.forEach(function (l) { total += l.qty * l.rate; });
        total = total * (1 + sel.gstRate / 100);
        postJson("/planner/suite/invoice", { title: title(), billing: sel, invoiceNo: no, period: from && to ? from + " to " + to : "", lines: lines.map(function (l) { return { text: l.text, sac: l.sac, qty: l.qty, unit: l.unit, rate: l.rate }; }) }).then(function (r) {
            if (!r.ok) { fail(w, r.error || "The invoice couldn't be made."); return; }
            PL.remember();
            for (var k in sel) b[k] = sel[k];
            b.nextInvoice = (b.nextInvoice || 1) + 1;
            var today = ds(PL.todayN());
            lines.forEach(function (l) { if (l._t) { var t = PL.byId(l._t.id); if (t) { t.billedOn = today; PL.logOn(t, "billed on " + no); } } if (l._w) l._w.forEach(function (w) { w.billed = no; }); });
            VK.closeDialog($("invoiceDialog"));
            PL.changed();
            openLink(w, r.url, "Invoice " + no + " for " + PL.rupees(total) + " with " + r.gst + " (Hrishikesha Workbook)");
        }).catch(function () { fail(w, "The invoice couldn't be made."); });
    });

    // ================= the client page =================
    function portalUrl() { return plan.portal && plan.portal.on && plan.portal.token ? location.origin + "/planner/portal/" + plan.portal.token : ""; }
    function showLink() {
        var u = portalUrl();
        $("poLink").hidden = !u;
        if (u) $("poLink").innerHTML = "<i class='fa fa-link'></i><input type='text' readonly value='" + esc(u) + "' aria-label='The client page link' /><button type='button' class='vk-btn' data-po-copy>Copy</button><a class='vk-btn' href='" + esc(u) + "' target='_blank' rel='noopener'>Open</a>";
    }
    VK.on("portal", function () {
        if (!needSaved()) return;
        var p = plan.portal;
        setModernCheckboxValue("#poOn", !!p.on); setModernInputValue("#poClient", p.clientName || ""); setModernCheckboxValue("#poTasks", p.showTasks !== false);
        setModernCheckboxValue("#poCost", !!p.showCost); setModernInputValue("#poMessage", p.message || "");
        showLink();
        $("portalDialog").showModal();
    });
    $("poLink").addEventListener("click", function (e) {
        if (!e.target.closest("[data-po-copy]")) return;
        var i = $("poLink").querySelector("input"); i.select();
        (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).then(function () { VK.toast("Link copied. Send it to your client.", "success"); }, function () { document.execCommand("copy"); VK.toast("Link copied."); });
    });
    VK.on("portalSave", function () {
        var p = plan.portal, on = !!getModernCheckboxValue("#poOn");
        var apply = function (token) {
            PL.remember();
            p.on = on; p.token = on ? token : ""; p.clientName = (getModernInputValue("#poClient") || "").trim().slice(0, 80);
            p.showTasks = !!getModernCheckboxValue("#poTasks"); p.showCost = !!getModernCheckboxValue("#poCost"); p.message = (getModernInputValue("#poMessage") || "").trim().slice(0, 300);
            PL.changed();
            // the page reads the saved plan, so save now rather than in a moment
            VK.save(PL.content()).then(function () { showLink(); });
        };
        if (on === !!p.on && (!on || p.token)) { apply(p.token); VK.toast(on ? "Client page updated. Your client sees it on their next visit." : "Saved.", "success"); return; }
        postJson("/planner/suite/portal", { documentId: VK.docId, on: on, token: p.token || null }).then(function (r) {
            if (!r.ok) { VK.toast("The client page couldn't be changed.", "error"); return; }
            apply(r.token || "");
            VK.toast(on ? "The client page is on. Copy the link below and send it to your client." : "The client page is off. The old link no longer works.", "success");
        }).catch(function () { VK.toast("The client page couldn't be changed.", "error"); });
    });
    /** Brings in milestone sign-offs the client gave on their page. */
    function pullSignoffs(loud) {
        if (!plan.portal || (!plan.portal.on && !loud) || !VK.docId || PL.sandbox) return;
        getJson("/planner/suite/signoffs/" + VK.docId).then(function (map) {
            var news = [], changedOnly = false;
            Object.keys(map || {}).forEach(function (id) {
                var t = PL.byId(id), s = map[id]; if (!t || !s) return;
                if (t.signoff && t.signoff.at === s.at) { if (!!t.signoff.changed !== !!s.changed) { t.signoff.changed = !!s.changed; changedOnly = true; } return; }
                news.push({ t: t, s: s });
            });
            if (!news.length) { if (changedOnly) PL.draw(); if (loud) VK.toast("No new sign-offs from the client."); return; }
            PL.remember();
            news.forEach(function (x) {
                x.t.signoff = x.s;
                PL.logOn(x.t, (x.s.state === "changes" ? "client asked for changes: " : "client signed off: ") + x.s.by + (x.s.note ? " (" + x.s.note + ")" : ""));
                if (x.s.state === "approved" && !PL.isDone(x.t)) { var from = x.t.status; x.t.status = PL.doneKey(); PL.syncStatus(x.t, "status"); PL.fire("status", x.t, from); }
            });
            PL.changed();
            VK.toast(news.map(function (x) { return (x.s.state === "changes" ? "Changes asked on " : "Signed off: ") + x.t.title + " by " + x.s.by; }).join(". ") + ".", news.some(function (x) { return x.s.state === "changes"; }) ? "warning" : "success");
        }).catch(function () { if (loud) VK.toast("Couldn't check sign-offs just now.", "error"); });
    }
    VK.on("checkSignoffs", function () { if (!plan.portal.on) { VK.toast("Turn on the client page first (Connect › Client page)."); return; } pullSignoffs(true); });
    setTimeout(function () { pullSignoffs(false); }, 2000);
    setInterval(function () { if (!document.hidden) pullSignoffs(false); }, 60000);

    // ================= portfolio =================
    var pf = null, pfBusy = false;
    function drawPortfolio() {
        if (PL.view !== "portfolio") return;
        var host = $("pfView");
        if (!pf) {
            host.innerHTML = "<p class='vk-muted'><i class='fa fa-refresh fa-spin'></i> Gathering your projects…</p>";
            if (!pfBusy) { pfBusy = true; getJson("/planner/suite/portfolio").then(function (r) { pf = r || []; pfBusy = false; live(); drawPortfolio(); }).catch(function () { pfBusy = false; host.innerHTML = "<p class='vk-empty'>Couldn't load your projects.</p>"; }); }
            return;
        }
        var lo = null, hi = null;
        pf.forEach(function (p) { [p.start, p.end, p.baselineEnd].forEach(function (d) { if (!d) return; var n = dn(d); lo = lo === null ? n : Math.min(lo, n); hi = hi === null ? n : Math.max(hi, n); }); });
        var span = Math.max(1, (hi || 0) - (lo || 0)), today = PL.todayN();
        function pos(d) { return Math.max(0, Math.min(100, (dn(d) - lo) / span * 100)); }
        var people = {}; pf.forEach(function (p) { (p.people || []).forEach(function (n) { (people[n] = people[n] || []).push(p.title); }); });
        var shared = Object.keys(people).filter(function (n) { return people[n].length > 1; });
        host.innerHTML = "<div class='pl-res-top'><div><h2>Portfolio</h2><p class='vk-muted'>Every project you can open. Click one to go to it.</p></div><span class='vk-fill'></span><button type='button' class='vk-btn' data-pf-refresh><i class='fa fa-refresh'></i> Refresh</button></div>" +
            (pf.length ? "<div class='pl-kpis pl-ts-kpis'><div><b>" + pf.length + "</b><span>projects</span></div><div><b>" + pf.filter(function (p) { return p.late > 0 || p.slip > 0; }).length + "</b><span>need attention</span></div><div><b>" + pf.reduce(function (s, p) { return s + p.late; }, 0) + "</b><span>late tasks in all</span></div></div>" +
                "<table class='pl-pf'><tr><th>Project</th><th>Health</th><th>Progress</th><th>Finish</th><th>Next milestone</th><th class='pl-pf-time'>Timeline</th></tr>" +
                pf.map(function (p) {
                    var health = p.late > 0 || p.slip > 5 ? ["bad", "At risk"] : p.slip > 0 ? ["mid", "Slipping"] : ["good", "On track"];
                    return "<tr" + (p.id === VK.docId ? " class='me'" : "") + "><td><a href='" + esc(p.url) + "'><b>" + esc(p.title) + "</b></a><small>" + p.tasks + " tasks" + (p.sprint ? " · " + esc(p.sprint) : "") + "</small></td>" +
                        "<td><span class='pl-health " + health[0] + "'>" + health[1] + "</span>" + (p.late ? "<small>" + p.late + " late</small>" : "") + "</td>" +
                        "<td><i class='pl-bar'><i style='width:" + p.pct + "%'></i></i><small>" + p.pct + "%</small></td>" +
                        "<td>" + (p.end ? nice(p.end, true) : "-") + (p.slip ? "<small class='" + (p.slip > 0 ? "c-crit" : "c-good") + "'>" + (p.slip > 0 ? "+" : "") + p.slip + " days vs baseline</small>" : "") + "</td>" +
                        "<td>" + (p.next ? esc(p.next.title) + "<small>" + nice(p.next.date, true) + "</small>" : "<small class='vk-muted'>none</small>") + "</td>" +
                        "<td class='pl-pf-time'><div class='pl-pf-track'>" + (p.start && p.end ? "<i class='pl-pf-bar " + health[0] + "' style='left:" + pos(p.start) + "%;width:" + Math.max(1, pos(p.end) - pos(p.start)) + "%'></i>" : "") +
                        (p.baselineEnd ? "<i class='pl-pf-base' style='left:" + pos(p.baselineEnd) + "%' title='Baseline finish'></i>" : "") + (today >= lo && today <= hi ? "<i class='pl-pf-today' style='left:" + pos(ds(today)) + "%'></i>" : "") + "</div></td></tr>";
                }).join("") + "</table>" +
                (shared.length ? "<div class='pl-tip'><i class='fa fa-users'></i><div><b>Shared people.</b> " + shared.slice(0, 6).map(function (n) { return esc(n) + " works on " + people[n].length + " projects"; }).join("; ") + ". Check their load before adding more.</div></div>" : "")
                : "<p class='vk-empty'>No projects yet.</p>");
    }
    /** This project's line comes from the open plan, so it is right even before the next save. */
    function live() {
        var me = pf.filter(function (p) { return p.id === VK.docId; })[0]; if (!me) return;
        PL.schedule();
        var L = leaves(), w = 0, wd = 0, bEnd = null, today = PL.todayN();
        L.forEach(function (t) { var x = t.milestone ? 0 : Math.max(1, t.dur); w += x; wd += x * (PL.isDone(t) ? 100 : t.progress || 0) / 100; if (t.bDue) bEnd = bEnd === null ? dn(t.bDue) : Math.max(bEnd, dn(t.bDue)); });
        me.title = title(); me.start = plan.start; me.end = plan.end; me.pct = w ? Math.round(wd / w * 100) : 0; me.tasks = L.length;
        me.late = L.filter(function (t) { return !PL.isDone(t) && PL.isLate(t); }).length;
        me.baselineEnd = bEnd !== null ? ds(bEnd) : null; me.slip = bEnd !== null && plan.end ? dn(plan.end) - bEnd : null;
        var nx = L.filter(function (t) { return t.milestone && !PL.isDone(t); }).sort(function (a, b) { return a._s - b._s; })[0];
        me.next = nx ? { title: nx.title, date: nx.due } : null;
        me.people = L.filter(function (t) { return t.owner && !PL.isDone(t); }).map(function (t) { return t.owner; }).filter(function (n, i, a) { return a.indexOf(n) === i; });
    }
    PL.addView("portfolio", "Portfolio");
    PL.onDraw(drawPortfolio);
    $("pfView").addEventListener("click", function (e) { if (e.target.closest("[data-pf-refresh]")) { pf = null; drawPortfolio(); } });

    PL.draw();
})();

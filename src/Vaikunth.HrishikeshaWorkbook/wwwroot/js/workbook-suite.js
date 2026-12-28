/* Hrishikesha Workbook · phone forms, scheduled reports, the company letterhead in a sheet, and pictures and charts that stay
   under the frozen rows. Server: WorkbookSuiteController. Uses VK.suite, which loads after this file. ES5. */
(function () {
    "use strict";
    var WB = window.WB, E = window.WBE, VK = window.VK; if (!WB || !E) return;
    var on = VK.on, layer = document.getElementById("layer"), scroll = document.getElementById("scroll");
    function $(id) { return document.getElementById(id); }
    function esc(s) { return VK.suite.esc(s); }
    function norm(n) { return WB.norm({ name: n }); }

    // ------------------------------------------------------------ charts and pictures go under the frozen rows and columns
    function pin() {
        var s = WB.sh(), z = VK.zoom / 100 || 1, fr = Math.min(s.freezeRows, s.rows), fc = Math.min(s.freezeCols, s.cols), sx = scroll.scrollLeft / z, sy = scroll.scrollTop / z;
        var headH = WB.rowTop(1), headW = WB.colLeft(0), top = sy + (fr ? WB.rowTop(fr + 1) : headH), left = sx + (fc ? WB.colLeft(fc) : headW);
        [].forEach.call(layer.querySelectorAll("[data-obj]"), function (el) {
            var x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight, inR = fr && y + h <= WB.rowTop(fr + 1) + 1, inC = fc && x + w <= WB.colLeft(fc) + 1;
            // an object that lies fully in the frozen part stays there with it; every other one is cut where the frozen part begins
            var t = inR ? 0 : sy > 0 || !fr ? top - y : 0, l = inC ? 0 : sx > 0 || !fc ? left - x : 0;
            el.style.translate = inR || inC ? (inC ? sx : 0) + "px " + (inR ? sy : 0) + "px" : "";
            el.style.clipPath = t > 0 || l > 0 ? "inset(" + (t > 0 ? t + "px" : "-40px") + " -40px -40px " + (l > 0 ? l + "px" : "-40px") + ")" : "";
            el.style.pointerEvents = t >= h || l >= w ? "none" : "";
        });
    }
    var due = 0; function pinSoon() { if (!due) due = requestAnimationFrame(function () { due = 0; pin(); }); }
    scroll.addEventListener("scroll", pin);
    new MutationObserver(pinSoon).observe(layer, { childList: true, subtree: false });
    new MutationObserver(function (m) { if (m.some(function (x) { return x.attributeName === "style" && x.target.hasAttribute && x.target.hasAttribute("data-obj"); })) { var on2 = document.querySelector(".wb-obj:active"); if (on2) pinSoon(); } }).observe(layer, { attributes: true, subtree: true, attributeFilter: ["style"] });
    setTimeout(pin, 400);

    // ------------------------------------------------------------ phone forms
    var TYPES = [["text", "Short answer"], ["long", "Long answer"], ["number", "Number"], ["date", "Date"], ["time", "Time"], ["phone", "Phone number"], ["email", "Email"], ["choice", "Pick one"], ["many", "Pick several"], ["yesno", "Yes or No"], ["stars", "Rating 1 to 5"]];
    var READY = {
        attendance: { title: "Attendance", intro: "Please fill this in when you reach.", fields: [["Name", "text", 1], ["Employee number", "text"], ["Status", "choice", 1, "Present|Half day|Work from home|On leave"], ["Site or office", "text"], ["Remarks", "long"]] },
        order: { title: "Order form", intro: "Tell us what you need. We will call you to confirm.", fields: [["Your name", "text", 1], ["Phone number", "phone", 1], ["Item", "text", 1], ["Quantity", "number", 1], ["Delivery date", "date"], ["Delivery address", "long", 1]] },
        survey: { title: "Your feedback", intro: "It takes one minute.", fields: [["How happy are you with our service?", "stars", 1], ["What did you like?", "long"], ["What should we improve?", "long"], ["Would you recommend us?", "yesno"], ["Email, if we may write to you", "email"]] },
        visit: { title: "Visitor entry", intro: "", fields: [["Name", "text", 1], ["Phone number", "phone", 1], ["Coming from", "text"], ["Person to meet", "text", 1], ["Reason", "text"]] },
        blank: { title: "", intro: "", fields: [["", "text"]] }
    };
    var forms = [], cur = null;
    function big() { if (WB.big) { VK.toast("This works with normal workbooks, not in the large-file mode.", "info"); return true; } return false; }
    function loadForms() { return VK.docId ? VK.suite.get("/workbook/suite/forms/" + VK.docId).then(function (l) { forms = l; return l; }) : Promise.resolve([]); }
    on("phoneForms", function () { if (big()) return; VK.suite.saveFirst().then(loadForms).then(function () { if (forms.length) listForms(); else pickForm(); }).catch(VK.suite.fail); });
    function win(o) { o.cls = "vks-win " + (o.cls || ""); return VK.splitWindow(o); }
    function shut(id) { var d = $(id); if (d && d.open) d.close(); }
    function listForms() {
        shut("wbFormWin");
        win({ id: "wbFormWin", icon: "mobile", width: 640, title: "Phone forms", sub: "People fill in the form on their phone. Every answer becomes a row in your sheet.", tip: "Print the QR code and put it at the gate, the shop or the notice board.",
            body: "<div class='vks-list'>" + forms.map(function (f, i) { return "<button type='button' class='vks-row' data-cmd='formShow' data-arg='" + i + "'><i class='fa fa-list-alt'></i><span><b>" + esc(f.form.title) + "</b><small>" + f.form.count + (f.form.count === 1 ? " answer" : " answers") + " · sheet " + esc(f.form.sheet) + "</small></span><span class='vks-stat " + (f.live ? "ok'>Open" : "bad'>Closed") + "</span></button>"; }).join("") + "</div>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='formNew'><i class='fa fa-plus'></i> New form</button>" });
    }
    function pickForm() {
        shut("wbFormWin");
        var g = WB.selOrRegion ? WB.selOrRegion() : WB.range(), heads = [], c; for (c = g.c1; c <= Math.min(g.c2, g.c1 + 30); c++) { var h = String(WB.show(WB.val(E.addr(c, g.r1)), WB.cell(E.addr(c, g.r1)))).trim(); if (h) heads.push(h); }
        READY.sheet = heads.length > 1 ? { title: WB.sh().name, intro: "", fields: heads.map(function (h) { return [h, /date/i.test(h) ? "date" : /phone|mobile/i.test(h) ? "phone" : /e-?mail/i.test(h) ? "email" : /amount|qty|quantity|price|rate|total|number of|₹/i.test(h) ? "number" : "text"]; }) } : null;
        var rows = [["attendance", "check-square-o", "Attendance", "Name, status and site"], ["order", "shopping-basket", "Orders", "What a customer needs, and where to send it"], ["survey", "star-o", "Survey", "Ratings and comments"], ["visit", "id-badge", "Visitor entry", "Who came, and to meet whom"]];
        if (READY.sheet) rows.unshift(["sheet", "table", "From my headings", "Uses the headings of the list where you are: " + heads.slice(0, 4).join(", ")]);
        rows.push(["blank", "file-o", "Start empty", "Write your own questions"]);
        win({ id: "wbFormWin", icon: "mobile", width: 640, title: "New phone form", sub: "Pick a start. You can change every question.", tip: "Nobody needs to sign in to answer. They only see the form, never your workbook.",
            body: "<div class='vks-cols'>" + rows.map(function (r) { return "<button type='button' class='vks-row' data-cmd='formStart' data-arg='" + r[0] + "'><i class='fa fa-" + r[1] + "'></i><span><b>" + r[2] + "</b><small>" + esc(r[3]) + "</small></span></button>"; }).join("") + "</div>" });
    }
    on("formNew", pickForm);
    on("formStart", function (k) {
        var r = READY[k]; cur = { id: "", title: r.title, intro: r.intro, thanks: "", sheet: "", closes: null, open: true, fields: r.fields.map(function (f, i) { return { id: "q" + (i + 1), label: f[0], type: f[1], required: !!f[2], options: f[3] ? f[3].split("|") : [] }; }) }; editForm();
    });
    on("formEdit", function () { cur = JSON.parse(JSON.stringify(cur)); editForm(); });
    function fieldRow(f, i) {
        return "<div class='wbf-q' data-i='" + i + "'><span class='wbf-n'>" + (i + 1) + "</span><label class='vk-field'>Question<input type='text' data-k='label' maxlength='200' value='" + esc(f.label) + "'></label><label class='vk-field wbf-type'>Kind of answer<select data-k='type'>" + TYPES.map(function (t) { return "<option value='" + t[0] + "'" + (t[0] === f.type ? " selected" : "") + ">" + t[1] + "</option>"; }).join("") + "</select></label>" +
            "<div class='wbf-tools'><button type='button' class='vk-rb vk-rb-icon' data-up title='Move up' aria-label='Move up'><i class='fa fa-arrow-up'></i></button><button type='button' class='vk-rb vk-rb-icon' data-del title='Delete the question' aria-label='Delete the question'><i class='fa fa-trash-o'></i></button></div>" +
            (f.type === "choice" || f.type === "many" ? "<label class='vk-field wbf-opts'>Choices, one on each line<textarea data-k='options' rows='3'>" + esc(f.options.join("\n")) + "</textarea></label>" : "") +
            "<label class='vk-check wbf-req'><input type='checkbox' data-k='required'" + (f.required ? " checked" : "") + "><span class='vk-check-box'></span><span class='vk-check-text'>Must be answered</span></label></div>";
    }
    function drawFields() { $("wbfList").innerHTML = cur.fields.map(fieldRow).join(""); }
    function editForm() {
        shut("wbFormWin");
        win({ id: "wbFormWin", cls: "wbf-win", icon: "mobile", width: 780, title: cur.id ? "Change the form" : "New phone form", sub: "Each question becomes a column. The date and time are written by themselves.", tip: "Short forms get more answers. Ask only what you need.",
            body: "<div class='vks-cols'><label class='vk-field'>Name of the form<input type='text' id='wbfTitle' maxlength='120' value='" + esc(cur.title) + "'></label><label class='vk-field'>Stop taking answers after (optional)<input type='date' id='wbfCloses' value='" + esc(cur.closes || "") + "'></label></div><label class='vk-field'>A line at the top (optional)<textarea id='wbfIntro' rows='2' maxlength='1000'>" + esc(cur.intro) + "</textarea></label><div id='wbfList' class='wbf-list'></div><button type='button' class='vk-btn vk-btn-light' data-cmd='formAdd'><i class='fa fa-plus'></i> Add a question</button><label class='vk-field'>Shown after sending (optional)<input type='text' id='wbfThanks' maxlength='500' placeholder='Thank you. Your answer has been saved.' value='" + esc(cur.thanks || "") + "'></label>",
            foot: "<button type='button' class='vk-btn vk-btn-light' data-x>Cancel</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='formSave'><i class='fa fa-check'></i> " + (cur.id ? "Save" : "Make the form") + "</button>" });
        drawFields(); var L = $("wbfList");
        function put(e) { var q = e.target.closest("[data-i]"), k = e.target.getAttribute("data-k"); if (!q || !k) return; var f = cur.fields[+q.getAttribute("data-i")]; f[k] = k === "required" ? e.target.checked : k === "options" ? e.target.value.split("\n") : e.target.value; if (k === "type" && e.type === "change") { if (/choice|many/.test(f.type) && !f.options.length) f.options = ["Choice 1", "Choice 2"]; drawFields(); } }
        L.addEventListener("input", put); L.addEventListener("change", put);
        L.addEventListener("click", function (e) { var b = e.target.closest("[data-up],[data-del]"); if (!b) return; var i = +b.closest("[data-i]").getAttribute("data-i"); if (b.hasAttribute("data-del")) cur.fields.splice(i, 1); else if (i) cur.fields.splice(i - 1, 0, cur.fields.splice(i, 1)[0]); drawFields(); });
    }
    on("formAdd", function () { var n = cur.fields.reduce(function (m, f) { return Math.max(m, +f.id.slice(1) || 0); }, 0) + 1; cur.fields.push({ id: "q" + n, label: "", type: "text", required: false, options: [] }); drawFields(); var a = document.querySelectorAll("#wbfList input[data-k=label]"); a[a.length - 1].focus(); });
    on("formSave", function () {
        cur.title = $("wbfTitle").value.trim(); cur.intro = $("wbfIntro").value; cur.thanks = $("wbfThanks").value; cur.closes = $("wbfCloses").value || null; cur.offset = -new Date().getTimezoneOffset();
        if (!cur.id) cur.sheet = WB.uniqueName((cur.title || "Answers").replace(/[\\\/?*\[\]:']/g, " ").trim().slice(0, 26) || "Answers");
        VK.suite.post("/workbook/suite/forms/save", { documentId: VK.docId, form: cur }).then(function (r) {
            if (!r.ok) { VK.toast(r.error, "warning"); return; }
            var fresh = !cur.id; cur = r.form;
            return loadForms().then(function () { return pull(true); }).then(function () { showForm(r.form.id); if (fresh) VK.toast("The form is ready. Answers come into the sheet " + r.form.sheet + ".", "success"); });
        }).catch(VK.suite.fail);
    });
    function qrSvg(url) { var q = window.qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 12, scalable: true }); }
    VK.qrSvg = VK.qrSvg || function (url) { return VK.loadQr().then(function () { return qrSvg(url); }); };
    VK.loadQr = VK.loadQr || function () { return window.qrcode ? Promise.resolve() : new Promise(function (ok, no) { var s = document.createElement("script"); s.src = "/_content/Vaikunth.UI/addins/lib/qrcode.js"; s.onload = ok; s.onerror = function () { no(new Error("The QR code couldn't be drawn.")); }; document.head.appendChild(s); }); };
    on("formShow", function (i) { showForm(forms[+i].form.id); });
    function showForm(id) {
        var f = forms.filter(function (x) { return x.form.id === id; })[0]; if (!f) return; cur = f.form; shut("wbFormWin");
        VK.loadQr().then(function () {
            win({ id: "wbFormWin", icon: "qrcode", width: 640, title: f.form.title, sub: f.form.count + (f.form.count === 1 ? " answer" : " answers") + " so far, in the sheet " + f.form.sheet + ".", tip: "New answers come into this workbook within half a minute while it is open, and as soon as you open it later.",
                body: "<div class='vks-qr'>" + qrSvg(f.url) + "<div style='flex:1;min-width:0'><p class='vks-muted'>Scan it with a phone, or send the link. Anyone with it can answer" + (f.form.closes ? " until " + VK.suite.day(f.form.closes) : "") + ".</p><div class='vks-link' style='margin:12px 0'><input type='text' id='wbfUrl' readonly value='" + esc(f.url) + "'><button type='button' class='vk-btn vk-btn-light' data-cmd='formCopy'><i class='fa fa-copy'></i> Copy</button></div><span class='vks-stat " + (f.live ? "ok'>Taking answers" : "bad'>Closed") + "</span></div></div>" +
                    "<div class='vks-cols'><button type='button' class='vks-row' data-cmd='formOpenIt'><i class='fa fa-external-link'></i><span><b>Try it</b><small>Open the form in a new tab</small></span></button><button type='button' class='vks-row' data-cmd='formPrint'><i class='fa fa-print'></i><span><b>Print the QR code</b><small>One page to put on the wall</small></span></button><button type='button' class='vks-row' data-cmd='formEdit'><i class='fa fa-pencil'></i><span><b>Change the questions</b><small>The link stays the same</small></span></button><button type='button' class='vks-row' data-cmd='formToggle'><i class='fa fa-" + (f.form.open ? "pause" : "play") + "'></i><span><b>" + (f.form.open ? "Stop taking answers" : "Take answers again") + "</b><small>The rows in the sheet stay</small></span></button></div>",
                foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='formDelete'><i class='fa fa-trash-o'></i> Delete form</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-cmd='formList'>All forms</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='formGoSheet'><i class='fa fa-table'></i> See the answers</button>" });
        }).catch(VK.suite.fail);
    }
    on("formList", listForms);
    on("formCopy", function () { var i = $("wbfUrl"); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(i.value) : Promise.reject()).catch(function () { document.execCommand("copy"); }).then(function () { VK.toast("Link copied.", "success"); }); });
    on("formOpenIt", function () { window.open($("wbfUrl").value, "_blank"); });
    on("formPrint", function () { var w = window.open("", "_blank"); if (!w) { VK.toast("Allow pop-ups for this page to print.", "warning"); return; } w.document.write("<!DOCTYPE html><title>" + esc(cur.title) + "</title><style>body{font:22px Arial,sans-serif;text-align:center;padding:40px}svg{width:380px;height:380px}h1{font-size:44px;margin:0 0 10px}</style><h1>" + esc(cur.title) + "</h1><p>Scan with your phone camera to fill in the form</p>" + qrSvg($("wbfUrl").value) + "<p style='font-size:15px'>" + esc($("wbfUrl").value) + "</p>"); w.document.close(); setTimeout(function () { w.print(); }, 300); });
    on("formToggle", function () { VK.suite.post("/workbook/suite/forms/open", { documentId: VK.docId, id: cur.id, open: !cur.open }).then(loadForms).then(function () { showForm(cur.id); }).catch(VK.suite.fail); });
    on("formDelete", function () {
        WB.confirm ? WB.confirm("Delete this form?", "The link stops working. The rows already in your sheet stay.", "Delete", go) : go();
        function go() { loadForms().then(function () { return pull(true); }).then(function () { return VK.suite.post("/workbook/suite/forms/delete", { documentId: VK.docId, id: cur.id }); }).then(loadForms).then(function () { shut("wbFormWin"); VK.toast("The form is gone. Its rows are still in the sheet.", "success"); }).catch(VK.suite.fail); }
    });
    on("formGoSheet", function () { loadForms().then(function () { return pull(true); }).then(function () { shut("wbFormWin"); var i = E.host.sheetIndex(cur.sheet); if (i >= 0) WB.goSheet(i); }).catch(VK.suite.fail); });
    /** Brings new answers into the sheet. Runs when the workbook opens, every half minute while it is in view, and on request. */
    function pull(all) {
        if (!forms.length || WB.big || (WB.editing() && !all)) return Promise.resolve(0);
        if (window.VK_READONLY || document.body.classList.contains("vk-readonly")) return Promise.resolve(0);
        var state = (WB.book.meta && WB.book.meta.forms) || {}, added = 0;
        return forms.reduce(function (p, f) {
            return p.then(function () {
                var n = state[f.form.id] ? state[f.form.id].n : 0; if (state[f.form.id] && f.form.count <= n) return;
                return VK.suite.get("/workbook/suite/answers/" + VK.docId + "?id=" + encodeURIComponent(f.form.id) + "&after=" + n).then(function (list) {
                    var had = WB.book.sheets.length, k = window.WBForms.merge(WB.book, f.form, list, norm); added += k;
                    if (k || had !== WB.book.sheets.length) { E.clear(); WB.build(); if (WB.drawTabs) WB.drawTabs(); WB.changed(); }
                });
            });
        }, Promise.resolve()).then(function () { if (added) VK.toast(added + (added === 1 ? " new form answer is" : " new form answers are") + " in the sheet.", "success"); return added; });
    }
    WB.pullForms = function () { return loadForms().then(function () { return pull(false); }); };
    setTimeout(function () { if (!WB.big && VK.docId) WB.pullForms().catch(function () { }); }, 1500);
    setInterval(function () { if (forms.length && !document.hidden && !WB.big) WB.pullForms().catch(function () { }); }, 30000);

    // ------------------------------------------------------------ scheduled reports
    var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], reps = { items: [] };
    function every(r) { var t = r.time.split(":"), h = +t[0], when = (h % 12 || 12) + ":" + t[1] + (h < 12 ? " AM" : " PM"); return (r.every === "day" ? "Every day" : r.every === "workday" ? "Monday to Friday" : r.every === "week" ? "Every " + DAYS[r.day] : "On day " + r.day + " of every month") + " at " + when; }
    on("scheduleReport", function () { if (big()) return; VK.suite.saveFirst().then(loadReps).then(reportWin).catch(VK.suite.fail); });
    function loadReps() { return VK.suite.get("/workbook/suite/reports/" + VK.docId).then(function (r) { reps = r; }); }
    function reportWin() {
        shut("wbRepWin"); var g = WB.range(), many = g.c1 !== g.c2 || g.r1 !== g.r2;
        win({ id: "wbRepWin", icon: "calendar-check-o", width: 760, title: "Email this sheet on a schedule", sub: "The server works the sheet out and sends it, even when your computer is off.", tip: "The email always has the newest numbers, form answers included.",
            body: (reps.items.length ? "<div class='vks-list'>" + reps.items.map(function (r) { return "<div class='vks-row'><i class='fa fa-envelope-o'></i><span><b>" + esc(r.sheet + (r.range ? " " + r.range : "")) + " to " + esc(r.to.length > 2 ? r.to.length + " people" : r.to.join(", ")) + "</b><small>" + every(r) + " · next " + VK.suite.when(r.nextUtc) + (r.last ? " · last time: " + esc(r.last) : "") + "</small></span><button type='button' class='vk-btn vk-btn-light' data-cmd='reportStop' data-arg='" + esc(r.id) + "'>Stop</button></div>"; }).join("") + "</div>" : "") +
                "<div class='vks-cols'><label class='vk-field'>Sheet<select id='wrSheet'>" + WB.book.sheets.map(function (s, i) { return s.hiddenSheet ? "" : "<option" + (i === WB.si ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("") + "</select></label><label class='vk-field'>Cells (empty = the whole sheet)<input type='text' id='wrRange' placeholder='A1:F20' value='" + (many ? E.rangeStr(g) : "") + "'></label>" +
                "<label class='vk-field'>How often<select id='wrEvery'><option value='week'>Every week</option><option value='day'>Every day</option><option value='workday'>Monday to Friday</option><option value='month'>Every month</option></select></label><div id='wrDayBox'></div><label class='vk-field'>Time<input type='time' id='wrTime' value='09:00'></label><label class='vk-field'>Subject (optional)<input type='text' id='wrSubject' maxlength='150' placeholder='" + esc(WB.sh().name) + "'></label></div>" +
                "<label class='vk-field'>Send to (email addresses, with commas between)<input type='text' id='wrTo' list='wrPeople' placeholder='name@company.com'></label><datalist id='wrPeople'></datalist><label class='vk-field'>A line above the table (optional)<textarea id='wrNote' rows='2' maxlength='1000'></textarea></label>" +
                (reps.mail ? "" : "<p class='vks-muted'><i class='fa fa-info-circle'></i> No mail server is set up on this Vaikunth Desk yet, so reports reach only people of your company, in their Inbox.</p>"),
            foot: "<button type='button' class='vk-btn vk-btn-light' data-cmd='reportTest'><i class='fa fa-paper-plane-o'></i> Send me one now</button><span style='flex:1'></span><button type='button' class='vk-btn vk-btn-light' data-x>Close</button><button type='button' class='vk-btn vk-btn-primary' data-cmd='reportSave'><i class='fa fa-check'></i> Schedule it</button>" });
        function days() { var v = $("wrEvery").value; $("wrDayBox").innerHTML = v === "week" ? "<label class='vk-field'>Day<select id='wrDay'>" + [1, 2, 3, 4, 5, 6, 0].map(function (d) { return "<option value='" + d + "'>" + DAYS[d] + "</option>"; }).join("") + "</select></label>" : v === "month" ? "<label class='vk-field'>Day of the month<input type='number' id='wrDay' min='1' max='31' value='1'></label>" : ""; }
        days(); $("wrEvery").addEventListener("change", days); $("wrSheet").addEventListener("change", function () { $("wrRange").value = ""; });
        VK.suite.people().then(function (l) { if ($("wrPeople")) $("wrPeople").innerHTML = l.map(function (p) { return "<option value='" + esc(p.email) + "'>" + esc(p.name) + "</option>"; }).join(""); }).catch(function () { });
    }
    function report(test) {
        var zone = "Asia/Kolkata"; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || zone; } catch (e) { }
        return VK.suite.post("/workbook/suite/reports/save", { documentId: VK.docId, test: test, report: { sheet: $("wrSheet").value, range: $("wrRange").value.trim(), to: [$("wrTo").value], subject: $("wrSubject").value.trim(), note: $("wrNote").value, every: $("wrEvery").value, day: $("wrDay") ? +$("wrDay").value || 1 : 1, time: $("wrTime").value || "09:00", zone: zone } });
    }
    on("reportTest", function () { report(true).then(function (r) { VK.toast(r.ok ? "Sent to you. Look in your Inbox." : r.error, r.ok ? "success" : "warning"); }).catch(VK.suite.fail); });
    on("reportSave", function () { report(false).then(function (r) { if (!r.ok) { VK.toast(r.error, "warning"); return; } VK.toast("Scheduled. The first one goes out on " + VK.suite.when(r.next) + ".", "success"); return loadReps().then(reportWin); }).catch(VK.suite.fail); });
    on("reportStop", function (id) { VK.suite.post("/workbook/suite/reports/stop", { documentId: VK.docId, id: id }).then(function () { return loadReps(); }).then(reportWin).catch(VK.suite.fail); });

    // ------------------------------------------------------------ company letterhead: new rows at the top
    VK.brandInsert = function (k) {
        var s = WB.sh(), b = k.kit; if (WB.big || s.protected) { VK.toast("This sheet can't take new rows.", "info"); return; }
        if (s.images.some(function (i) { return i.id === "brandLogo"; }) || (s.cells.A1 && s.cells.A1.brand)) { VK.toast("The letterhead is already on this sheet.", "info"); return; }
        WB.select(0, 1); var g = { c1: 0, c2: 0, r1: 1, r2: 5 }; WB.setRange(g); VK.handlers.insertRows ? VK.handlers.insertRows() : VK.handlers.insertRow && VK.handlers.insertRow();
        s = WB.sh(); var down = WB.rowTop(6) - WB.rowTop(1); s.charts.concat(s.images, s.shapes || []).forEach(function (o) { if (typeof o.y === "number") o.y += down; }); var c = b.logo ? 2 : 0;
        s.cells[E.addr(c, 1)] = { input: b.company, bold: true, size: 16, color: b.primary, format: "text", brand: 1 }; s.cells[E.addr(c, 2)] = { input: b.address.replace(/\n/g, ", "), color: "#555B70", format: "text" };
        s.cells[E.addr(c, 3)] = { input: [b.phone, b.email, b.gstin ? "GSTIN " + b.gstin : ""].filter(Boolean).join(" · "), color: "#555B70", format: "text" };
        if (b.logo) { var w = Math.min(150, 62 * b.logoRatio); s.images.push({ id: "brandLogo", src: b.logo, x: WB.colLeft(0) + 6, y: WB.rowTop(1) + 4, w: Math.round(w), h: Math.round(w / Math.max(.1, b.logoRatio)) }); }
        WB.commit(true); WB.select(0, 1); VK.toast("The letterhead is in the first rows.", "success");
    };
})();

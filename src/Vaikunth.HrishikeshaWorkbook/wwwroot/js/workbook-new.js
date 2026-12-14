/* Hrishikesha Workbook · File › New: 216 ready-made workbooks (36 kinds × 6 picture looks) with a painted banner
   from our own VKArt scenes, working formulas, tables and charts. Create opens it in a new tab; Use here adds its
   sheets to this workbook. Every layout, name, sample row and picture is our own. ES5 only. */
(function () {
    "use strict";
    if (!window.WB || !window.VK) return;
    var E = window.WBE, on = VK.on;
    function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
    function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    var A = function () { return window.VKArt; };
    function mix(a, b, t) { return A() && A().mix ? A().mix(a, b, t) : a; }

    // ------------------------------------------------------------ a small sheet builder
    function Sheet(name, L, title, sub, widths) {
        var s = { name: name, cells: {}, colW: {}, rowH: { 1: 92, 2: 34, 3: 20, 4: 8 }, merges: [], tables: [], charts: [], images: [], freezeRows: 0, gridlines: false, tabColor: L.main };
        widths.forEach(function (w, i) { s.colW[i] = w; });
        var last = E.colName(widths.length - 1);
        s.images.push({ id: uid("i"), anchor: "A1:" + last + "1", art: L.scene + "|" + L.pal, src: "", banner: true });
        put(s, "A2", title, { size: 20, bold: true, color: L.dark });
        put(s, "A3", sub, { size: 10, color: mix(L.dark, "#ffffff", .35) });
        s.merges.push("A2:" + last + "2", "A3:" + last + "3");
        s.W = widths.length; return s;
    }
    function put(s, a, v, st) { var c = s.cells[a] || (s.cells[a] = { input: "" }); if (v != null) c.input = String(v); if (st) for (var k in st) c[k] = st[k]; return c; }
    function R(t, r) { return String(t).replace(/\{r\}/g, r).replace(/\{p\}/g, r - 1); }
    /** A table: head at row r0, rows below, formats per column, optional total row. */
    function table(s, L, r0, c0, head, rows, o) {
        o = o || {}; var fmt = o.fmt || [], n = rows.length;
        head.forEach(function (h, j) { put(s, E.addr(c0 + j, r0), h, { bold: true }); });
        rows.forEach(function (row, i) {
            var r = r0 + 1 + i;
            row.forEach(function (v, j) { var c = put(s, E.addr(c0 + j, r), v == null ? "" : R(v, r)); if (fmt[j]) c.format = fmt[j]; if (fmt[j] === "date" && /^\d{4}-\d\d-\d\d$/.test(v)) { var p = v.split("-"); c.input = "=DATE(" + (+p[0]) + "," + (+p[1]) + "," + (+p[2]) + ")"; } });
        });
        var end = r0 + n;
        if (o.total) {
            var tr = end + 1;
            o.total.forEach(function (t, j) {
                if (!t) return; var col = E.colName(c0 + j), c;
                if (t === "sum") c = put(s, col + tr, "=SUM(" + col + (r0 + 1) + ":" + col + end + ")", { bold: true });
                else if (t === "avg") c = put(s, col + tr, "=AVERAGE(" + col + (r0 + 1) + ":" + col + end + ")", { bold: true });
                else if (t.charAt(0) === "=") c = put(s, col + tr, t.replace(/\{a\}/g, r0 + 1).replace(/\{b\}/g, end).replace(/\{r\}/g, tr), { bold: true });
                else c = put(s, col + tr, t, { bold: true });
                if (fmt[j] && fmt[j] !== "date" && t !== "Total" && t.charAt(0) !== "T") c.format = fmt[j];
                c.border = "T"; c.fill = L.light;
            });
        }
        s.tables.push({ name: (o.name || "Table") + (s.tables.length + 1), range: E.addr(c0, r0) + ":" + E.addr(c0 + head.length - 1, end), style: L.main, banded: true, totalRow: false });
        if (!s.freezeRows && o.freeze !== false) s.freezeRows = r0;
        return { r1: r0 + 1, r2: end, tr: o.total ? end + 1 : end };
    }
    function chart(s, type, range, title, x, y, w, h, extra) { var c = { id: uid("c"), type: type, range: range, title: title, x: x, y: y, w: w || 420, h: h || 260, legend: true, anchorAt: null }; if (extra) for (var k in extra) c[k] = extra[k]; s.charts.push(c); return c; }
    function chartAt(s, type, range, title, cell, w, h, extra) { var c = chart(s, type, range, title, 0, 0, Math.max(440, w || 0), Math.max(280, h || 0), extra); c.anchorAt = cell; return c; }
    function label(s, L, a, v) { return put(s, a, v, { bold: true, color: L.dark }); }
    function input(s, L, a, v, fmt) { var c = put(s, a, v, { fill: mix(L.main, "#ffffff", .86), border: "tblr" }); if (fmt) c.format = fmt; return c; }
    function months(n, y) { var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]; return M.slice(0, n || 12); }
    var D = function (m, d) { return "2026-" + (m < 10 ? "0" : "") + m + "-" + (d < 10 ? "0" : "") + d; };

    // ------------------------------------------------------------ the 36 kinds
    var KINDS = [
        { id: "budget", name: "Monthly budget", cat: "Money", tags: "home family spend plan expenses salary", make: function (L) {
            var s = Sheet("Budget", L, "Monthly budget", "Plan what you'll spend, then fill in what you did. The difference works itself out.", [190, 110, 110, 110, 30, 150, 120]);
            label(s, L, "F5", "Income this month"); input(s, L, "G5", 85000, "currency");
            label(s, L, "F6", "Spent"); put(s, "G6", "=SUM(C6:C17)", { format: "currency" });
            label(s, L, "F7", "Left over"); put(s, "G7", "=G5-G6", { format: "currency", bold: true, color: L.main });
            var t = table(s, L, 5, 0, ["Category", "Planned", "Actual", "Difference"], [["Rent", 22000, 22000, "=B{r}-C{r}"], ["Groceries", 9000, 9650, "=B{r}-C{r}"], ["Electricity and water", 3200, 2980, "=B{r}-C{r}"], ["Phone and internet", 1500, 1499, "=B{r}-C{r}"], ["Travel", 4000, 3550, "=B{r}-C{r}"], ["School fees", 7500, 7500, "=B{r}-C{r}"], ["Eating out", 3000, 4200, "=B{r}-C{r}"], ["Health", 2000, 800, "=B{r}-C{r}"], ["Clothes", 2500, 1900, "=B{r}-C{r}"], ["Savings and SIP", 15000, 15000, "=B{r}-C{r}"], ["Gifts and festivals", 2000, 2600, "=B{r}-C{r}"], ["Other", 1500, 1200, "=B{r}-C{r}"]], { fmt: [null, "currency", "currency", "currency"], total: ["Total", "sum", "sum", "sum"] });
            chartAt(s, "doughnut", "A5:A17,C5:C17", "Where the money went", "F9", 360, 280, { srcRange: "A5:C17" });
            s.rules = [{ range: "D6:D17", type: "lt", value: 0, fill: "#FDE2E2", color: "#B42318" }];
            return [s];
        } },
        { id: "expenses", name: "Expense report", cat: "Business", tags: "claim reimbursement travel office", make: function (L) {
            var s = Sheet("Expenses", L, "Expense report", "Name: ____________   Department: ____________   Period: ____________", [110, 240, 140, 120, 130]);
            table(s, L, 5, 0, ["Date", "Description", "Category", "Amount", "Receipt"], [[D(11, 3), "Cab to client office", "Travel", 640, "Yes"], [D(11, 3), "Lunch with client", "Meals", 1850, "Yes"], [D(11, 7), "Printer cartridges", "Office", 2300, "Yes"], [D(11, 12), "Train to Pune", "Travel", 1240, "Yes"], [D(11, 12), "Hotel, one night", "Stay", 3800, "Yes"], [D(11, 13), "Dinner", "Meals", 720, "No"], [D(11, 20), "Courier", "Office", 260, "Yes"], [D(11, 26), "Mobile data top-up", "Phone", 399, "Yes"]], { fmt: ["date", null, null, "currency"], total: ["Total", "", "", "sum", ""] });
            label(s, L, "G5", "By category"); ["Travel", "Meals", "Office", "Stay", "Phone"].forEach(function (k, i) { put(s, "G" + (6 + i), k); put(s, "H" + (6 + i), "=SUMIF($C$6:$C$13,G" + (6 + i) + ",$D$6:$D$13)", { format: "currency" }); });
            s.colW[6] = 110; s.colW[7] = 110;
            chartAt(s, "pie", "G6:H10", "By category", "G12", 320, 240);
            return [s];
        } },
        { id: "invoice", name: "Invoice", cat: "Business", tags: "bill client sale gst payment", make: function (L) {
            var s = Sheet("Invoice", L, "Invoice", "Your company · Address line · City · Phone · Email", [260, 80, 110, 130]);
            label(s, L, "A5", "Bill to"); put(s, "A6", "Client name"); put(s, "A7", "Client address");
            label(s, L, "C5", "Invoice no."); put(s, "D5", "INV-0001"); label(s, L, "C6", "Date"); put(s, "D6", "=TODAY()", { format: "date" }); label(s, L, "C7", "Due"); put(s, "D7", "=D6+15", { format: "date" });
            var t = table(s, L, 9, 0, ["Item", "Qty", "Rate", "Amount"], [["Design work", 12, 1500, "=B{r}*C{r}"], ["Printing, A4 colour", 400, 6, "=B{r}*C{r}"], ["Delivery", 1, 350, "=B{r}*C{r}"], ["", "", "", "=B{r}*C{r}"], ["", "", "", "=B{r}*C{r}"]], { fmt: [null, null, "currency", "currency"], freeze: false });
            label(s, L, "C16", "Subtotal"); put(s, "D16", "=SUM(D10:D14)", { format: "currency" });
            label(s, L, "C17", "GST 18%"); put(s, "D17", "=ROUND(D16*18%,2)", { format: "currency" });
            label(s, L, "C18", "Total"); put(s, "D18", "=D16+D17", { format: "currency", bold: true, size: 13, fill: L.light, border: "T" });
            put(s, "A20", "Thank you for your business. Please pay by bank transfer to the account below.", { color: "#5b5f78" });
            return [s];
        } },
        { id: "gstinvoice", name: "Tax invoice (CGST + SGST)", cat: "Business", tags: "gst tax invoice hsn bill", make: function (L) {
            var s = Sheet("Tax invoice", L, "Tax invoice", "Seller GSTIN: ______________   Place of supply: ______________", [220, 90, 60, 100, 120, 110, 110, 130]);
            table(s, L, 5, 0, ["Item", "HSN", "Qty", "Rate", "Taxable value", "CGST 9%", "SGST 9%", "Line total"], [["Steel almirah", "9403", 2, 12500, "=C{r}*D{r}", "=E{r}*9%", "=E{r}*9%", "=E{r}+F{r}+G{r}"], ["Office chair", "9401", 6, 4200, "=C{r}*D{r}", "=E{r}*9%", "=E{r}*9%", "=E{r}+F{r}+G{r}"], ["Desk lamp", "9405", 6, 900, "=C{r}*D{r}", "=E{r}*9%", "=E{r}*9%", "=E{r}+F{r}+G{r}"]], { fmt: [null, null, null, "currency", "currency", "currency", "currency", "currency"], total: ["Total", "", "sum", "", "sum", "sum", "sum", "sum"] });
            put(s, "A11", "Amount in words:", { bold: true }); put(s, "B11", "=PROPER(TEXT(H9,\"0\"))&\" rupees only\"", { color: "#5b5f78" });
            return [s];
        } },
        { id: "po", name: "Purchase order", cat: "Business", tags: "order supplier vendor buy", make: function (L) {
            var s = Sheet("Purchase order", L, "Purchase order", "PO no. PO-2026-014 · Supplier: ______________ · Deliver by: ______________", [90, 260, 80, 110, 130]);
            table(s, L, 5, 0, ["Code", "Description", "Qty", "Unit price", "Amount"], [["A-101", "A4 paper, 75 gsm (box)", 20, 1450, "=C{r}*D{r}"], ["B-220", "Whiteboard markers (pack)", 15, 240, "=C{r}*D{r}"], ["C-031", "Box files", 40, 95, "=C{r}*D{r}"], ["D-700", "Stapler, heavy", 5, 520, "=C{r}*D{r}"]], { fmt: [null, null, null, "currency", "currency"], total: ["", "Total", "sum", "", "sum"] });
            label(s, L, "A12", "Approved by"); put(s, "B12", "______________"); label(s, L, "D12", "Date"); put(s, "E12", "=TODAY()", { format: "date" });
            return [s];
        } },
        { id: "sales", name: "Sales tracker", cat: "Sales", tags: "target month revenue growth", make: function (L) {
            var s = Sheet("Sales", L, "Sales tracker", "Monthly target against actual sales, with the gap and how much of the target was met.", [90, 120, 120, 120, 100]);
            var tg = [400000, 420000, 450000, 450000, 480000, 500000, 520000, 520000, 540000, 560000, 600000, 650000], ac = [380500, 431200, 447800, 468900, 455300, 512400, 538100, 501200, 566000, 571300, 0, 0];
            table(s, L, 5, 0, ["Month", "Target", "Actual", "Gap", "Met"], months().map(function (m, i) { return [m, tg[i], ac[i] || "", "=C{r}-B{r}", "=IF(C{r}=\"\",\"\",C{r}/B{r})"]; }), { fmt: [null, "currency", "currency", "currency", "percent"], total: ["Year", "sum", "sum", "sum", "=C{r}/B{r}"] });
            s.rules = [{ range: "E6:E17", type: "bars2", color: L.main }];
            chartAt(s, "combo", "A5:C17", "Target and actual", "G5", 480, 300);
            return [s];
        } },
        { id: "pipeline", name: "Sales pipeline", cat: "Sales", tags: "crm deals leads stage forecast", make: function (L) {
            var s = Sheet("Pipeline", L, "Sales pipeline", "Every open deal, its stage, and what it's likely worth.", [200, 140, 120, 120, 100, 130]);
            var st = ["Lead", "Qualified", "Proposal", "Negotiation", "Won"], pr = { Lead: .1, Qualified: .25, Proposal: .5, Negotiation: .75, Won: 1 };
            table(s, L, 5, 0, ["Deal", "Owner", "Stage", "Value", "Chance", "Weighted value"], [["Sunrise Schools, laptops", "Asha", "Proposal", 820000], ["Kaveri Foods, POS", "Vikram", "Negotiation", 460000], ["Metro Clinic, software", "Meera", "Qualified", 300000], ["Lotus Hotels, Wi-Fi", "Asha", "Lead", 650000], ["Riverbank Co-op, ERP", "Kabir", "Won", 1150000], ["Green Leaf, cameras", "Vikram", "Proposal", 240000]].map(function (r) { return r.concat(["=IFERROR(VLOOKUP(C{r},$H$6:$I$10,2,FALSE),0)", "=D{r}*E{r}"]); }), { fmt: [null, null, null, "currency", "percent", "currency"], total: ["Total", "", "", "sum", "", "sum"] });
            label(s, L, "H5", "Stage"); label(s, L, "I5", "Chance"); st.forEach(function (k, i) { put(s, "H" + (6 + i), k); input(s, L, "I" + (6 + i), pr[k], "percent"); });
            chartAt(s, "funnel", "A5:A11,F5:F11", "Weighted value by deal", "H12", 360, 260, { srcRange: "A5:F11" });
            return [s];
        } },
        { id: "inventory", name: "Stock list", cat: "Business", tags: "inventory stock reorder warehouse shop", make: function (L) {
            var s = Sheet("Stock", L, "Stock list", "What's on the shelf, what to reorder, and what it's worth.", [200, 90, 90, 100, 110, 110, 130]);
            table(s, L, 5, 0, ["Item", "Code", "In stock", "Reorder at", "Status", "Unit cost", "Stock value"], [["Basmati rice 5 kg", "R-05", 42, 20], ["Toor dal 1 kg", "D-01", 12, 25], ["Sunflower oil 1 L", "O-11", 60, 30], ["Tea 500 g", "T-50", 18, 15], ["Sugar 1 kg", "S-01", 9, 20], ["Atta 10 kg", "A-10", 25, 10], ["Salt 1 kg", "S-02", 70, 25]].map(function (r, i) { return r.concat(["=IF(C{r}<=D{r},\"Reorder\",\"OK\")", [520, 160, 175, 240, 48, 450, 28][i], "=C{r}*F{r}"]); }), { fmt: [null, null, null, null, null, "currency", "currency"], total: ["Total", "", "sum", "", "=COUNTIF(E{a}:E{b},\"Reorder\")&\" to reorder\"", "", "sum"] });
            s.rules = [{ range: "E6:E12", type: "text", value: "Reorder", fill: "#FDE2E2", color: "#B42318" }];
            return [s];
        } },
        { id: "people", name: "Staff directory", cat: "People", tags: "employee team contacts hr", make: function (L) {
            var s = Sheet("Staff", L, "Staff directory", "Everyone in the team, where they sit and how to reach them.", [170, 130, 160, 230, 130, 110]);
            table(s, L, 5, 0, ["Name", "Department", "Job title", "Email", "Phone", "Joined"], [["Asha Rao", "Sales", "Area manager", "asha@example.com", "98450 10001", D(1, 6)], ["Vikram Singh", "Sales", "Executive", "vikram@example.com", "98450 10002", D(3, 2)], ["Meera Iyer", "Finance", "Accountant", "meera@example.com", "98450 10003", D(4, 15)], ["Kabir Khan", "Operations", "Store lead", "kabir@example.com", "98450 10004", D(6, 1)], ["Neha Gupta", "People", "HR partner", "neha@example.com", "98450 10005", D(7, 21)], ["Rohan Das", "Technology", "Developer", "rohan@example.com", "98450 10006", D(9, 9)]], { fmt: [null, null, null, null, null, "date"] });
            return [s];
        } },
        { id: "attendance", name: "Attendance register", cat: "People", tags: "present absent school staff daily", make: function (L) {
            var w = [160]; for (var i = 0; i < 10; i++) w.push(44); w.push(80, 80);
            var s = Sheet("Attendance", L, "Attendance register", "P = present, A = absent, L = leave. Totals count themselves.", w);
            var names = ["Asha Rao", "Vikram Singh", "Meera Iyer", "Kabir Khan", "Neha Gupta", "Rohan Das", "Ira Menon"], pat = "PPPAPPLPPP|PPPPPPPPAP|PLPPPPPPPP|PPAPPPPAPP|PPPPPLLPPP|PPPPPPPPPP|APPPPPPPPP".split("|");
            var head = ["Name"]; for (i = 1; i <= 10; i++) head.push(String(i)); head.push("Present", "Absent");
            table(s, L, 5, 0, head, names.map(function (n, k) { return [n].concat(pat[k].split("")).concat(["=COUNTIF(B{r}:K{r},\"P\")", "=COUNTIF(B{r}:K{r},\"A\")"]); }));
            s.rules = [{ range: "B6:K12", type: "text", value: "A", fill: "#FDE2E2", color: "#B42318" }, { range: "B6:K12", type: "text", value: "L", fill: "#FFF0CF", color: "#7A4B00" }];
            return [s];
        } },
        { id: "leave", name: "Leave tracker", cat: "People", tags: "holiday vacation sick leave balance", make: function (L) {
            var s = Sheet("Leave", L, "Leave tracker", "Who's away, for how long, and the days left this year.", [160, 120, 110, 110, 70, 90, 90]);
            table(s, L, 5, 0, ["Name", "Type", "From", "To", "Days", "Allowed", "Left"], [["Asha Rao", "Holiday", D(3, 10), D(3, 14), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"], ["Vikram Singh", "Sick", D(4, 2), D(4, 3), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"], ["Meera Iyer", "Holiday", D(5, 18), D(5, 29), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"], ["Asha Rao", "Personal", D(8, 14), D(8, 14), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"], ["Kabir Khan", "Holiday", D(10, 20), D(10, 24), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"], ["Neha Gupta", "Sick", D(11, 5), D(11, 6), "=D{r}-C{r}+1", 24, "=F{r}-SUMIF($A$6:$A$11,A{r},$E$6:$E$11)"]], { fmt: [null, null, "date", "date"], total: ["Total", "", "", "", "sum", "", ""] });
            return [s];
        } },
        { id: "timesheet", name: "Weekly timesheet", cat: "People", tags: "hours work overtime week", make: function (L) {
            var s = Sheet("Timesheet", L, "Weekly timesheet", "Name: ____________   Week starting: ____________   Rate per hour in G5", [120, 90, 90, 90, 90, 30, 140, 110]);
            label(s, L, "G5", "Rate per hour"); input(s, L, "H5", 250, "currency"); label(s, L, "G6", "Pay this week"); put(s, "H6", "=E13*H5", { format: "currency", bold: true, color: L.main });
            table(s, L, 5, 0, ["Day", "In", "Out", "Break (h)", "Hours"], [["Monday", 9, 18, 1, "=C{r}-B{r}-D{r}"], ["Tuesday", 9, 18.5, 1, "=C{r}-B{r}-D{r}"], ["Wednesday", 9.5, 18, .5, "=C{r}-B{r}-D{r}"], ["Thursday", 9, 17, 1, "=C{r}-B{r}-D{r}"], ["Friday", 9, 19, 1, "=C{r}-B{r}-D{r}"], ["Saturday", 10, 14, 0, "=C{r}-B{r}-D{r}"], ["Sunday", "", "", "", "=C{r}-B{r}-D{r}"]], { total: ["Total", "", "", "", "sum"] });
            return [s];
        } },
        { id: "payroll", name: "Payroll", cat: "People", tags: "salary pay pf hra wages", make: function (L) {
            var s = Sheet("Payroll", L, "Payroll", "Basic, allowances and deductions for each person. Change the rates in the top right.", [160, 110, 100, 110, 100, 100, 120]);
            label(s, L, "I5", "HRA % of basic"); input(s, L, "J5", .4, "percent"); label(s, L, "I6", "PF % of basic"); input(s, L, "J6", .12, "percent"); label(s, L, "I7", "Professional tax"); input(s, L, "J7", 200, "currency"); s.colW[8] = 130;
            table(s, L, 5, 0, ["Name", "Basic", "HRA", "Allowance", "PF", "Tax", "Net pay"], [["Asha Rao", 42000], ["Vikram Singh", 28000], ["Meera Iyer", 36000], ["Kabir Khan", 31000], ["Neha Gupta", 39000]].map(function (r, i) { return r.concat(["=B{r}*$J$5", [5000, 3000, 4000, 3000, 4500][i], "=B{r}*$J$6", "=$J$7", "=B{r}+C{r}+D{r}-E{r}-F{r}"]); }), { fmt: [null, "currency", "currency", "currency", "currency", "currency", "currency"], total: ["Total", "sum", "sum", "sum", "sum", "sum", "sum"] });
            chartAt(s, "barStack", "A5:A10,B5:D10", "Pay make-up", "I9", 380, 260, { srcRange: "A5:D10" });
            return [s];
        } },
        { id: "project", name: "Project plan", cat: "Projects", tags: "tasks schedule gantt timeline owner", make: function (L) {
            var s = Sheet("Plan", L, "Project plan", "Tasks, owners and dates. The bars in column H fill as work gets done.", [230, 110, 100, 100, 60, 80, 110, 160]);
            table(s, L, 5, 0, ["Task", "Owner", "Start", "End", "Days", "Done", "Status", "Progress"], [["Kick-off and goals", "Asha", D(1, 5), D(1, 7), 1, 1], ["Gather needs", "Meera", D(1, 8), D(1, 21), 1, 1], ["Design", "Rohan", D(1, 22), D(2, 11), 1, .8], ["Build", "Rohan", D(2, 12), D(3, 20), 1, .45], ["Test", "Kabir", D(3, 23), D(4, 10), 1, .1], ["Train users", "Neha", D(4, 13), D(4, 24), 1, 0], ["Go live", "Asha", D(4, 27), D(4, 30), 1, 0]].map(function (r) { r[4] = "=D{r}-C{r}+1"; return r.concat(["=IF(F{r}=1,\"Done\",IF(F{r}>0,\"Under way\",\"Not started\"))", "=F{r}"]); }), { fmt: [null, null, "date", "date", null, "percent", null, "percent"] });
            s.rules = [{ range: "H6:H12", type: "bars2", color: L.main }, { range: "G6:G12", type: "text", value: "Done", fill: mix(L.main, "#ffffff", .8), color: L.dark }];
            return [s];
        } },
        { id: "todo", name: "To-do list", cat: "Planners", tags: "tasks checklist list daily", make: function (L) {
            var s = Sheet("To do", L, "To-do list", "Tick the box when it's done. The count at the bottom keeps up.", [60, 300, 110, 100, 160]);
            var t = table(s, L, 5, 0, ["Done", "Task", "Due", "Priority", "Notes"], [["TRUE", "Pay electricity bill", D(12, 14), "High"], ["FALSE", "Book train tickets", D(12, 16), "High"], ["FALSE", "Call the plumber", D(12, 17), "Medium"], ["TRUE", "Renew car insurance", D(12, 20), "High"], ["FALSE", "Buy gifts", D(12, 22), "Low"], ["FALSE", "Clean the balcony", D(12, 28), "Low"]], { fmt: ["check", null, "date"] });
            put(s, "B13", "=COUNTIF(A6:A11,TRUE)&\" of \"&COUNTA(B6:B11)&\" done\"", { bold: true, color: L.main });
            s.rules = [{ range: "D6:D11", type: "text", value: "High", fill: "#FDE2E2", color: "#B42318" }];
            return [s];
        } },
        { id: "event", name: "Event planner", cat: "Planners", tags: "party function celebration vendor", make: function (L) {
            var s = Sheet("Event", L, "Event planner", "Vendors, costs and what's been paid so far.", [190, 170, 110, 110, 110, 120]);
            table(s, L, 5, 0, ["Item", "Vendor", "Budget", "Paid", "Balance", "Status"], [["Hall", "Lakeview Banquets", 60000, 30000], ["Food, 150 guests", "Annapurna Caterers", 90000, 20000], ["Decoration", "Phool Wala", 25000, 25000], ["Music", "DJ Rhythm", 18000, 5000], ["Photos", "Clickers Studio", 30000, 10000], ["Invitations", "Print Point", 6000, 6000]].map(function (r) { return r.concat(["=C{r}-D{r}", "=IF(E{r}=0,\"Paid\",\"Due\")"]); }), { fmt: [null, null, "currency", "currency", "currency"], total: ["Total", "", "sum", "sum", "sum", ""] });
            chartAt(s, "colStack", "A5:A11,D5:E11", "Paid and still due", "H5", 400, 260, { srcRange: "A5:E11" });
            return [s];
        } },
        { id: "wedding", name: "Wedding budget", cat: "Home", tags: "marriage shaadi function budget", make: function (L) {
            var s = Sheet("Wedding", L, "Wedding budget", "Every part of the big day, planned against spent.", [210, 120, 120, 120, 30, 140, 120]);
            label(s, L, "F5", "Total budget"); input(s, L, "G5", 1500000, "currency"); label(s, L, "F6", "Spent so far"); put(s, "G6", "=C19", { format: "currency" }); label(s, L, "F7", "Still free"); put(s, "G7", "=G5-G6", { format: "currency", bold: true, color: L.main });
            table(s, L, 5, 0, ["Item", "Planned", "Spent", "Left"], [["Venue", 300000, 280000], ["Catering", 350000, 0], ["Clothes and jewellery", 300000, 210000], ["Decoration and flowers", 120000, 40000], ["Photography and video", 100000, 50000], ["Music and sangeet", 60000, 0], ["Mehendi and make-up", 40000, 0], ["Invitations and gifts", 70000, 35000], ["Travel and stay", 90000, 0], ["Priest and rituals", 25000, 0], ["Return gifts", 30000, 0], ["Other", 15000, 0], ["Buffer", 0, 0]].map(function (r) { return r.concat(["=B{r}-C{r}"]); }), { fmt: [null, "currency", "currency", "currency"], total: ["Total", "sum", "sum", "sum"] });
            chartAt(s, "treemap", "A5:B18", "Where the budget goes", "F9", 380, 280);
            return [s];
        } },
        { id: "travel", name: "Trip itinerary", cat: "Planners", tags: "travel holiday tour trip plan", make: function (L) {
            var s = Sheet("Trip", L, "Trip itinerary", "Day by day: where you'll be, what you'll do and where you'll sleep.", [60, 110, 120, 260, 170, 100]);
            table(s, L, 5, 0, ["Day", "Date", "Place", "Plan", "Stay", "Cost"], [[1, D(12, 20), "Kochi", "Fort Kochi walk, Chinese fishing nets", "Harbour Homestay", 4200], [2, D(12, 21), "Munnar", "Drive up, tea gardens", "Hilltop Cottage", 6500], [3, D(12, 22), "Munnar", "Eravikulam park, Mattupetty dam", "Hilltop Cottage", 3800], [4, D(12, 23), "Alleppey", "Houseboat on the backwaters", "Houseboat", 9500], [5, D(12, 24), "Varkala", "Cliff and beach", "Sea Breeze Inn", 4800], [6, D(12, 25), "Trivandrum", "Fly home", "", 7200]], { fmt: [null, "date", null, null, null, "currency"], total: ["", "", "", "Total", "", "sum"] });
            return [s];
        } },
        { id: "meals", name: "Weekly meal plan", cat: "Home", tags: "food menu diet cooking week", make: function (L) {
            var s = Sheet("Meals", L, "Weekly meal plan", "Plan the week's food and the shopping list writes itself on the right.", [110, 190, 190, 190, 30, 190]);
            table(s, L, 5, 0, ["Day", "Breakfast", "Lunch", "Dinner"], [["Monday", "Poha", "Dal, rice, salad", "Roti, paneer sabzi"], ["Tuesday", "Idli, chutney", "Rajma chawal", "Khichdi"], ["Wednesday", "Upma", "Curd rice", "Veg pulao, raita"], ["Thursday", "Paratha", "Sambar rice", "Roti, dal tadka"], ["Friday", "Oats", "Chole, rice", "Dosa"], ["Saturday", "Aloo puri", "Biryani", "Soup, toast"], ["Sunday", "Pancakes", "Thali", "Pasta"]]);
            label(s, L, "F5", "Shopping list"); ["Rice", "Dal", "Paneer", "Curd", "Vegetables", "Fruit", "Bread", "Milk"].forEach(function (x, i) { put(s, "F" + (6 + i), "☐ " + x); });
            return [s];
        } },
        { id: "fitness", name: "Fitness log", cat: "Home", tags: "exercise workout running gym health", make: function (L) {
            var s = Sheet("Fitness", L, "Fitness log", "Each workout, how long, and the calories it burned.", [110, 150, 90, 90, 110]);
            var acts = ["Walk", "Run", "Yoga", "Cycling", "Gym", "Swim", "Run", "Walk", "Yoga", "Gym", "Run", "Cycling"];
            table(s, L, 5, 0, ["Date", "Activity", "Minutes", "Calories", "Per minute"], acts.map(function (a, i) { var m = [40, 30, 45, 50, 60, 35, 32, 45, 50, 55, 35, 60][i]; return [D(11, 1 + i * 2), a, m, Math.round(m * { Walk: 4.5, Run: 10, Yoga: 3, Cycling: 7.5, Gym: 6.5, Swim: 8.5 }[a]), "=D{r}/C{r}"]; }), { fmt: ["date", null, null, null, "number"], total: ["Total", "", "sum", "sum", "=D{r}/C{r}"] });
            chartAt(s, "lineSmooth", "A5:A17,D5:D17", "Calories burned", "G5", 440, 260, { srcRange: "A5:D17" });
            return [s];
        } },
        { id: "habits", name: "Habit tracker", cat: "Planners", tags: "habits routine goals daily week", make: function (L) {
            var s = Sheet("Habits", L, "Habit tracker", "Tick each day you kept the habit. The score adds up the week.", [200, 54, 54, 54, 54, 54, 54, 54, 80]);
            var h = ["Drink 8 glasses of water", "Walk 30 minutes", "Read 20 pages", "No phone after 10 pm", "Meditate", "Sleep by 11"], pat = ["1111101", "1011100", "1101111", "0110101", "1111111", "0101110"];
            table(s, L, 5, 0, ["Habit", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Score"], h.map(function (x, i) { return [x].concat(pat[i].split("").map(function (c) { return c === "1" ? "TRUE" : "FALSE"; })).concat(["=COUNTIF(B{r}:H{r},TRUE)/7"]); }), { fmt: [null, "check", "check", "check", "check", "check", "check", "check", "percent"] });
            s.rules = [{ range: "I6:I11", type: "scale2", from: "#ffffff", to: L.main }];
            return [s];
        } },
        { id: "savings", name: "Savings goal", cat: "Money", tags: "save goal target deposit piggy", make: function (L) {
            var s = Sheet("Savings", L, "Savings goal", "Set the goal in B5 and add what you put away each month.", [150, 120, 120, 110]);
            label(s, L, "A5", "Goal"); input(s, L, "B5", 300000, "currency"); label(s, L, "C5", "Reached"); put(s, "D5", "=MAX(C8:C19)/B5", { format: "percent", bold: true, color: L.main });
            table(s, L, 7, 0, ["Month", "Saved", "Running total", "To go"], months().map(function (m, i) { return [m, [15000, 18000, 20000, 15000, 25000, 20000, 22000, 18000, 0, 0, 0, 0][i] || "", i ? "=C{p}+B{r}" : "=B{r}", "=MAX($B$5-C{r},0)"]; }), { fmt: [null, "currency", "currency", "currency"] });
            chartAt(s, "area", "A7:A19,C7:C19", "Growing pot", "F5", 420, 260, { srcRange: "A7:C19" });
            return [s];
        } },
        { id: "loan", name: "Loan EMI calculator", cat: "Money", tags: "emi loan home car interest schedule", make: function (L) {
            var s = Sheet("Loan", L, "Loan EMI calculator", "Change the yellow cells. The monthly instalment and the first year's schedule follow.", [150, 130, 130, 130, 140]);
            label(s, L, "A5", "Loan amount"); input(s, L, "B5", 2500000, "currency"); label(s, L, "A6", "Interest a year"); input(s, L, "B6", .085, "percent"); label(s, L, "A7", "Years"); input(s, L, "B7", 20);
            label(s, L, "D5", "Monthly EMI"); put(s, "E5", "=PMT(B6/12,B7*12,-B5)", { format: "currency", bold: true, size: 14, color: L.main }); label(s, L, "D6", "Total paid"); put(s, "E6", "=E5*B7*12", { format: "currency" }); label(s, L, "D7", "Total interest"); put(s, "E7", "=E6-B5", { format: "currency" });
            var rows = []; for (var i = 1; i <= 12; i++) rows.push([i, i === 1 ? "=$B$5" : "=E{p}", "=B{r}*$B$6/12", "=$E$5-C{r}", "=B{r}-D{r}"]);
            table(s, L, 9, 0, ["Month", "Opening", "Interest", "Principal", "Closing"], rows, { fmt: [null, "currency", "currency", "currency", "currency"] });
            chartAt(s, "colStack", "A9:A21,C9:D21", "Interest and principal", "G5", 420, 260, { srcRange: "A9:D21" });
            return [s];
        } },
        { id: "grades", name: "Grade book", cat: "School", tags: "marks students class exam results teacher", make: function (L) {
            var s = Sheet("Grades", L, "Grade book", "Marks out of 100. The average, grade and class rank work themselves out.", [170, 80, 80, 80, 90, 70, 70]);
            table(s, L, 5, 0, ["Student", "Test 1", "Test 2", "Test 3", "Average", "Grade", "Rank"], [["Aarav", 78, 85, 91], ["Diya", 92, 88, 95], ["Kabir", 64, 70, 58], ["Ishaan", 81, 79, 84], ["Myra", 55, 62, 67], ["Saanvi", 88, 94, 90], ["Vivaan", 72, 68, 75], ["Anaya", 96, 98, 97]].map(function (r) { return r.concat(["=AVERAGE(B{r}:D{r})", "=IF(E{r}>=90,\"A+\",IF(E{r}>=80,\"A\",IF(E{r}>=70,\"B\",IF(E{r}>=60,\"C\",\"D\"))))", "=RANK(E{r},$E$6:$E$13)"]); }), { fmt: [null, null, null, null, "number"], total: ["Class average", "avg", "avg", "avg", "avg", "", ""] });
            s.rules = [{ range: "E6:E13", type: "scale2", from: "#FDE2E2", to: mix(L.main, "#ffffff", .5) }];
            chartAt(s, "bar", "A5:A13,E5:E13", "Average by student", "I5", 380, 280, { srcRange: "A5:E13" });
            return [s];
        } },
        { id: "timetable", name: "Class timetable", cat: "School", tags: "school periods week schedule college", make: function (L) {
            var s = Sheet("Timetable", L, "Class timetable", "Class: ______   Teacher: ______", [110, 120, 120, 120, 120, 120]);
            table(s, L, 5, 0, ["Time", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], [["8:30", "Maths", "English", "Science", "Maths", "Hindi"], ["9:15", "English", "Maths", "Social studies", "Science", "English"], ["10:00", "Science", "Hindi", "Maths", "English", "Maths"], ["10:45", "Break", "Break", "Break", "Break", "Break"], ["11:05", "Hindi", "Science", "English", "Computers", "Science"], ["11:50", "Social studies", "Art", "Hindi", "Social studies", "Games"], ["12:35", "Computers", "Games", "Music", "Hindi", "Library"]], { freeze: false });
            s.rules = [{ range: "B9:F9", type: "text", value: "Break", fill: "#FFF0CF", color: "#7A4B00" }];
            return [s];
        } },
        { id: "bills", name: "Bill tracker", cat: "Money", tags: "bills due payment reminder utilities", make: function (L) {
            var s = Sheet("Bills", L, "Bill tracker", "What's due, when, and whether it's paid. Overdue bills turn red.", [190, 110, 110, 70, 120]);
            table(s, L, 5, 0, ["Bill", "Due", "Amount", "Paid", "Status"], [["Electricity", D(12, 10), 2980, "TRUE"], ["Water", D(12, 12), 420, "TRUE"], ["Mobile", D(12, 15), 599, "FALSE"], ["Broadband", D(12, 18), 899, "FALSE"], ["Credit card", D(12, 22), 14250, "FALSE"], ["Society maintenance", D(12, 5), 3500, "TRUE"], ["Gas cylinder", D(12, 28), 905, "FALSE"]].map(function (r) { return r.concat(["=IF(D{r},\"Paid\",IF(B{r}<TODAY(),\"Overdue\",\"Due in \"&(B{r}-TODAY())&\" days\"))"]); }), { fmt: ["", "date", "currency", "check"], total: ["Total", "", "sum", "", "=\"Unpaid: ₹\"&TEXT(SUMIF(D{a}:D{b},FALSE,C{a}:C{b}),\"#,##0\")"] });
            s.rules = [{ range: "E6:E12", type: "text", value: "Overdue", fill: "#FDE2E2", color: "#B42318" }, { range: "E6:E12", type: "text", value: "Paid", fill: mix(L.main, "#ffffff", .82), color: L.dark }];
            return [s];
        } },
        { id: "cashbook", name: "Cash book", cat: "Money", tags: "cash receipts payments balance ledger", make: function (L) {
            var s = Sheet("Cash book", L, "Cash book", "Money in, money out, and the balance after every line.", [110, 240, 120, 120, 130]);
            table(s, L, 5, 0, ["Date", "Particulars", "Received", "Paid", "Balance"], [[D(12, 1), "Opening balance", 25000, "", "=C{r}-D{r}"], [D(12, 2), "Sales, counter", 8400, "", "=E{p}+C{r}-D{r}"], [D(12, 3), "Tea and snacks", "", 340, "=E{p}+C{r}-D{r}"], [D(12, 4), "Supplier, part payment", "", 12000, "=E{p}+C{r}-D{r}"], [D(12, 6), "Sales, counter", 11250, "", "=E{p}+C{r}-D{r}"], [D(12, 8), "Electricity", "", 2980, "=E{p}+C{r}-D{r}"], [D(12, 9), "Customer payment", 6000, "", "=E{p}+C{r}-D{r}"]], { fmt: ["date", null, "currency", "currency", "currency"], total: ["", "Totals", "sum", "sum", "=C{r}-D{r}"] });
            return [s];
        } },
        { id: "pnl", name: "Profit and loss", cat: "Business", tags: "income statement revenue expenses profit accounts", make: function (L) {
            var s = Sheet("P and L", L, "Profit and loss", "Quarter by quarter, with the margin worked out.", [220, 120, 120, 120, 120, 130]);
            var rows = [["Sales", 1820000, 1960000, 2110000, 2380000], ["Cost of goods", 990000, 1050000, 1120000, 1260000], ["Gross profit", "=B6-B7", "=C6-C7", "=D6-D7", "=E6-E7"], ["Salaries", 320000, 320000, 335000, 335000], ["Rent", 90000, 90000, 90000, 90000], ["Marketing", 60000, 85000, 70000, 110000], ["Other costs", 45000, 52000, 48000, 61000], ["Operating profit", "=B8-SUM(B9:B12)", "=C8-SUM(C9:C12)", "=D8-SUM(D9:D12)", "=E8-SUM(E9:E12)"], ["Margin", "=B13/B6", "=C13/C6", "=D13/D6", "=E13/E6"]];
            table(s, L, 5, 0, ["", "Q1", "Q2", "Q3", "Q4", "Year"], rows.map(function (r, i) { return r.concat([i === 8 ? "=F13/F6" : "=SUM(B{r}:E{r})"]); }), { fmt: [null, "currency", "currency", "currency", "currency", "currency"] });
            ["B14", "C14", "D14", "E14", "F14"].forEach(function (a) { s.cells[a].format = "percent"; }); ["A8", "A13"].forEach(function (a) { s.cells[a].bold = true; });
            chartAt(s, "column", "A5:E5,A6:E6,A13:E13", "Sales and operating profit", "H5", 440, 280, { srcRange: "A5:F13" });
            return [s];
        } },
        { id: "cashflow", name: "Cash-flow forecast", cat: "Business", tags: "cash flow forecast months runway", make: function (L) {
            var w = [190]; for (var i = 0; i < 6; i++) w.push(105);
            var s = Sheet("Cash flow", L, "Cash-flow forecast", "Six months ahead: what comes in, what goes out, and the cash left at month end.", w);
            var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], cols = "BCDEFG".split("");
            var rows = [["Opening cash"].concat(cols.map(function (c, i) { return i ? "=" + cols[i - 1] + "12" : 200000; })), ["Customer receipts", 420000, 450000, 430000, 470000, 520000, 540000], ["Other income", 10000, 0, 15000, 0, 10000, 0], ["Salaries", 210000, 210000, 215000, 215000, 220000, 220000], ["Rent and bills", 65000, 65000, 66000, 66000, 67000, 67000], ["Suppliers", 140000, 150000, 145000, 160000, 175000, 180000], ["Net change"].concat(cols.map(function (c) { return "=" + c + "7+" + c + "8-" + c + "9-" + c + "10-" + c + "11"; })), ["Closing cash"].concat(cols.map(function (c) { return "=" + c + "6+" + c + "12-" + c + "12+" + c + "12"; }))];
            rows[7] = ["Closing cash"].concat(cols.map(function (c) { return "=" + c + "6+" + c + "12"; }));
            rows[6] = ["Net change"].concat(cols.map(function (c) { return "=" + c + "7+" + c + "8-" + c + "9-" + c + "10-" + c + "11"; }));
            // rows sit at 6..13: opening 6, receipts 7, other 8, salaries 9, rent 10, suppliers 11, net 12, closing 13
            rows[0] = ["Opening cash"].concat(cols.map(function (c, i) { return i ? "=" + cols[i - 1] + "13" : 200000; }));
            rows[7] = ["Closing cash"].concat(cols.map(function (c) { return "=" + c + "6+" + c + "12"; }));
            table(s, L, 5, 0, ["", "Jan", "Feb", "Mar", "Apr", "May", "Jun"], rows, { fmt: [null, "currency", "currency", "currency", "currency", "currency", "currency"] });
            s.cells.A12.bold = true; s.cells.A13.bold = true;
            s.rules = [{ range: "B12:G12", type: "lt", value: 0, fill: "#FDE2E2", color: "#B42318" }];
            s.chartsByRow = true;
            chartAt(s, "line", "A5:G5,A13:G13", "Cash at month end", "B15", 520, 240, null);
            return [s];
        } },
        { id: "breakeven", name: "Break-even analysis", cat: "Business", tags: "break even price cost units profit", make: function (L) {
            var s = Sheet("Break-even", L, "Break-even analysis", "How many you need to sell before you start making money.", [180, 120, 30, 100, 120, 120, 120]);
            label(s, L, "A5", "Price per unit"); input(s, L, "B5", 450, "currency"); label(s, L, "A6", "Cost per unit"); input(s, L, "B6", 260, "currency"); label(s, L, "A7", "Fixed costs a month"); input(s, L, "B7", 380000, "currency");
            label(s, L, "A9", "Break-even units"); put(s, "B9", "=ROUNDUP(B7/(B5-B6),0)", { bold: true, size: 14, color: L.main }); label(s, L, "A10", "Break-even sales"); put(s, "B10", "=B9*B5", { format: "currency" });
            var rows = []; for (var i = 0; i <= 8; i++) rows.push([i * 500, "=D{r}*$B$5", "=$B$7+D{r}*$B$6", "=E{r}-F{r}"]);
            table(s, L, 5, 3, ["Units", "Sales", "Costs", "Profit"], rows, { fmt: [null, "currency", "currency", "currency"], freeze: false });
            s.rules = [{ range: "G6:G14", type: "lt", value: 0, fill: "#FDE2E2", color: "#B42318" }];
            chartAt(s, "line", "D5:D14,E5:F14", "Sales against costs", "A16", 520, 260);
            return [s];
        } },
        { id: "kpi", name: "KPI scorecard", cat: "Business", tags: "dashboard kpi metrics targets status", make: function (L) {
            var s = Sheet("Scorecard", L, "KPI scorecard", "Targets and actuals for this quarter. Arrows and colours show how each one is going.", [230, 120, 120, 110, 110]);
            table(s, L, 5, 0, ["Measure", "Target", "Actual", "Score", "Status"], [["New customers", 120, 134], ["Repeat purchase rate", .35, .31], ["Average order value", 1800, 1920], ["Delivery on time", .95, .97], ["Support replies in 1 day", .9, .84], ["Staff satisfaction (of 10)", 8, 8.3], ["Website visits (thousands)", 60, 71]].map(function (r) { return r.concat(["=C{r}/B{r}", "=IF(D{r}>=1,\"On track\",IF(D{r}>=0.9,\"Watch\",\"Behind\"))"]); }), { fmt: [null, null, null, "percent"] });
            ["B7", "C7", "B9", "C9", "B10", "C10"].forEach(function (a) { s.cells[a].format = "percent"; });
            s.rules = [{ range: "D6:D12", type: "icons", set: "arrows" }, { range: "E6:E12", type: "text", value: "Behind", fill: "#FDE2E2", color: "#B42318" }, { range: "E6:E12", type: "text", value: "On track", fill: mix(L.main, "#ffffff", .82), color: L.dark }];
            chartAt(s, "bar", "A5:A12,D5:D12", "Score against target", "G5", 420, 280, { srcRange: "A5:D12" });
            return [s];
        } },
        { id: "roster", name: "Shift roster", cat: "People", tags: "shifts rota schedule staff week", make: function (L) {
            var s = Sheet("Roster", L, "Shift roster", "M = morning (7–3), E = evening (3–11), N = night, O = off.", [160, 60, 60, 60, 60, 60, 60, 60, 90]);
            var p = ["MMEEOON", "EEMMNOO", "NNOOMME", "OOMMEEN", "MEOMNEO"], n = ["Asha", "Vikram", "Meera", "Kabir", "Neha"];
            table(s, L, 5, 0, ["Name", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Shifts"], n.map(function (x, i) { return [x].concat(p[i].split("")).concat(["=7-COUNTIF(B{r}:H{r},\"O\")"]); }));
            s.rules = [{ range: "B6:H10", type: "text", value: "N", fill: "#E3DCFF", color: "#3B2BA8" }, { range: "B6:H10", type: "text", value: "O", fill: "#F1F3F2", color: "#7A7E99" }];
            return [s];
        } },
        { id: "contacts", name: "Contact list", cat: "Home", tags: "address phone friends family contacts", make: function (L) {
            var s = Sheet("Contacts", L, "Contact list", "Names, numbers and birthdays in one place.", [170, 140, 230, 230, 110]);
            table(s, L, 5, 0, ["Name", "Phone", "Email", "Address", "Birthday"], [["Anil Mehta", "98200 11111", "anil@example.com", "12 Lake Road, Kolkata", D(2, 14)], ["Bela Shah", "98200 22222", "bela@example.com", "4 Ring Road, Surat", D(5, 3)], ["Charu Nair", "98200 33333", "charu@example.com", "9 MG Road, Kochi", D(8, 30)], ["Dev Patel", "98200 44444", "dev@example.com", "21 Park Street, Pune", D(11, 11)]], { fmt: [null, null, null, null, "date"] });
            return [s];
        } },
        { id: "recipe", name: "Recipe cost calculator", cat: "Home", tags: "recipe kitchen cost cafe bakery food", make: function (L) {
            var s = Sheet("Recipe", L, "Recipe cost calculator", "What one batch costs, what each serving costs, and a price with your margin.", [190, 90, 90, 110, 110]);
            label(s, L, "G5", "Servings"); input(s, L, "H5", 12); label(s, L, "G6", "Cost per serving"); put(s, "H6", "=E12/H5", { format: "currency" }); label(s, L, "G7", "Margin"); input(s, L, "H7", .6, "percent"); label(s, L, "G8", "Suggested price"); put(s, "H8", "=ROUND(H6/(1-H7),0)", { format: "currency", bold: true, color: L.main }); s.colW[6] = 140;
            table(s, L, 5, 0, ["Ingredient", "Used", "Unit", "Price per unit", "Cost"], [["Flour", 1, "kg", 48, "=B{r}*D{r}"], ["Sugar", .5, "kg", 46, "=B{r}*D{r}"], ["Butter", .25, "kg", 520, "=B{r}*D{r}"], ["Eggs", 6, "each", 7, "=B{r}*D{r}"], ["Milk", .5, "litre", 60, "=B{r}*D{r}"], ["Cocoa", .1, "kg", 800, "=B{r}*D{r}"]], { fmt: [null, null, null, "currency", "currency"], total: ["Batch cost", "", "", "", "sum"] });
            return [s];
        } },
        { id: "renovation", name: "Home renovation", cat: "Home", tags: "house repair interiors contractor budget", make: function (L) {
            var s = Sheet("Renovation", L, "Home renovation", "Room by room: quote, spent and the work's progress.", [170, 170, 110, 110, 90, 110]);
            table(s, L, 5, 0, ["Room", "Work", "Quote", "Spent", "Done", "Left"], [["Kitchen", "Modular units, tiles", 320000, 180000, .6], ["Bathroom", "Fittings, waterproofing", 140000, 140000, 1], ["Living room", "False ceiling, paint", 120000, 30000, .25], ["Bedroom 1", "Wardrobe", 95000, 0, 0], ["Balcony", "Grill, plants", 40000, 12000, .3], ["Whole house", "Wiring check", 35000, 35000, 1]].map(function (r) { return r.concat(["=C{r}-D{r}"]); }), { fmt: [null, null, "currency", "currency", "percent", "currency"], total: ["Total", "", "sum", "sum", "=D{r}/C{r}", "sum"] });
            s.rules = [{ range: "E6:E11", type: "bars2", color: L.main }];
            return [s];
        } },
        { id: "assets", name: "Asset register", cat: "Business", tags: "assets depreciation equipment fixed", make: function (L) {
            var s = Sheet("Assets", L, "Asset register", "Equipment, what it cost and its yearly wear (straight-line).", [200, 110, 110, 120, 80, 120, 130]);
            table(s, L, 5, 0, ["Asset", "Tag", "Bought", "Cost", "Life (yrs)", "Yearly wear", "Book value now"], [["Delivery van", "V-01", D(4, 1), 780000, 8], ["Laptops (6)", "IT-06", D(7, 15), 420000, 4], ["Air conditioners (3)", "AC-03", D(5, 10), 135000, 7], ["Office furniture", "F-12", D(1, 20), 210000, 10], ["Printer", "IT-09", D(9, 5), 48000, 5]].map(function (r) { r[2] = r[2].replace("2026", "2024"); return r.concat(["=SLN(D{r},0,E{r})", "=MAX(D{r}-F{r}*YEARFRAC(C{r},TODAY()),0)"]); }), { fmt: [null, null, "date", "currency", null, "currency", "currency"], total: ["Total", "", "", "sum", "", "sum", "sum"] });
            return [s];
        } },
        { id: "pettycash", name: "Petty cash", cat: "Money", tags: "petty cash office small expenses voucher", make: function (L) {
            var s = Sheet("Petty cash", L, "Petty cash", "Top up in C, spend in D. Ask for a refill when the balance drops below ₹2,000.", [110, 90, 120, 120, 130, 200]);
            table(s, L, 5, 0, ["Date", "Voucher", "Top-up", "Spent", "Balance", "For"], [[D(12, 1), "", 10000, "", "=C{r}-D{r}", "Opening float"], [D(12, 2), "PC-101", "", 450, "=E{p}+C{r}-D{r}", "Courier"], [D(12, 3), "PC-102", "", 1200, "=E{p}+C{r}-D{r}", "Office snacks"], [D(12, 5), "PC-103", "", 2600, "=E{p}+C{r}-D{r}", "Plumber"], [D(12, 8), "PC-104", "", 890, "=E{p}+C{r}-D{r}", "Stationery"], [D(12, 9), "PC-105", "", 3100, "=E{p}+C{r}-D{r}", "Auto and cab fares"]], { fmt: ["date", null, "currency", "currency", "currency"] });
            s.rules = [{ range: "E6:E11", type: "lt", value: 2000, fill: "#FDE2E2", color: "#B42318" }];
            return [s];
        } },
        { id: "study", name: "Study planner", cat: "School", tags: "exam revision student study hours", make: function (L) {
            var s = Sheet("Study", L, "Study planner", "Topics to cover before the exam, hours planned and done.", [150, 220, 110, 90, 90, 110]);
            table(s, L, 5, 0, ["Subject", "Topic", "Exam date", "Hours planned", "Hours done", "Done"], [["Maths", "Algebra and graphs", D(2, 20), 10, 6], ["Maths", "Geometry", D(2, 20), 8, 2], ["Physics", "Motion and forces", D(2, 24), 8, 8], ["Chemistry", "Atoms and bonds", D(2, 27), 6, 3], ["Biology", "Cells and life", D(3, 2), 6, 0], ["English", "Essay practice", D(3, 5), 5, 1]].map(function (r) { return r.concat(["=MIN(E{r}/D{r},1)"]); }), { fmt: [null, null, "date", null, null, "percent"], total: ["Total", "", "", "sum", "sum", "=E{r}/D{r}"] });
            s.rules = [{ range: "F6:F11", type: "bars2", color: L.main }];
            chartAt(s, "bar", "A5:A11,D5:E11", "Planned and done", "H5", 400, 260, { srcRange: "A5:E11" });
            return [s];
        } },
        { id: "goals", name: "Yearly goals", cat: "Planners", tags: "goals resolutions year targets life", make: function (L) {
            var s = Sheet("Goals", L, "Yearly goals", "Big goals, the next small step, and how far along each one is.", [210, 230, 110, 90, 120]);
            table(s, L, 5, 0, ["Goal", "Next step", "By", "Done", "Mood"], [["Run a 10 km race", "Three runs a week", D(10, 1), .4], ["Read 24 books", "Two a month", D(12, 31), .55], ["Save ₹3 lakh", "Auto-transfer on payday", D(12, 31), .5], ["Learn to swim", "Book lessons", D(6, 30), .1], ["Trip to the mountains", "Pick dates", D(5, 15), .2], ["Learn Excel formulas", "One a day", D(8, 31), .7]].map(function (r) { return r.concat(["=IF(D{r}>=0.5,\"😊\",IF(D{r}>=0.25,\"🙂\",\"💪\"))"]); }), { fmt: [null, null, "date", "percent"] });
            s.rules = [{ range: "D6:D11", type: "bars2", color: L.main }];
            return [s];
        } }
    ];

    // ------------------------------------------------------------ six picture looks per kind (scene × palette), names from the palette
    function looks() {
        var V = A(); if (!V) return [];
        var sc = V.scenes.filter(function (s) { return !s.dark; }), out = [];
        KINDS.forEach(function (k, i) {
            for (var j = 0; j < 6; j++) {
                var pi = (i * 5 + j * 7) % V.palettes.length, sci = (i * 7 + j * 11) % sc.length, p = V.palettes[pi];
                out.push({ key: k.id + "-" + j, kind: k, L: { main: p[1][0], second: p[1][1], light: p[1][2], dark: p[1][3], pal: pi, scene: sc[sci].id, palName: p[0], sceneName: sc[sci].name } });
            }
        });
        return out;
    }
    WB.TEMPLATE_KINDS = KINDS; WB.templateLooks = looks;

    function build(look) {
        var sheets = look.kind.make(look.L);
        return sheets.map(function (s) {
            delete s.W; if (s.chartsByRow) delete s.chartsByRow;
            s.charts.forEach(function (c) { c.style = 1; delete c.colors; delete c.srcRange; });
            s.rules = (s.rules || []).map(function (q) {
                var st = q.fill === "#FDE2E2" ? "red" : q.fill === "#FFF0CF" ? "gold" : /^#E3DC/.test(q.fill || "") ? "blue" : "green";
                if (q.type === "bars2") return { range: q.range, kind: "bars2", value: q.color, value2: "grad" };
                if (q.type === "scale2") return { range: q.range, kind: "scale2", value: "wg" };
                if (q.type === "icons") return { range: q.range, kind: "icons", value: q.set || "arrows" };
                return { range: q.range, kind: q.type, value: q.value, value2: null, style: st };
            });
            return s;
        });
    }
    function bannerFor(art, w, h) {
        var V = A(), p = String(art).split("|"); if (!V) return Promise.resolve("");
        return V.raster(V.svg(p[0], V.palettes[+p[1] || 0][1], { mode: "full", w: w, h: h }), w, h, "image/jpeg");
    }
    function rasterAll(sheets) {
        var jobs = [];
        sheets.forEach(function (s) { s.images.forEach(function (im) { if (im.art && !im.src) jobs.push(bannerFor(im.art, 1400, 160).then(function (src) { im.src = src; })); }); });
        return Promise.all(jobs).then(function () { return sheets; });
    }
    WB.buildTemplate = function (key) { var l = looks().filter(function (x) { return x.key === key; })[0]; return l ? rasterAll(build(l)) : Promise.resolve(null); };

    // ------------------------------------------------------------ anchored banners and charts find their place once the sheet is on screen
    function place() {
        var s = WB.sh(), changed = false;
        (s.images || []).forEach(function (im) { if (!im.anchor) return; var g = E.parseRange(im.anchor), b = g && WB.boxOf({ c1: g.c1, r1: g.r1, c2: g.c2, r2: g.r2 }); if (!b) return; im.x = Math.round(b.x); im.y = Math.round(b.y); im.w = Math.round(b.w); im.h = Math.round(b.h); delete im.anchor; changed = true; });
        (s.charts || []).forEach(function (c) { if (!c.anchorAt) { if (c.anchorAt === null) delete c.anchorAt; return; } var p = E.parseAddr(c.anchorAt), b = p && WB.boxOf({ c1: p.c, r1: p.r, c2: p.c, r2: p.r }); if (!b) return; c.x = Math.round(b.x); c.y = Math.round(b.y); delete c.anchorAt; changed = true; });
        if (changed && WB.drawObjects) WB.drawObjects();
        return changed;
    }
    var win0 = WB.onWindow; WB.onWindow = function () { if (win0) win0.apply(this, arguments); setTimeout(place, 0); };
    setTimeout(function () { if (place()) WB.changed(); }, 300);

    // ------------------------------------------------------------ the File › New gallery
    var CATS = ["All", "Money", "Business", "Sales", "People", "Projects", "School", "Home", "Planners"], cat = "All";
    var panel = document.querySelector('[data-bs-panel="new"]');
    function tileHtml(l) {
        var k = l.kind, L = l.L;
        return "<div class='wb-new-tile' data-key='" + l.key + "' style='--m:" + L.main + ";--d:" + L.dark + ";--l:" + L.light + "'>" +
            "<div class='wb-new-thumb'><img alt='' data-banner='" + L.scene + "|" + L.pal + "'/><b>" + esc(k.name) + "</b><div class='wb-new-mini'><i></i><i></i><i></i><i></i><i></i></div></div>" +
            "<div class='wb-new-meta'><b>" + esc(k.name) + "</b><small>" + esc(k.cat) + " · " + esc(L.palName) + "</small></div>" +
            "<div class='wb-new-acts'><button type='button' class='vk-btn vk-btn-primary' data-cmd='wbNewCreate' data-arg='" + l.key + "' title='Opens in a new tab'><i class='fa fa-plus'></i> Create</button><button type='button' class='vk-btn vk-btn-light' data-cmd='wbNewUseHere' data-arg='" + l.key + "' title='Add its sheets to this workbook'><i class='fa fa-magic'></i> Use here</button></div></div>";
    }
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; var img = e.target, p = img.getAttribute("data-banner").split("|"), V = A(); io.unobserve(img); if (V) img.src = V.url(V.svg(p[0], V.palettes[+p[1]][1], { mode: "full", w: 400, h: 120 })); }); }, { rootMargin: "200px" }) : null;
    function draw() {
        if (!panel) return;
        var q = (document.getElementById("wbNewQ").value || "").trim().toLowerCase(), all = looks();
        document.getElementById("wbNewCats").innerHTML = CATS.map(function (c) { return "<button type='button' class='wb-chip" + (c === cat ? " on" : "") + "' data-newcat='" + c + "'>" + c + "</button>"; }).join("");
        var list = all.filter(function (l) { if (cat !== "All" && l.kind.cat !== cat) return false; return !q || q.split(/\s+/).every(function (w) { return (l.kind.name + " " + l.kind.tags + " " + l.kind.cat + " " + l.L.palName + " " + l.L.sceneName).toLowerCase().indexOf(w) >= 0; }); });
        var grid = document.getElementById("wbNewGrid");
        grid.innerHTML = "<div class='wb-new-tile wb-new-blank'><div class='wb-new-thumb'><i class='fa fa-th'></i></div><div class='wb-new-meta'><b>Blank workbook</b><small>Start from nothing</small></div><div class='wb-new-acts'><a class='vk-btn vk-btn-primary' href='/workbook/editor/new' target='_blank'><i class='fa fa-plus'></i> Create</a></div></div>" +
            (list.length ? list.map(tileHtml).join("") : "<p class='vk-muted'>Nothing matches. Try budget, invoice, school, travel, stock or a colour like ocean.</p>");
        document.getElementById("wbNewCount").textContent = list.length + " of " + all.length + " templates";
        [].forEach.call(grid.querySelectorAll("img[data-banner]"), function (img) { if (io) io.observe(img); else { var p = img.getAttribute("data-banner").split("|"), V = A(); img.src = V.url(V.svg(p[0], V.palettes[+p[1]][1], { mode: "full", w: 400, h: 120 })); } });
    }
    WB.drawNewGallery = draw;
    function token() { var t = document.querySelector('input[name="__RequestVerificationToken"]'); return t ? t.value : ""; }
    on("wbNewCreate", function (key) {
        var l = looks().filter(function (x) { return x.key === key; })[0]; if (!l) return;
        VK.toast("Making " + l.kind.name + "…", "info");
        rasterAll(build(l)).then(function (sheets) {
            var content = { sheets: sheets, names: {}, versions: [], meta: { theme: { id: "tpl", name: l.L.palName, pal: [l.L.main, l.L.second, l.L.light, l.L.dark, mix(l.L.main, "#ffffff", .4), mix(l.L.second, "#ffffff", .4)], font: 0 } } };
            return fetch("/workbook/editor/save", { method: "POST", headers: { "Content-Type": "application/json", "RequestVerificationToken": token() }, body: JSON.stringify({ documentId: null, title: l.kind.name, content: JSON.stringify(content) }) }).then(function (r) { return r.json(); });
        }).then(function (res) {
            if (!res || !res.ok) { VK.toast((res && res.error) || "The workbook couldn't be made.", "error"); return; }
            WB.close("wbFileDialog"); VK.toast(l.kind.name + " is ready. It opens in a new tab.", "success"); window.open("/workbook/editor?id=" + res.id, "_blank");
        }).catch(function () { VK.toast("The workbook couldn't be made. Check your connection.", "error"); });
    });
    on("wbNewUseHere", function (key) {
        var l = looks().filter(function (x) { return x.key === key; })[0]; if (!l) return;
        rasterAll(build(l)).then(function (sheets) {
            if (!WB.mark(true)) return;
            var first = WB.book.sheets.length, empty = WB.book.sheets.length === 1 && !WB.used(WB.book.sheets[0]).any && !WB.book.sheets[0].charts.length;
            sheets.forEach(function (s) { s.name = WB.uniqueName(s.name); WB.book.sheets.push(WB.norm(s)); });
            if (empty) { WB.book.sheets.shift(); first = 0; }
            WB.close("wbFileDialog"); WB.commit(true); WB.goSheet(first); setTimeout(place, 50);
            VK.toast(l.kind.name + (empty ? " is ready to fill in." : " was added as a new sheet."), "success");
        });
    });
    if (panel) {
        document.getElementById("wbNewQ").addEventListener("input", draw);
        document.getElementById("wbNewCats").addEventListener("click", function (e) { var b = e.target.closest("[data-newcat]"); if (b) { cat = b.getAttribute("data-newcat"); draw(); } });
        document.getElementById("wbFileDialog").addEventListener("click", function (e) { if (e.target.closest('[data-bs="new"]')) setTimeout(function () { cat = "All"; document.getElementById("wbNewQ").value = ""; draw(); }, 0); });
    }
    on("wbNewGallery", function () { if (VK.closeRibbonMenus) VK.closeRibbonMenus(); VK.handlers.fileMenu(); var b = document.querySelector('#wbFileDialog [data-bs="new"]'); if (b) b.click(); });
})();

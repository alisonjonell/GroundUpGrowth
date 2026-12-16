/* GroundUpGrowth: Reports. A printable strategy report (use the browser's Save as PDF)
   and CSV exports. Everything is built in the browser from the same model. */
(function (G) {
  "use strict";
  var fmt = G.fmt, S = G.state, U = G.ui, Mdl = G.model, C = G.charts, MET = G.metrics, esc = fmt.esc, M = fmt.money;
  var root = null, bound = false, data = null;
  var opts = { title: "", by: "", sec: { inputs: true, metrics: true, financials: true, scenarios: true, forecast: true, recs: true, assumptions: true } };
  var SECS = [["inputs", "Business inputs"], ["metrics", "Key performance metrics"], ["financials", "Financial projections"], ["scenarios", "Scenario comparison"],
    ["forecast", "Growth forecast"], ["recs", "Strategic recommendations"], ["assumptions", "Modeling assumptions"]];

  function vt(f, v) { return f.unit === "$" ? fmt.money(v, f.dec) : f.unit === "%" ? fmt.num(v, f.dec) + "%" : fmt.num(v, 0); }
  function dateStr(d) { return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }); }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()); }
  function slug() { return (S.get().name || "business").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "business"; }
  function title() { return opts.title.trim() || S.get().name + " growth strategy report"; }

  function gather() {
    var st = S.get(), i = st.inputs, sc = G.scenarios.get(), series = [];
    series.push({ name: sc.baseline ? "Baseline" : "Current simulator", inputs: sc.baseline ? sc.baseline.inputs : i });
    sc.alts.forEach(function (a) { series.push({ name: a.name, inputs: a.inputs }); });
    series.forEach(function (s, k) { s.cls = "s" + k; s.f = Mdl.forecast(s.inputs, 12); });
    return { st: st, i: i, m: Mdl.compute(i), sc: sc, series: series, cmp: G.scenarios.compare(), adv: G.advisor.analyze(i),
      drift: !!sc.baseline && JSON.stringify(sc.baseline.inputs) !== JSON.stringify(i) };
  }

  /* ---------- CSV ---------- */
  function cell(v) {
    if (v === null || v === undefined) return "";
    if (typeof v === "number") return fmt.isNum(v) ? String(Math.round(v * 1e4) / 1e4) : "";
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; /* stop spreadsheet formula injection from typed names */
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(rows) { return rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n"); }
  function download(name, text) {
    var blob = new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }), url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function metricsCSV(d) {
    var m = d.m, i = d.i, rows = [["Section", "Metric", "Value", "Unit"]];
    S.FIELDS.forEach(function (f) { rows.push(["Inputs", f.label, i[f.id], f.unit === "$" ? "USD" : f.unit === "%" ? "percent" : "customers"]); });
    [["Leads generated", m.leads, "leads"], ["New customers", m.newCust, "customers"], ["Customers lost to churn", m.churned, "customers"], ["Net customer growth", m.netGrowth, "customers"],
      ["Customer acquisition cost", m.cac, "USD"], ["Customer lifetime value", m.ltv, "USD"], ["LTV-to-CAC ratio", m.ltvCac, "ratio"], ["CAC payback period", m.payback, "months"],
      ["Estimated customer lifespan", m.lifespan, "months"], ["Break-even customers", m.breakEven ? m.breakEven.customers : null, "customers"],
      ["Estimated revenue earned during the month", m.earnedRevenue, "USD"]].forEach(function (r) { rows.push(["Customer economics", r[0], r[1], r[2]]); });
    [["Financials, current (today's customers)", m.current], ["Financials, projected month-end", m.projected]].forEach(function (g) {
      var f = g[1];
      [["Paying customers", f.customers, "customers"], ["Recurring revenue", f.revenue, "USD"], ["Cost of goods sold", f.cogs, "USD"], ["Gross profit", f.grossProfit, "USD"],
        ["Marketing expenses", f.marketing, "USD"], ["Fixed operating costs", f.fixed, "USD"], ["Other operating expenses", f.other, "USD"],
        ["Operating profit", f.operatingProfit, "USD"], ["Operating profit margin", f.margin === null ? null : f.margin * 100, "percent"]].forEach(function (r) { rows.push([g[0], r[0], r[1], r[2]]); });
    });
    return csv(rows);
  }
  function forecastCSV(d) {
    var rows = [["Scenario", "Month", "Customers at start", "New customers", "Customers lost", "Customers at end", "Month-end recurring revenue", "Revenue earned in month", "Cost of goods sold",
      "Gross profit", "Marketing", "Fixed costs", "Other expenses", "Operating expenses", "Operating profit", "Cumulative operating profit"]];
    d.series.forEach(function (s) {
      s.f.rows.forEach(function (r) {
        rows.push([s.name, r.month, r.startCust, r.newCust, r.lost, r.endCust, r.mrr, r.revenue, r.cogs, r.grossProfit, r.marketing, r.fixed, r.other, r.opex, r.opProfit, r.cumProfit]);
      });
    });
    return csv(rows);
  }
  function scenarioCSV(d) {
    var c = d.cmp, rows = [["Section", "Item"].concat(c.names)];
    c.inputs.forEach(function (r) { rows.push(["Inputs", r.label].concat(r.raw)); });
    c.rows.forEach(function (r) { rows.push(["Results", r.label].concat(r.raw)); });
    return csv(rows);
  }

  /* ---------- report sections ---------- */
  function tbl(head, rows, cls) {
    return '<table class="rt ' + (cls || "") + '"><thead><tr>' + head.map(function (h, k) { return '<th scope="col"' + (k ? ' class="n"' : "") + ">" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr" + (r.cls ? ' class="' + r.cls + '"' : "") + "><th scope=\"row\">" + r.c[0] + "</th>" + r.c.slice(1).map(function (x) { return '<td class="n">' + x + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table>";
  }
  function summaryText(d) {
    var m = d.m, p = [];
    if (m.cac !== null) p.push(esc(d.st.name) + " is projected to win about " + fmt.num(m.newCust, 0) + " new customers a month at " + fmt.moneyAuto(m.cac) + " each.");
    else p.push(esc(d.st.name) + " has no customer acquisition modeled at the current settings.");
    if (m.ltvCac !== null) p.push("Each customer is expected to return " + fmt.moneyAuto(m.ltv) + " in lifetime gross profit, a LTV-to-CAC ratio of " + fmt.ratio(m.ltvCac) + (m.payback !== null ? " with CAC repaid in " + fmt.months(m.payback) : "") + ".");
    p.push("Projected month-end recurring revenue is " + M(m.projected.revenue) + " and projected operating profit is " + M(m.projected.operatingProfit) + " a month.");
    var top = d.adv.recs.filter(function (x) { return x.pri === "high" || x.pri === "medium"; })[0];
    if (top) p.push("The advisor\u2019s leading point is: " + esc(top.title.toLowerCase()) + ".");
    return p.join(" ");
  }
  function sInputs(d) {
    return tbl(["Input", "Value"], S.FIELDS.map(function (f) { return { c: [f.label, vt(f, d.i[f.id])] }; }));
  }
  function sMetrics(d) {
    var m = d.m, R = m.reasons, rows = [
      ["cac", m.cac !== null ? fmt.moneyAuto(m.cac) : "\u2014"], ["churn", fmt.num(d.i.churn, 1) + "%"], ["ltv", m.ltv !== null ? fmt.moneyAuto(m.ltv) : "\u2014"],
      ["ltvCac", m.ltvCac !== null ? fmt.ratio(m.ltvCac) : "\u2014"], ["payback", m.payback !== null ? fmt.months(m.payback) : "\u2014"],
      ["lifespan", m.lifespan !== null ? fmt.months(m.lifespan) : "No limit"], ["newCust", fmt.num(m.newCust, 1)], ["lost", fmt.num(m.churned, 1)], ["netGrowth", fmt.signed(m.netGrowth, 1)]];
    return tbl(["Metric", "Value", "How it is calculated"], rows.map(function (r) { var d2 = MET[r[0]]; return { c: [d2.label, r[1], esc(d2.formula)] }; }), "wide3");
  }
  function sFin(d) {
    var m = d.m, a = m.current, b = m.projected, be = m.breakEven;
    function row(l, x, y, c) { return { cls: c, c: [l, x, y] }; }
    return tbl(["Monthly run-rate", "Current<br><small>today\u2019s customers</small>", "Projected<br><small>month-end customers</small>"], [
      row("Paying customers", fmt.num(a.customers, 1), fmt.num(b.customers, 1)), row("Recurring revenue", M(a.revenue), M(b.revenue), "b"),
      row("Cost of goods sold", M(-a.cogs), M(-b.cogs)), row("Gross profit", M(a.grossProfit), M(b.grossProfit), "b"), row("Marketing expenses", M(-a.marketing), M(-b.marketing)),
      row("Fixed operating costs", M(-a.fixed), M(-b.fixed)), row("Other operating expenses", M(-a.other), M(-b.other)),
      row("Estimated operating profit", M(a.operatingProfit), M(b.operatingProfit), "b tot"), row("Operating profit margin", a.margin === null ? "\u2014" : fmt.pct(a.margin, 1), b.margin === null ? "\u2014" : fmt.pct(b.margin, 1))]) +
      '<p class="rn">Break-even customer count: <strong>' + (be ? fmt.num(be.customers, 0) : "not reachable at this price and margin") + "</strong>. Estimated revenue earned during the month: <strong>" + M(m.earnedRevenue) +
      "</strong> (between the current and projected figures). Each cost is counted once.</p>";
  }
  function sScen(d) {
    var c = d.cmp;
    if (!c || c.names.length < 2) return '<p class="rn">No alternative scenarios have been saved yet. Add them on the Scenario Comparison page and they will appear here.</p>';
    var changed = c.inputs.filter(function (r) { return r.changed; });
    return tbl(["Result, month-end run-rate"].concat(c.names.map(esc)), c.rows.map(function (r) { return { c: [r.label].concat(r.text) }; })) +
      "<h4>What differs between scenarios</h4>" + (changed.length ? tbl(["Input"].concat(c.names.map(esc)), changed.map(function (r) { return { c: [r.label].concat(r.text) }; })) : '<p class="rn">The scenarios use identical inputs.</p>') +
      (d.drift ? '<p class="rn">Note: the saved baseline differs from the numbers currently in the Growth Simulator, so the rest of this report may not match its first column.</p>' : "");
  }
  function sForecast(d) {
    var ser = d.series, base = ser[0].f;
    var chart = C.lineChart(ser.map(function (s) { return { name: s.name, cls: s.cls, values: s.f.rows.map(function (r) { return r.cumProfit; }) }; }),
      { zero: true, tick: function (v) { return fmt.moneyChart(v); }, tip: function (v) { return M(v); } });
    var legend = '<div class="legend-row">' + ser.map(function (s) { return '<span class="lg"><i class="sw ' + s.cls + '"></i>' + esc(s.name) + "</span>"; }).join("") + "</div>";
    function line(l, fn) { return { c: [l].concat(ser.map(fn)) }; }
    var sum = tbl(["Twelve-month view"].concat(ser.map(function (s) { return esc(s.name); })), [
      line("Paying customers, month 12", function (s) { return fmt.num(s.f.last.endCust, 0); }), line("Recurring revenue, month 12", function (s) { return M(s.f.last.mrr); }),
      line("Revenue earned, 12 months", function (s) { return M(s.f.totals.revenue); }), line("Gross profit, 12 months", function (s) { return M(s.f.totals.grossProfit); }),
      line("Operating profit, 12 months", function (s) { return M(s.f.totals.opProfit); }), line("Lowest cumulative profit", function (s) { return M(s.f.lowestCum) + (s.f.lowestCum < 0 ? " (month " + s.f.lowestCumMonth + ")" : ""); }),
      line("First profitable month", function (s) { return s.f.firstProfitMonth === null ? "Not within 12 months" : "Month " + s.f.firstProfitMonth; })]);
    var monthly = tbl(["Month", "Customers at end", "Month-end revenue", "Revenue earned", "Gross profit", "Operating expenses", "Operating profit", "Cumulative profit"], base.rows.map(function (r) {
      return { c: [r.month, fmt.num(r.endCust, 1), M(r.mrr), M(r.revenue), M(r.grossProfit), M(r.opex), M(r.opProfit), M(r.cumProfit)] };
    }), "mt");
    return "<h4>Cumulative operating profit</h4>" + chart + legend + sum + "<h4>Month by month: " + esc(ser[0].name) + "</h4>" + monthly +
      '<p class="rn">Month-end recurring revenue is customers at month end \u00d7 price. Revenue earned uses the average of starting and ending customers, and profit is built from revenue earned.</p>';
  }
  function sRecs(d) {
    var PRI = G.advisor.priorities, CATS = G.advisor.categories;
    return '<p class="rn">Generated by a rule-based advisor (fixed if-then rules, not generative AI). Impact figures are illustrative estimates from the model, not guarantees.</p>' +
      d.adv.recs.map(function (x, k) {
        var imp = x.changes ? G.advisor.impact(d.i, x.changes) : null;
        return '<div class="rrec"><h4>' + (k + 1) + ". " + x.title + ' <span class="rtag">' + CATS[x.cat] + ", " + PRI[x.pri][1].toLowerCase() + "</span></h4>" +
          "<p><strong>What is happening.</strong> " + x.what + "</p><p><strong>Why it matters.</strong> " + x.why + "</p><p><strong>What to consider.</strong> " + x.next + "</p>" +
          (imp ? "<p><strong>Illustrative impact.</strong> " + x.test + ": operating profit over the next 12 months would change by " + (imp.d12 >= 0 ? "+" : "") + M(imp.d12) + " if it works.</p>" : "") + "</div>";
      }).join("");
  }
  function sAssump() {
    var pre = G.scenarios.presets().map(function (p) { return "<li><strong>" + p.name + ".</strong> " + p.caveat + "</li>"; }).join("");
    return "<ul>" +
      "<li><strong>One-month step, constant rates.</strong> Budget, cost per lead, conversion, price, churn, margin and costs stay at the entered values for all twelve months. Seasonality, discounts, refunds and taxes are not modeled.</li>" +
      "<li><strong>Customers.</strong> Churn applies to customers at the start of each month. People who join during a month do not churn in that month.</li>" +
      "<li><strong>Costs counted once.</strong> Cost of goods sold comes from gross margin; marketing, fixed and other operating expenses are separate lines. CAC counts marketing spend only.</li>" +
      "<li><strong>Current versus projected.</strong> Current uses today\u2019s customers; projected uses customers at the end of this month. Both are full-month run-rates, not cash. The forecast builds profit from revenue earned during each month.</li>" +
      "<li><strong>Lifetime value</strong> is price \u00d7 gross margin \u00f7 churn, assuming those stay constant. The 3\u00d7 LTV-to-CAC and 12-month payback markers are rules of thumb, not laws.</li>" +
      "<li><strong>Scenario presets</strong> use these assumptions, which can be edited:<ul>" + pre + "</ul></li>" +
      "<li><strong>Limits.</strong> Estimates come from a simple model and are not predictions or financial advice. Real results depend on whether changes can be achieved and on how customers respond.</li></ul>";
  }

  function sheet() {
    var d = data, n = 0;
    function sec(key, h, body) { if (!opts.sec[key]) return ""; n++; return '<section class="rsec"><h3>' + n + ". " + h + "</h3>" + body + "</section>"; }
    var m = d.m, kp = [["LTV-to-CAC", m.ltvCac !== null ? fmt.ratio(m.ltvCac) : "\u2014"], ["CAC payback", m.payback !== null ? fmt.months(m.payback) : "\u2014"],
      ["Month-end revenue", M(m.projected.revenue)], ["Month-end profit", M(m.projected.operatingProfit)]];
    return '<header class="rhead"><p class="rbrand">GroundUpGrowth</p><h2>' + esc(title()) + "</h2><p class=\"rmeta\">" + esc(dateStr(new Date())) + (opts.by.trim() ? " \u00b7 Prepared by " + esc(opts.by.trim()) : "") +
      (d.st.mode === "demo" ? " \u00b7 Uses fictional demo data" : "") + "</p></header>" +
      '<section class="rsec"><h3>Summary</h3><p>' + summaryText(d) + '</p><div class="rkpi">' + kp.map(function (k) { return "<div><span>" + k[0] + "</span><b>" + k[1] + "</b></div>"; }).join("") + "</div></section>" +
      sec("inputs", "Business inputs", sInputs(d)) + sec("metrics", "Key performance metrics", sMetrics(d)) + sec("financials", "Financial projections", sFin(d)) +
      sec("scenarios", "Scenario comparison", sScen(d)) + sec("forecast", "Growth forecast", sForecast(d)) + sec("recs", "Strategic recommendations", sRecs(d)) +
      sec("assumptions", "Modeling assumptions", sAssump()) +
      '<footer class="rfoot">Created with GroundUpGrowth, a free tool that runs entirely in your browser. Figures are estimates for planning and discussion, not financial advice.</footer>';
  }

  function paint() { var el = document.getElementById("report-sheet"); if (el) { U.closePop(false); el.innerHTML = sheet(); } }

  function render() {
    data = gather();
    var hasScen = data.cmp && data.cmp.names.length > 1;
    root.innerHTML = '<header class="page-head no-print"><h1 id="page-title" tabindex="-1">Reports</h1>' +
      '<p class="lede">A printable strategy report built from your current numbers, plus CSV exports. Choose what to include, then print or save it as a PDF.</p></header>' +
      '<article class="card report-controls no-print"><div class="rc-grid"><div class="rc-fields">' +
      '<label class="fld"><span>Report title</span><input id="rp-title" type="text" maxlength="90" placeholder="' + esc(S.get().name) + ' growth strategy report" value="' + esc(opts.title) + '"></label>' +
      '<label class="fld"><span>Prepared by (optional)</span><input id="rp-by" type="text" maxlength="60" value="' + esc(opts.by) + '"></label></div>' +
      '<fieldset class="rc-sections"><legend>Include</legend>' + SECS.map(function (s) {
        return '<label class="lg"><input type="checkbox" data-rp="' + s[0] + '"' + (opts.sec[s[0]] ? " checked" : "") + "><span>" + s[1] + "</span></label>";
      }).join("") + '</fieldset></div><div class="hero-actions"><button type="button" class="btn primary" data-rp-act="print">Print or save as PDF</button>' +
      '<button type="button" class="btn" data-rp-act="csv-metrics">Download metrics (CSV)</button><button type="button" class="btn" data-rp-act="csv-forecast">Download forecast (CSV)</button>' +
      '<button type="button" class="btn" data-rp-act="csv-scen"' + (hasScen ? "" : " disabled") + ">Download scenarios (CSV)</button></div>" +
      '<p class="note">In the print window, choose \u201cSave as PDF\u201d as the destination. The report is the white page below. ' + (hasScen ? "" : "The scenario CSV unlocks once you have saved at least one alternative strategy. ") +
      "If your browser blocks downloads or printing in an embedded preview, open the site directly.</p></article>" +
      '<article class="report" id="report-sheet" aria-label="Strategy report preview"></article>';
    paint();
  }

  function onClick(e) {
    if (!root) return;
    var b = e.target.closest ? e.target.closest("[data-rp-act]") : null;
    if (!b || !root.contains(b)) return;
    var act = b.getAttribute("data-rp-act");
    data = gather();
    if (act === "print") {
      var old = document.title; document.title = title();
      var restore = function () { document.title = old; window.removeEventListener("afterprint", restore); };
      window.addEventListener("afterprint", restore); setTimeout(restore, 60000);
      window.print();
    } else if (act === "csv-metrics") { download("groundupgrowth-metrics-" + slug() + "-" + stamp() + ".csv", metricsCSV(data)); U.toast("Metrics CSV downloaded."); }
    else if (act === "csv-forecast") { download("groundupgrowth-forecast-" + slug() + "-" + stamp() + ".csv", forecastCSV(data)); U.toast("Forecast CSV downloaded."); }
    else if (act === "csv-scen" && data.cmp) { download("groundupgrowth-scenarios-" + slug() + "-" + stamp() + ".csv", scenarioCSV(data)); U.toast("Scenarios CSV downloaded."); }
  }
  function onInput(e) {
    if (!root || !root.contains(e.target)) return;
    if (e.target.id === "rp-title") { opts.title = e.target.value; paint(); }
    else if (e.target.id === "rp-by") { opts.by = e.target.value; paint(); }
  }
  function onChange(e) {
    var t = e.target;
    if (root && root.contains(t) && t.hasAttribute && t.hasAttribute("data-rp")) { opts.sec[t.getAttribute("data-rp")] = t.checked; paint(); }
  }

  G.views.reports = {
    mount: function (r) {
      root = r;
      if (!bound) { document.addEventListener("click", onClick); document.addEventListener("input", onInput); document.addEventListener("change", onChange); bound = true; }
      render();
    },
    update: function () {}
  };
})(window.GUG = window.GUG || {});

/* GroundUpGrowth: Growth Forecast. Twelve-month projection for the saved baseline and
   alternatives from Scenario Comparison (or the live simulator if nothing is saved). */
(function (G) {
  "use strict";
  var fmt = G.fmt, S = G.state, U = G.ui, Mdl = G.model, C = G.charts, esc = fmt.esc;
  var root = null, bound = false, series = [], hidden = {}, metricId = "op", tableIdx = 0;

  var METRICS = [
    { id: "cust", label: "Paying customers (month-end)", get: function (r) { return r.endCust; }, zero: false, type: "num",
      desc: "Customers at the end of each month: start of month, plus new customers, minus customers lost." },
    { id: "new", label: "New customers acquired", get: function (r) { return r.newCust; }, zero: true, type: "num",
      desc: "Marketing budget \u00f7 cost per lead \u00d7 conversion rate. It stays constant because the inputs do." },
    { id: "lost", label: "Customers lost to churn", get: function (r) { return r.lost; }, zero: true, type: "num",
      desc: "Churn rate \u00d7 customers at the start of the month. It grows as the customer base grows." },
    { id: "mrr", label: "Month-end recurring revenue", get: function (r) { return r.mrr; }, zero: false, type: "money",
      desc: "Customers at month end \u00d7 price: the monthly billing rate you are heading into, not revenue earned." },
    { id: "rev", label: "Revenue earned in the month", get: function (r) { return r.revenue; }, zero: false, type: "money",
      desc: "Price \u00d7 the average of starting and ending customers, assuming people join and leave evenly through the month." },
    { id: "gp", label: "Gross profit", get: function (r) { return r.grossProfit; }, zero: true, type: "money",
      desc: "Revenue earned in the month \u00d7 gross margin." },
    { id: "opex", label: "Operating expenses", get: function (r) { return r.opex; }, zero: true, type: "money",
      desc: "Marketing + fixed + other operating costs. Cost of goods sold is already inside gross profit, so it is not repeated here." },
    { id: "op", label: "Operating profit", get: function (r) { return r.opProfit; }, zero: true, type: "money",
      desc: "Gross profit minus operating expenses, built from revenue earned in the month." },
    { id: "cum", label: "Cumulative operating profit", get: function (r) { return r.cumProfit; }, zero: true, type: "money",
      desc: "Running total of monthly operating profit. A dip below zero shows how long it takes to earn back early losses." }
  ];
  function metric(id) { return METRICS.filter(function (m) { return m.id === id; })[0]; }
  function show(type, v) { return type === "money" ? fmt.money(v) : fmt.num(v, type === "num" ? 1 : 0); }
  function tick(type, v) { return type === "money" ? fmt.moneyChart(v) : fmt.num(v, 0); }

  function build() {
    var sc = G.scenarios ? G.scenarios.get() : { baseline: null, alts: [] }, list = [];
    if (sc.baseline) list.push({ name: "Baseline", inputs: sc.baseline.inputs, saved: true });
    else list.push({ name: "Current simulator", inputs: S.get().inputs, saved: false });
    sc.alts.forEach(function (a) { list.push({ name: a.name, inputs: a.inputs }); });
    list.forEach(function (s, i) { s.cls = "s" + i; s.f = Mdl.forecast(s.inputs, 12); });
    return list;
  }

  function legend() {
    return '<fieldset class="legend-row"><legend class="sr-only">Scenarios to show</legend>' + series.map(function (s, i) {
      return '<label class="lg"><input type="checkbox" data-fc="' + i + '"' + (hidden[i] ? "" : " checked") + '><i class="sw ' + s.cls + '"></i><span>' + esc(s.name) + "</span></label>";
    }).join("") + "</fieldset>";
  }

  function chartHTML() {
    var m = metric(metricId), shown = series.filter(function (s, i) { return !hidden[i]; });
    var data = shown.map(function (s) { return { name: s.name, cls: s.cls, values: s.f.rows.map(m.get) }; });
    return '<div class="chart-head"><h3>' + m.label + "</h3>" + legend() + "</div>" +
      C.lineChart(data, { zero: m.zero, tick: function (v) { return tick(m.type, v); }, tip: function (v) { return show(m.type, v); } }) +
      '<p class="note">' + m.desc + (m.zero ? "" : " The vertical axis does not start at zero, so differences look larger than they are.") + " Hover or tab to a month for exact values.</p>";
  }

  /* ----- 12-month summary across scenarios ----- */
  var SUM = [
    { label: "Paying customers at month 12", better: 1, get: function (f) { return f.last.endCust; }, type: "num0" },
    { label: "Recurring revenue at month 12", better: 1, get: function (f) { return f.last.mrr; }, type: "money" },
    { label: "Revenue earned over 12 months", better: 1, get: function (f) { return f.totals.revenue; }, type: "money" },
    { label: "Gross profit over 12 months", better: 1, get: function (f) { return f.totals.grossProfit; }, type: "money" },
    { label: "Operating profit over 12 months", better: 1, get: function (f) { return f.totals.opProfit; }, type: "money" },
    { label: "Lowest cumulative profit", better: 1, get: function (f) { return f.lowestCum; }, type: "money", extra: function (f) { return f.lowestCum < 0 ? "in month " + f.lowestCumMonth : ""; } },
    { label: "First profitable month", better: -1, get: function (f) { return f.firstProfitMonth; }, type: "month" }
  ];
  function sv(r, v) {
    if (r.type === "month") return v === null ? "Not within 12 months" : "Month " + v;
    return r.type === "money" ? fmt.money(v) : fmt.num(v, 0);
  }
  function summaryHTML() {
    var head = '<tr><th scope="col">Twelve-month view</th>' + series.map(function (s, i) { return '<th scope="col"' + (i === 0 ? ' class="basecol"' : "") + ">" + esc(s.name) + "</th>"; }).join("") + "</tr>";
    var body = SUM.map(function (r) {
      var vals = series.map(function (s) { return r.get(s.f); });
      var nums = vals.map(function (v) { return v === null ? (r.type === "month" ? 99 : null) : v; });
      var good = nums.filter(fmt.isNum), best = null;
      if (good.length > 1 && Math.max.apply(null, good) - Math.min.apply(null, good) > 1e-9) best = r.better > 0 ? Math.max.apply(null, good) : Math.min.apply(null, good);
      return "<tr><th scope=\"row\">" + r.label + "</th>" + vals.map(function (v, i) {
        var n = nums[i], d = "", tone = "";
        if (i > 0 && fmt.isNum(n) && fmt.isNum(nums[0]) && r.type !== "month") {
          var diff = n - nums[0];
          if (Math.abs(diff) >= 0.5) { d = (diff > 0 ? "+" : "") + (r.type === "money" ? fmt.money(diff) : fmt.num(diff, 0)); tone = diff * r.better > 0 ? "good" : "bad"; }
        }
        var extra = r.extra ? r.extra(series[i].f) : "";
        return '<td class="' + (i === 0 ? "basecol " : "") + (best !== null && n === best ? "best" : "") + '"><span class="v">' + sv(r, v) + "</span>" +
          (extra ? '<span class="d">' + extra + "</span>" : "") + (d ? '<span class="d ' + tone + '">' + d + " vs baseline</span>" : "") + "</td>";
      }).join("") + "</tr>";
    }).join("");
    return '<div class="chart-scroll"><table class="cmp"><caption class="sr-only">Twelve-month summary by scenario</caption><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>";
  }

  /* ----- monthly table for one scenario ----- */
  function monthlyHTML() {
    var s = series[Math.min(tableIdx, series.length - 1)], f = s.f, T = f.totals;
    var c = function (v) { return "<td>" + fmt.money(v) + "</td>"; }, n = function (v) { return "<td>" + fmt.num(v, 1) + "</td>"; };
    var rows = f.rows.map(function (r) {
      return "<tr><th scope=\"row\">" + r.month + "</th>" + n(r.startCust) + n(r.newCust) + n(r.lost) + n(r.endCust) + c(r.mrr) + c(r.revenue) + c(r.grossProfit) + c(r.opex) + c(r.opProfit) + c(r.cumProfit) + "</tr>";
    }).join("");
    var tot = '<tr class="tot"><th scope="row">Total</th><td></td>' + n(T.newCust) + n(T.lost) + "<td></td><td></td>" + c(T.revenue) + c(T.grossProfit) + c(T.opex) + c(T.opProfit) + "<td></td></tr>";
    return '<div class="chart-scroll"><table class="cmp mt"><caption class="sr-only">Monthly forecast for ' + esc(s.name) + "</caption><thead><tr>" +
      ["Month", "Customers at start", "New", "Lost", "Customers at end", "Month-end recurring revenue", "Revenue earned", "Gross profit", "Operating expenses", "Operating profit", "Cumulative profit"]
        .map(function (h) { return '<th scope="col">' + h + "</th>"; }).join("") + "</tr></thead><tbody>" + rows + tot + "</tbody></table></div>";
  }

  function monthlyBlock() {
    var opts = series.map(function (s, i) { return '<option value="' + i + '"' + (i === tableIdx ? " selected" : "") + ">" + esc(s.name) + "</option>"; }).join("");
    return '<div class="chart-head"><h3>Month by month</h3><label class="selwrap">Scenario <select id="fc-table">' + opts + "</select></label></div>" + monthlyHTML();
  }

  function render() {
    series = build();
    var sc = G.scenarios.get();
    var note = sc.baseline ? "Showing your saved baseline and " + (sc.alts.length ? sc.alts.length + " alternative" + (sc.alts.length > 1 ? "s" : "") : "no alternatives yet") + " from Scenario Comparison."
      : "Showing the current simulator settings. Save a baseline in Scenario Comparison to add alternatives and compare them here.";
    var picker = METRICS.map(function (m) { return '<option value="' + m.id + '"' + (m.id === metricId ? " selected" : "") + ">" + m.label + "</option>"; }).join("");
    root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Growth Forecast</h1>' +
      '<p class="lede">Twelve months of customers, revenue and profit, projected from your inputs. ' + note + "</p></header>" +
      (sc.baseline ? "" : '<div class="hero-actions fc-cta"><a class="btn" href="#scenarios">Go to Scenario Comparison</a></div>') +
      '<article class="card"><div class="fc-controls"><label class="selwrap">Metric <select id="fc-metric">' + picker + '</select></label></div><div id="fc-chart">' + chartHTML() + "</div></article>" +
      '<section class="sec sc-sec" aria-labelledby="fc-sum-h"><div class="sec-head"><div><h2 id="fc-sum-h">Twelve-month summary</h2><p class="lede">Shaded cells mark the best result in each row.</p></div></div><article class="card flush">' + summaryHTML() + "</article></section>" +
      '<section class="sec sc-sec" aria-labelledby="fc-m-h"><h2 id="fc-m-h" class="sr-only">Monthly detail</h2><article class="card" id="fc-monthly">' + monthlyBlock() + "</article></section>" +
      '<article class="card prose"><h3>How this forecast works</h3><ul>' +
      "<li><strong>Constant rates.</strong> Budget, cost per lead, conversion, price, churn, margin and costs stay as entered for all twelve months. Real businesses change, so treat the lines as what happens if nothing changes.</li>" +
      "<li><strong>Customers.</strong> Each month: customers at the start + new customers \u2212 customers lost. Churn applies to customers at the start of the month, and people who join do not churn in the month they join.</li>" +
      "<li><strong>Two kinds of revenue.</strong> <em>Month-end recurring revenue</em> is customers at month end \u00d7 price, the rate you are billing going into the next month. <em>Revenue earned in the month</em> uses the average of starting and ending customers, assuming joins and cancellations are spread evenly. Gross and operating profit use revenue earned.</li>" +
      "<li><strong>Not the same as the Overview.</strong> The Overview shows profit as a full-month run-rate at month-end customers. The forecast uses revenue earned during the month, so month one is a little lower.</li>" +
      "<li><strong>Not cash.</strong> Cumulative profit is an accounting-style total. It ignores timing of payments, taxes and one-off items.</li>" +
      "<li><strong>No seasonality, discounts or refunds.</strong> And no change in cost per lead as spend grows, which can make bigger budgets look better here than in practice.</li></ul></article>";
  }

  function onChange(e) {
    var t = e.target;
    if (!root || !root.contains(t)) return;
    if (t.id === "fc-metric") { metricId = t.value; document.getElementById("fc-chart").innerHTML = chartHTML(); }
    else if (t.hasAttribute && t.hasAttribute("data-fc")) {
      hidden[t.getAttribute("data-fc")] = !t.checked;
      var vis = series.filter(function (s, i) { return !hidden[i]; }).length;
      if (!vis) { hidden[t.getAttribute("data-fc")] = false; }
      document.getElementById("fc-chart").innerHTML = chartHTML();
      var again = document.querySelector('[data-fc="' + t.getAttribute("data-fc") + '"]'); if (again) again.focus();
    } else if (t.id === "fc-table") {
      tableIdx = Number(t.value); document.getElementById("fc-monthly").innerHTML = monthlyBlock();
      document.getElementById("fc-table").focus();
    }
  }

  G.views.forecast = {
    mount: function (r) {
      root = r; hidden = {}; tableIdx = 0;
      if (!bound) { document.addEventListener("change", onChange); bound = true; }
      render();
    },
    update: function () {}
  };
})(window.GUG = window.GUG || {});

/* GroundUpGrowth: page views. Each view exposes mount(root) and update(). */
(function (G) {
  "use strict";
  var fmt = G.fmt, U = G.ui, C = G.charts, S = G.state, Mdl = G.model, MET = G.metrics;
  var esc = fmt.esc;
  var views = {};
  var financeView = "projected"; /* shared by Overview and Simulator */

  /* ---------- shared fragments ---------- */
  function databar(st) {
    if (st.mode === "demo") {
      return '<div class="databar"><div class="databar-text"><span class="pill">Demo company</span>' +
        "<p><strong>" + esc(st.name) + "</strong> is a fictional subscription business with realistic numbers. Change anything and every result recalculates.</p></div>" +
        '<div class="databar-actions"><button type="button" class="btn quiet" data-action="reset-demo">Reset to demo</button>' +
        '<button type="button" class="btn" data-action="use-own">Use my own numbers</button></div></div>';
    }
    return '<div class="databar own"><div class="databar-text"><span class="pill own">Your numbers</span>' +
      '<label class="namefield"><span>Business name</span><input id="biz-name" type="text" maxlength="60" value="' + esc(st.name) + '" autocomplete="off"></label></div>' +
      '<div class="databar-actions"><button type="button" class="btn quiet" data-action="reset-demo">Reset to demo</button></div></div>';
  }

  function section(id, title, lede, body, extra) {
    return '<section class="sec" aria-labelledby="' + id + '-h"><div class="sec-head"><div><h2 id="' + id + '-h">' + title + "</h2>" +
      '<p class="lede">' + lede + "</p></div>" + (extra || "") + "</div>" + body + "</section>";
  }

  function fig(s) { return '<b class="figure">' + s + "</b>"; }

  function narrative(m, st) {
    var p = [], i = m.inputs;
    if (m.cac !== null) {
      p.push("Each month, " + esc(st.name) + " wins about " + fig(fmt.num(m.newCust, 0) + " new customers") + " at " + fig(fmt.moneyAuto(m.cac)) + " each.");
    } else {
      p.push("At these settings no new customers are acquired. " + esc(m.funnelNote || m.reasons.cac || ""));
    }
    if (m.lifespan !== null) {
      p.push("Customers stay about " + fig(fmt.num(m.lifespan, 1) + " months") + " and are worth " + fig(fmt.moneyAuto(m.ltv)) + " in lifetime gross profit.");
    } else {
      p.push("With 0% churn customers never leave in this model, so lifetime value has no limit.");
    }
    if (m.ltvCac !== null) {
      var pb = m.payback !== null ? ", repaid in " + fig(fmt.months(m.payback)) : "";
      p.push("Every $1 of marketing is expected to return " + fig("$" + m.ltvCac.toFixed(2)) + " of lifetime gross profit" + pb + ".");
    }
    return p.join(" ");
  }

  function econTiles(m) {
    var i = m.inputs, R = m.reasons;
    return [
      { key: "cac", label: "Customer acquisition cost", value: m.cac !== null ? fmt.moneyAuto(m.cac) : "\u2014", note: m.cac !== null ? "Marketing budget \u00f7 new customers" : esc(R.cac) },
      { key: "churn", label: "Monthly customer churn", value: fmt.num(i.churn, 1) + "%", note: "Share of customers who cancel each month" },
      { key: "ltv", label: "Customer lifetime value", value: m.ltv !== null ? fmt.moneyAuto(m.ltv) : "\u2014", note: m.ltv !== null ? "Lifetime gross profit per customer" : esc(R.ltv) },
      { key: "ltvCac", label: "LTV-to-CAC ratio", value: m.ltvCac !== null ? fmt.ratio(m.ltvCac) : "\u2014", note: m.ltvCac !== null ? "Lifetime gross profit per $1 of CAC" : esc(R.ltvCac), chip: Mdl.status.ltvCac(m.ltvCac) },
      { key: "payback", label: "CAC payback period", value: m.payback !== null ? fmt.months(m.payback) : "\u2014", note: m.payback !== null ? "Time to earn back CAC" : esc(R.payback), chip: Mdl.status.payback(m.payback) },
      { key: "lifespan", label: "Estimated customer lifespan", value: m.lifespan !== null ? fmt.months(m.lifespan) : "No limit", note: m.lifespan !== null ? "1 \u00f7 monthly churn" : esc(R.lifespan) },
      { key: "newCust", label: "New customer acquisitions", value: fmt.num(m.newCust, 1), note: "From " + fmt.num(m.leads, 0) + " leads this month" },
      { key: "lost", label: "Customers lost to churn", value: fmt.num(m.churned, 1), note: "Out of " + fmt.num(i.customers, 0) + " at the start of the month" },
      { key: "netGrowth", label: "Net customer growth", value: fmt.signed(m.netGrowth, 1), note: m.growthRate === null ? "No existing customers to measure against" : fmt.signed(m.growthRate * 100, 1) + "% of the starting base", chip: Mdl.status.growth(m.netGrowth) }
    ].map(U.tile).join("");
  }

  function economicsBody(m) {
    return '<div class="tiles cols3">' + econTiles(m) + "</div>" +
      '<article class="card"><div class="split"><div><h3>Lifetime value against cost to acquire</h3>' + C.ltvCacBars(m) + "</div>" +
      "<div><h3>LTV-to-CAC ratio</h3>" + C.ratioMeter(m) + "</div></div></article>";
  }

  function plRow(label, key, a, b, cls, fmtFn) {
    fmtFn = fmtFn || function (x) { return fmt.money(x); };
    return '<tr class="' + (cls || "") + '"><th scope="row"><span>' + label + "</span>" + (key ? U.infoBtn(key) : "") + "</th><td>" + fmtFn(a) + "</td><td>" + fmtFn(b) + "</td></tr>";
  }

  function financeBody(m, view) {
    var cur = m.current, pro = m.projected, f = view === "current" ? cur : pro;
    var viewName = view === "current" ? "Current" : "Projected month-end";
    var be = m.breakEven, beVal, beNote;
    if (be === null) { beVal = "\u2014"; beNote = esc(m.reasons.breakEven); }
    else {
      beVal = fmt.num(be.customers, 0);
      beNote = be.gap > 0 ? fmt.num(be.gap, 0) + " more than the " + fmt.num(m.inputs.customers, 0) + " you have today"
        : be.gap < 0 ? fmt.num(-be.gap, 0) + " customers above break-even today" : "You are exactly at break-even today";
    }
    var tiles = [
      { key: "mrrNow", label: "Current monthly recurring revenue", value: fmt.money(cur.revenue), note: fmt.num(cur.customers, 0) + " customers today" },
      { key: "mrrProj", label: "Projected month-end recurring revenue", value: fmt.money(pro.revenue), note: fmt.num(pro.customers, 1) + " customers at month end" },
      { key: "opProfit", label: "Estimated operating profit", value: fmt.money(f.operatingProfit), note: viewName + " run-rate", chip: Mdl.status.profit(f.operatingProfit) },
      { key: "opMargin", label: "Operating profit margin", value: f.margin === null ? "\u2014" : fmt.pct(f.margin, 1), note: f.margin === null ? "No revenue, so no margin" : viewName + " run-rate" },
      { key: "breakEven", label: "Break-even customer count", value: beVal, note: beNote }
    ].map(U.tile).join("");

    var table = '<table class="pl"><caption class="sr-only">Monthly profit and loss at today\u2019s customers and at month-end customers</caption>' +
      '<thead><tr><th scope="col">Monthly run-rate</th><th scope="col" class="' + (view === "current" ? "on" : "") + '">Current<small>today\u2019s customers</small></th>' +
      '<th scope="col" class="' + (view === "projected" ? "on" : "") + '">Projected<small>month-end customers</small></th></tr></thead><tbody>' +
      plRow("Paying customers", null, cur.customers, pro.customers, "plain", function (x) { return fmt.num(x, 1); }) +
      plRow("Recurring revenue", "mrrNow", cur.revenue, pro.revenue, "strong") +
      plRow("Cost of goods sold", "cogs", -cur.cogs, -pro.cogs) +
      plRow("Gross profit", "grossProfit", cur.grossProfit, pro.grossProfit, "strong sub") +
      plRow("Marketing expenses", "marketingCost", -cur.marketing, -pro.marketing) +
      plRow("Fixed operating costs", "fixedCost", -cur.fixed, -pro.fixed) +
      plRow("Other operating expenses", "otherCost", -cur.other, -pro.other) +
      plRow("Estimated operating profit", "opProfit", cur.operatingProfit, pro.operatingProfit, "strong total") +
      plRow("Operating profit margin", "opMargin", cur.margin, pro.margin, "plain", function (x) { return x === null ? "\u2014" : fmt.pct(x, 1); }) +
      "</tbody></table>" +
      '<p class="note">Both columns are full-month run-rates at your planned marketing, fixed and other costs. <strong>Current</strong> uses today\u2019s customers; <strong>Projected</strong> uses the count at the end of this month. ' +
      "Each cost appears once: COGS comes from gross margin only, and marketing is not repeated inside it. " +
      "Revenue actually earned during the month falls between the two, at roughly <strong>" + fmt.money(m.earnedRevenue) + "</strong> if customers join and leave evenly " + U.infoBtn("earned") + "</p>";

    return '<div class="tiles five">' + tiles + "</div>" +
      '<div class="grid-2 wide-left"><article class="card"><h3>Where the money goes <span class="sub">' + viewName + "</span></h3>" + C.waterfall(m, view) + "</article>" +
      '<article class="card"><h3>Where revenue comes from <span class="sub">Projected month-end</span></h3>' + C.donut(m) + "</article></div>" +
      '<article class="card flush">' + table + "</article>";
  }

  function viewToggle(view) {
    return '<fieldset class="seg"><legend class="sr-only">Financial view</legend>' +
      '<label><input type="radio" name="fview" value="current"' + (view === "current" ? " checked" : "") + "><span>Current</span></label>" +
      '<label><input type="radio" name="fview" value="projected"' + (view === "projected" ? " checked" : "") + "><span>Projected month-end</span></label></fieldset>";
  }

  /* ================= WELCOME (landing) ================= */
  var ICON_ATTR = 'viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  var STEPS = [
    { n: "01.", t: "Run the numbers", d: "Input your business metrics to understand customer acquisition costs, customer lifetime value, revenue, retention, and profitability.",
      i: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01"/>' },
    { n: "02.", t: "Strategize", d: "Explore different growth scenarios, identify opportunities for improvement, and receive actionable strategic recommendations based on your business data.",
      i: '<path d="M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3z"/><path d="M9.5 19.5h5M10.5 22h3"/>' },
    { n: "03.", t: "Decide where to invest", d: "Compare potential outcomes and make more confident decisions about where to allocate your marketing budget, resources, and growth investments.",
      i: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>' }
  ];
  var MARBLE = '<svg class="marble" aria-hidden="true" focusable="false"><defs><filter id="marble-f" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.0016 0.0034" numOctaves="2" seed="11" result="a"/>' +
    '<feColorMatrix in="a" type="matrix" values="0 0 0 0 0.722  0 0 0 0 0.875  0 0 0 0 0.773  1 0 0 0 0"/>' +
    '<feComponentTransfer result="green"><feFuncA type="table" tableValues="0 0 0 0 0 0.25 1 0.25 0 0 0 0 0"/></feComponentTransfer>' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.0022 0.0041" numOctaves="2" seed="42" result="b"/>' +
    '<feColorMatrix in="b" type="matrix" values="0 0 0 0 0.953  0 0 0 0 0.761  0 0 0 0 0.812  1 0 0 0 0"/>' +
    '<feComponentTransfer result="pink"><feFuncA type="table" tableValues="0 0 0 0 0.25 1 0.25 0 0 0 0 0 0"/></feComponentTransfer>' +
    '<feMerge><feMergeNode in="green"/><feMergeNode in="pink"/></feMerge><feGaussianBlur stdDeviation="2.2"/></filter></defs>' +
    '<rect width="100%" height="100%" filter="url(#marble-f)"/></svg>';
  views.welcome = {
    mount: function (root) {
      root.innerHTML = '<div class="welcome">' + MARBLE +
        '<div class="w-wrap">' +
        '<header class="w-hero"><h1 id="page-title" tabindex="-1">GroundUpGrowth</h1>' +
        '<p class="w-tag">Save time. Calculate. Question. Strategize. Then, invest.</p></header>' +
        '<section class="w-intro" aria-labelledby="intro-h"><h2 id="intro-h">Smarter growth starts with understanding your numbers.</h2>' +
        "<p>GroundUpGrowth is a free, interactive growth strategy platform designed to help startups and small businesses understand their financial performance, explore marketing opportunities, and make more informed investment decisions.</p>" +
        "<p>No expensive software. No complicated spreadsheets. Just accessible, actionable business insights in minutes.</p></section>" +
        '<section class="w-how" aria-labelledby="how-h"><h2 id="how-h">How it works</h2><ol class="steps">' +
        STEPS.map(function (s) {
          return '<li class="step"><span class="step-icon"><svg ' + ICON_ATTR + ">" + s.i + "</svg></span><h3><span>" + s.n + "</span>" + s.t + "</h3><p>" + s.d + "</p></li>";
        }).join("") + "</ol></section>" +
        '<div class="w-cta"><a class="btn-cta" href="#simulator">Start Strategizing \u2192</a></div>' +
        '<footer class="w-foot">By: Alison J.</footer></div></div>';
    },
    update: function () {}
  };

  /* ================= OVERVIEW ================= */
  views.overview = {
    mount: function (root) { this.root = root; this.update(); },
    update: function () {
      var st = S.get(), m = Mdl.compute(st.inputs), root = this.root;
      U.closePop(false);
      root.innerHTML = databar(st) +
        '<header class="hero"><h1 id="page-title" tabindex="-1">' + esc(st.name) + "</h1>" +
        '<p class="hero-line">' + narrative(m, st) + "</p>" +
        '<div class="hero-actions"><button type="button" class="btn primary" data-action="goto" data-to="simulator">Adjust assumptions</button>' +
        '<button type="button" class="btn" data-action="goto" data-to="methodology">How it is calculated</button></div></header>' +
        section("flow", "Acquisition funnel", "How marketing spend becomes paying customers, and what churn takes back.",
          '<div class="grid-2"><article class="card"><h3>From budget to customers</h3>' + C.funnel(m) + "</article>" +
          '<article class="card"><h3>Customer movement this month</h3>' + C.movement(m) + "</article></div>") +
        section("econ", "Customer economics", "What a customer costs to win, and what they return.", economicsBody(m)) +
        section("fin", "Financial performance", "Today\u2019s run-rate next to where this month ends.", '<div id="fin-body">' + financeBody(m, financeView) + "</div>", viewToggle(financeView)) +
        '<p class="closing">Save time. Calculate. Question. Strategize. Then, invest.</p>';
    },
    setFinanceView: function (v) {
      financeView = v;
      var el = document.getElementById("fin-body");
      if (el) { U.closePop(false); el.innerHTML = financeBody(Mdl.compute(S.get().inputs), v); }
    }
  };

  /* ================= SIMULATOR ================= */
  function controlHTML(f) {
    var v = S.get().inputs[f.id], id = "in-" + f.id;
    var pre = f.unit === "$" ? '<span class="adorn">$</span>' : "";
    var post = f.unit === "%" ? '<span class="adorn">%</span>' : f.unit === "customers" ? '<span class="adorn post">customers</span>' : "";
    return '<div class="ctl" data-field="' + f.id + '">' +
      '<div class="ctl-top"><label for="' + id + '">' + f.label + "</label>" + U.infoBtn(f.info) + "</div>" +
      '<div class="ctl-row"><div class="num">' + pre + '<input id="' + id + '" type="text" inputmode="decimal" autocomplete="off" value="' + fmt.field(v, f.dec) + '" aria-describedby="' + id + '-hint ' + id + '-err">' + post + "</div>" +
      '<input class="range" type="range" min="' + f.smin + '" max="' + f.smax + '" step="' + f.step + '" value="' + fmt.clamp(v, f.smin, f.smax) + '" aria-label="' + f.label + ' slider"></div>' +
      '<p class="hint" id="' + id + '-hint">' + f.hint + "</p>" +
      '<p class="err" id="' + id + '-err" role="alert" hidden></p></div>';
  }

  function paintSlider(r, f, v) {
    r.value = String(fmt.clamp(v, f.smin, f.smax));
    var p = ((fmt.clamp(v, f.smin, f.smax) - f.smin) / (f.smax - f.smin)) * 100;
    r.style.setProperty("--p", p.toFixed(1) + "%");
  }

  function setErr(ctl, msg) {
    var e = ctl.querySelector(".err"), inp = ctl.querySelector(".num input");
    e.hidden = !msg; e.textContent = msg || "";
    inp.setAttribute("aria-invalid", msg ? "true" : "false");
    ctl.classList.toggle("invalid", !!msg);
  }

  function liveBar(m) {
    var p = m.projected, pst = Mdl.status.profit(p.operatingProfit);
    function cell(label, val, chip) { return '<div class="live-cell"><span>' + label + "</span><b>" + val + "</b>" + (chip ? U.chip(chip, true) : "") + "</div>"; }
    return '<div class="livebar" aria-label="Key results">' +
      cell("LTV-to-CAC", m.ltvCac !== null ? fmt.ratio(m.ltvCac) : "\u2014", Mdl.status.ltvCac(m.ltvCac)) +
      cell("CAC payback", m.payback !== null ? fmt.months(m.payback) : "\u2014", Mdl.status.payback(m.payback)) +
      cell("Month-end MRR", fmt.money(p.revenue)) +
      cell("Month-end profit", fmt.money(p.operatingProfit), pst) + "</div>";
  }

  function simResults(m) {
    var tiles = [
      { key: "cac", label: "Customer acquisition cost", value: m.cac !== null ? fmt.moneyAuto(m.cac) : "\u2014", note: m.cac !== null ? "Per new customer" : esc(m.reasons.cac) },
      { key: "ltv", label: "Customer lifetime value", value: m.ltv !== null ? fmt.moneyAuto(m.ltv) : "\u2014", note: m.ltv !== null ? "Gross profit per customer" : esc(m.reasons.ltv) },
      { key: "newCust", label: "New customers", value: fmt.num(m.newCust, 1), note: fmt.num(m.leads, 0) + " leads this month" },
      { key: "netGrowth", label: "Net customer growth", value: fmt.signed(m.netGrowth, 1), note: fmt.num(m.churned, 1) + " lost to churn", chip: Mdl.status.growth(m.netGrowth) },
      { key: "breakEven", label: "Break-even customers", value: m.breakEven ? fmt.num(m.breakEven.customers, 0) : "\u2014", note: m.breakEven ? (m.breakEven.gap > 0 ? fmt.num(m.breakEven.gap, 0) + " more needed" : "Already reached") : esc(m.reasons.breakEven) },
      { key: "lifespan", label: "Customer lifespan", value: m.lifespan !== null ? fmt.months(m.lifespan) : "No limit", note: m.lifespan !== null ? "1 \u00f7 churn" : esc(m.reasons.lifespan) }
    ].map(U.tile).join("");
    return '<div class="tiles three">' + tiles + "</div>" +
      '<article class="card"><h3>Acquisition funnel</h3>' + C.funnel(m) + "</article>" +
      '<article class="card"><h3>Customer movement this month</h3>' + C.movement(m) + "</article>" +
      '<article class="card"><h3>Where the money goes <span class="sub">Projected month-end</span></h3>' + C.waterfall(m, "projected") + "</article>" +
      '<p class="note">Want the full picture? The <a href="#overview">Overview</a> adds the profit and loss table, revenue mix and every customer metric.</p>';
  }

  views.simulator = {
    mount: function (root) {
      var self = this;
      this.root = root;
      this.shownMode = null;
      var groups = S.GROUPS.map(function (g) {
        return '<fieldset class="group"><legend>' + g.title + '</legend><p class="lede">' + g.lede + "</p>" +
          S.FIELDS.filter(function (f) { return f.group === g.id; }).map(controlHTML).join("") + "</fieldset>";
      }).join("");
      root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Growth Simulator</h1>' +
        '<p class="lede">Move a slider or type a number. Every result updates as you go.</p></header>' +
        '<div id="applied-slot"></div><div id="databar-slot"></div>' +
        '<div id="livebar-slot"></div><div class="sim"><form class="panel" id="sim-form" onsubmit="return false" novalidate aria-label="Strategy inputs">' + groups + "</form>" +
        '<div class="live" id="sim-results" aria-live="off"></div></div>';

      var form = document.getElementById("sim-form");
      form.addEventListener("input", function (e) {
        var t = e.target, ctl = t.closest(".ctl");
        if (!ctl) return;
        var f = S.byId(ctl.getAttribute("data-field"));
        if (t.type === "range") {
          var v = Number(t.value);
          S.setInput(f.id, f.int ? Math.round(v) : v);
          ctl.querySelector(".num input").value = fmt.field(S.get().inputs[f.id], f.dec);
          setErr(ctl, "");
          paintSlider(t, f, S.get().inputs[f.id]);
        } else {
          var n = fmt.parse(t.value), msg = S.check(f, n);
          setErr(ctl, msg);
          if (!msg) {
            S.setInput(f.id, n);
            paintSlider(ctl.querySelector(".range"), f, n);
          }
        }
      });
      form.addEventListener("focusout", function (e) {
        var t = e.target, ctl = t.closest ? t.closest(".ctl") : null;
        if (!ctl || t.type === "range") return;
        var f = S.byId(ctl.getAttribute("data-field"));
        t.value = fmt.field(S.get().inputs[f.id], f.dec); /* revert invalid text to the last valid value, tidy valid text */
        setErr(ctl, "");
      });
      form.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); e.target.blur && e.target.blur(); } });
      this.update();
    },
    update: function () {
      var st = S.get(), m = Mdl.compute(st.inputs), root = this.root;
      var ap = S.getApplied();
      document.getElementById("applied-slot").innerHTML = ap ? '<div class="applied" role="status"><p><strong>Scenario applied:</strong> ' + esc(ap.label) +
        '. The simulator is now using these numbers.</p><div class="databar-actions"><button type="button" class="btn" data-action="undo-apply">Restore my previous numbers</button><button type="button" class="btn quiet" data-action="dismiss-apply">Keep these</button></div></div>' : "";
      var slot = document.getElementById("databar-slot");
      if (this.shownMode !== st.mode) { slot.innerHTML = databar(st); this.shownMode = st.mode; }
      /* keep controls in sync when state changes elsewhere (reset, demo) */
      S.FIELDS.forEach(function (f) {
        var ctl = root.querySelector('.ctl[data-field="' + f.id + '"]');
        if (!ctl) return;
        var inp = ctl.querySelector(".num input");
        if (document.activeElement !== inp) { inp.value = fmt.field(st.inputs[f.id], f.dec); setErr(ctl, ""); }
        paintSlider(ctl.querySelector(".range"), f, st.inputs[f.id]);
      });
      U.closePop(false);
      document.getElementById("livebar-slot").innerHTML = liveBar(m);
      document.getElementById("sim-results").innerHTML = simResults(m);
    }
  };

  /* ================= METHODOLOGY ================= */
  views.methodology = {
    mount: function (root) {
      var defs = MET.GROUPS.map(function (g) {
        return "<h3>" + g.title + '</h3><div class="defs">' + g.keys.map(function (k) {
          var d = MET[k];
          return '<article class="def"><h4>' + d.label + "</h4><p>" + d.plain + '</p><dl><dt>Formula</dt><dd>' + d.formula + "</dd><dt>Why it matters</dt><dd>" + d.why + "</dd></dl></article>";
        }).join("") + "</div>";
      }).join("");
      root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Methodology</h1>' +
        '<p class="lede">Every number on this site comes from the formulas below. Nothing is estimated by a hidden model, and everything runs in your browser.</p></header>' +
        '<article class="card prose"><h3>How the model works</h3><ul>' +
        "<li><strong>One-month step.</strong> Rates are applied to the customers you have at the start of the month. Customers who join this month do not churn in the same month.</li>" +
        "<li><strong>Costs counted once.</strong> Cost of goods sold comes from gross margin. Marketing, fixed and other operating expenses are separate lines, so nothing is deducted twice.</li>" +
        "<li><strong>Current versus projected.</strong> Current figures use today\u2019s customers. Projected figures use the customer count at the end of this month. Both are full-month run-rates, not cash received.</li>" +
        "<li><strong>CAC uses marketing spend only.</strong> If sales salaries or agency fees belong in acquisition, include them in the marketing budget.</li>" +
        "<li><strong>LTV uses gross profit.</strong> It is price \u00d7 gross margin \u00f7 churn, which assumes price, margin and churn stay constant.</li></ul></article>" +
        '<section class="sec"><h2>Metric definitions</h2>' + defs + "</section>" +
        '<section class="sec"><h2>How each tool works</h2>' +
        '<article class="card prose"><h3>Scenario Comparison</h3><p>Saves a snapshot of your simulator inputs as the baseline, then runs up to three alternatives through the same model. Quick-start presets use these assumptions, all of which you can edit:</p><ul>' +
        G.scenarios.presets().map(function (p) { return "<li><strong>" + p.name + ".</strong> " + p.caveat + "</li>"; }).join("") + "</ul></article>" +
        '<article class="card prose"><h3>Growth Forecast</h3><ul>' +
        "<li>Each month: end customers = start + new \u2212 lost, with churn applied to the start-of-month count.</li>" +
        "<li>Month-end recurring revenue = end customers \u00d7 price. Revenue earned = price \u00d7 the average of start and end customers.</li>" +
        "<li>Gross profit = revenue earned \u00d7 gross margin. Operating profit = gross profit \u2212 marketing \u2212 fixed \u2212 other. Cumulative profit is the running total.</li>" +
        "<li>All inputs are held constant for the twelve months, and cumulative profit is not a cash forecast.</li></ul></article>" +
        '<article class="card prose"><h3>Goal Planner</h3><ul>' +
        "<li><strong>One change at a time.</strong> For each input, the model is run across its whole allowed range to find the value closest to today\u2019s that meets the goal. Inputs that do not affect the goal are listed rather than shown.</li>" +
        "<li><strong>Realistic limits</strong> used to label results and build the combined plan: marketing budget up to +100%, cost per lead \u221230%, conversion +50%, price +25%, churn \u221240%, gross margin +10 points, fixed and other costs \u221225%. These are rules of thumb.</li>" +
        "<li><strong>Combined plan.</strong> Moves every helpful input the same fraction of the way to its limit and finds the smallest fraction that reaches the goal. Up to the limit is labeled realistic, up to double a stretch, beyond that unlikely or not reachable.</li></ul></article>" +
        '<article class="card prose"><h3>Strategic Advisor</h3><p>A rule-based advisor, not generative AI. Fixed if-then rules read your numbers; the impact of each suggestion is the same model re-run with the change. Main thresholds:</p><ul>' +
        "<li>Profitability: operating loss is high priority; a margin under 10% is thin.</li>" +
        "<li>Acquisition: LTV-to-CAC under 1\u00d7 is high priority, under 3\u00d7 is below the rule of thumb, and 3\u00d7 or more is efficient.</li>" +
        "<li>Retention: monthly churn of 8% or more is high, 5% or more is worth attention, 3% or more is worth considering.</li>" +
        "<li>Marketing: room to invest when LTV-to-CAC is 3\u00d7 or more with payback within 12 months; cut back when under 1\u00d7.</li>" +
        "<li>Sustainability: no profitable month in twelve is high priority; a cumulative dip below zero or operating costs above 60% of gross profit are flagged.</li>" +
        "<li>Growth: net growth at or below zero is high priority; a customer ceiling (new customers \u00f7 churn) under 20% above today is flagged.</li></ul></article>" +
        '<article class="card prose"><h3>Reports and exports</h3><p>The report is built in your browser from the same model, and you save it as a PDF through your browser\u2019s print dialog. CSV files contain raw numbers; text fields that start with a formula character are neutralised so spreadsheets do not run them.</p></article></section>' +
        '<article class="card prose"><h3>Limits to keep in mind</h3><ul>' +
        "<li>Real customers do not churn at a constant rate. Early cancellations are usually higher, so treat lifespan and LTV as estimates.</li>" +
        "<li>The 3\u00d7 LTV-to-CAC and 12-month payback markers are common rules of thumb, not laws. The right level depends on your funding and growth goals.</li>" +
        "<li>Conversion rates and cost per lead change as you spend more. The model holds them constant, so large budget increases will usually look better here than they do in practice.</li>" +
        "<li>Seasonality, discounts, taxes and refunds are not modeled.</li></ul></article>" +
        '<article class="card prose"><h3>Privacy</h3><p>Your inputs are stored in this browser\u2019s local storage so they are still here next time. They are never sent to a server, and the site uses no analytics, accounts or paid services.</p></article>';
    },
    update: function () {}
  };

  G.views = views;
})(window.GUG = window.GUG || {});

/* GroundUpGrowth: Strategic Advisor.
   A RULE-BASED advisor, not generative AI. Fixed if-then rules read the inputs and metrics,
   write the explanation, and quantify each suggestion by re-running the same model with the
   suggested change. Impacts are illustrative estimates, never guarantees. */
(function (G) {
  "use strict";
  var fmt = G.fmt, S = G.state, U = G.ui, Mdl = G.model, esc = fmt.esc, M = fmt.money;
  var root = null, bound = false, result = null, byId = {};

  var CATS = { profit: "Profitability", acq: "Customer acquisition", ret: "Customer retention", price: "Pricing",
    mkt: "Marketing investment", sust: "Financial sustainability", growth: "Growth opportunities" };
  var CAT_ORDER = ["profit", "acq", "ret", "price", "mkt", "sust", "growth"];
  var PRI = { high: 3, medium: 2, low: 1, positive: 0 };
  var PRI_UI = { high: ["bad", "High priority"], medium: ["warn", "Worth attention"], low: ["neutral", "Worth considering"], positive: ["good", "A strength"] };

  function rf(id, v) { var f = S.byId(id), p = Math.pow(10, f.dec); return fmt.clamp(Math.round(v * p) / p, f.min, f.max); }
  function vt(f, v) { return f.unit === "$" ? fmt.money(v, f.dec) : f.unit === "%" ? fmt.num(v, f.dec) + "%" : fmt.num(v, 0); }
  function pc(x) { return fmt.pct(x, 1); }

  /* Build a rounded change set, keeping only fields that really change. */
  function ch(i, o) {
    var r = {};
    Object.keys(o).forEach(function (k) { var v = rf(k, o[k]); if (v !== i[k]) r[k] = v; });
    return Object.keys(r).length ? r : null;
  }

  /* ---------- impact: same model, before and after ---------- */
  function impact(i, changes, focus) {
    var after = Object.assign({}, i, changes), m0 = Mdl.compute(i), m1 = Mdl.compute(after), f0 = Mdl.forecast(i, 12), f1 = Mdl.forecast(after, 12);
    var T = {
      ltvcac: { l: "LTV-to-CAC ratio", a: m0.ltvCac, b: m1.ltvCac, t: "ratio", s: 1 },
      ltv: { l: "Customer lifetime value", a: m0.ltv, b: m1.ltv, t: "auto", s: 1 },
      cac: { l: "Customer acquisition cost", a: m0.cac, b: m1.cac, t: "auto", s: -1 },
      payback: { l: "CAC payback period", a: m0.payback, b: m1.payback, t: "months", s: -1 },
      cust12: { l: "Paying customers at month 12", a: f0.last.endCust, b: f1.last.endCust, t: "num", s: 1 },
      mrr12: { l: "Recurring revenue at month 12", a: f0.last.mrr, b: f1.last.mrr, t: "money", s: 1 },
      opnow: { l: "Operating profit, month-end run-rate", a: m0.projected.operatingProfit, b: m1.projected.operatingProfit, t: "money", s: 1 },
      op12: { l: "Operating profit over 12 months", a: f0.totals.opProfit, b: f1.totals.opProfit, t: "money", s: 1 },
      low: { l: "Lowest cumulative profit", a: f0.lowestCum, b: f1.lowestCum, t: "money", s: 1 }
    };
    function show(t, v) { if (!fmt.isNum(v)) return "\u2014"; return t === "ratio" ? fmt.ratio(v) : t === "auto" ? fmt.moneyAuto(v) : t === "months" ? fmt.months(v) : t === "num" ? fmt.num(v, 0) : fmt.money(v); }
    function delta(t, d) {
      var s = t === "ratio" ? (d < 0 ? fmt.MINUS : "+") + Math.abs(d).toFixed(1) + "\u00d7" : t === "months" ? fmt.signed(d, 1) + " mo" : t === "num" ? fmt.signed(d, 0) : (d > 0 ? "+" : "") + (t === "auto" ? fmt.moneyAuto(d) : fmt.money(d));
      return /^[+\u2212]?\$?0(\.0+)?( mo|\u00d7)?$/.test(s) ? "no change" : s;
    }
    var rows = (focus || ["ltvcac", "payback", "mrr12", "op12"]).map(function (k) {
      var r = T[k], d = fmt.isNum(r.a) && fmt.isNum(r.b) ? r.b - r.a : null, txt = d === null ? "" : delta(r.t, d);
      return '<tr><th scope="row">' + r.l + "</th><td>" + show(r.t, r.a) + "</td><td><strong>" + show(r.t, r.b) + '</strong></td><td class="' +
        (txt && txt !== "no change" ? (d * r.s > 0 ? "good" : "bad") : "") + '">' + txt + "</td></tr>";
    }).join("");
    return { after: after, rows: rows, d12: f1.totals.opProfit - f0.totals.opProfit, m0: m0, m1: m1, f0: f0, f1: f1 };
  }

  /* ---------- the rules ---------- */
  function analyze(i) {
    var m = Mdl.compute(i), f = Mdl.forecast(i, 12), recs = [];
    var pr = m.projected, op = pr.operatingProfit, gp = pr.grossProfit, opex = pr.totalOpex, r = m.ltvCac;
    function add(o) { recs.push(o); }

    /* PROFITABILITY */
    if (op < -0.5) {
      var be = m.breakEven;
      add({ cat: "profit", pri: "high", title: "The business is operating at a loss",
        what: "At month end your projected operating result is " + M(op) + " a month" + (pr.margin !== null ? " (" + pc(pr.margin) + " of revenue)" : "") + ". Gross profit of " + M(gp) + " does not cover operating costs of " + M(opex) + ": marketing " + M(i.budget) + ", fixed " + M(i.fixed) + " and other " + M(i.other) + ".",
        why: "Spending more than you earn each month means the business is living on savings or outside funding. The size of the gap is the number to close.",
        next: be ? "Three levers close a gap: cut costs, lift price or margin, or add customers. At today\u2019s price and margin you need about " + fmt.num(be.customers, 0) + " paying customers to break even, against " + fmt.num(i.customers, 0) + " now." : "At this price and margin each customer earns no gross profit, so adding customers cannot fix the loss. Price or margin has to change first.",
        changes: (i.fixed + i.other) > 0 ? ch(i, { fixed: i.fixed * 0.85, other: i.other * 0.85 }) : ch(i, { price: i.price * 1.1 }),
        test: "Trimming fixed and other costs by 15%", focus: ["opnow", "op12", "low", "ltvcac"] });
    } else if (pr.margin !== null && pr.margin < 0.1) {
      add({ cat: "profit", pri: "medium", title: "Profit margin is thin",
        what: "You are profitable at month end (" + M(op) + " a month), but the margin is only " + pc(pr.margin) + ".",
        why: "A thin margin leaves little room for a bad month. A small rise in churn or cost per lead could push the business into a loss.",
        next: "Look for margin you can add without hurting customers, such as supplier costs, delivery costs or small price changes. Even a few points of gross margin make a visible difference.",
        changes: ch(i, { gm: i.gm + 3 }), test: "Lifting gross margin by 3 points", focus: ["opnow", "op12", "ltvcac", "payback"] });
    } else {
      add({ cat: "profit", pri: "positive", title: "Profitability looks healthy",
        what: "Projected operating profit is " + M(op) + " a month" + (pr.margin !== null ? ", a margin of " + pc(pr.margin) : "") + ".",
        why: "A real margin gives you room to invest in growth and to absorb surprises.",
        next: "Protect it: when you try growth ideas, check that profit still holds up, which the Scenario Comparison page makes easy.", changes: null });
    }

    /* CUSTOMER ACQUISITION */
    if (m.cac === null) {
      add({ cat: "acq", pri: "medium", title: "No customer acquisition is being modeled",
        what: m.reasons.cac, why: "Without new customers the base can only shrink through churn.",
        next: "Enter a marketing budget, cost per lead and conversion rate in the Growth Simulator to see what acquisition would cost and return.", changes: null });
    } else if (r === null) {
      add({ cat: "acq", pri: "low", title: "Lifetime value has no limit at 0% churn",
        what: "Churn is 0%, so the model assumes customers never leave and the LTV-to-CAC ratio cannot be calculated.",
        why: "No real business keeps every customer forever, so acquisition efficiency looks better than it is.",
        next: "Test a realistic churn rate (even 1% to 2% a month) to judge whether your CAC of " + fmt.moneyAuto(m.cac) + " is sustainable.", changes: null });
    } else if (r < 1) {
      add({ cat: "acq", pri: "high", title: "Each new customer costs more than they return",
        what: "CAC is " + fmt.moneyAuto(m.cac) + " but a customer is expected to return only " + fmt.moneyAuto(m.ltv) + " in lifetime gross profit, a ratio of " + fmt.ratio(r) + (m.payback !== null ? ", with payback of " + fmt.months(m.payback) : "") + ".",
        why: "Below 1\u00d7 every customer you win loses money over their lifetime, so spending more on acquisition makes things worse.",
        next: "Raise conversion or lower cost per lead to bring CAC down, or raise price, margin or retention to lift lifetime value. Fix this before scaling spend.",
        changes: ch(i, { conv: i.conv * 1.25 }), test: "Converting 25% more leads (which cuts CAC by 20%)", focus: ["cac", "ltvcac", "payback", "op12"] });
    } else if (r < 3) {
      add({ cat: "acq", pri: "medium", title: "Acquisition efficiency is below the 3\u00d7 rule of thumb",
        what: "Each $1 of CAC is expected to return " + fmt.ratio(r) + " in lifetime gross profit (CAC " + fmt.moneyAuto(m.cac) + ", LTV " + fmt.moneyAuto(m.ltv) + ")" + (m.payback !== null ? ", repaid in " + fmt.months(m.payback) : "") + ".",
        why: "Customers are worth more than they cost, but with little cushion. A rule of thumb treats 3\u00d7 or more as healthy, because the ratio ignores support costs and the risk that retention or conversion slip.",
        next: "Conversion is often the cheapest lever: better onboarding, offers and follow-up lower CAC without raising spend. Cost per lead and retention are the other two.",
        changes: ch(i, { conv: i.conv * 1.25 }), test: "Converting 25% more leads", focus: ["cac", "ltvcac", "payback", "op12"] });
    } else {
      add({ cat: "acq", pri: "positive", title: "Acquisition is efficient",
        what: "Each $1 of CAC is expected to return " + fmt.ratio(r) + " in lifetime gross profit" + (m.payback !== null ? ", repaid in " + fmt.months(m.payback) : "") + ".",
        why: "At or above 3\u00d7, acquisition is usually paying for itself with room to spare.",
        next: r >= 5 ? "A ratio this high can mean you are under-investing in growth. See the marketing investment advice below." : "Keep an eye on cost per lead as you scale, since it usually rises.", changes: null });
    }

    /* CUSTOMER RETENTION */
    var cr = i.churn;
    if (cr <= 0) {
      add({ cat: "ret", pri: "low", title: "Churn is set to zero",
        what: "At 0% churn no customer ever leaves, which is not realistic.", why: "It inflates lifetime value, lifespan and every long-run projection.",
        next: "Use your real cancellation rate, even if it is small, so the other results can be trusted.", changes: null });
    } else {
      var level = cr >= 8 ? "high" : cr >= 5 ? "medium" : cr >= 3 ? "low" : "positive";
      var newChurn = Math.max(0.1, cr * 0.7);
      var rc = level === "positive" ? null : ch(i, { churn: newChurn });
      var imp = rc ? impact(i, rc) : null;
      var spend = imp && imp.d12 > 0 ? Math.floor(imp.d12 / 12 / 10) * 10 : 0;
      add({ cat: "ret", pri: level,
        title: level === "positive" ? "Retention is strong" : level === "high" ? "Churn is high" : "Retention is a growth lever",
        what: "Monthly churn is " + fmt.num(cr, 1) + "%, so customers stay about " + fmt.months(1 / (cr / 100)) + " on average and you lose about " + fmt.num(m.churned, 1) + " customers a month.",
        why: level === "positive" ? "Low churn is what makes lifetime value, and therefore acquisition spend, work." : "Every customer you keep is revenue you do not have to buy again. Churn is the multiplier on lifetime value, so small improvements compound.",
        next: level === "positive" ? "Keep doing what works, and watch for early-cancellation spikes when you scale acquisition." :
          "Look at when customers leave (the first month is often the worst) and why. Onboarding, support and annual plans are common fixes." +
          (spend > 0 ? " If the improvement shown below is achieved, a retention program costing up to about " + M(spend) + " a month would still pay for itself over 12 months (the estimate does not include the program cost)." : ""),
        changes: rc, test: "Cutting churn by 30% (from " + fmt.num(cr, 1) + "% to " + fmt.num(newChurn, 1) + "%)", focus: ["ltv", "ltvcac", "cust12", "op12"] });
    }

    /* PRICING */
    var pChanges = ch(i, { price: i.price * 1.1, churn: Math.min(100, i.churn + 0.5) });
    var tol = i.churn * 0.1;
    var needPrice = (r !== null && r < 3) || (pr.margin !== null && pr.margin < 0.1) || op < 0;
    add({ cat: "price", pri: needPrice ? "medium" : "low", title: "Test a modest price increase",
      what: "You charge " + fmt.moneyAuto(i.price) + " a month at a " + fmt.num(i.gm, 0) + "% gross margin, so each customer earns about " + fmt.moneyAuto(m.unitGP) + " a month in gross profit.",
      why: "Price flows almost straight to profit, because a higher price needs no extra delivery cost per customer. The risk is that some customers leave.",
      next: i.churn > 0 ? "A 10% rise raises lifetime value unless churn rises by more than " + fmt.num(tol, 1) + " percentage points. That is the break-even to test against, ideally with new sign-ups or one segment first." : "Test with one segment first and watch cancellations closely.",
      changes: pChanges, test: "Raising price 10% and assuming churn rises by half a point", focus: ["ltv", "ltvcac", "opnow", "op12"] });
    if (i.gm < 40) {
      add({ cat: "price", pri: "medium", title: "Gross margin is low",
        what: "Only " + fmt.num(i.gm, 0) + "% of revenue is left after the direct cost of delivery.",
        why: "A low margin means every marketing dollar has to work harder, and it caps lifetime value.",
        next: "Look at supplier terms, packaging, fulfilment or a lower-cost delivery option. Raising margin helps lifetime value and profit without changing the customer experience.",
        changes: ch(i, { gm: i.gm + 5 }), test: "Lifting gross margin by 5 points", focus: ["ltv", "ltvcac", "opnow", "op12"] });
    }

    /* MARKETING INVESTMENT */
    if (m.cac !== null && r !== null && i.budget > 0) {
      if (r >= 3 && (m.payback === null || m.payback <= 12)) {
        var mc = ch(i, { budget: i.budget * 1.25, cpl: i.cpl * 1.1 });
        var mi = impact(i, mc || {});
        add({ cat: "mkt", pri: "medium", title: "There may be room to invest more in marketing",
          what: "Acquisition is efficient (" + fmt.ratio(r) + ") and customers pay back quickly (" + (m.payback !== null ? fmt.months(m.payback) : "fast") + ").",
          why: "When each dollar returns well over a dollar, holding spend back can mean leaving growth on the table. The catch is that cost per lead usually rises as you reach beyond your best audiences.",
          next: "Scale in steps and watch CAC after each step. The estimate below assumes a 25% bigger budget and a 10% higher cost per lead." + (mi.f1.lowestCum < mi.f0.lowestCum - 1 ? " Note that profit dips before it recovers: the lowest cumulative profit goes from " + M(mi.f0.lowestCum) + " to " + M(mi.f1.lowestCum) + ", so check you can fund that." : ""),
          changes: mc, test: "A 25% bigger budget with cost per lead 10% higher", focus: ["cust12", "mrr12", "op12", "low"] });
      } else if (r < 1) {
        add({ cat: "mkt", pri: "high", title: "Consider spending less on marketing until efficiency improves",
          what: "Each customer costs " + fmt.moneyAuto(m.cac) + " to win and returns " + fmt.moneyAuto(m.ltv) + ".",
          why: "While a customer returns less than they cost, extra marketing spend reduces profit.",
          next: "Cut the weakest channels, or pause spend while you improve conversion or retention. The estimate below shows a 30% cut.",
          changes: ch(i, { budget: i.budget * 0.7 }), test: "Cutting the marketing budget by 30%", focus: ["cust12", "opnow", "op12", "low"] });
      } else {
        add({ cat: "mkt", pri: "low", title: "Improve efficiency before scaling spend",
          what: "Acquisition returns " + fmt.ratio(r) + " per dollar" + (m.payback !== null && m.payback > 12 ? " with payback of " + fmt.months(m.payback) : "") + ", which is below the level where scaling usually pays.",
          why: "Spending more at a thin ratio grows costs as fast as value, and any slip in cost per lead can turn growth into a loss.",
          next: "Hold spend roughly steady while you lift conversion, retention or price. Once the ratio is near 3\u00d7, scale in steps.", changes: null });
      }
    }

    if (!recs.some(function (x) { return x.cat === "mkt"; })) {
      add({ cat: "mkt", pri: "low", title: "Marketing return cannot be judged yet",
        what: m.cac === null ? m.reasons.cac : "Churn is 0%, so lifetime value has no limit and the return on marketing cannot be measured.",
        why: "Deciding how much to invest in marketing depends on what a customer costs to win compared with what they return.",
        next: m.cac === null ? "Enter a marketing budget, cost per lead and conversion rate, then run the analysis again." : "Enter a realistic churn rate, then run the analysis again.", changes: null });
    }

    /* FINANCIAL SUSTAINABILITY */
    var share = gp > 0 ? (i.fixed + i.other) / gp : null;
    if (f.firstProfitMonth === null) {
      add({ cat: "sust", pri: "high", title: "No profitable month in the next 12",
        what: "At current rates, operating profit stays below zero for all twelve months, and cumulative profit ends at " + M(f.last.cumProfit) + ".",
        why: "Without a change the business needs funding to keep going, or has to accept a shrinking cushion.",
        next: "Use the Goal Planner to see what it takes to reach break-even, and the Growth Forecast to see the month-by-month path.", changes: null });
    } else if (f.lowestCum < -1) {
      add({ cat: "sust", pri: "medium", title: "Profit dips before it recovers",
        what: "Cumulative operating profit bottoms out at " + M(f.lowestCum) + " in month " + f.lowestCumMonth + ", and the first profitable month is month " + f.firstProfitMonth + ".",
        why: "That dip is the cushion the business needs to cover. It is an accounting-style figure, not a cash forecast, but it points to how much funding you may need.",
        next: "Check you have reserves or funding for the low point, and that cutting costs or slowing spend would not harm the growth you are paying for.", changes: null });
    } else if (share !== null && share > 0.6) {
      add({ cat: "sust", pri: "medium", title: "Operating costs absorb most of your gross profit",
        what: "Fixed and other costs (" + M(i.fixed + i.other) + ") take " + fmt.num(share * 100, 0) + "% of gross profit (" + M(gp) + ").",
        why: "A high fixed-cost share makes profit very sensitive to customer numbers. A bad month hurts more.",
        next: "Review recurring costs for savings, or grow gross profit so the same costs are spread over more customers.",
        changes: ch(i, { fixed: i.fixed * 0.9 }), test: "Trimming fixed costs by 10%", focus: ["opnow", "op12", "low"] });
    } else {
      add({ cat: "sust", pri: "positive", title: "The business looks financially sustainable on these numbers",
        what: "Operating profit is positive in every one of the next 12 months, and cumulative profit reaches " + M(f.last.cumProfit) + ".",
        why: "That gives you room to invest and to absorb surprises.",
        next: "Stress-test it: raise churn or cost per lead in a scenario and see how much slack there is.", changes: null });
    }

    /* GROWTH OPPORTUNITIES */
    var ceiling = (i.churn > 0 && m.newCust > 0) ? m.newCust / (i.churn / 100) : null;
    if (i.customers > 0 && m.netGrowth <= 0.05) {
      var convNeeded = (i.budget > 0 && i.cpl > 0) ? (m.churned / (i.budget / i.cpl)) * 100 : null;
      add({ cat: "growth", pri: "high", title: "The customer base is not growing",
        what: "You win about " + fmt.num(m.newCust, 1) + " customers a month and lose about " + fmt.num(m.churned, 1) + ", a net change of " + fmt.signed(m.netGrowth, 1) + ".",
        why: "When churn matches or beats acquisition, marketing spend only replaces people who leave, and revenue stalls or falls.",
        next: convNeeded !== null ? "To stop the slide, conversion would need to reach about " + fmt.num(convNeeded, 1) + "% at today\u2019s budget and cost per lead, or churn would need to fall. Aim a little past that to actually grow." : "Add a marketing budget, or reduce churn, so that new customers outnumber those leaving.",
        changes: convNeeded !== null ? ch(i, { conv: convNeeded * 1.1 }) : ch(i, { churn: i.churn * 0.7 }),
        test: convNeeded !== null ? "Lifting conversion to a little above the break-even rate" : "Cutting churn by 30%", focus: ["cust12", "mrr12", "op12", "ltvcac"] });
    } else if (ceiling !== null && i.customers > 0 && ceiling < i.customers * 1.2) {
      add({ cat: "growth", pri: "medium", title: "Growth will level off soon",
        what: "You are growing, but at current rates the customer base settles near " + fmt.num(ceiling, 0) + " customers (new customers each month \u00f7 churn rate), only " + fmt.num((ceiling / i.customers - 1) * 100, 0) + "% above today.",
        why: "As the base grows, more customers leave each month until losses match new sign-ups. Growth then stops unless acquisition or retention improves.",
        next: "To raise the ceiling, win more customers a month or keep them longer. The estimate below improves both modestly.",
        changes: ch(i, { conv: i.conv * 1.2, churn: i.churn * 0.85 }), test: "Converting 20% more leads and cutting churn by 15%", focus: ["cust12", "mrr12", "op12", "ltvcac"] });
    } else {
      add({ cat: "growth", pri: "positive", title: "The customer base is growing",
        what: "Net growth is " + fmt.signed(m.netGrowth, 1) + " customers this month" + (m.growthRate !== null ? " (" + fmt.signed(m.growthRate * 100, 1) + "%)" : "") + (ceiling !== null ? ", and at current rates the base would level off near " + fmt.num(ceiling, 0) + " customers" : "") + ".",
        why: "Growth compounds recurring revenue, as long as each new customer is worth more than it costs.",
        next: "Keep checking that growth is profitable. The Growth Forecast shows how far current rates take you over 12 months.", changes: null });
    }

    recs.forEach(function (x, k) { x.id = "r" + k; });
    recs.sort(function (a, b) { return PRI[b.pri] - PRI[a.pri] || CAT_ORDER.indexOf(a.cat) - CAT_ORDER.indexOf(b.cat); });
    return { m: m, f: f, recs: recs, inputs: i };
  }

  /* ---------- rendering ---------- */
  function recCard(x, i) {
    var pu = PRI_UI[x.pri], html = '<article class="card rec" id="' + x.id + '"><div class="rec-tags"><span class="chip ' + pu[0] + '">' + pu[1] + '</span><span class="cat-chip">' + CATS[x.cat] + "</span></div>" +
      "<h3>" + x.title + "</h3>" +
      '<div class="rec-body"><div><h4>What is happening</h4><p>' + x.what + "</p></div><div><h4>Why it matters</h4><p>" + x.why + "</p></div><div><h4>What to consider</h4><p>" + x.next + "</p></div></div>";
    if (x.changes) {
      var im = impact(i, x.changes, x.focus), list = Object.keys(x.changes).map(function (k) {
        var f = S.byId(k); return f.label + ": " + vt(f, i[k]) + " \u2192 <strong>" + vt(f, x.changes[k]) + "</strong>";
      }).join("; ");
      x.after = im.after;
      html += '<div class="rec-test"><h4>Test it: ' + x.test + '</h4><p class="muted">' + list + '</p>' +
        '<div class="chart-scroll"><table class="cmp imp"><thead><tr><th scope="col">If it works</th><th scope="col">Today</th><th scope="col">With the change</th><th scope="col">Difference</th></tr></thead><tbody>' + im.rows + "</tbody></table></div>" +
        '<p class="note">An illustrative estimate from the model, holding everything else constant. Real results depend on whether the change can be achieved and on what it costs.</p>' +
        '<div class="hero-actions"><button type="button" class="btn primary" data-adv="apply:' + x.id + '">Apply Scenario</button><button type="button" class="btn" data-adv="add:' + x.id + '">Add as scenario instead</button></div></div>';
    }
    return html + "</article>";
  }

  function renderResults() {
    var el = document.getElementById("adv-results");
    if (!el) return;
    U.closePop(false);
    if (!result) { el.innerHTML = ""; return; }
    var i = result.inputs, m = result.m, start = result.recs.filter(function (x) { return x.pri === "high" || x.pri === "medium"; }).slice(0, 3);
    byId = {}; result.recs.forEach(function (x) { byId[x.id] = x; });
    var cards = result.recs.map(function (x) { return recCard(x, i); }).join("");
    var covered = CAT_ORDER.map(function (c) { return CATS[c]; }).join(", ");
    el.innerHTML = '<section class="sec sc-sec" aria-labelledby="adv-start-h"><div class="sec-head"><div><h2 id="adv-start-h">Where to start</h2><p class="lede">Based on the numbers in your Growth Simulator: ' +
      esc(S.get().name) + ", LTV-to-CAC " + (m.ltvCac !== null ? fmt.ratio(m.ltvCac) : "\u2014") + ", churn " + fmt.num(i.churn, 1) + "%, month-end operating profit " + M(m.projected.operatingProfit) + ".</p></div></div>" +
      (start.length ? '<ol class="start">' + start.map(function (x) { return '<li><a href="#' + x.id + '" data-adv="jump:' + x.id + '">' + x.title + '</a><span class="cat-chip">' + CATS[x.cat] + "</span></li>"; }).join("") + "</ol>" :
        '<article class="card"><p>Nothing needs urgent attention. Every area checked looks healthy, so the cards below are mostly strengths to protect.</p></article>') + "</section>" +
      '<section class="sec sc-sec" aria-labelledby="adv-all-h"><div class="sec-head"><div><h2 id="adv-all-h">All recommendations</h2><p class="lede">Covers ' + covered.toLowerCase() + ".</p></div></div><div class=\"recs\">" + cards + "</div></section>";
  }

  function render() {
    root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Strategic Advisor</h1>' +
      '<p class="lede">Reads your numbers, explains what is happening, why it matters and what to consider, and estimates the impact of each suggestion.</p></header>' +
      '<article class="card adv-intro"><span class="pill soft">Rule-based advisor, not generative AI</span>' +
      "<p>Every recommendation comes from fixed if-then rules applied to the numbers in your Growth Simulator, such as \u201cif LTV-to-CAC is below 1\u00d7, then\u2026\u201d. Nothing is sent anywhere. Each estimate re-runs the same model as the rest of the site with the suggested change, so treat it as an illustration of what could happen if the change works, never a guarantee.</p>" +
      '<div class="hero-actions"><button type="button" class="btn primary btn-cta-sm" id="adv-run" data-adv="run">' + (result ? "Analyze again" : "Analyze My Growth Strategy") + "</button></div></article>" +
      '<div id="adv-results"></div>';
    renderResults();
  }

  function onClick(e) {
    if (!root) return;
    var b = e.target.closest ? e.target.closest("[data-adv]") : null;
    if (!b || !root.contains(b)) return;
    var parts = b.getAttribute("data-adv").split(":"), act = parts[0], rec = byId[parts[1]];
    if (act === "run") {
      result = analyze(S.get().inputs); render();
      var h = document.getElementById("adv-start-h"); if (h) { h.setAttribute("tabindex", "-1"); h.focus({ preventScroll: true }); h.scrollIntoView({ behavior: "smooth", block: "start" }); }
    } else if (act === "jump") {
      e.preventDefault(); var t = document.getElementById(parts[1]); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (act === "apply" && rec && rec.changes) {
      S.applyInputs(rec.title, rec.changes);
      location.hash = "#simulator";
    } else if (act === "add" && rec && rec.after) {
      var res = G.scenarios.addAlt("Advisor: " + rec.title, rec.after);
      U.toast(res.ok ? "Added to Scenario Comparison." : "You already have three scenarios. Remove one in Scenario Comparison first.");
    }
  }

  G.advisor = { analyze: analyze, impact: impact, categories: CATS, priorities: PRI_UI };

  G.views.advisor = {
    mount: function (r) {
      root = r;
      if (!bound) { document.addEventListener("click", onClick); bound = true; }
      result = null; render();
    },
    update: function () {}
  };
})(window.GUG = window.GUG || {});

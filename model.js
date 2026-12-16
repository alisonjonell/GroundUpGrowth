/* GroundUpGrowth: the financial model. Pure functions, no DOM access,
   so the same engine can drive scenarios, forecasts and goals in later phases.

   Conventions (also explained on the Methodology page):
   - One-month time step. Rates are applied to the customers at the START of the month.
   - Customers who join this month are not churned in the same month.
   - Marketing, fixed and other costs are each deducted once. COGS comes from gross margin only.
   - CAC counts marketing spend only. LTV uses gross profit, not revenue. */
(function (G) {
  "use strict";

  function financials(customers, i) {
    var revenue = customers * i.price;
    var cogs = revenue * (1 - i.gm / 100);
    var grossProfit = revenue - cogs;
    var operatingProfit = grossProfit - i.budget - i.fixed - i.other;
    return {
      customers: customers,
      revenue: revenue,
      cogs: cogs,
      grossProfit: grossProfit,
      marketing: i.budget,
      fixed: i.fixed,
      other: i.other,
      totalOpex: i.budget + i.fixed + i.other,
      operatingProfit: operatingProfit,
      margin: revenue > 0 ? operatingProfit / revenue : null
    };
  }

  function compute(i) {
    var conv = i.conv / 100;
    var churn = i.churn / 100;
    var gm = i.gm / 100;
    var reasons = {};

    /* Acquisition */
    var leads = i.cpl > 0 ? i.budget / i.cpl : 0;
    var newCust = leads * conv;
    var cac = newCust > 0 ? i.budget / newCust : null;
    if (cac === null) {
      reasons.cac = i.budget <= 0 ? "No marketing budget, so no customers are acquired."
        : conv <= 0 ? "A 0% conversion rate means no leads become customers."
        : "No new customers at these settings.";
    }

    /* Retention */
    var churned = i.customers * churn;
    var netGrowth = newCust - churned;
    var endCustomers = Math.max(0, i.customers + netGrowth);
    var lifespan = churn > 0 ? 1 / churn : null;
    if (lifespan === null) reasons.lifespan = "With 0% churn customers never leave, so lifespan has no limit.";

    /* Unit economics */
    var unitGP = i.price * gm; /* gross profit per customer per month */
    var ltv = churn > 0 ? unitGP / churn : null;
    if (ltv === null) reasons.ltv = "With 0% churn lifetime value has no limit. Enter a churn rate above 0%.";

    var ltvCac = (ltv !== null && cac !== null && cac > 0) ? ltv / cac : null;
    if (ltvCac === null) reasons.ltvCac = ltv === null ? reasons.ltv : (cac === null ? reasons.cac : "Not available.");

    var payback = (cac !== null && unitGP > 0) ? cac / unitGP : null;
    if (payback === null) {
      reasons.payback = cac === null ? reasons.cac : "Each customer earns no gross profit at this price and margin, so CAC is never repaid.";
    }

    /* Money: current run-rate vs projected month-end run-rate */
    var current = financials(i.customers, i);
    var projected = financials(endCustomers, i);
    var earnedRevenue = i.price * (i.customers + endCustomers) / 2;

    /* Break-even customers (marketing held at today's level) */
    var breakEven = null;
    if (unitGP > 0) {
      var needed = current.totalOpex / unitGP;
      var count = Math.ceil(needed - 1e-9);
      breakEven = { customers: Math.max(0, count), gap: Math.max(0, count) - i.customers };
    } else {
      reasons.breakEven = "Each customer earns no gross profit at this price and margin, so more customers cannot cover costs.";
    }

    /* Where projected month-end revenue comes from */
    var retained = Math.max(0, i.customers - churned) * i.price;
    var fresh = newCust * i.price;

    var funnelNote = "";
    if (i.budget <= 0) funnelNote = "No marketing budget is set, so no new customers are modeled.";
    else if (conv <= 0) funnelNote = "Conversion is 0%, so no leads become customers.";

    return {
      inputs: i,
      leads: leads,
      newCust: newCust,
      churned: churned,
      netGrowth: netGrowth,
      growthRate: i.customers > 0 ? netGrowth / i.customers : null,
      endCustomers: endCustomers,
      cac: cac,
      lifespan: lifespan,
      unitGP: unitGP,
      ltv: ltv,
      ltvCac: ltvCac,
      payback: payback,
      current: current,
      projected: projected,
      earnedRevenue: earnedRevenue,
      breakEven: breakEven,
      mix: { retained: retained, fresh: fresh, total: retained + fresh },
      reasons: reasons,
      funnelNote: funnelNote
    };
  }

  /* Rule-of-thumb health labels. Tone is always paired with words, never colour alone. */
  var status = {
    ltvCac: function (r) {
      if (r === null) return { tone: "none", label: "" };
      if (r >= 3) return { tone: "good", label: "Healthy: 3\u00d7 or more", short: "Healthy" };
      if (r >= 1) return { tone: "warn", label: "Thin: under the 3\u00d7 rule of thumb", short: "Thin" };
      return { tone: "bad", label: "Below 1\u00d7: costs more than it returns", short: "Below 1\u00d7" };
    },
    payback: function (p) {
      if (p === null) return { tone: "none", label: "" };
      if (p <= 12) return { tone: "good", label: "Under 12 months" };
      if (p <= 18) return { tone: "warn", label: "12 to 18 months" };
      return { tone: "bad", label: "Over 18 months" };
    },
    profit: function (v) {
      if (Math.abs(v) < 0.5) return { tone: "warn", label: "At break-even" };
      return v > 0 ? { tone: "good", label: "Profitable" } : { tone: "bad", label: "Operating loss" };
    },
    growth: function (net) {
      if (Math.abs(net) < 0.05) return { tone: "warn", label: "Flat" };
      return net > 0 ? { tone: "good", label: "Growing" } : { tone: "bad", label: "Shrinking" };
    }
  };

  /* Twelve-month projection.
     Customers: start + new - lost = end, with churn applied to the START of each month.
     Month-end MRR = end customers x price (a run-rate).
     Revenue earned in the month = price x average of start and end customers.
     Gross profit and operating profit are built from revenue EARNED, so they are not the
     same as the month-end run-rate figures on the Overview. Rates are held constant. */
  function forecast(i, months) {
    months = months || 12;
    var conv = i.conv / 100, churn = i.churn / 100, gm = i.gm / 100;
    var added = (i.cpl > 0 ? i.budget / i.cpl : 0) * conv;
    var opex = i.budget + i.fixed + i.other;
    var rows = [], n = i.customers, cum = 0;
    for (var k = 1; k <= months; k++) {
      var lost = n * churn;
      var end = Math.max(0, n + added - lost);
      var revenue = i.price * (n + end) / 2;
      var gp = revenue * gm;
      var op = gp - opex;
      cum += op;
      rows.push({ month: k, startCust: n, newCust: added, lost: lost, endCust: end, mrr: end * i.price,
        revenue: revenue, cogs: revenue - gp, grossProfit: gp, opex: opex, marketing: i.budget, fixed: i.fixed, other: i.other,
        opProfit: op, cumProfit: cum });
      n = end;
    }
    var t = { newCust: 0, lost: 0, revenue: 0, grossProfit: 0, opex: 0, opProfit: 0 }, firstProfit = null, low = rows[0], bad = rows[0];
    rows.forEach(function (r) {
      t.newCust += r.newCust; t.lost += r.lost; t.revenue += r.revenue; t.grossProfit += r.grossProfit; t.opex += r.opex; t.opProfit += r.opProfit;
      if (firstProfit === null && r.opProfit >= 0) firstProfit = r.month;
      if (r.cumProfit < low.cumProfit) low = r;
    });
    return { rows: rows, totals: t, firstProfitMonth: firstProfit, lowestCum: low.cumProfit, lowestCumMonth: low.month, last: rows[rows.length - 1] };
  }

  G.model = { forecast: forecast, compute: compute, financials: financials, status: status };
})(window.GUG = window.GUG || {});

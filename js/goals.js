/* GroundUpGrowth: Goal Planner.
   Works backwards from a target using the same model as everything else.
   1) For each lever alone: the value it would need to reach (searching the whole allowed range).
   2) A combined plan that moves several levers part of the way toward realistic limits.
   Goals are measured at this month's projected month-end, as on the Overview. */
(function (G) {
  "use strict";
  var fmt = G.fmt, S = G.state, U = G.ui, Mdl = G.model, esc = fmt.esc;
  var BIG = 1e12, root = null, bound = false, goalId = "revenue", targets = {}, lastPlan = null;

  function roundTo(x, step) { return Math.round(x / step) * step; }

  var GOALS = [
    { id: "revenue", label: "Reach a monthly revenue target", metric: "Month-end recurring revenue", sense: 1, unit: "$", tmin: 0, tmax: 1e9, tdec: 0,
      get: function (m) { return m.projected.revenue; }, show: function (v) { return fmt.money(v); },
      dflt: function (m) { return roundTo(m.projected.revenue * 1.2, 100) || 1000; } },
    { id: "margin", label: "Achieve a target profit margin", metric: "Operating profit margin", sense: 1, unit: "%", tmin: -100, tmax: 100, tdec: 1,
      get: function (m) { return m.projected.margin === null ? -BIG : m.projected.margin * 100; },
      show: function (v) { return v <= -1e11 ? "\u2014" : fmt.num(v, 1) + "%"; },
      dflt: function (m) { return m.projected.margin === null ? 10 : Math.min(95, roundTo(m.projected.margin * 100 + 5, 0.5)); } },
    { id: "customers", label: "Reach a target customer count", metric: "Paying customers at month end", sense: 1, unit: "", tmin: 0, tmax: 1e8, tdec: 0,
      get: function (m) { return m.endCust; }, show: function (v) { return fmt.num(v, 0); },
      dflt: function (m) { return roundTo(m.endCust * 1.2, 10) || 100; } },
    { id: "ltvcac", label: "Achieve a target LTV-to-CAC ratio", metric: "LTV-to-CAC ratio", sense: 1, unit: "\u00d7", tmin: 0.1, tmax: 1000, tdec: 1,
      get: function (m) { return m.ltvCac !== null ? m.ltvCac : (m.ltv === null && m.cac !== null ? BIG : -BIG); },
      show: function (v) { return v >= 1e11 ? "No limit" : v <= -1e11 ? "\u2014" : fmt.ratio(v); }, dflt: function () { return 3; } },
    { id: "cac", label: "Reduce customer acquisition cost", metric: "Customer acquisition cost (CAC)", sense: -1, unit: "$", tmin: 0.01, tmax: 1e6, tdec: 2,
      get: function (m) { return m.cac === null ? BIG : m.cac; }, show: function (v) { return v >= 1e11 ? "\u2014" : fmt.moneyAuto(v); },
      dflt: function (m) { return m.cac === null ? 100 : Math.max(1, roundTo(m.cac * 0.8, 1)); } },
    { id: "breakeven", label: "Reach break-even", metric: "Operating profit, month-end run-rate", sense: 1, unit: "$", tmin: -1e8, tmax: 1e8, tdec: 0,
      get: function (m) { return m.projected.operatingProfit; }, show: function (v) { return fmt.money(v); }, dflt: function () { return 0; },
      targetLabel: "Operating profit target (0 means break-even)" }
  ];
  function goal(id) { return GOALS.filter(function (g) { return g.id === id; })[0]; }

  /* cap = what counts as a realistic move: a fraction of today's value, or points when pts is true */
  var LEVERS = [
    { id: "budget", name: "Marketing budget", cap: 1.0, idea: "Spend more, and expect cost per lead to rise as you scale." },
    { id: "cpl", name: "Cost per lead", cap: 0.3, idea: "Test cheaper channels, sharper targeting and better creative." },
    { id: "conv", name: "Lead-to-paid conversion", cap: 0.5, idea: "Improve onboarding, the offer and follow-up with leads." },
    { id: "price", name: "Monthly price", cap: 0.25, idea: "Test a price rise or a premium tier, and watch churn." },
    { id: "churn", name: "Monthly churn", cap: 0.4, idea: "Improve onboarding and support, or offer annual plans." },
    { id: "gm", name: "Gross margin", cap: 10, pts: true, idea: "Renegotiate supplier costs or simplify delivery." },
    { id: "fixed", name: "Fixed operating costs", cap: 0.25, idea: "Review subscriptions, space and overheads." },
    { id: "other", name: "Other operating expenses", cap: 0.25, idea: "Review contractors and one-off tools." }
  ];

  function met(g, v, t) { var e = 1e-9 * Math.max(1, Math.abs(t)); return g.sense > 0 ? v >= t - e : v <= t + e; }
  function score(g, v) { return g.sense * v; }
  function evalWith(g, inputs, ch) { return g.get(Mdl.compute(Object.assign({}, inputs, ch))); }
  function roundField(f, x) { var p = Math.pow(10, f.dec); return fmt.clamp(Math.round(x * p) / p, f.min, f.max); }
  function valueText(f, v) { return f.unit === "$" ? fmt.money(v, f.dec) : f.unit === "%" ? fmt.num(v, f.dec) + "%" : fmt.num(v, 0); }

  /* ----- one lever at a time ----- */
  function solveLever(g, target, inputs, L) {
    var f = S.byId(L.id), cur = inputs[L.id], lo = f.min, hi = Math.min(f.max, Math.max(cur * 4, f.smax));
    if (!(hi > lo)) hi = lo + 1;
    var N = 400, pts = [], vals = [], k;
    for (k = 0; k <= N; k++) { var x = lo + ((hi - lo) * k) / N; pts.push(x); vals.push(evalWith(g, inputs, (function (o) { o[L.id] = x; return o; })({}))); }
    /* Points where the metric is undefined (stored as +/-BIG) do not count as a real effect. */
    var real = vals.filter(function (v) { return Math.abs(v) < 1e11; });
    var mn = Math.min.apply(null, real), mx = Math.max.apply(null, real);
    if (real.length < 2 || mx - mn <= 1e-9 * Math.max(1, Math.abs(mx))) return { L: L, f: f, cur: cur, effect: false };
    var best = -1, bd = Infinity;
    for (k = 0; k <= N; k++) if (met(g, vals[k], target)) { var d = Math.abs(pts[k] - cur); if (d < bd) { bd = d; best = k; } }
    if (best < 0) return { L: L, f: f, cur: cur, effect: true, needed: null };
    var toward = pts[best] > cur ? -1 : 1, xm = pts[best], xn = cur;
    for (var j = best + toward; j >= 0 && j <= N; j += toward) {
      if ((toward < 0 && pts[j] <= cur) || (toward > 0 && pts[j] >= cur)) { xn = cur; break; }
      if (!met(g, vals[j], target)) { xn = pts[j]; break; }
      xm = pts[j];
    }
    var a = xn, b = xm;
    for (var it = 0; it < 50; it++) {
      var mid = (a + b) / 2, o = {}; o[L.id] = mid;
      if (met(g, evalWith(g, inputs, o), target)) b = mid; else a = mid;
    }
    var needed = b, p = Math.pow(10, f.dec), dirAway = needed > cur ? 1 : -1, tried = roundField(f, needed);
    for (var s = 0; s < 6; s++) {
      var o2 = {}; o2[L.id] = tried;
      if (met(g, evalWith(g, inputs, o2), target)) break;
      tried = roundField(f, tried + dirAway / p);
    }
    needed = tried;
    var change = needed - cur, mag = L.pts ? Math.abs(change) / L.cap : (cur > 0 ? Math.abs(change) / (cur * L.cap) : Infinity);
    return { L: L, f: f, cur: cur, effect: true, needed: needed, change: change, rel: cur > 0 ? change / cur : null,
      realism: mag <= 1 ? "realistic" : mag <= 2 ? "stretch" : "unlikely" };
  }

  /* ----- combined plan ----- */
  function buildPlan(g, target, inputs, rows) {
    var act = [];
    rows.forEach(function (r) {
      if (!r.effect) return;
      var L = r.L, f = r.f, cur = r.cur, amt = L.pts ? L.cap : L.cap * cur;
      if (amt <= 0) return;
      var up = fmt.clamp(cur + amt, f.min, f.max), dn = fmt.clamp(cur - amt, f.min, f.max);
      var su = score(g, evalWith(g, inputs, (function (o) { o[L.id] = up; return o; })({})));
      var sd = score(g, evalWith(g, inputs, (function (o) { o[L.id] = dn; return o; })({})));
      if (Math.abs(su - sd) <= 1e-9 * Math.max(1, Math.abs(su))) return;
      act.push({ L: L, f: f, cur: cur, capVal: su > sd ? up : dn, up: su > sd });
    });
    function at(t) {
      var o = Object.assign({}, inputs);
      act.forEach(function (a) { o[a.L.id] = roundField(a.f, a.cur + t * (a.capVal - a.cur)); });
      return o;
    }
    if (!act.length) return { status: "impossible", best: g.get(Mdl.compute(inputs)), act: act };
    var tFound = null;
    for (var t = 0; t <= 2.0001; t += 0.01) { if (met(g, g.get(Mdl.compute(at(t))), target)) { tFound = t; break; } }
    if (tFound !== null) {
      return { status: tFound <= 1.0001 ? "realistic" : "stretch", t: tFound, inputs: at(tFound), act: act };
    }
    var ext = Object.assign({}, inputs);
    act.forEach(function (a) { ext[a.L.id] = a.up ? a.f.max : a.f.min; });
    var ev = g.get(Mdl.compute(ext));
    return met(g, ev, target) ? { status: "extreme", act: act, inputs: ext } : { status: "impossible", best: ev, act: act };
  }

  /* ----- rendering ----- */
  function chg(r) {
    var d = r.change, sign = d > 0 ? "+" : fmt.MINUS, a = Math.abs(d);
    var abs = r.f.unit === "$" ? fmt.money(a, r.f.dec) : r.f.unit === "%" ? fmt.num(a, r.f.dec) + " pts" : fmt.num(a, 0);
    return sign + abs + (r.rel !== null && !r.L.pts ? " (" + (d > 0 ? "+" : fmt.MINUS) + fmt.num(Math.abs(r.rel) * 100, 0) + "%)" : "");
  }
  var REAL = { realistic: ["good", "Realistic"], stretch: ["warn", "A stretch"], unlikely: ["bad", "Unlikely"] };

  function tune(g) {
    return '<label class="tgt" for="goal-target">' + (g.targetLabel || "Target: " + g.metric.toLowerCase()) + '</label><div class="num tgt-box">' +
      (g.unit === "$" ? '<span class="adorn">$</span>' : "") + '<input id="goal-target" type="text" inputmode="decimal" autocomplete="off" value="' + fmt.field(targets[g.id], g.tdec) + '" aria-describedby="goal-err">' +
      (g.unit === "%" ? '<span class="adorn">%</span>' : g.unit === "\u00d7" ? '<span class="adorn">\u00d7</span>' : "") + '</div><p class="err" id="goal-err" role="alert" hidden></p>';
  }

  function results() {
    var el = document.getElementById("goal-results");
    if (!el) return;
    U.closePop(false);
    var g = goal(goalId), inputs = S.get().inputs, m0 = Mdl.compute(inputs), target = targets[g.id];
    var now = g.get(m0), gap = target - now;
    var head = '<div class="goal-nums"><div><span>Today (projected month-end)</span><b>' + g.show(now) + "</b></div><div><span>Target</span><b>" + g.show(target) + "</b></div>" +
      (met(g, now, target) ? "" : "<div><span>Gap</span><b>" + (g.sense > 0 ? "" : "") + g.show(Math.abs(gap)) + "</b></div>") + "</div>";
    lastPlan = null;
    if (met(g, now, target)) {
      el.innerHTML = '<article class="card verdict good"><span class="chip good">Already met</span><h3>You already meet this goal.</h3>' + head +
        "<p>Your projected month-end figure is at or past the target, so no changes are needed. Raise the target to see what a bigger goal would take.</p></article>";
      return;
    }
    var rows = LEVERS.map(function (L) { return solveLever(g, target, inputs, L); });
    var plan = buildPlan(g, target, inputs, rows);
    lastPlan = plan.inputs ? plan : null;

    var vtxt = {
      realistic: ["good", "Looks reachable", "This goal looks reachable with changes that are realistic for most small businesses. The combined plan below shows one way to get there."],
      stretch: ["warn", "A stretch", "This is reachable, but it needs bigger changes than are typical. Treat the plan below as an ambitious version and test each assumption."],
      extreme: ["bad", "Very unlikely", "This goal is only reachable if inputs are pushed to extreme levels, well beyond realistic changes. Consider a smaller target or a longer timeline."],
      impossible: ["bad", "Not reachable", "This goal cannot be reached under your current assumptions. Even pushing every input that matters to its limit gives " + g.show(plan.best) + "."]
    }[plan.status];
    var extra = "";
    if (plan.status === "impossible" && m0.unitGP <= 0) extra = " Each customer earns no gross profit at this price and margin, so adding customers cannot help.";
    var verdict = '<article class="card verdict ' + vtxt[0] + '"><span class="chip ' + vtxt[0] + '">' + vtxt[1] + "</span><h3>" + esc(g.label) + "</h3>" + head + "<p>" + vtxt[2] + extra + "</p></article>";

    var affect = rows.filter(function (r) { return r.effect; }), none = rows.filter(function (r) { return !r.effect; });
    var order = { realistic: 0, stretch: 1, unlikely: 2 };
    affect.sort(function (a, b) { return (a.needed === null ? 3 : order[a.realism]) - (b.needed === null ? 3 : order[b.realism]); });
    var tbl = '<div class="chart-scroll"><table class="cmp gl"><caption class="sr-only">What each input would need to be, on its own</caption><thead><tr><th scope="col">Input, changed alone</th><th scope="col">Today</th><th scope="col">Needed</th><th scope="col">Change</th><th scope="col">How realistic</th></tr></thead><tbody>' +
      affect.map(function (r) {
        if (r.needed === null) {
          return '<tr><th scope="row"><span>' + r.L.name + "</span><small>" + r.L.idea + "</small></th><td>" + valueText(r.f, r.cur) + '</td><td colspan="2" class="muted">No value reaches the goal</td><td><span class="chip bad">Not enough alone</span></td></tr>';
        }
        var rl = REAL[r.realism];
        return '<tr><th scope="row"><span>' + r.L.name + "</span><small>" + r.L.idea + "</small></th><td>" + valueText(r.f, r.cur) + "</td><td><strong>" + valueText(r.f, r.needed) + "</strong></td><td>" + chg(r) + '</td><td><span class="chip ' + rl[0] + '">' + rl[1] + "</span></td></tr>";
      }).join("") + "</tbody></table></div>" +
      '<p class="note">Each row changes only that input and holds the rest at today\u2019s values.' + (none.length ? " These inputs do not affect this goal: " + none.map(function (r) { return r.L.name.toLowerCase(); }).join(", ") + "." : "") + "</p>";

    var planHTML = "";
    if (plan.inputs && plan.status !== "extreme") {
      var m1 = Mdl.compute(plan.inputs);
      var lev = plan.act.map(function (a) {
        var v = plan.inputs[a.L.id];
        if (v === a.cur) return "";
        var d = v - a.cur, abs = a.f.unit === "$" ? fmt.money(Math.abs(d), a.f.dec) : a.f.unit === "%" ? fmt.num(Math.abs(d), a.f.dec) + " pts" : fmt.num(Math.abs(d), 0);
        return "<tr><th scope=\"row\"><span>" + a.L.name + "</span></th><td>" + valueText(a.f, a.cur) + "</td><td><strong>" + valueText(a.f, v) + "</strong></td><td>" + (d > 0 ? "+" : fmt.MINUS) + abs + "</td></tr>";
      }).join("");
      var pct = Math.round(plan.t * 100);
      function pair(lbl, a, b) { return "<div><span>" + lbl + "</span><b>" + a + " \u2192 " + b + "</b></div>"; }
      planHTML = '<article class="card"><div class="chart-head"><h3>A combined plan</h3><span class="chip ' + (plan.status === "realistic" ? "good" : "warn") + '">' + (plan.status === "realistic" ? "Realistic" : "A stretch") + "</span></div>" +
        '<p class="plan-lede">Reaching the goal by moving every input that helps, each about <strong>' + pct + "%</strong> of the way to its realistic limit, rather than relying on one big change.</p>" +
        '<div class="chart-scroll"><table class="cmp gl"><thead><tr><th scope="col">Input</th><th scope="col">Today</th><th scope="col">In the plan</th><th scope="col">Change</th></tr></thead><tbody>' + lev + "</tbody></table></div>" +
        '<div class="goal-nums plan-out">' + pair(g.metric, g.show(now), g.show(g.get(m1))) +
        pair("Operating profit (month-end)", fmt.money(m0.projected.operatingProfit), fmt.money(m1.projected.operatingProfit)) +
        pair("LTV-to-CAC", m0.ltvCac !== null ? fmt.ratio(m0.ltvCac) : "\u2014", m1.ltvCac !== null ? fmt.ratio(m1.ltvCac) : "\u2014") +
        pair("CAC", m0.cac !== null ? fmt.moneyAuto(m0.cac) : "\u2014", m1.cac !== null ? fmt.moneyAuto(m1.cac) : "\u2014") + "</div>" +
        '<div class="hero-actions"><button type="button" class="btn primary" data-gp="add">Add this plan as a scenario</button><a class="btn" href="#scenarios">Open Scenario Comparison</a></div></article>';
    }
    el.innerHTML = verdict + '<section class="sec sc-sec" aria-labelledby="gl-one-h"><div class="sec-head"><div><h2 id="gl-one-h">One change at a time</h2><p class="lede">What each input would need to become if it did all the work alone.</p></div></div><article class="card flush">' + tbl + "</article></section>" +
      (planHTML ? '<section class="sec sc-sec"><h2 class="sr-only">Combined plan</h2>' + planHTML + "</section>" : "");
  }

  function render() {
    var g = goal(goalId), m0 = Mdl.compute(S.get().inputs);
    GOALS.forEach(function (x) { if (!fmt.isNum(targets[x.id])) targets[x.id] = x.dflt(m0); });
    root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Goal Planner</h1>' +
      '<p class="lede">Pick a target and see what would have to change to reach it, using the numbers currently in your Growth Simulator.</p></header>' +
      '<div class="presets goals" role="group" aria-label="Choose a goal">' + GOALS.map(function (x) {
        return '<button type="button" class="preset" data-goal="' + x.id + '" aria-pressed="' + (x.id === goalId) + '"><strong>' + x.label + "</strong></button>";
      }).join("") + "</div>" +
      '<article class="card goal-set" id="goal-set">' + tune(g) + "</article>" +
      '<div id="goal-results"></div>' +
      '<article class="card prose"><h3>How to read this</h3><ul>' +
      "<li><strong>Measured at month end.</strong> Goals use this month\u2019s projected month-end figures, as on the Overview. For a longer horizon, check the Growth Forecast.</li>" +
      "<li><strong>What counts as realistic.</strong> Marketing budget up to double, cost per lead down 30%, conversion up 50%, price up 25%, churn down 40%, gross margin up 10 points, and fixed or other costs down 25%. These limits are my rules of thumb, not facts about your market.</li>" +
      "<li><strong>Inputs interact in real life.</strong> Spending more usually raises cost per lead, and raising price can raise churn. The model holds each other input constant, so treat results as a starting point to test.</li>" +
      "<li><strong>Estimates, not promises.</strong> A plan shows what the model needs to be true, not that it will happen.</li></ul></article>";
    results();
  }

  function onClick(e) {
    if (!root) return;
    var b = e.target.closest ? e.target.closest("[data-goal],[data-gp]") : null;
    if (!b || !root.contains(b)) return;
    if (b.hasAttribute("data-goal")) { goalId = b.getAttribute("data-goal"); render(); return; }
    if (b.getAttribute("data-gp") === "add" && lastPlan) {
      var res = G.scenarios.addAlt("Plan: " + goal(goalId).label.replace(/^(Reach|Achieve|Reduce) (a |an )?/i, ""), lastPlan.inputs);
      U.toast(res.ok ? "Added to Scenario Comparison." : "You already have three scenarios. Remove one in Scenario Comparison first.");
    }
  }
  function onInput(e) {
    if (!root || e.target.id !== "goal-target") return;
    var g = goal(goalId), n = fmt.parse(e.target.value), err = document.getElementById("goal-err"), msg = "";
    if (!fmt.isNum(n)) msg = "Enter a number.";
    else if (n < g.tmin || n > g.tmax) msg = "Enter a value between " + fmt.field(g.tmin, g.tdec) + " and " + fmt.field(g.tmax, g.tdec) + ".";
    err.hidden = !msg; err.textContent = msg;
    if (!msg) { targets[g.id] = n; results(); }
  }
  function onFocusOut(e) {
    if (!root || e.target.id !== "goal-target") return;
    e.target.value = fmt.field(targets[goalId], goal(goalId).tdec); document.getElementById("goal-err").hidden = true;
  }

  G.views.goals = {
    mount: function (r) {
      root = r;
      if (!bound) { document.addEventListener("click", onClick); document.addEventListener("input", onInput); document.addEventListener("focusout", onFocusOut); bound = true; }
      targets = {}; render();
    },
    update: function () {}
  };
})(window.GUG = window.GUG || {});

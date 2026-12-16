/* GroundUpGrowth: Scenario Comparison.
   Saves a baseline and up to three alternative strategies, all run through the same
   model.compute() as the simulator. Stored in this browser only (localStorage). */
(function (G) {
  "use strict";
  var fmt = G.fmt, S = G.state, U = G.ui, Mdl = G.model, C = G.charts, MET = G.metrics, esc = fmt.esc;
  var KEY = "gug.v1.scenarios", MAX = 3;
  var store = { baseline: null, alts: [] };
  var chartRow = "op", openId = null, clearArmed = false, clearTimer = 0, bound = false, root = null;

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function validInputs(i) {
    return !!i && S.FIELDS.every(function (f) { return fmt.isNum(i[f.id]) && S.check(f, i[f.id]) === ""; });
  }
  function load() {
    try {
      var o = JSON.parse(window.localStorage.getItem(KEY));
      if (!o) return;
      if (o.baseline && validInputs(o.baseline.inputs)) store.baseline = o.baseline;
      if (Array.isArray(o.alts)) store.alts = o.alts.filter(function (a) { return a && a.id && validInputs(a.inputs); }).slice(0, MAX);
    } catch (e) { /* storage unavailable: work in memory */ }
  }
  function save() { try { window.localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }
  load();

  /* ---------- presets ---------- */
  function rnd(id, v) { var f = S.byId(id), p = Math.pow(10, f.dec); return fmt.clamp(Math.round(v * p) / p, f.min, f.max); }
  function mrr(b) { return b.customers * b.price; }
  var PRESETS = [
    { id: "acquisition", name: "Acquisition-focused", blurb: "Spend 50% more on marketing",
      make: function (b) { return { budget: b.budget * 1.5, cpl: b.cpl * 1.15 }; },
      caveat: "Marketing spend rises 50% and cost per lead is assumed to rise 15%, because the easiest audiences are reached first. More customers also means more cash spent before they pay back." },
    { id: "retention", name: "Retention-focused", blurb: "Cut churn by a quarter",
      make: function (b) { return { churn: b.churn * 0.75, other: b.other + mrr(b) * 0.03 }; },
      caveat: "Churn falls by 25%, and a retention program costing 3% of current revenue is added to other operating expenses. Whether a program can really deliver that drop is the key assumption to test." },
    { id: "conversion", name: "Conversion-focused", blurb: "Convert 25% more leads",
      make: function (b) { return { conv: b.conv * 1.25, other: b.other + mrr(b) * 0.02 }; },
      caveat: "Conversion improves by 25% (for example 8% to 10%), with testing and tools costing 2% of current revenue. Gains from better onboarding or offers are uncertain and often smaller than hoped." },
    { id: "pricing", name: "Pricing-focused", blurb: "Raise price 10%",
      make: function (b) { return { price: b.price * 1.1, churn: b.churn + 0.5 }; },
      caveat: "Price rises 10% and churn is assumed to rise by half a percentage point as some customers leave. If customers are more price-sensitive than that, the benefit shrinks quickly." },
    { id: "cost", name: "Cost reduction", blurb: "Trim fixed and other costs 15%",
      make: function (b) { return { fixed: b.fixed * 0.85, other: b.other * 0.85 }; },
      caveat: "Fixed and other operating costs fall 15%. The model assumes this does not hurt service, churn or conversion, which cuts sometimes do." },
    { id: "custom", name: "Custom scenario", blurb: "Start from the baseline and edit",
      make: function () { return {}; },
      caveat: "These are your own changes. Check that each assumption is realistic, since the model holds every rate constant." }
  ];
  function presetById(id) { return PRESETS.filter(function (p) { return p.id === id; })[0]; }

  function makeAlt(presetId) {
    var p = presetById(presetId), inputs = clone(store.baseline.inputs), ch = p.make(inputs);
    Object.keys(ch).forEach(function (k) { inputs[k] = rnd(k, ch[k]); });
    return { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), preset: p.id, name: p.name, inputs: inputs };
  }

  /* ---------- metric rows ---------- */
  var ROWS = [
    { id: "rev", label: "Month-end recurring revenue", key: "mrrProj", get: function (m) { return m.projected.revenue; }, type: "money", better: 1 },
    { id: "gp", label: "Gross profit, month-end run-rate", key: "grossProfit", get: function (m) { return m.projected.grossProfit; }, type: "money", better: 1 },
    { id: "op", label: "Operating profit, month-end run-rate", key: "opProfit", get: function (m) { return m.projected.operatingProfit; }, type: "money", better: 1 },
    { id: "margin", label: "Operating profit margin", key: "opMargin", get: function (m) { return m.projected.margin; }, type: "pct", better: 1 },
    { id: "cac", label: "Customer acquisition cost", key: "cac", get: function (m) { return m.cac; }, type: "auto", better: -1 },
    { id: "ltv", label: "Customer lifetime value", key: "ltv", get: function (m) { return m.ltv; }, type: "auto", better: 1 },
    { id: "ltvcac", label: "LTV-to-CAC ratio", key: "ltvCac", get: function (m) { return m.ltvCac; }, type: "ratio", better: 1 },
    { id: "payback", label: "CAC payback period", key: "payback", get: function (m) { return m.payback; }, type: "months", better: -1 },
    { id: "new", label: "New customers per month", key: "newCust", get: function (m) { return m.newCust; }, type: "num1", better: 1 },
    { id: "net", label: "Net customer growth", key: "netGrowth", get: function (m) { return m.netGrowth; }, type: "signed", better: 1 },
    { id: "be", label: "Break-even customers", key: "breakEven", get: function (m) { return m.breakEven ? m.breakEven.customers : null; }, type: "num0", better: -1 }
  ];
  function rowById(id) { return ROWS.filter(function (r) { return r.id === id; })[0]; }

  function fmtVal(r, v) {
    if (!fmt.isNum(v)) return "\u2014";
    switch (r.type) {
      case "money": return fmt.money(v);
      case "auto": return fmt.moneyAuto(v);
      case "pct": return fmt.pct(v, 1);
      case "ratio": return fmt.ratio(v);
      case "months": return fmt.months(v);
      case "num1": return fmt.num(v, 1);
      case "signed": return fmt.signed(v, 1);
      default: return fmt.num(v, 0);
    }
  }
  function fmtDelta(r, d) {
    var t;
    switch (r.type) {
      case "money": t = (d > 0 ? "+" : "") + fmt.money(d); break;
      case "auto": t = (d > 0 ? "+" : "") + fmt.moneyAuto(d); break;
      case "pct": t = fmt.signed(d * 100, 1) + " pts"; break;
      case "ratio": t = (d < 0 ? fmt.MINUS : "+") + Math.abs(d).toFixed(1) + "\u00d7"; break;
      case "months": t = fmt.signed(d, 1) + " mo"; break;
      case "num0": t = fmt.signed(d, 0); break;
      default: t = fmt.signed(d, 1);
    }
    return /^[+\u2212]?\$?0(\.0+)?( pts| mo|\u00d7)?$/.test(t) ? "" : t;
  }
  function tone(r, d, t) { return !t ? "" : d * r.better > 0 ? "good" : "bad"; }

  function columns() {
    var cols = [{ name: "Baseline", base: true, m: Mdl.compute(store.baseline.inputs) }];
    store.alts.forEach(function (a) { cols.push({ name: a.name, alt: a, m: Mdl.compute(a.inputs) }); });
    return cols;
  }

  /* ---------- rendering ---------- */
  function when(iso) { try { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }); } catch (e) { return ""; } }

  function baselineCard() {
    var b = store.baseline;
    if (!b) {
      return '<article class="card sc-empty"><h3>Start with a baseline</h3>' +
        "<p>Your baseline is the strategy you are running today. Set it up in the Growth Simulator, then save it here and compare alternatives against it.</p>" +
        '<div class="hero-actions"><button type="button" class="btn primary" data-sc="save-baseline">Save current simulator settings as baseline</button>' +
        '<button type="button" class="btn" data-sc="examples">Try it with two examples</button></div></article>';
    }
    var live = JSON.stringify(S.get().inputs) !== JSON.stringify(b.inputs);
    return '<article class="card sc-base"><div class="sc-base-head"><div><h3>Baseline</h3><p class="note">' + esc(b.name) + ", saved " + esc(when(b.savedAt)) +
      (live ? ". The simulator has changed since, so it no longer matches." : ". It matches the simulator.") + '</p></div>' +
      '<div class="sc-base-actions"><button type="button" class="btn" data-sc="save-baseline">Update baseline from simulator</button>' +
      '<button type="button" class="btn quiet" data-sc="clear">' + (clearArmed ? "Click again to clear" : "Clear all scenarios") + "</button></div></div></article>";
  }

  function addBar() {
    if (!store.baseline) return "";
    var full = store.alts.length >= MAX;
    return '<section class="sec sc-sec" aria-labelledby="sc-add-h"><div class="sec-head"><div><h2 id="sc-add-h">Alternative strategies</h2>' +
      '<p class="lede">Add up to three. Each starts from your baseline with one focused change, and you can edit any input.</p></div>' +
      '<span class="count">' + store.alts.length + " of " + MAX + " added</span></div>" +
      '<div class="presets">' + PRESETS.map(function (p) {
        return '<button type="button" class="preset" data-sc="add:' + p.id + '"' + (full ? " disabled" : "") + "><strong>" + p.name + "</strong><span>" + p.blurb + "</span></button>";
      }).join("") + "</div>" + (full ? '<p class="note">You have added three. Remove one to add another.</p>' : "") + "</section>";
  }

  function valueText(f, v) {
    return f.unit === "$" ? fmt.money(v, f.dec) : f.unit === "%" ? fmt.num(v, f.dec) + "%" : fmt.num(v, 0);
  }
  function changesText(a) {
    var base = store.baseline.inputs, out = [];
    S.FIELDS.forEach(function (f) {
      if (a.inputs[f.id] !== base[f.id]) out.push("<li>" + f.label + ": " + valueText(f, base[f.id]) + " \u2192 <strong>" + valueText(f, a.inputs[f.id]) + "</strong></li>");
    });
    return out.length ? "<ul>" + out.join("") + "</ul>" : '<p class="muted">Same as the baseline so far.</p>';
  }

  function altCard(a) {
    var base = store.baseline.inputs;
    var fields = S.FIELDS.map(function (f) {
      var pre = f.unit === "$" ? '<span class="adorn">$</span>' : "", post = f.unit === "%" ? '<span class="adorn">%</span>' : "";
      return '<div class="sf" data-field="' + f.id + '"><label for="' + a.id + "-" + f.id + '">' + f.label + '</label><div class="num">' + pre +
        '<input id="' + a.id + "-" + f.id + '" class="sc-field" type="text" inputmode="decimal" autocomplete="off" value="' + fmt.field(a.inputs[f.id], f.dec) + '">' + post + "</div>" +
        '<span class="was">Baseline ' + valueText(f, base[f.id]) + '</span><p class="err" role="alert" hidden></p></div>';
    }).join("");
    return '<article class="card sc-alt" data-id="' + a.id + '"><div class="sc-alt-head"><label class="sr-only" for="' + a.id + '-name">Scenario name</label>' +
      '<input id="' + a.id + '-name" class="sc-name" type="text" maxlength="40" value="' + esc(a.name) + '">' +
      '<button type="button" class="btn quiet" data-sc="remove:' + a.id + '" aria-label="Remove ' + esc(a.name) + '">Remove</button></div>' +
      '<div class="sc-changes">' + changesText(a) + "</div>" +
      '<details class="sc-edit"' + (openId === a.id ? " open" : "") + '><summary>Adjust inputs</summary><div class="sf-grid">' + fields + "</div></details></article>";
  }

  function tableHTML(cols) {
    var head = "<tr><th scope=\"col\">Metric</th>" + cols.map(function (c) {
      return '<th scope="col"' + (c.base ? ' class="basecol"' : "") + ">" + esc(c.name) + (c.base ? "<small>today</small>" : "") + "</th>";
    }).join("") + "</tr>";
    var body = ROWS.map(function (r) {
      var vals = cols.map(function (c) { return r.get(c.m); });
      var nums = vals.filter(fmt.isNum), best = null;
      if (nums.length > 1 && Math.max.apply(null, nums) - Math.min.apply(null, nums) > 1e-9) best = r.better > 0 ? Math.max.apply(null, nums) : Math.min.apply(null, nums);
      var cells = vals.map(function (v, i) {
        var d = "", t = "";
        if (i > 0 && fmt.isNum(v) && fmt.isNum(vals[0])) { d = fmt.isNum(v - vals[0]) ? v - vals[0] : 0; t = fmtDelta(r, d); }
        var isBest = best !== null && fmt.isNum(v) && Math.abs(v - best) < 1e-9;
        return '<td class="' + (i === 0 ? "basecol " : "") + (isBest ? "best" : "") + '"><span class="v">' + fmtVal(r, v) + "</span>" +
          (t ? '<span class="d ' + tone(r, d, t) + '">' + t + " vs baseline</span>" : "") + "</td>";
      }).join("");
      return '<tr><th scope="row"><span>' + r.label + "</span>" + U.infoBtn(r.key) + "</th>" + cells + "</tr>";
    }).join("");
    return '<div class="chart-scroll"><table class="cmp"><caption class="sr-only">Scenario comparison</caption><thead>' + head + "</thead><tbody>" + body + "</tbody></table></div>" +
      '<p class="note">Shaded cells mark the best value in each row. Changes are measured against the baseline, and green or pink shows whether the change helps or hurts. Profit and revenue are month-end run-rates, not cash collected in the month.</p>';
  }

  var LABEL = { op: "Operating profit", ltvcac: "LTV-to-CAC", payback: "CAC payback", net: "Net customer growth", rev: "Month-end revenue", cac: "CAC" };
  function tradeoffCard(c, base) {
    var adv = [], dis = [];
    ["op", "rev", "ltvcac", "payback", "net", "cac"].forEach(function (id) {
      var r = rowById(id), v = r.get(c.m), b = r.get(base.m);
      if (!fmt.isNum(v) || !fmt.isNum(b)) return;
      var d = v - b, t = fmtDelta(r, d);
      if (!t) return;
      var s = LABEL[id] + (d > 0 ? " rises" : " falls") + " by " + t.replace(/^[+\u2212]/, "") + " (" + fmtVal(r, b) + " to " + fmtVal(r, v) + ")";
      (d * r.better > 0 ? adv : dis).push("<li>" + s + "</li>");
    });
    var p = presetById(c.alt.preset);
    return '<article class="card trade"><h3>' + esc(c.name) + "</h3>" +
      '<h4 class="good-h">Advantages</h4>' + (adv.length ? "<ul>" + adv.join("") + "</ul>" : '<p class="muted">No headline metric improves on the baseline.</p>') +
      '<h4 class="bad-h">Trade-offs</h4>' + (dis.length ? "<ul>" + dis.join("") + "</ul>" : '<p class="muted">No headline metric gets worse.</p>') +
      '<p class="note">' + esc(p ? p.caveat : "") + "</p></article>";
  }

  function chartBlock(cols) {
    var r = rowById(chartRow);
    var opts = [["op", "Operating profit"], ["rev", "Revenue"], ["ltvcac", "LTV-to-CAC"], ["payback", "Payback"]];
    var seg = '<fieldset class="seg wrap"><legend class="sr-only">Metric to chart</legend>' + opts.map(function (o) {
      return '<label><input type="radio" name="scmetric" value="' + o[0] + '"' + (chartRow === o[0] ? " checked" : "") + "><span>" + o[1] + "</span></label>";
    }).join("") + "</fieldset>";
    var items = cols.map(function (c) { return { name: c.name, value: r.get(c.m), base: !!c.base, text: fmtVal(r, r.get(c.m)) }; });
    return '<article class="card"><div class="chart-head"><h3>' + r.label + "</h3>" + seg + "</div>" + C.compareBars(items) +
      (r.better < 0 ? '<p class="note">For this metric lower is better.</p>' : "") + "</article>";
  }

  function renderResults() {
    var el = document.getElementById("sc-results");
    if (!el) return;
    U.closePop(false);
    if (!store.baseline) { el.innerHTML = ""; return; }
    if (!store.alts.length) {
      el.innerHTML = '<p class="note">Add an alternative strategy above to see the side-by-side comparison.</p>';
      return;
    }
    var cols = columns();
    el.innerHTML = '<section class="sec sc-sec" aria-labelledby="sc-cmp-h"><div class="sec-head"><div><h2 id="sc-cmp-h">Side-by-side comparison</h2>' +
      '<p class="lede">Every strategy runs through the same model as the simulator.</p></div></div><article class="card flush">' + tableHTML(cols) + "</article>" +
      '<div class="sc-chart">' + chartBlock(cols) + "</div></section>" +
      '<section class="sec sc-sec" aria-labelledby="sc-tr-h"><div class="sec-head"><div><h2 id="sc-tr-h">Advantages and trade-offs</h2>' +
      '<p class="lede">What each strategy gains, what it costs, and the assumption to question.</p></div></div><div class="trades">' +
      cols.slice(1).map(function (c) { return tradeoffCard(c, cols[0]); }).join("") + "</div>" +
      '<p class="note">These are estimates from a simple model with constant rates. They show what could happen if your assumptions hold, not what will happen.</p></section>';
  }

  function render() {
    var ed = store.alts.map(altCard).join("");
    root.innerHTML = '<header class="page-head"><h1 id="page-title" tabindex="-1">Scenario Comparison</h1>' +
      '<p class="lede">Save your current strategy as a baseline, then test up to three alternatives against it.</p></header>' +
      baselineCard() + addBar() + (ed ? '<div class="sc-alts">' + ed + "</div>" : "") + '<div id="sc-results"></div>';
    renderResults();
  }

  /* ---------- events ---------- */
  function altOf(el) {
    var card = el.closest(".sc-alt");
    if (!card) return null;
    var id = card.getAttribute("data-id");
    return store.alts.filter(function (a) { return a.id === id; })[0] || null;
  }

  function onClick(e) {
    var b = e.target.closest ? e.target.closest("[data-sc]") : null;
    if (!b || !root || !root.contains(b)) return;
    var act = b.getAttribute("data-sc"), parts = act.split(":");
    if (act === "save-baseline") {
      store.baseline = { name: S.get().name, savedAt: new Date().toISOString(), inputs: clone(S.get().inputs) };
      save(); render(); U.toast("Baseline saved from the simulator.");
    } else if (act === "examples") {
      store.baseline = { name: S.get().name, savedAt: new Date().toISOString(), inputs: clone(S.get().inputs) };
      store.alts = [makeAlt("acquisition"), makeAlt("retention")];
      save(); render(); U.toast("Baseline saved with two example strategies.");
    } else if (parts[0] === "add" && store.baseline && store.alts.length < MAX) {
      var a = makeAlt(parts[1]);
      store.alts.push(a); openId = a.id; save(); render();
      var card = root.querySelector('.sc-alt[data-id="' + a.id + '"]');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } else if (parts[0] === "remove") {
      store.alts = store.alts.filter(function (x) { return x.id !== parts[1]; });
      save(); render(); U.toast("Scenario removed.");
    } else if (act === "clear") {
      if (!clearArmed) {
        clearArmed = true; b.textContent = "Click again to clear";
        clearTimer = setTimeout(function () { clearArmed = false; if (b.isConnected) b.textContent = "Clear all scenarios"; }, 3500);
        return;
      }
      clearTimeout(clearTimer); clearArmed = false;
      store = { baseline: null, alts: [] }; save(); render(); U.toast("Scenarios cleared.");
    }
  }

  function onInput(e) {
    var t = e.target;
    if (!root || !root.contains(t)) return;
    var a = altOf(t);
    if (t.classList.contains("sc-name") && a) {
      a.name = t.value.trim().slice(0, 40) || "Scenario"; save(); renderResults();
    } else if (t.classList.contains("sc-field") && a) {
      var sf = t.closest(".sf"), f = S.byId(sf.getAttribute("data-field")), n = fmt.parse(t.value), msg = S.check(f, n);
      var err = sf.querySelector(".err");
      err.hidden = !msg; err.textContent = msg; sf.classList.toggle("invalid", !!msg);
      if (!msg) {
        a.inputs[f.id] = n; save();
        t.closest(".sc-alt").querySelector(".sc-changes").innerHTML = changesText(a);
        renderResults();
      }
    }
  }

  function onFocusOut(e) {
    var t = e.target;
    if (!root || !root.contains(t) || !t.classList || !t.classList.contains("sc-field")) return;
    var a = altOf(t), sf = t.closest(".sf");
    if (!a) return;
    var f = S.byId(sf.getAttribute("data-field"));
    t.value = fmt.field(a.inputs[f.id], f.dec);
    sf.querySelector(".err").hidden = true; sf.classList.remove("invalid");
  }

  function onChange(e) {
    if (e.target && e.target.name === "scmetric" && root && root.contains(e.target)) { chartRow = e.target.value; renderResults(); }
  }

  /* Remember which editors the person has opened. */
  function onToggle(e) {
    var d = e.target;
    if (d && d.classList && d.classList.contains("sc-edit")) {
      var a = altOf(d); if (a) openId = d.open ? a.id : (openId === a.id ? null : openId);
    }
  }

  G.scenarios = {
    get: function () { return store; },
    presets: function () { return PRESETS.map(function (p) { return { name: p.name, blurb: p.blurb, caveat: p.caveat }; }); },
    /* Data for Reports: formatted and raw comparison of baseline against alternatives. */
    compare: function () {
      if (!store.baseline) return null;
      var cols = columns();
      return {
        names: cols.map(function (c) { return c.name; }),
        inputs: S.FIELDS.map(function (f) {
          var vs = [store.baseline.inputs].concat(store.alts.map(function (a) { return a.inputs; })).map(function (x) { return x[f.id]; });
          return { label: f.label, text: vs.map(function (v) { return valueText(f, v); }), raw: vs, changed: vs.some(function (v) { return v !== vs[0]; }) };
        }),
        rows: ROWS.map(function (r) {
          var raw = cols.map(function (c) { return r.get(c.m); });
          return { label: r.label, text: raw.map(function (v) { return fmtVal(r, v); }), raw: raw };
        })
      };
    },
    /* Used by the Goal Planner: adds an alternative, creating a baseline from the simulator if none exists. */
    addAlt: function (name, inputs) {
      if (!store.baseline) store.baseline = { name: S.get().name, savedAt: new Date().toISOString(), inputs: clone(S.get().inputs) };
      if (store.alts.length >= MAX) return { ok: false };
      var a = { id: "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), preset: "custom", name: String(name).slice(0, 40), inputs: clone(inputs) };
      store.alts.push(a); save();
      return { ok: true };
    }
  };

  G.views.scenarios = {
    mount: function (r) {
      root = r;
      if (!bound) {
        document.addEventListener("click", onClick);
        document.addEventListener("input", onInput);
        document.addEventListener("focusout", onFocusOut);
        document.addEventListener("change", onChange);
        document.addEventListener("toggle", onToggle, true);
        bound = true;
      }
      render();
    },
    update: function () {}
  };
})(window.GUG = window.GUG || {});

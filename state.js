/* GroundUpGrowth: inputs, validation, demo data and local persistence.
   Everything is stored in this browser only (localStorage). Nothing is sent anywhere. */
(function (G) {
  "use strict";
  var fmt = G.fmt;
  var KEY = "gug.v1.state";

  var GROUPS = [
    { id: "acquisition", title: "Acquisition strategy", lede: "How marketing spend turns into paying customers." },
    { id: "retention", title: "Pricing and retention strategy", lede: "What customers pay, how long they stay, and what is left after delivery." },
    { id: "business", title: "Business financials", lede: "Your starting customer base and the costs that run alongside it." }
  ];

  /* min/max are hard limits for typed values; smin/smax are the slider's comfortable range. */
  var FIELDS = [
    { id: "budget", group: "acquisition", label: "Monthly marketing budget", info: "marketing", unit: "$", min: 0, max: 5000000, smin: 0, smax: 50000, step: 250, dec: 0,
      hint: "What you spend on marketing each month." },
    { id: "cpl", group: "acquisition", label: "Cost per lead", info: "cpl", unit: "$", min: 0.01, max: 10000, smin: 1, smax: 150, step: 0.5, dec: 2,
      hint: "Average cost to generate one lead. Must be above zero." },
    { id: "conv", group: "acquisition", label: "Lead-to-paid conversion rate", info: "conv", unit: "%", min: 0, max: 100, smin: 0, smax: 40, step: 0.1, dec: 1,
      hint: "Share of leads who become paying customers." },

    { id: "price", group: "retention", label: "Monthly subscription price", info: "price", unit: "$", min: 0, max: 100000, smin: 5, smax: 300, step: 1, dec: 2,
      hint: "What one customer pays each month." },
    { id: "churn", group: "retention", label: "Monthly customer churn", info: "churn", unit: "%", min: 0, max: 100, smin: 0, smax: 25, step: 0.1, dec: 1,
      hint: "Share of customers who cancel each month." },
    { id: "gm", group: "retention", label: "Gross margin", info: "gm", unit: "%", min: 0, max: 100, smin: 10, smax: 95, step: 1, dec: 1,
      hint: "Revenue left after direct delivery costs." },

    { id: "customers", group: "business", label: "Existing paying customers", info: "customers", unit: "customers", min: 0, max: 10000000, smin: 0, smax: 5000, step: 10, dec: 0, int: true,
      hint: "Customers paying you at the start of the month." },
    { id: "fixed", group: "business", label: "Monthly fixed operating costs", info: "fixed", unit: "$", min: 0, max: 10000000, smin: 0, smax: 50000, step: 100, dec: 0,
      hint: "Salaries, software, rent: costs that do not move with customers." },
    { id: "other", group: "business", label: "Other operating expenses", info: "other", unit: "$", min: 0, max: 10000000, smin: 0, smax: 20000, step: 100, dec: 0,
      hint: "Operating costs not already in gross margin or fixed costs." }
  ];

  var DEMO = {
    name: "Fernlane Tea Club",
    inputs: { budget: 6000, cpl: 12, conv: 8, price: 34, churn: 6, gm: 55, customers: 520, fixed: 2800, other: 700 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function byId(id) { for (var i = 0; i < FIELDS.length; i++) if (FIELDS[i].id === id) return FIELDS[i]; return null; }

  /* Returns "" when valid, otherwise a message to show next to the field. */
  function check(f, v) {
    if (!fmt.isNum(v)) return "Enter a number, for example " + fmt.field(DEMO.inputs[f.id], f.dec) + ".";
    if (f.int && Math.floor(v) !== v) return "Enter a whole number of customers.";
    if (v < f.min || v > f.max) {
      var nice = function (x) { return (f.unit === "$" ? "$" : "") + fmt.field(x, Number.isInteger(x) ? 0 : f.dec) + (f.unit === "%" ? "%" : ""); };
      return "Enter a value between " + nice(f.min) + " and " + nice(f.max) + ".";
    }
    return "";
  }

  var state = { mode: "demo", name: DEMO.name, inputs: clone(DEMO.inputs) };
  var subs = [];
  var saveTimer = null;
  var storageOk = true;
  var applied = null; /* { label, prev } for the Advisor's Apply Scenario, with undo */

  function load() {
    try {
      var raw = window.localStorage.getItem(KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object" || !o.inputs) return;
      var next = clone(DEMO.inputs);
      FIELDS.forEach(function (f) {
        var v = o.inputs[f.id];
        if (fmt.isNum(v) && check(f, v) === "") next[f.id] = v;
      });
      state.inputs = next;
      state.mode = o.mode === "own" ? "own" : "demo";
      state.name = typeof o.name === "string" && o.name.trim() ? o.name.trim().slice(0, 60) : DEMO.name;
      if (state.mode === "demo" && !o.name) state.name = DEMO.name;
    } catch (e) { storageOk = false; }
  }

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { window.localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; }
      catch (e) { storageOk = false; }
    }, 150);
  }

  function emit() {
    for (var i = 0; i < subs.length; i++) subs[i](state);
    save();
  }

  load();

  G.state = {
    FIELDS: FIELDS,
    GROUPS: GROUPS,
    DEMO: DEMO,
    byId: byId,
    check: check,
    get: function () { return state; },
    storageOk: function () { return storageOk; },
    subscribe: function (fn) { subs.push(fn); },
    setInput: function (id, v) {
      var f = byId(id);
      if (!f || check(f, v) !== "") return false;
      if (state.inputs[id] === v) return true;
      state.inputs[id] = v;
      emit();
      return true;
    },
    setName: function (name) {
      var n = String(name || "").trim().slice(0, 60);
      state.name = n || (state.mode === "demo" ? DEMO.name : "My business");
      emit();
    },
    useOwn: function () {
      state.mode = "own";
      state.name = "My business";
      emit();
    },
    applyInputs: function (label, changes) {
      applied = { label: label, prev: clone(state.inputs) };
      Object.keys(changes).forEach(function (k) { var f = byId(k); if (f && check(f, changes[k]) === "") state.inputs[k] = changes[k]; });
      emit();
    },
    getApplied: function () { return applied; },
    undoApply: function () {
      if (!applied) return false;
      state.inputs = applied.prev; applied = null; emit(); return true;
    },
    dismissApplied: function () { applied = null; emit(); },
    reset: function () {
      applied = null;
      state = { mode: "demo", name: DEMO.name, inputs: clone(DEMO.inputs) };
      emit();
    }
  };
})(window.GUG = window.GUG || {});

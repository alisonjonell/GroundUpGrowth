/* GroundUpGrowth: number formatting and parsing helpers */
(function (G) {
  "use strict";
  var MINUS = "\u2212";

  function isNum(x) { return typeof x === "number" && isFinite(x); }
  function group(n, d) {
    return Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function roundsToZero(n, d) { return Number(Math.abs(n).toFixed(d)) === 0; }

  var F = {
    MINUS: MINUS,
    isNum: isNum,

    money: function (x, d) {
      if (!isNum(x)) return "\u2014";
      d = d == null ? 0 : d;
      var neg = x < 0 && !roundsToZero(x, d);
      return (neg ? MINUS : "") + "$" + group(x, d);
    },
    /* Whole dollars for large values, cents for small ones (CAC, price, cost per lead). */
    moneyAuto: function (x) {
      if (!isNum(x)) return "\u2014";
      return F.money(x, Math.abs(x) >= 100 ? 0 : 2);
    },
    /* Compact for chart labels: $17,680 stays in full, $1.2M is shortened. */
    moneyChart: function (x) {
      if (!isNum(x)) return "\u2014";
      var a = Math.abs(x);
      if (a < 100000) return F.money(x, 0);
      var s = a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M" : Math.round(a / 1e3) + "k";
      return (x < 0 ? MINUS : "") + "$" + s.replace(".0M", "M");
    },
    num: function (x, d) {
      if (!isNum(x)) return "\u2014";
      d = d == null ? 0 : d;
      return (x < 0 && !roundsToZero(x, d) ? MINUS : "") + group(x, d);
    },
    signed: function (x, d) {
      if (!isNum(x)) return "\u2014";
      d = d == null ? 1 : d;
      if (roundsToZero(x, d)) return group(0, d);
      return (x < 0 ? MINUS : "+") + group(x, d);
    },
    /* r is a ratio: 0.06 becomes 6.0% */
    pct: function (r, d) {
      if (!isNum(r)) return "\u2014";
      d = d == null ? 1 : d;
      var p = r * 100;
      return (p < 0 && !roundsToZero(p, d) ? MINUS : "") + group(p, d) + "%";
    },
    months: function (x) {
      if (!isNum(x)) return "\u2014";
      var s = x.toFixed(1);
      return s + (s === "1.0" ? " month" : " months");
    },
    ratio: function (x) {
      if (!isNum(x)) return "\u2014";
      return (x >= 100 ? Math.round(x).toString() : x.toFixed(1)) + "\u00d7";
    },
    esc: function (s) {
      return String(s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    },
    /* Accepts "$1,200", "6.5%", "  42 ". Returns NaN for anything that is not a plain number. */
    parse: function (s) {
      if (typeof s === "number") return s;
      var t = String(s).replace(/[\s$,%]/g, "").replace(/\u2212/g, "-");
      if (t === "") return NaN;
      if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
      return Number(t);
    },
    clamp: function (v, lo, hi) { return Math.min(hi, Math.max(lo, v)); },
    /* Plain text for an input box: thousands separators, fixed decimals. */
    field: function (v, d) {
      if (!isNum(v)) return "";
      return group(v, d || 0);
    }
  };

  G.fmt = F;
})(window.GUG = window.GUG || {});

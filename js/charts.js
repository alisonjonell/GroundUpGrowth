/* GroundUpGrowth: dependency-free charts. Each function returns an HTML or SVG string.
   Colours come from CSS variables so charts follow the page theme. */
(function (G) {
  "use strict";
  var fmt = G.fmt;
  var esc = fmt.esc;

  /* ---------- Acquisition funnel (HTML/CSS, responsive) ---------- */
  function funnel(m) {
    var i = m.inputs;
    var stages = [
      { cls: "f1", label: "Marketing budget", value: fmt.money(i.budget), sub: "per month", w: 100, empty: i.budget <= 0 },
      { cls: "f2", label: "Leads", value: fmt.num(m.leads, 0), sub: "interested prospects", w: 72, empty: m.leads <= 0 },
      { cls: "f3", label: "New paying customers", value: fmt.num(m.newCust, 1), sub: "joining this month", w: 46, empty: m.newCust <= 0 }
    ];
    var links = [
      "\u00f7 " + fmt.money(i.cpl, 2) + " cost per lead",
      "\u00d7 " + fmt.num(i.conv, 1) + "% convert to paid"
    ];
    var out = '<div class="funnel">';
    stages.forEach(function (s, idx) {
      var next = stages[idx + 1];
      var cut = next ? ((1 - next.w / s.w) / 2) * 100 : 0;
      var clip = "polygon(0 0,100% 0," + (100 - cut).toFixed(1) + "% 100%," + cut.toFixed(1) + "% 100%)";
      out += '<div class="f-stage ' + s.cls + (s.empty ? " is-empty" : "") + '" style="width:' + s.w + "%;clip-path:" + clip + '">' +
        '<span class="f-value">' + s.value + "</span>" +
        '<span class="f-label">' + s.label + "</span></div>";
      if (links[idx]) out += '<div class="f-link">' + esc(links[idx]) + "</div>";
    });
    out += "</div>";
    out += '<p class="funnel-foot">';
    if (m.cac !== null) {
      out += "Each new customer costs about <strong>" + fmt.moneyAuto(m.cac) + "</strong> to win (CAC).";
    } else {
      out += esc(m.funnelNote || m.reasons.cac || "");
    }
    out += ' <span class="muted">Shapes show the stages, not their relative size.</span></p>';
    return out;
  }

  /* ---------- Customer movement ---------- */
  function movement(m) {
    var mx = Math.max(m.newCust, m.churned, 1e-9);
    var w1 = (m.newCust / mx) * 100, w2 = (m.churned / mx) * 100;
    var i = m.inputs;
    var growth = m.growthRate;
    return '<div class="move">' +
      '<div class="move-row"><span class="move-name">New customers</span><div class="move-bar"><i class="in" style="width:' + w1.toFixed(1) + '%"></i></div><b>+' + fmt.num(m.newCust, 1) + "</b></div>" +
      '<div class="move-row"><span class="move-name">Lost to churn</span><div class="move-bar"><i class="out" style="width:' + w2.toFixed(1) + '%"></i></div><b>' + fmt.MINUS + fmt.num(m.churned, 1) + "</b></div>" +
      "</div>" +
      '<dl class="bridge">' +
      "<div><dt>Start of month</dt><dd>" + fmt.num(i.customers, 0) + "</dd></div>" +
      "<div><dt>Net change</dt><dd>" + fmt.signed(m.netGrowth, 1) + "</dd></div>" +
      "<div><dt>End of month</dt><dd>" + fmt.num(m.endCustomers, 1) + "</dd></div>" +
      "</dl>" +
      '<p class="funnel-foot">' + (growth === null ? "There are no existing customers yet, so growth is not shown as a percentage." :
        "Customer base " + (m.netGrowth >= 0 ? "grows" : "shrinks") + " by <strong>" + fmt.pct(Math.abs(growth)) + "</strong> this month.") + "</p>";
  }

  /* ---------- LTV against CAC ---------- */
  function ltvCacBars(m) {
    if (m.ltv === null || m.cac === null) {
      return '<p class="empty">' + esc(m.ltv === null ? m.reasons.ltv : m.reasons.cac) + "</p>";
    }
    var mx = Math.max(m.ltv, m.cac, 1e-9);
    return '<div class="pair">' +
      '<div class="pair-row"><span>Lifetime value</span><div class="pair-bar"><i class="ltv" style="width:' + ((m.ltv / mx) * 100).toFixed(1) + '%"></i></div><b>' + fmt.moneyAuto(m.ltv) + "</b></div>" +
      '<div class="pair-row"><span>Cost to acquire</span><div class="pair-bar"><i class="cac" style="width:' + ((m.cac / mx) * 100).toFixed(1) + '%"></i></div><b>' + fmt.moneyAuto(m.cac) + "</b></div>" +
      "</div>" +
      '<p class="funnel-foot">Each customer is expected to return <strong>' + fmt.moneyAuto(m.ltv) + "</strong> in gross profit over their lifetime, against <strong>" + fmt.moneyAuto(m.cac) + "</strong> spent to win them.</p>";
  }

  function ratioMeter(m) {
    if (m.ltvCac === null) return '<p class="empty">' + esc(m.reasons.ltvCac || "Not available.") + "</p>";
    var r = m.ltvCac;
    var pos = (Math.min(r, 5) / 5) * 100;
    var st = G.model.status.ltvCac(r);
    return '<div class="meter" role="img" aria-label="LTV to CAC ratio of ' + r.toFixed(1) + ' times. ' + esc(st.label) + '">' +
      '<div class="meter-track"><span class="z bad" style="width:20%"></span><span class="z warn" style="width:40%"></span><span class="z good" style="width:40%"></span>' +
      '<span class="meter-mark" style="left:' + pos.toFixed(1) + '%"><b>' + fmt.ratio(r) + "</b></span></div>" +
      '<div class="meter-scale"><span style="left:0">0\u00d7</span><span style="left:20%">1\u00d7</span><span style="left:60%">3\u00d7</span><span style="left:100%">5\u00d7+</span></div></div>' +
      '<p class="funnel-foot">' + esc(st.label) + ". Rule-of-thumb zones: below 1\u00d7, 1\u00d7 to 3\u00d7, and 3\u00d7 or more.</p>";
  }

  /* ---------- Where the money goes (waterfall) ---------- */
  function waterfall(m, view) {
    var f = view === "current" ? m.current : m.projected;
    var steps = [
      { k: "Revenue", v: f.revenue, t: "start", cls: "c-rev" },
      { k: "COGS", v: -f.cogs, t: "delta", cls: "c-cost" },
      { k: "Gross profit", v: f.grossProfit, t: "sub", cls: "c-sub" },
      { k: "Marketing", v: -f.marketing, t: "delta", cls: "c-cost" },
      { k: "Fixed costs", v: -f.fixed, t: "delta", cls: "c-cost" },
      { k: "Other", v: -f.other, t: "delta", cls: "c-cost" },
      { k: "Operating profit", v: f.operatingProfit, t: "end", cls: f.operatingProfit >= 0 ? "c-rev" : "c-neg" }
    ];
    var run = 0, lo = 0, hi = 0;
    steps.forEach(function (s) {
      if (s.t === "start") { s.a = 0; s.b = s.v; run = s.v; }
      else if (s.t === "delta") { s.a = run; s.b = run + s.v; run = s.b; }
      else { s.a = 0; s.b = s.v; run = s.v; }
      lo = Math.min(lo, s.a, s.b); hi = Math.max(hi, s.a, s.b);
    });
    if (hi - lo < 1e-9) return '<p class="empty">There is no revenue or cost to chart yet. Add customers, a price or some costs.</p>';

    var W = 620, H = 300, top = 30, bottom = 46, left = 10, right = 10;
    var plotH = H - top - bottom;
    var y = function (v) { return top + ((hi - v) / (hi - lo)) * plotH; };
    var colW = (W - left - right) / steps.length, bw = colW * 0.6;
    var rev = f.revenue;
    var svg = '<div class="chart-scroll"><svg class="wf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Waterfall from revenue to operating profit, ' + (view === "current" ? "current" : "projected month-end") + ' run-rate. The table below gives the same figures.">';
    svg += '<line class="axis" x1="' + left + '" x2="' + (W - right) + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>';
    steps.forEach(function (s, idx) {
      var x = left + idx * colW + (colW - bw) / 2;
      var y1 = y(Math.max(s.a, s.b)), y2 = y(Math.min(s.a, s.b));
      var h = Math.max(1.5, y2 - y1);
      var share = rev > 0 ? " (" + fmt.pct(Math.abs(s.v) / rev, 1) + " of revenue)" : "";
      var tip = s.k + ": " + fmt.money(s.v) + share;
      svg += '<rect class="bar ' + s.cls + '" x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" tabindex="0" data-tip="' + esc(tip) + '"/>';
      var labelUp = s.v >= 0 || s.t === "delta" ? y1 - 7 : y2 + 15;
      if (s.t === "delta") labelUp = y1 - 7;
      svg += '<text class="val" x="' + (x + bw / 2).toFixed(1) + '" y="' + labelUp.toFixed(1) + '" text-anchor="middle">' + fmt.moneyChart(s.v) + "</text>";
      svg += '<text class="cat" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 16) + '" text-anchor="middle">' + s.k + "</text>";
      if (idx < steps.length - 1) {
        var lvl = s.t === "delta" ? s.b : s.b;
        svg += '<line class="conn" x1="' + (x + bw).toFixed(1) + '" x2="' + (x + colW).toFixed(1) + '" y1="' + y(lvl).toFixed(1) + '" y2="' + y(lvl).toFixed(1) + '"/>';
      }
    });
    svg += "</svg></div>";
    return svg;
  }

  /* ---------- Where revenue comes from (donut) ---------- */
  function donut(m) {
    var total = m.mix.total;
    if (total <= 0) return '<p class="empty">No recurring revenue yet. Add paying customers and a price to see where it comes from.</p>';
    var r = 70, C = 2 * Math.PI * r;
    var parts = [
      { k: "Kept from existing customers", v: m.mix.retained, cls: "d-keep" },
      { k: "From new customers", v: m.mix.fresh, cls: "d-new" }
    ];
    var offset = 0;
    var svg = '<svg class="donut" viewBox="0 0 200 200" role="img" aria-label="Projected month-end revenue: ' +
      parts.map(function (p) { return fmt.pct(p.v / total, 0) + " " + p.k.toLowerCase(); }).join(", ") + '"><g transform="rotate(-90 100 100)">';
    parts.forEach(function (p) {
      var len = (p.v / total) * C;
      if (len <= 0) return;
      svg += '<circle class="seg ' + p.cls + '" cx="100" cy="100" r="' + r + '" fill="none" stroke-width="26" stroke-dasharray="' + len.toFixed(2) + " " + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" tabindex="0" data-tip="' + esc(p.k + ": " + fmt.money(p.v) + " (" + fmt.pct(p.v / total, 1) + ")") + '"/>';
      offset += len;
    });
    svg += '</g><text class="d-top" x="100" y="94" text-anchor="middle">Month-end</text><text class="d-num" x="100" y="118" text-anchor="middle">' + fmt.moneyChart(total) + "</text></svg>";
    var legend = '<ul class="legend">' + parts.map(function (p) {
      return '<li><i class="sw ' + p.cls + '"></i><span>' + p.k + "</span><b>" + fmt.money(p.v) + "</b><em>" + fmt.pct(p.v / total, 0) + "</em></li>";
    }).join("") + "</ul>";
    return '<div class="donut-wrap">' + svg + legend + "</div>";
  }

  /* ---------- Scenario comparison bars (zero-based, handles negatives) ---------- */
  function compareBars(items) {
    var vals = items.map(function (i) { return i.value; }).filter(fmt.isNum);
    if (!vals.length) return '<p class="empty">This metric is not available for these scenarios.</p>';
    var lo = Math.min.apply(null, vals.concat(0)), hi = Math.max.apply(null, vals.concat(0));
    if (hi - lo < 1e-9) hi = lo + 1;
    var W = 620, rowH = 42, labelW = 170, valW = 96, plotW = W - labelW - valW, H = items.length * rowH + 8;
    var x = function (v) { return labelW + ((v - lo) / (hi - lo)) * plotW; };
    var x0 = x(0);
    var svg = '<div class="chart-scroll"><svg class="wf" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Bar chart comparing scenarios. The table above gives the same figures.">';
    items.forEach(function (it, idx) {
      var y = 4 + idx * rowH, name = it.name.length > 24 ? it.name.slice(0, 23) + "\u2026" : it.name;
      svg += '<text class="cat" x="0" y="' + (y + rowH / 2 + 4) + '">' + esc(name) + "</text>";
      if (fmt.isNum(it.value)) {
        var xv = x(it.value), cls = it.base ? "c-base" : it.value < 0 ? "c-neg" : "c-rev";
        svg += '<rect class="bar ' + cls + '" x="' + Math.min(x0, xv).toFixed(1) + '" y="' + (y + 9) + '" width="' + Math.max(2, Math.abs(xv - x0)).toFixed(1) + '" height="24" rx="5" tabindex="0" data-tip="' + esc(it.name + ": " + it.text) + '"/>';
      }
      svg += '<text class="val" x="' + W + '" y="' + (y + rowH / 2 + 4) + '" text-anchor="end">' + esc(it.text) + "</text>";
    });
    svg += '<line class="axis" x1="' + x0.toFixed(1) + '" x2="' + x0.toFixed(1) + '" y1="0" y2="' + H + '"/></svg></div>';
    return svg;
  }

  /* ---------- Line chart with hover/keyboard guide (forecast) ---------- */
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
  }
  /* series: [{ name, cls, values }]; opts: { zero, tick(v), tip(v) } */
  function lineChart(series, opts) {
    if (!series.length) return '<p class="empty">Turn on at least one scenario to see the chart.</p>';
    var all = [];
    series.forEach(function (s) { s.values.forEach(function (v) { if (fmt.isNum(v)) all.push(v); }); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    if (opts.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi - lo < 1e-9) { var pad = Math.max(Math.abs(hi) * 0.1, 1); lo -= pad; hi += pad; }
    else if (!opts.zero) { var m = (hi - lo) * 0.12; lo -= m; hi += m; }
    var step = niceStep((hi - lo) / 4);
    lo = Math.floor(lo / step + 1e-9) * step; hi = Math.ceil(hi / step - 1e-9) * step;
    var W = 720, H = 340, ml = 66, mr = 18, mt = 16, mb = 40, n = series[0].values.length;
    var x = function (i) { return ml + (i * (W - ml - mr)) / (n - 1); };
    var y = function (v) { return mt + ((hi - v) / (hi - lo)) * (H - mt - mb); };
    var svg = '<div class="chart-scroll"><svg class="lc" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Line chart over twelve months. The monthly table below gives the same figures.">';
    for (var t = lo; t <= hi + step / 2; t += step) {
      svg += '<line class="' + (Math.abs(t) < step / 1000 ? "zero" : "grid") + '" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y(t).toFixed(1) + '" y2="' + y(t).toFixed(1) + '"/>' +
        '<text class="tick" x="' + (ml - 8) + '" y="' + (y(t) + 4).toFixed(1) + '" text-anchor="end">' + opts.tick(Math.abs(t) < step / 1000 ? 0 : t) + "</text>";
    }
    for (var i = 0; i < n; i++) svg += '<text class="tick" x="' + x(i).toFixed(1) + '" y="' + (H - 18) + '" text-anchor="middle">' + (i + 1) + "</text>";
    svg += '<text class="tick" x="' + ((ml + W - mr) / 2) + '" y="' + (H - 2) + '" text-anchor="middle">Month</text>';
    series.forEach(function (s) {
      var d = s.values.map(function (v, i) { return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join("");
      svg += '<path class="ln ' + s.cls + '" d="' + d + '"/>';
      s.values.forEach(function (v, i) { svg += '<circle class="pt ' + s.cls + '" cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="' + (i === n - 1 ? 4.5 : 2.6) + '"/>'; });
    });
    var half = (W - ml - mr) / (n - 1) / 2;
    for (var j = 0; j < n; j++) {
      var tip = "Month " + (j + 1) + "\n" + series.map(function (s) { return s.name + ": " + opts.tip(s.values[j]); }).join("\n");
      svg += '<g class="col" tabindex="0" data-tip="' + esc(tip) + '"><rect x="' + (x(j) - half).toFixed(1) + '" y="' + mt + '" width="' + (half * 2).toFixed(1) + '" height="' + (H - mt - mb) + '"/>' +
        '<line x1="' + x(j).toFixed(1) + '" x2="' + x(j).toFixed(1) + '" y1="' + mt + '" y2="' + (H - mb) + '"/></g>';
    }
    return svg + "</svg></div>";
  }

  G.charts = { lineChart: lineChart, compareBars: compareBars, funnel: funnel, movement: movement, ltvCacBars: ltvCacBars, ratioMeter: ratioMeter, waterfall: waterfall, donut: donut };
})(window.GUG = window.GUG || {});

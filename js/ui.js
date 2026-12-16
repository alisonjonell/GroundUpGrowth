/* GroundUpGrowth: shared interface pieces (tiles, info popovers, tooltips, toast). */
(function (G) {
  "use strict";
  var fmt = G.fmt, M = G.metrics;
  var U = {};

  U.infoBtn = function (key) {
    var d = M[key];
    if (!d) return "";
    return '<button type="button" class="info" data-info="' + key + '" aria-label="About ' + fmt.esc(d.label) + '" aria-expanded="false">i</button>';
  };

  U.chip = function (st, short) {
    if (!st || st.tone === "none" || !st.label) return "";
    return '<span class="chip ' + st.tone + '">' + fmt.esc(short && st.short ? st.short : st.label) + "</span>";
  };

  /* o: { key, label, value, note, chip, wide } */
  U.tile = function (o) {
    return '<article class="tile' + (o.wide ? " wide" : "") + '">' +
      '<header><span class="tile-label">' + o.label + "</span>" + U.infoBtn(o.key) + "</header>" +
      '<div class="tile-value">' + o.value + "</div>" +
      (o.note ? '<p class="tile-note">' + o.note + "</p>" : "") +
      (o.chip ? U.chip(o.chip) : "") + "</article>";
  };

  /* ---------- Info popover ---------- */
  var pop = null, openBtn = null;

  U.closePop = function (refocus) {
    if (!pop || pop.hidden) return;
    pop.hidden = true;
    if (openBtn) {
      openBtn.setAttribute("aria-expanded", "false");
      if (refocus && document.body.contains(openBtn)) openBtn.focus();
    }
    openBtn = null;
  };

  function openPop(btn) {
    var d = M[btn.getAttribute("data-info")];
    if (!d) return;
    pop.innerHTML = "<h4>" + fmt.esc(d.label) + "</h4><p>" + fmt.esc(d.plain) + "</p>" +
      "<dl><dt>Formula</dt><dd>" + fmt.esc(d.formula) + "</dd><dt>Why it matters</dt><dd>" + fmt.esc(d.why) + "</dd></dl>";
    pop.hidden = false;
    openBtn = btn;
    btn.setAttribute("aria-expanded", "true");
    var r = btn.getBoundingClientRect();
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), window.innerWidth - pw - 12);
    var topPos = r.bottom + 8;
    if (topPos + ph > window.innerHeight - 12) topPos = Math.max(12, r.top - ph - 8);
    pop.style.left = left + "px";
    pop.style.top = topPos + "px";
  }

  U.initInfo = function () {
    pop = document.createElement("div");
    pop.className = "infopop";
    pop.id = "infopop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Metric explanation");
    pop.hidden = true;
    document.body.appendChild(pop);

    document.addEventListener("click", function (e) {
      var b = e.target.closest ? e.target.closest(".info") : null;
      if (b) {
        e.preventDefault();
        var same = b === openBtn && !pop.hidden;
        U.closePop(false);
        if (!same) openPop(b);
        return;
      }
      if (!pop.hidden && !pop.contains(e.target)) U.closePop(false);
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") U.closePop(true); });
    window.addEventListener("resize", function () { U.closePop(false); });
    window.addEventListener("scroll", function () { U.closePop(false); }, { passive: true });
  };

  /* ---------- Chart tooltip ---------- */
  U.initTooltip = function () {
    var tip = document.createElement("div");
    tip.className = "tip";
    tip.hidden = true;
    tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);

    function place(x, y) {
      var w = tip.offsetWidth;
      tip.style.left = Math.min(Math.max(8, x - w / 2), window.innerWidth - w - 8) + "px";
      tip.style.top = Math.max(8, y - tip.offsetHeight - 12) + "px";
    }
    function show(el, x, y) { tip.textContent = el.getAttribute("data-tip"); tip.hidden = false; place(x, y); }
    function hide() { tip.hidden = true; }

    document.addEventListener("mouseover", function (e) {
      var t = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (t) show(t, e.clientX, e.clientY); else hide();
    });
    document.addEventListener("mousemove", function (e) {
      if (!tip.hidden) place(e.clientX, e.clientY);
    });
    document.addEventListener("focusin", function (e) {
      var t = e.target.closest ? e.target.closest("[data-tip]") : null;
      if (t) { var r = t.getBoundingClientRect(); show(t, r.left + r.width / 2, r.top); } else hide();
    });
    document.addEventListener("focusout", hide);
    window.addEventListener("scroll", hide, { passive: true });
  };

  /* ---------- Toast ---------- */
  var toastEl = null, toastTimer = null;
  U.toast = function (msg) {
    if (!toastEl) toastEl = document.getElementById("toast");
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2800);
  };

  G.ui = U;
})(window.GUG = window.GUG || {});

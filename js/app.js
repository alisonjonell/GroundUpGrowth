/* GroundUpGrowth: router, navigation and global actions. */
(function (G) {
  "use strict";
  var S = G.state, U = G.ui;

  var ICONS = {
    overview: '<path d="M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z"/>',
    simulator: '<path d="M5 6h14M5 12h14M5 18h14"/><circle cx="9" cy="6" r="2" fill="var(--bg-soft)"/><circle cx="15" cy="12" r="2" fill="var(--bg-soft)"/><circle cx="8" cy="18" r="2" fill="var(--bg-soft)"/>',
    scenarios: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
    forecast: '<path d="M4 17l5-5 4 3 7-8"/><path d="M4 20h16"/>',
    goals: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
    advisor: '<path d="M12 4a6 6 0 0 0-3.5 10.9V17h7v-2.1A6 6 0 0 0 12 4z"/><path d="M9.5 20h5"/>',
    reports: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    methodology: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>'
  };

  var NAV = [
    { id: "overview", label: "Overview" },
    { id: "simulator", label: "Growth Simulator" },
    { id: "scenarios", label: "Scenario Comparison" },
    { id: "forecast", label: "Growth Forecast" },
    { id: "goals", label: "Goal Planner" },
    { id: "advisor", label: "Strategic Advisor" },
    { id: "reports", label: "Reports" },
    { id: "methodology", label: "Methodology" }
  ];

  var current = null, root, raf = 0, resetArmed = false, resetTimer = 0;

  function buildNav() {
    document.getElementById("nav").innerHTML = NAV.map(function (n) {
      return '<a class="nav-link" href="#' + n.id + '" data-nav="' + n.id + '"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n.id] + "</svg><span>" + n.label + "</span>" +
        (n.soon ? '<em class="soon">Soon</em>' : "") + "</a>";
    }).join("");
  }

  function route(initial) {
    var id = (location.hash || "").replace("#", "");
    if (!G.views[id]) id = "welcome";
    var changed = current !== id;
    current = id;
    document.querySelectorAll(".nav-link").forEach(function (a) {
      var on = a.getAttribute("data-nav") === id;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    if (changed) {
      var hit = NAV.filter(function (n) { return n.id === id; })[0];
      var label = hit ? hit.label : "Welcome";
      document.body.classList.toggle("landing", id === "welcome");
      document.title = label + " | GroundUpGrowth";
      U.closePop(false);
      G.views[id].mount(root);
      root.classList.remove("enter"); void root.offsetWidth; root.classList.add("enter");
      if (!initial) {
        window.scrollTo(0, 0);
        var h = document.getElementById("page-title");
        if (h) h.focus({ preventScroll: true });
      }
    }
    setNav(false);
  }

  function setNav(open) {
    document.body.classList.toggle("nav-open", open);
    var b = document.getElementById("menu-btn");
    if (b) b.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(function () {
      raf = 0;
      if (current) G.views[current].update();
      var s = document.getElementById("save-note");
      if (s) s.textContent = S.storageOk() ? "Saved on this device" : "Storage is blocked, so changes will not be remembered";
    });
  }

  function disarmReset() {
    resetArmed = false; clearTimeout(resetTimer);
    document.querySelectorAll('[data-action="reset-demo"]').forEach(function (b) { b.textContent = "Reset to demo"; b.classList.remove("armed"); });
  }

  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!a) { if (e.target.id === "scrim") setNav(false); return; }
    var act = a.getAttribute("data-action");
    if (act === "goto") { location.hash = "#" + a.getAttribute("data-to"); }
    else if (act === "use-own") {
      S.useOwn();
      U.toast("Now using your own numbers. Replace the demo values with yours.");
      if (current !== "simulator") location.hash = "#simulator";
    } else if (act === "undo-apply") {
      if (S.undoApply()) U.toast("Restored your previous numbers.");
    } else if (act === "dismiss-apply") {
      S.dismissApplied();
    } else if (act === "reset-demo") {
      if (S.get().mode === "own" && !resetArmed) {
        resetArmed = true; a.textContent = "Click again to reset"; a.classList.add("armed");
        resetTimer = setTimeout(disarmReset, 3500);
        return;
      }
      disarmReset();
      S.reset();
      var g = G.views[current]; if (g && g.shownMode !== undefined) g.shownMode = null;
      U.toast("Reset to the Fernlane Tea Club demo.");
    }
  });

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.name === "fview") G.views.overview.setFinanceView(t.value);
    if (t.id === "biz-name") S.setName(t.value);
  });

  document.addEventListener("DOMContentLoaded", function () {
    root = document.getElementById("view");
    buildNav();
    U.initInfo();
    U.initTooltip();
    document.getElementById("menu-btn").addEventListener("click", function () { setNav(!document.body.classList.contains("nav-open")); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setNav(false); });
    window.addEventListener("hashchange", function () { route(false); });
    S.subscribe(schedule);
    route(true);
    schedule();
  });
})(window.GUG = window.GUG || {});

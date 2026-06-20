/* =========================================================================
   Agent Endeavour — shared site behaviour
   - Persisted light/dark theme toggle (respects system preference)
   - Accessible mobile navigation
   - Scroll-reveal animations
   - Auto current year + active doc section highlighting
   ========================================================================= */
(function () {
  "use strict";

  /* ---------- Theme ---------- */
  var STORAGE_KEY = "ae-theme";
  var root = document.documentElement;

  function systemPrefersDark() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function applyTheme(theme) {
    root.setAttribute("data-theme", theme);
    var toggle = document.querySelector(".theme-toggle");
    if (toggle) {
      toggle.setAttribute("aria-label", "Switch to " + (theme === "dark" ? "light" : "dark") + " theme");
    }
  }

  function initTheme() {
    var saved;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (e) { saved = null; }
    applyTheme(saved || (systemPrefersDark() ? "dark" : "light"));
  }

  function toggleTheme() {
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
  }

  // Apply as early as possible to avoid a flash.
  initTheme();

  /* ---------- DOM ready ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.querySelector(".theme-toggle");
    if (toggle) toggle.addEventListener("click", toggleTheme);

    /* Mobile nav */
    var navToggle = document.querySelector(".nav__toggle");
    var navLinks = document.getElementById("nav-links");
    if (navToggle && navLinks) {
      navToggle.addEventListener("click", function () {
        var open = navLinks.classList.toggle("open");
        navToggle.setAttribute("aria-expanded", open ? "true" : "false");
      });
      navLinks.addEventListener("click", function (e) {
        if (e.target.tagName === "A") {
          navLinks.classList.remove("open");
          navToggle.setAttribute("aria-expanded", "false");
        }
      });
    }

    /* Current year in footers */
    var yearEls = document.querySelectorAll("[data-year]");
    var year = String(new Date().getFullYear());
    yearEls.forEach(function (el) { el.textContent = year; });

    /* Scroll reveal */
    var revealEls = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window && revealEls.length) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            io.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12 });
      revealEls.forEach(function (el) { io.observe(el); });
    } else {
      revealEls.forEach(function (el) { el.classList.add("in"); });
    }

    /* Docs: highlight nav item for the section in view */
    var docLinks = document.querySelectorAll(".docs__nav a[href^='#']");
    if (docLinks.length && "IntersectionObserver" in window) {
      var map = {};
      docLinks.forEach(function (a) {
        var id = a.getAttribute("href").slice(1);
        var sec = document.getElementById(id);
        if (sec) map[id] = a;
      });
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            docLinks.forEach(function (a) { a.classList.remove("active"); });
            if (map[entry.target.id]) map[entry.target.id].classList.add("active");
          }
        });
      }, { rootMargin: "-40% 0px -55% 0px" });
      Object.keys(map).forEach(function (id) {
        var sec = document.getElementById(id);
        if (sec) spy.observe(sec);
      });
    }
  });
})();

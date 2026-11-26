/* Site-wide behaviour: theme, nav, table of contents, copy buttons, blog filters. */
(function () {
  "use strict";
  var root = document.documentElement;

  // Theme: stored choice, else system preference. Set early by an inline script in <head>.
  function setTheme(t) {
    root.setAttribute("data-theme", t);
    try { localStorage.setItem("theme", t); } catch (e) {}
    document.querySelectorAll(".theme-btn").forEach(function (b) { b.textContent = t === "light" ? "☾" : "☀"; });
    window.dispatchEvent(new CustomEvent("themechange", { detail: t }));
  }
  document.addEventListener("DOMContentLoaded", function () {
    setTheme(root.getAttribute("data-theme") || "dark");
    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.addEventListener("click", function () { setTheme(root.getAttribute("data-theme") === "light" ? "dark" : "light"); });
    });

    var menu = document.querySelector(".nav-menu");
    var links = document.querySelector(".nav-links");
    if (menu && links) menu.addEventListener("click", function () { links.classList.toggle("open"); });

    // Copy buttons on code blocks.
    document.querySelectorAll(".codebox").forEach(function (box) {
      var btn = box.querySelector(".copy");
      var pre = box.querySelector("pre");
      if (!btn || !pre) return;
      btn.addEventListener("click", function () {
        var text = pre.innerText;
        if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () {
          btn.textContent = "copied"; setTimeout(function () { btn.textContent = "copy"; }, 1200);
        });
      });
    });

    // Highlight the current section in the table of contents.
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
    if (tocLinks.length && "IntersectionObserver" in window) {
      var byId = {};
      tocLinks.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && byId[en.target.id]) {
            tocLinks.forEach(function (a) { a.classList.remove("on"); });
            byId[en.target.id].classList.add("on");
          }
        });
      }, { rootMargin: "-20% 0px -70% 0px" });
      Object.keys(byId).forEach(function (id) { var s = document.getElementById(id); if (s) obs.observe(s); });
    }

    // Math rendering (KaTeX auto-render is loaded only on pages that need it).
    if (window.renderMathInElement) {
      window.renderMathInElement(document.querySelector(".prose") || document.body, {
        delimiters: [{ left: "\\[", right: "\\]", display: true }, { left: "\\(", right: "\\)", display: false }],
        throwOnError: false
      });
    }

    initBlogIndex();
  });

  function initBlogIndex() {
    var list = document.querySelector(".posts");
    if (!list) return;
    var cards = Array.prototype.slice.call(list.querySelectorAll(".post-card"));
    var groups = Array.prototype.slice.call(list.querySelectorAll(".posts-group-title"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".chip, .curriculum .lvl"));
    var input = document.querySelector(".search input");
    var status = document.querySelector(".status");
    var active = "all";

    function apply() {
      var q = (input && input.value || "").trim().toLowerCase();
      var shown = 0;
      cards.forEach(function (c) {
        var okPath = active === "all" || (" " + c.getAttribute("data-paths") + " ").indexOf(" " + active + " ") >= 0;
        var okText = !q || c.getAttribute("data-search").indexOf(q) >= 0;
        var show = okPath && okText;
        c.hidden = !show;
        if (show) shown++;
      });
      groups.forEach(function (g) {
        var key = g.getAttribute("data-group");
        var any = cards.some(function (c) { return !c.hidden && c.getAttribute("data-group") === key; });
        g.hidden = !any;
      });
      chips.forEach(function (ch) { ch.classList.toggle("on", ch.getAttribute("data-filter") === active); });
      if (status) status.textContent = "Showing " + shown + " of " + cards.length + " posts";
    }
    var bar = document.querySelector(".filters");
    function toPosts(smooth) { if (bar) bar.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" }); }
    chips.forEach(function (ch) {
      ch.addEventListener("click", function () {
        var f = ch.getAttribute("data-filter");
        active = (active === f && f !== "all") ? "all" : f;
        apply();
        // a series card sits above the posts: take the reader straight to them
        if (ch.classList.contains("lvl") && active !== "all") { toPosts(true); try { history.replaceState(null, "", "#" + active); } catch (e) {} }
      });
    });
    if (input) input.addEventListener("input", apply);
    var hash = location.hash.slice(1);
    var fromHash = hash && chips.some(function (c) { return c.getAttribute("data-filter") === hash; });
    if (fromHash) active = hash;
    apply();
    // a link such as /blog/#basics lands on the posts, not on the series card that shares the id
    if (fromHash) { setTimeout(function () { toPosts(false); }, 60); window.addEventListener("load", function () { setTimeout(function () { toPosts(false); }, 60); }); }
  }
})();

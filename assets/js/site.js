/* 월급 밖 연구소 — site.js (no dependencies) */
(function () {
  "use strict";

  /* English pages (/en/) share the same script; a few labels switch to English */
  var isEn = (document.documentElement.lang || "").toLowerCase().indexOf("en") === 0;

  /* ---------- Theme toggle (persisted) ---------- */
  var STORAGE_KEY = "mlab-theme";
  var root = document.documentElement;
  var toggle = document.getElementById("themeToggle");

  function currentTheme() {
    var explicit = root.getAttribute("data-theme");
    if (explicit === "dark" || explicit === "light") return explicit;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function syncToggleLabel() {
    if (!toggle) return;
    var next = currentTheme() === "dark" ? "라이트" : "다크";
    var label = isEn
      ? "Switch to " + (currentTheme() === "dark" ? "light" : "dark") + " mode"
      : next + " 모드로 전환";
    toggle.setAttribute("aria-label", label);
    toggle.setAttribute("title", label);
  }

  if (toggle) {
    syncToggleLabel();
    toggle.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      try { localStorage.setItem(STORAGE_KEY, next); } catch (e) {}
      syncToggleLabel();
    });
    if (window.matchMedia) {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var onChange = function () {
        if (!root.getAttribute("data-theme")) syncToggleLabel();
      };
      if (mq.addEventListener) mq.addEventListener("change", onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }
  }

  /* ---------- Home: search + category filter ---------- */
  var grid = document.getElementById("postGrid");
  if (grid) {
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".post-card"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".chip[data-filter]"));
    var searchInput = document.getElementById("postSearch");
    var countEl = document.getElementById("resultCount");
    var emptyEl = document.getElementById("emptyState");
    var activeCategory = "all";

    var params = new URLSearchParams(window.location.search);
    if (params.get("cat")) activeCategory = params.get("cat");
    if (params.get("q") && searchInput) searchInput.value = params.get("q");

    function applyFilter(updateUrl) {
      var query = (searchInput ? searchInput.value : "").trim().toLowerCase();
      var tokens = query ? query.split(/\s+/) : [];
      var visible = 0;

      cards.forEach(function (card) {
        var catOk = activeCategory === "all" || card.getAttribute("data-category") === activeCategory;
        var hay = card.getAttribute("data-search") || "";
        var textOk = tokens.every(function (t) { return hay.indexOf(t) !== -1; });
        var show = catOk && textOk;
        card.hidden = !show;
        if (show) visible += 1;
      });

      chips.forEach(function (chip) {
        var on = chip.getAttribute("data-filter") === activeCategory;
        chip.classList.toggle("is-active", on);
        chip.setAttribute("aria-pressed", on ? "true" : "false");
      });

      if (countEl) {
        if (isEn) {
          countEl.innerHTML = (activeCategory === "all" && !query)
            ? "All <strong>" + visible + "</strong> guides"
            : "<strong>" + visible + "</strong> guides shown";
        } else if (activeCategory === "all" && !query) {
          countEl.innerHTML = "전체 <strong>" + visible + "</strong>편";
        } else {
          countEl.innerHTML = "<strong>" + visible + "</strong>편 표시";
        }
      }
      if (emptyEl) emptyEl.hidden = visible !== 0;

      if (updateUrl && window.history && window.history.replaceState) {
        var p = new URLSearchParams();
        if (activeCategory !== "all") p.set("cat", activeCategory);
        if (query) p.set("q", query);
        var qs = p.toString();
        window.history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : "") + (isEn ? "#guides" : "#posts"));
      }
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeCategory = chip.getAttribute("data-filter");
        applyFilter(true);
      });
    });

    if (searchInput) {
      var debounce = null;
      searchInput.addEventListener("input", function () {
        clearTimeout(debounce);
        debounce = setTimeout(function () { applyFilter(true); }, 60);
      });
    }

    applyFilter(false);
  }

  /* ---------- Post: reading progress + TOC active state ---------- */
  var progress = document.getElementById("progressBar");
  var articleBody = document.getElementById("articleBody");
  if (progress && articleBody && document.body.classList.contains("page-post")) {
    var ticking = false;
    var updateProgress = function () {
      ticking = false;
      var rect = articleBody.getBoundingClientRect();
      var top = window.pageYOffset;
      var start = rect.top + top - 120;
      var total = rect.height - window.innerHeight + 240;
      var ratio = total > 0 ? (top - start) / total : 0;
      ratio = Math.max(0, Math.min(1, ratio));
      progress.style.width = (ratio * 100).toFixed(2) + "%";
    };
    window.addEventListener("scroll", function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateProgress);
      }
    }, { passive: true });
    window.addEventListener("resize", updateProgress);
    updateProgress();

    /* TOC scroll-spy */
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc-list a[href^='#']"));
    if (tocLinks.length && "IntersectionObserver" in window) {
      var map = {};
      tocLinks.forEach(function (a) {
        map[decodeURIComponent(a.getAttribute("href").slice(1))] = a;
      });
      var headings = Array.prototype.slice.call(articleBody.querySelectorAll("h2[id], h3[id]"));
      var setActive = function (id) {
        tocLinks.forEach(function (a) { a.classList.remove("is-active"); });
        if (map[id]) map[id].classList.add("is-active");
      };
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) setActive(entry.target.id);
        });
      }, { rootMargin: "-80px 0px -72% 0px", threshold: 0 });
      headings.forEach(function (h) { io.observe(h); });
      tocLinks.forEach(function (a) {
        a.addEventListener("click", function () {
          var id = decodeURIComponent(a.getAttribute("href").slice(1));
          setTimeout(function () { setActive(id); }, 50);
        });
      });
    }
  }
})();

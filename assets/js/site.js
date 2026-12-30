/* 월급 밖 연구소 — site.js (no dependencies) */
(function () {
  "use strict";

  /* English pages (/en/) share the same script; labels switch to English */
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

  /* ---------- Home / EN hub: category filter chips (with counts) ---------- */
  var grid = document.getElementById("postGrid");
  if (grid) {
    var cards = Array.prototype.slice.call(grid.querySelectorAll(".post-card"));
    var chips = Array.prototype.slice.call(document.querySelectorAll(".chip[data-filter]"));
    var countEl = document.getElementById("resultCount");
    var emptyEl = document.getElementById("emptyState");
    var activeCategory = "all";

    var params = new URLSearchParams(window.location.search);
    if (params.get("cat")) {
      var wanted = params.get("cat");
      if (chips.some(function (c) { return c.getAttribute("data-filter") === wanted; })) {
        activeCategory = wanted;
      }
    }

    var applyFilter = function (updateUrl) {
      var visible = 0;
      cards.forEach(function (card) {
        var show = activeCategory === "all" || card.getAttribute("data-category") === activeCategory;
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
          countEl.innerHTML = activeCategory === "all"
            ? "All <strong>" + visible + "</strong> guides"
            : "<strong>" + visible + "</strong> guides shown";
        } else if (activeCategory === "all") {
          countEl.innerHTML = "전체 <strong>" + visible + "</strong>편";
        } else {
          countEl.innerHTML = "<strong>" + visible + "</strong>편 표시";
        }
      }
      if (emptyEl) emptyEl.hidden = visible !== 0;

      if (updateUrl && window.history && window.history.replaceState) {
        var p = new URLSearchParams();
        if (activeCategory !== "all") p.set("cat", activeCategory);
        var qs = p.toString();
        window.history.replaceState(null, "",
          window.location.pathname + (qs ? "?" + qs : "") + (isEn ? "#guides" : "#posts"));
      }
    };

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeCategory = chip.getAttribute("data-filter");
        applyFilter(true);
      });
    });

    applyFilter(false);
  }

  /* ---------- Unified search (static assets/search-index.json, no external API) ---------- */
  var overlay = document.getElementById("siteSearch");
  var searchInput = document.getElementById("siteSearchInput");
  var searchResults = document.getElementById("siteSearchResults");
  var searchEmpty = document.getElementById("siteSearchEmpty");
  var searchSuggest = document.getElementById("siteSearchSuggest");
  var searchSuggestLabel = document.getElementById("siteSearchSuggestLabel");
  var searchStatus = document.getElementById("siteSearchStatus");
  var searchOpenBtn = document.getElementById("searchOpen");
  var searchCloseBtn = document.getElementById("searchClose");
  var bodyEl = document.body;
  var siteRoot = bodyEl.getAttribute("data-root") || "";

  var indexItems = null;
  var indexPromise = null;
  var searchOpen = false;
  var activeResult = -1;
  var lastFocused = null;
  var searchTimer = null;

  var TEXT = isEn
    ? {
        count: "{n} results",
        loading: "Searching…",
        error: "Could not load the search index. Please refresh and try again.",
        suggestIdle: "Popular searches",
        suggestEmpty: "Try one of these"
      }
    : {
        count: "{n}개의 글을 찾았어요",
        loading: "찾는 중…",
        error: "검색 색인을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
        suggestIdle: "자주 찾는 검색어",
        suggestEmpty: "이런 검색어는 어때요?"
      };

  function loadIndex() {
    if (indexItems) return Promise.resolve(indexItems);
    if (indexPromise) return indexPromise;
    indexPromise = fetch(siteRoot + "assets/search-index.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        indexItems = Array.isArray(data) ? data : (data.items || []);
        return indexItems;
      })
      .catch(function (err) {
        indexPromise = null;
        throw err;
      });
    return indexPromise;
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function escapeRx(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlight(text, tokens) {
    var out = escapeHtml(text);
    tokens.forEach(function (t) {
      var e = escapeHtml(t);
      if (!e) return;
      try {
        out = out.replace(new RegExp("(" + escapeRx(e) + ")", "gi"), "<mark>$1</mark>");
      } catch (err) {}
    });
    return out;
  }

  function tokenize(q) {
    return q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  }

  function runSearch(items, q) {
    var tokens = tokenize(q);
    if (!tokens.length) return [];
    var qLower = q.toLowerCase().trim();
    var scored = [];
    items.forEach(function (it) {
      var title = (it.title || "").toLowerCase();
      var summary = (it.summary || "").toLowerCase();
      var kw = (it.keywords || []).join(" ").toLowerCase();
      var cat = (it.category || "").toLowerCase();
      var score = 0;
      var ok = tokens.every(function (t) {
        var hit = false;
        if (title.indexOf(t) !== -1) { score += 40; hit = true; }
        if (kw.indexOf(t) !== -1) { score += 25; hit = true; }
        if (cat.indexOf(t) !== -1) { score += 20; hit = true; }
        if (summary.indexOf(t) !== -1) { score += 10; hit = true; }
        return hit;
      });
      if (!ok) return;
      if (title === qLower) score += 120;
      else if (title.indexOf(qLower) !== -1) score += 30;
      scored.push({ it: it, score: score });
    });
    scored.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (b.it.date || "").localeCompare(a.it.date || "");
    });
    return scored.map(function (s) { return s.it; });
  }

  function markActive(links) {
    links.forEach(function (a, i) {
      var on = i === activeResult;
      a.classList.toggle("is-active", on);
      a.setAttribute("aria-selected", on ? "true" : "false");
      if (on && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
    });
  }

  function renderResults(items, q) {
    var tokens = tokenize(q);
    activeResult = -1;
    searchResults.innerHTML = items.map(function (it) {
      var href = siteRoot + it.url;
      var langTag = it.lang === "en" ? '<span class="search-lang">EN</span>' : "";
      return '<a class="search-result" role="option" aria-selected="false" href="' + escapeHtml(href) + '">' +
        '<span class="search-result-top"><span class="badge">' + escapeHtml(it.category || "") + "</span>" +
        langTag +
        '<span class="search-result-time">' + escapeHtml(it.readTime || "") + "</span></span>" +
        '<strong class="search-result-title">' + highlight(it.title || "", tokens) + "</strong>" +
        '<span class="search-result-summary">' + highlight(it.summary || "", tokens) + "</span>" +
        "</a>";
    }).join("");
  }

  function setSuggestLabel(kind) {
    if (searchSuggestLabel) {
      searchSuggestLabel.textContent = kind === "empty" ? TEXT.suggestEmpty : TEXT.suggestIdle;
    }
  }

  function showIdle() {
    searchResults.innerHTML = "";
    searchResults.hidden = true;
    if (searchEmpty) searchEmpty.hidden = true;
    if (searchSuggest) searchSuggest.hidden = false;
    setSuggestLabel("idle");
    if (searchStatus) searchStatus.textContent = "";
  }

  function doSearch() {
    var q = searchInput.value.trim();
    if (!q) { showIdle(); return; }
    if (searchStatus) searchStatus.textContent = TEXT.loading;
    loadIndex().then(function (items) {
      if (searchInput.value.trim() !== q) return; /* 오래된 응답은 버린다 */
      var results = runSearch(items, q);
      if (results.length) {
        renderResults(results, q);
        searchResults.hidden = false;
        if (searchEmpty) searchEmpty.hidden = true;
        if (searchSuggest) searchSuggest.hidden = true;
        if (searchStatus) searchStatus.textContent = TEXT.count.replace("{n}", results.length);
      } else {
        searchResults.innerHTML = "";
        searchResults.hidden = true;
        if (searchEmpty) searchEmpty.hidden = false;
        if (searchSuggest) searchSuggest.hidden = false;
        setSuggestLabel("empty");
        if (searchStatus) searchStatus.textContent = "";
      }
    }).catch(function () {
      if (searchStatus) searchStatus.textContent = TEXT.error;
    });
  }

  function openSearch(prefill) {
    if (!overlay) return;
    lastFocused = document.activeElement;
    overlay.hidden = false;
    searchOpen = true;
    bodyEl.classList.add("search-open");
    if (searchOpenBtn) searchOpenBtn.setAttribute("aria-expanded", "true");
    if (typeof prefill === "string") searchInput.value = prefill;
    if (searchInput.value.trim()) doSearch(); else showIdle();
    window.setTimeout(function () { searchInput.focus(); searchInput.select(); }, 20);
  }

  function closeSearch() {
    if (!overlay || !searchOpen) return;
    overlay.hidden = true;
    searchOpen = false;
    bodyEl.classList.remove("search-open");
    if (searchOpenBtn) searchOpenBtn.setAttribute("aria-expanded", "false");
    if (lastFocused && lastFocused.focus) { try { lastFocused.focus(); } catch (e) {} }
  }

  if (overlay && searchInput) {
    if (searchOpenBtn) searchOpenBtn.addEventListener("click", function () { openSearch(); });

    Array.prototype.forEach.call(document.querySelectorAll("[data-search-open]"), function (btn) {
      btn.addEventListener("click", function (ev) { ev.preventDefault(); openSearch(); });
    });

    if (searchCloseBtn) searchCloseBtn.addEventListener("click", closeSearch);
    overlay.addEventListener("mousedown", function (ev) { if (ev.target === overlay) closeSearch(); });

    searchInput.addEventListener("input", function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(doSearch, 50);
    });

    searchInput.addEventListener("keydown", function (ev) {
      var links = Array.prototype.slice.call(searchResults.querySelectorAll("a.search-result"));
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (!links.length) return;
        activeResult = (activeResult + 1) % links.length;
        markActive(links);
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!links.length) return;
        activeResult = activeResult <= 0 ? links.length - 1 : activeResult - 1;
        markActive(links);
      } else if (ev.key === "Enter") {
        if (links.length) {
          ev.preventDefault();
          links[activeResult >= 0 ? activeResult : 0].click();
        }
      }
    });

    Array.prototype.forEach.call(document.querySelectorAll(".search-chip"), function (chip) {
      chip.addEventListener("click", function () {
        searchInput.value = chip.getAttribute("data-q") || chip.textContent.trim();
        searchInput.focus();
        doSearch();
      });
    });

    document.addEventListener("keydown", function (ev) {
      var t = ev.target || {};
      var typing = t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable;
      if ((ev.key === "/" || ev.code === "Slash") && !searchOpen && !typing) {
        ev.preventDefault();
        openSearch();
      } else if (ev.key === "Escape" && searchOpen) {
        ev.preventDefault();
        closeSearch();
      }
    });

    /* ?q= 딥링크 — 예전 검색 링크도 그대로 동작 */
    var initialQ = new URLSearchParams(window.location.search).get("q");
    if (initialQ) openSearch(initialQ);

    /* 유휴 시간에 색인을 미리 받아 둔다 */
    var prefetch = function () { loadIndex().catch(function () {}); };
    if (window.requestIdleCallback) window.requestIdleCallback(prefetch, { timeout: 3000 });
    else window.setTimeout(prefetch, 1200);
  }

  /* ---------- Back to top ---------- */
  var backTop = document.getElementById("backToTop");
  if (backTop) {
    var btTick = false;
    var updateBackTop = function () {
      btTick = false;
      var y = window.pageYOffset || document.documentElement.scrollTop || 0;
      backTop.hidden = y <= 600;
    };
    window.addEventListener("scroll", function () {
      if (!btTick) { btTick = true; window.requestAnimationFrame(updateBackTop); }
    }, { passive: true });
    backTop.addEventListener("click", function () {
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    });
    updateBackTop();
  }

  /* ---------- Post: reading progress + TOC active state + mobile TOC ---------- */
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

    /* Mobile/tablet <details> TOC: 접은 뒤 대상 제목으로 부드럽게 이동 */
    var tocMobile = document.querySelector("details.toc-mobile");
    if (tocMobile) {
      Array.prototype.forEach.call(tocMobile.querySelectorAll("a[href^='#']"), function (a) {
        a.addEventListener("click", function (ev) {
          var raw = a.getAttribute("href");
          var id = decodeURIComponent(raw.slice(1));
          var target = document.getElementById(id);
          if (!target) return;
          ev.preventDefault();
          tocMobile.open = false;
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, "", raw);
          }
          window.requestAnimationFrame(function () {
            var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
          });
        });
      });
    }

    /* TOC scroll-spy (desktop sticky list) */
    var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc-desktop .toc-list a[href^='#']"));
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

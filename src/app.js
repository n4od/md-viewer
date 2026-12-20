/* MD Viewer frontend.
 * Plain ES2020, no bundler, no framework. Talks to Rust over Tauri IPC:
 *   commands : ready, initial_document, open_dialog, load_path, open_link, reload
 *   events   : md://open, md://reload, md://error, md://notice, md://drag
 */
(function () {
  "use strict";

  var T = window.__TAURI__ || {};
  var invoke = (T.core && T.core.invoke) || function () {
    return Promise.reject(new Error("Tauri IPC unavailable"));
  };
  var listen = (T.event && T.event.listen) || function () {
    return Promise.resolve(function () {});
  };
  var convertFileSrc = (T.core && T.core.convertFileSrc) || function (p) {
    // Same shape Tauri uses on Windows: http://asset.localhost/<encodeURIComponent(path)>
    return "http://asset.localhost/" + encodeURIComponent(p);
  };
  // The window is frameless, so the window buttons in the toolbar are the only ones
  // there are. Absent outside Tauri, which is how the preview harness runs.
  var currentWindow = (T.window && T.window.getCurrentWindow) ? T.window.getCurrentWindow() : null;
  // Hands back to the browser between progressive chunks so the top of a long
  // document paints while the rest is still being built. Injectable because
  // requestAnimationFrame does not fire in an occluded tab, which is how the
  // preview harness runs; read late so a test can swap it between renders.
  function scheduleChunk(fn) {
    if (T.scheduler && T.scheduler.next) { T.scheduler.next(fn); return; }
    requestAnimationFrame(fn);
  }

  /* ------------------------------------------------------------------ *
   * Theme — resolved before first paint because this script is in <head>
   * ------------------------------------------------------------------ */

  var THEME_KEY = "mdviewer.theme";
  var SCALE_KEY = "mdviewer.scale";
  var RECENT_KEY = "mdviewer.recent";
  var POSITION_KEY = "mdviewer.positions";
  var TABS_KEY = "mdviewer.tabs";
  var themePref = localStorage.getItem(THEME_KEY) || "auto";
  var darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  function resolvedTheme() {
    if (themePref === "light" || themePref === "dark") return themePref;
    return darkQuery.matches ? "dark" : "light";
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", resolvedTheme());
  }

  function applyScale(scale) {
    var value = Math.min(1.6, Math.max(0.8, scale));
    document.documentElement.style.setProperty("--reading-scale", String(value));
    localStorage.setItem(SCALE_KEY, String(value));
    return value;
  }

  applyTheme();
  var readingScale = applyScale(parseFloat(localStorage.getItem(SCALE_KEY) || "1") || 1);

  var WIDTH_KEY = "mdviewer.width";

  function setPref(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (_) {}
  }

  function getPref(key, fallback) {
    try {
      var value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (_) { return fallback; }
  }

  /* Narrow, medium or wide reading column. An attribute on <html> rather than an
   * inline style, because the CSP rejects those. */
  function applyWidth(width) {
    var value = width === "narrow" || width === "wide" ? width : "medium";
    document.documentElement.setAttribute("data-width", value);
    setPref(WIDTH_KEY, value);
    return value;
  }

  applyWidth(getPref(WIDTH_KEY, "medium"));

  darkQuery.addEventListener("change", function () {
    if (themePref === "auto") applyTheme();
  });

  /* ------------------------------------------------------------------ *
   * Small helpers
   * ------------------------------------------------------------------ */

  var $ = function (id) { return document.getElementById(id); };
  var noop = function () {};

  /* The page does not scroll: a pane's body (`pane.view`) is the reading surface, so
   * every read or move of the reading position goes through a pane rather than the
   * window or a fixed id. Split view is the same surface twice, which is why nothing
   * here reaches for #main directly; the focused pane is the default. Scrolling is
   * also what fires the scroll event the rest of the UI listens for, and scroll events
   * do not bubble, which is why the listener is on the container itself. */
  var activePane = null;

  function readingTop(pane) { return (pane || activePane).view.scrollTop; }
  function readingHeight(pane) { return (pane || activePane).view.clientHeight; }
  function readingTo(top, smooth, pane) {
    (pane || activePane).view.scrollTo({ top: top, behavior: smooth ? "smooth" : "instant" });
  }
  /* A viewport-relative `getBoundingClientRect().top` as an offset inside the reading
   * surface, which is what scrolling it takes. */
  function readingOffset(viewportTop, pane) {
    pane = pane || activePane;
    return viewportTop - pane.view.getBoundingClientRect().top + pane.view.scrollTop;
  }

  function fmtInt(n) {
    try { return new Intl.NumberFormat().format(n); } catch (_) { return String(n); }
  }

  function fmtStamp(ms) {
    if (!ms) return "";
    try {
      return new Date(ms).toLocaleString(undefined, {
        year: "numeric", month: "short", day: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      });
    } catch (_) { return ""; }
  }

  function slugify(text) {
    var lowered = String(text).trim().toLowerCase();
    // Fast path for the overwhelmingly common ASCII heading: the unicode property
    // escapes below were the bulk of the cost for documents with hundreds of
    // headings.
    if (/^[\x20-\x7e]*$/.test(lowered)) {
      return lowered
        .replace(/[^a-z0-9\s-]/g, "")
        .replace(/\s+/g, "-")
        .replace(/-{2,}/g, "-")
        .replace(/^-|-$/g, "") || "section";
    }
    return lowered
      .replace(/[\u2019'"`]/g, "")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .replace(/\s+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-|-$/g, "") || "section";
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* fall through to the legacy path */ }
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  /* ------------------------------------------------------------------ *
   * Window chrome
   * ------------------------------------------------------------------ */

  /* The window has no decorations: the toolbar is also its title bar (dragging is
   * handled by Tauri's own `data-tauri-drag-region` script, including double-click to
   * maximize), and these three buttons are the only window controls. Every call is
   * guarded because the window API does not exist outside Tauri — there the buttons
   * are inert rather than broken. */
  function initWindowControls() {
    var bar = $("topbar");
    var min = $("win-min");
    var max = $("win-max");
    var close = $("win-close");

    if (!currentWindow) {
      [min, max, close].forEach(function (button) { button.disabled = true; });
      return;
    }

    /* Maximizing is also reachable from the keyboard (Win+Up) and by double-clicking
     * the bar, so the glyph is driven by the window's own state rather than by whoever
     * clicked last. */
    function syncMaximize() {
      if (!currentWindow.isMaximized) return;
      currentWindow.isMaximized().then(function (isMaximized) {
        bar.classList.toggle("is-maximized", !!isMaximized);
        var label = isMaximized ? "Restore window" : "Maximize window";
        max.setAttribute("aria-label", label);
        max.title = isMaximized ? "Restore" : "Maximize";
      }).catch(noop);
    }

    min.addEventListener("click", function () { currentWindow.minimize().catch(noop); });
    max.addEventListener("click", function () { currentWindow.toggleMaximize().catch(noop); });
    close.addEventListener("click", function () { currentWindow.close().catch(noop); });

    if (currentWindow.onResized) currentWindow.onResized(syncMaximize).catch(noop);
    syncMaximize();
  }

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  function boot() {
    var skipLink = $("skip-link");
    var welcome = $("welcome");
    var welcomeError = $("welcome-error");
    var toc = $("toc");
    var tocScrim = $("toc-scrim");
    var tocList = $("toc-list");
    var progress = $("progress");
    var stickyHead = $("sticky-head");
    var toastEl = $("toast");
    var dropzone = $("dropzone");
    var splitEl = $("split");
    var divider = $("divider");
    var splitBtn = $("btn-split");

    /* Each pane is a complete reader: its own scroll container, article, footer, error
     * card, title line and progress line. The shared chrome — the tab strip, the
     * outline, the find bar and the pinned section title — follows the focused pane. */
    function makePane(id, viewId, docId, footerId, wordsId, pathId, errorId, errorTextId, retryId, nameId, closeId, fillId, emptyId) {
      return {
        id: id,
        el: $(id),
        view: $(viewId),
        docEl: $(docId),
        footerEl: $(footerId),
        footerWordsEl: $(wordsId),
        footerPathEl: $(pathId),
        errorEl: $(errorId),
        errorTextEl: $(errorTextId),
        errorRetryEl: $(retryId),
        nameEl: $(nameId),
        closeEl: $(closeId),
        progressEl: $(fillId),
        emptyEl: emptyId ? $(emptyId) : null,
        current: null,          // last rendered document payload
        headings: [],           // [{ id, level, el }]
        headingTops: null,      // document offsets, measured once per layout
        activeId: null,
        renderToken: 0,         // bumped per render; cancels a chunk pump
        scrollQueued: false,
        positionTimer: null,
        positionDirty: false
      };
    }

    var paneA = makePane(
      "pane-a", "main", "doc", "doc-footer", "footer-words", "footer-path",
      "error", "error-text", "error-retry", "pane-a-name", "pane-a-close", "pane-a-progress-fill", null
    );
    var paneB = makePane(
      "pane-b", "pane-b-body", "doc-b", "doc-b-footer", "footer-b-words", "footer-b-path",
      "error-b", "error-b-text", "error-b-retry", "pane-b-name", "pane-b-close", "pane-b-progress-fill", "pane-b-empty"
    );
    var panes = [paneA, paneB];
    activePane = paneA;

    var spinner = null;
    var tabs = [];           // [{ path, name, query, pending }] in strip order
    var activePath = null;   // the tab whose document is in the focused pane
    var focusAfterRender = null; // tab path that should own focus after the strip rebuilds
    var MAX_TABS = 12;       // a cap on what a restored session can cost
    var splitOn = false;
    var lastTitle = null;
    var stickyLimit = 0;

    /* ---------- toast ---------- */

    var toastTimer = null;
    function toast(message) {
      if (!message) return;
      toastEl.textContent = message;
      toastEl.hidden = false;
      requestAnimationFrame(function () { toastEl.classList.add("show"); });
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.remove("show");
        setTimeout(function () { toastEl.hidden = true; }, 200);
      }, 2400);
    }

    /* ---------- welcome / recent ---------- */

    function readRecent() {
      try {
        var raw = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
        return Array.isArray(raw) ? raw : [];
      } catch (_) { return []; }
    }

    function pushRecent(doc) {
      if (!doc || !doc.path) return;
      var list = readRecent().filter(function (item) { return item.path !== doc.path; });
      list.unshift({ path: doc.path, name: doc.name, dir: doc.dir, at: Date.now() });
      try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6))); } catch (_) {}
      // The rendered list belongs to the welcome screen; it is rebuilt by
      // prepareWelcome() when that screen is next shown.
    }

    function renderRecent() {
      var wrap = $("recent-wrap");
      var list = $("recent-list");
      var items = readRecent();
      list.textContent = "";
      renderReopen();
      if (!items.length) { wrap.hidden = true; return; }
      items.forEach(function (item) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "recent-item";
        btn.title = item.path;
        var name = document.createElement("span");
        name.className = "recent-name";
        name.textContent = item.name || item.path;
        var dir = document.createElement("span");
        dir.className = "recent-dir";
        dir.textContent = item.dir || "";
        btn.append(name, dir);
        btn.addEventListener("click", function () { openPath(item.path); });
        list.appendChild(btn);
      });
      wrap.hidden = false;
    }

    /* Session continuity: with no file on the command line, the welcome screen
     * offers the document that was last on screen as the lead action. Nothing is
     * stored — the last document is simply the top of the recent list — so there
     * is no switch to get stuck behind. */
    function renderReopen() {
      var reopen = $("welcome-reopen");
      var open = $("welcome-open");
      var last = readRecent()[0];
      if (!last || !last.path) {
        reopen.hidden = true;
        open.className = "btn-primary";
        return;
      }
      $("reopen-name").textContent = last.name || last.path;
      reopen.title = "Reopen " + last.path;
      reopen.hidden = false;
      // Exactly one primary action on screen: resume leads, opening steps back.
      open.className = "btn-ghost";
    }

    /* ---------- panes ---------- */

    /* Which pane an element belongs to, or null when it is shared chrome. */
    function paneOf(el) {
      for (var i = 0; i < panes.length; i++) {
        if (panes[i].el.contains(el)) return panes[i];
      }
      return null;
    }

    /* The pane currently displaying `path`, if any. A document lives in at most one
     * pane at a time; clicking its tab focuses that pane instead of loading it twice. */
    function paneShowing(path) {
      if (!path) return null;
      for (var i = 0; i < panes.length; i++) {
        if (panes[i].current && panes[i].current.path === path) return panes[i];
      }
      return null;
    }

    /* Headings are looked up inside the pane rather than with getElementById: two
     * different documents can produce the same slug ("notes") and the other pane
     * comes first in the DOM. */
    function headingEl(pane, id) {
      if (!id) return null;
      for (var i = 0; i < pane.headings.length; i++) {
        if (pane.headings[i].id === id) return pane.headings[i].el;
      }
      return null;
    }

    /* The window title names the focused pane's document. Rust is told every time,
     * not only when the title string changes: prepare_document sets the native title
     * to whichever file load_path opened, which in split view can be the unfocused
     * pane, so a background load has to be corrected even when document.title did not
     * change. */
    function updateTitle() {
      var doc = activePane && activePane.current;
      var title = doc ? doc.name + " — MD Viewer" : "MD Viewer";
      if (title !== lastTitle) {
        lastTitle = title;
        document.title = title;
      }
      invoke("set_title", { title: title }).catch(noop);
    }

    function syncFindInput() {
      var tab = tabs[tabIndex(activePath)];
      var input = $("find-input");
      if (input) input.value = (tab && tab.query) || "";
    }

    /* Move focus between panes: the strip, outline, find bar, pinned title, progress
     * line and window title all follow the focused pane. */
    function setFocusedPane(pane) {
      if (!pane || pane === activePane) return;
      activePane = pane;
      paneA.el.classList.toggle("is-focused", pane === paneA);
      paneB.el.classList.toggle("is-focused", pane === paneB);
      activePath = pane.current ? pane.current.path : null;
      syncFindInput();
      buildToc(pane.headings);
      stickyLimit = 0;
      positionSticky();
      updateActiveHeading(true);
      updateProgress();
      updateTitle();
      find.refresh();
      renderTabs();
    }

    /* ---------- tabs ---------- */

    /* The tab set is frontend state. Rust keeps one document per load, and switching
     * a tab is just `load_path` — which points the asset scope and watcher at that
     * document, so a background tab is re-read (and therefore fresh) when it is
     * loaded into a pane. */

    function tabIndex(path) {
      for (var i = 0; i < tabs.length; i++) {
        if (tabs[i].path === path) return i;
      }
      return -1;
    }

    /* Called from render(), so every route to a document — dialog, recent list,
     * link, drag & drop, a second double-click, a reload — lands in the strip. */
    function rememberTab(doc) {
      if (!doc || !doc.path) return;
      var index = tabIndex(doc.path);
      if (index === -1) {
        tabs.push({ path: doc.path, name: doc.name || doc.path, query: "", pending: false });
      } else {
        tabs[index].name = doc.name || doc.path;
        tabs[index].pending = false;
      }
    }

    /* The strip is rebuilt from `tabs` on every change, which is simple but replaces
     * the buttons the user is standing on. A rebuild therefore has to put focus back:
     * onto `focusAfterRender` when a command asked for it, otherwise onto whatever
     * had it. Without this, switching tabs with the keyboard dropped focus to <body>
     * and the strip became un-navigable after the first press. */
    function renderTabs() {
      var strip = $("tabs");
      var multiple = tabs.length > 1;
      var hadFocus = strip.contains(document.activeElement);
      var focused = null;
      if (hadFocus) {
        var wrap = document.activeElement.parentNode;
        focused = {
          path: wrap && wrap.dataset ? wrap.dataset.path : null,
          close: document.activeElement.classList.contains("tab-close")
        };
      }
      var wanted = focusAfterRender;
      focusAfterRender = null;

      document.body.classList.toggle("has-tabs", multiple);
      strip.hidden = !multiple;

      // With no caption above, a lone document has nowhere else to be named: the strip
      // is the only other label and it is gone at one tab.
      var activeTab = null;
      for (var n = 0; n < tabs.length; n++) {
        if (tabs[n].path === activePath) { activeTab = tabs[n]; break; }
      }
      var title = $("win-title");
      var showTitle = !multiple && !!activeTab;
      title.hidden = !showTitle;
      title.textContent = showTitle ? activeTab.name : "";
      title.title = showTitle ? activeTab.path : "";

      strip.textContent = "";
      if (!multiple) {
        // The strip just disappeared under the focus ring; hand focus back to the
        // document rather than letting it fall to <body>.
        if (hadFocus) activePane.docEl.focus();
        saveTabs();
        return;
      }

      tabs.forEach(function (tab) {
        var wrap = document.createElement("div");
        wrap.className = "tab" + (tab.path === activePath ? " active" : "");
        wrap.setAttribute("role", "presentation");
        wrap.dataset.path = tab.path;

        var open = document.createElement("button");
        open.type = "button";
        open.className = "tab-open";
        open.textContent = tab.name;
        open.title = tab.path;
        open.setAttribute("role", "tab");
        open.setAttribute("aria-selected", tab.path === activePath ? "true" : "false");
        // Roving tabindex: the strip is one tab stop, arrows move within it.
        open.tabIndex = tab.path === activePath ? 0 : -1;
        open.addEventListener("click", function () {
          if (tab.path !== activePath) activateTab(tab.path);
        });
        // Middle-click closes, the way every tabbed app does.
        open.addEventListener("auxclick", function (event) {
          if (event.button === 1) {
            event.preventDefault();
            closeTab(tab.path);
          }
        });

        var close = document.createElement("button");
        close.type = "button";
        close.className = "tab-close";
        close.textContent = "\u00d7";
        close.setAttribute("aria-label", "Close " + tab.name);
        close.addEventListener("click", function () { closeTab(tab.path); });

        wrap.append(open, close);
        strip.appendChild(wrap);
      });

      var active = strip.querySelector(".tab.active");
      if (active && active.scrollIntoView) {
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
      }

      if (hadFocus || wanted) {
        var target = tabButton(wanted || (focused && focused.path), focused && focused.close);
        if (target) target.focus();
        else activePane.docEl.focus();
      }
      saveTabs();
    }

    /* Find a tab's button by path. A selector would need escaping: document paths
     * contain backslashes and colons ("C:\notes\a.md"). */
    function tabButton(path, close) {
      if (!path) return null;
      var strip = $("tabs");
      for (var i = 0; i < strip.children.length; i++) {
        var wrap = strip.children[i];
        if (wrap.dataset && wrap.dataset.path === path) {
          return wrap.querySelector(close ? ".tab-close" : ".tab-open");
        }
      }
      return null;
    }

    /* Persist the strip so "Reopen the documents I had open" can rebuild it. One tab
     * is not worth storing — the recent list already covers that case. */
    function saveTabs() {
      try {
        if (tabs.length > 1) {
          var paths = tabs.slice(0, MAX_TABS).map(function (tab) { return tab.path; });
          localStorage.setItem(TABS_KEY, JSON.stringify({ paths: paths, active: activePath }));
        } else {
          localStorage.removeItem(TABS_KEY);
        }
      } catch (_) {}
    }

    function readTabSet() {
      try {
        var saved = JSON.parse(localStorage.getItem(TABS_KEY) || "null");
        if (!saved || !Array.isArray(saved.paths)) return null;
        var paths = saved.paths.filter(function (path) { return typeof path === "string" && path; });
        if (paths.length < 2) return null;
        return {
          paths: paths.slice(0, MAX_TABS),
          active: typeof saved.active === "string" ? saved.active : null
        };
      } catch (_) {
        return null;
      }
    }

    function nameFromPath(path) {
      var parts = String(path).split(/[\\/]/);
      return parts[parts.length - 1] || path;
    }

    /* Rebuild the strip from storage without reading every document: only the active
     * tab is loaded, the rest are placeholders that load when you first switch to
     * them. That keeps start-up at one render no matter how many tabs were open. */
    function restoreTabs(saved) {
      return invoke("filter_existing", { paths: saved.paths })
        .then(function (kept) {
          var alive = (kept || []).filter(function (path) { return saved.paths.indexOf(path) !== -1; });
          if (!alive.length) return false;
          if (alive.length === 1) {
            openPath(alive[0]);
            return true;
          }
          tabs = alive.map(function (path) {
            return { path: path, name: nameFromPath(path), query: "", pending: true };
          });
          activePath = null;
          var wanted = saved.active && alive.indexOf(saved.active) !== -1 ? saved.active : alive[0];
          openPath(wanted);
          return true;
        })
        .catch(function () { return false; });
    }

    /* A tab click (or arrow key) targets the focused pane, except when that document
     * is already on screen in the other pane: then the point is to go and read it,
     * so focus moves there instead of loading a second copy. */
    function activateTab(path) {
      focusAfterRender = path;
      var owner = paneShowing(path);
      if (owner) {
        if (owner !== activePane) setFocusedPane(owner);
        else renderTabs();
        return;
      }
      openPath(path, activePane);
    }

    /* Left/right and Home/End move inside the strip and activate as they go: the
     * content is the point of the tab, so a manual "Enter to commit" step would only
     * add a keystroke. Focus follows the selection. */
    $("tabs").addEventListener("keydown", function (event) {
      if (tabs.length < 2) return;
      var index = tabIndex(activePath);
      var next = null;
      if (event.key === "ArrowRight") next = index === -1 ? 0 : (index + 1) % tabs.length;
      else if (event.key === "ArrowLeft") next = index === -1 ? 0 : (index - 1 + tabs.length) % tabs.length;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      activateTab(tabs[next].path);
    });

    /* Remove `path` from the strip. Whichever pane was showing it moves on to the
     * nearest remaining tab the other pane is not already showing; when there is no
     * such tab, the split folds back to the one document that is left. */
    function closeTab(path) {
      var index = tabIndex(path);
      if (index === -1) return;
      var owner = paneShowing(path);
      tabs.splice(index, 1);
      invoke("release_path", { path: path }).catch(noop);
      var neighbour = tabs.length ? tabs[Math.min(index, tabs.length - 1)].path : null;
      if (neighbour) focusAfterRender = neighbour;

      if (!tabs.length) {
        // The last document is gone: back to the welcome screen, and drop the
        // rendered articles so they hold no memory.
        savePositionNow(paneA);
        savePositionNow(paneB);
        paneA.current = null;
        paneB.current = null;
        collapseSplit();
        clearPane(paneA);
        clearPane(paneB);
        activePath = null;
        renderTabs();
        showWelcome();
        $("welcome-open").focus();
        return;
      }
      if (!owner) { renderTabs(); return; }

      // Find a document for the emptied pane: the neighbour first, then any tab not
      // already on screen in the other pane.
      var other = owner === paneA ? paneB : paneA;
      var replacement = null;
      var start = Math.min(index, tabs.length - 1);
      for (var step = 0; step < tabs.length; step++) {
        var candidate = tabs[(start + step) % tabs.length];
        if (other.current && other.current.path === candidate.path) continue;
        replacement = candidate.path;
        break;
      }
      if (replacement) {
        focusAfterRender = replacement;
        openPath(replacement, owner);
        return;
      }
      // Only the other pane's document remains: show it alone, in pane A.
      setFocusedPane(other);
      collapseSplit();
    }

    /* The recent list and the default-app status are the welcome screen's, and
     * nothing else reads them, so they are built when it is shown rather than at
     * startup - a launch with a document on the command line never gets here. */
    function prepareWelcome() {
      renderRecent();
      pruneRecent();
      refreshDefaultStatus();
    }

    function showWelcome() {
      prepareWelcome();
      document.body.classList.remove("has-doc");
      welcome.hidden = false;
      paneA.current = null;
      paneA.headings = [];
      paneA.headingTops = null;
      paneA.docEl.hidden = true;
      paneA.footerEl.hidden = true;
      paneA.errorEl.hidden = true;
      paneA.nameEl.textContent = "";
      paneA.closeEl.hidden = true;
      skipLink.hidden = true;
      setActiveHeadings([]);
      closeToc();
      updateTitle();
      updateProgress();
    }

    function showWelcomeError(message) {
      welcome.hidden = false;
      welcomeError.hidden = false;
      welcomeError.textContent = message;
    }

    function showDocError(pane, message, canRetry) {
      pane.errorEl.hidden = false;
      pane.errorTextEl.textContent = message;
      pane.errorRetryEl.hidden = !canRetry;
    }

    /* Drop a document from a pane without touching its tab. Pane A's empty state is
     * the welcome screen; pane B has its own empty state inside the split. */
    function clearPane(pane) {
      pane.current = null;
      pane.headings = [];
      pane.headingTops = null;
      pane.activeId = null;
      pane.renderToken++;
      pane.docEl.textContent = "";
      pane.docEl.hidden = true;
      pane.footerEl.hidden = true;
      pane.errorEl.hidden = true;
      pane.nameEl.textContent = "";
      pane.nameEl.title = "";
      pane.closeEl.hidden = true;
      if (pane.emptyEl) pane.emptyEl.hidden = false;
    }

    /* ---------- split view ---------- */

    function nextOtherTab(excludePath) {
      var index = tabIndex(excludePath);
      for (var step = 1; step <= tabs.length; step++) {
        var tab = tabs[(index + step + tabs.length) % tabs.length];
        if (tab.path !== excludePath) return tab.path;
      }
      return null;
    }

    /* The pinned title is fixed to the viewport in single view and to the focused
     * pane's column in split view. */
    function positionSticky() {
      if (!splitOn) {
        stickyHead.style.left = "";
        stickyHead.style.width = "";
        stickyHead.style.right = "";
        return;
      }
      var rect = activePane.el.getBoundingClientRect();
      stickyHead.style.left = rect.left + "px";
      stickyHead.style.width = rect.width + "px";
      stickyHead.style.right = "auto";
    }

    function openSplit() {
      if (splitOn || !paneA.current) return;
      splitOn = true;
      document.body.classList.add("is-split");
      paneB.el.hidden = false;
      divider.hidden = false;
      splitBtn.setAttribute("aria-pressed", "true");
      setFocusedPane(paneA);
      // Give the new pane another open document, if there is one.
      var other = nextOtherTab(paneA.current.path);
      if (other) openPath(other, paneB);
      else clearPane(paneB);
      stickyLimit = 0;
      positionSticky();
    }

    function collapseSplit() {
      if (!splitOn) return;
      var keep = activePane;
      var keepDoc = keep.current;
      if (keepDoc) savePositionNow(keep);
      splitOn = false;
      document.body.classList.remove("is-split");
      paneB.el.hidden = true;
      divider.hidden = true;
      splitBtn.setAttribute("aria-pressed", "false");
      paneA.el.style.flex = "";
      paneB.el.style.flex = "";
      clearPane(paneB);
      if (keep === paneB && keepDoc) {
        activePane = paneA;
        paneA.el.classList.add("is-focused");
        paneB.el.classList.remove("is-focused");
        render(paneA, keepDoc, { reset: true });
      } else if (activePane !== paneA) {
        setFocusedPane(paneA);
      }
      stickyLimit = 0;
      positionSticky();
      renderTabs();
    }

    function toggleSplit() {
      if (splitOn) collapseSplit();
      else openSplit();
    }

    function setSplitWidth(px) {
      var rect = splitEl.getBoundingClientRect();
      var min = 240;
      var width = Math.max(min, Math.min(rect.width - min - 1, px));
      paneA.el.style.flex = "0 0 " + width + "px";
      paneB.el.style.flex = "1 1 auto";
      panes.forEach(function (pane) { pane.headingTops = null; });
      positionSticky();
    }

    /* ---------- document rendering ---------- */

    // Rendered HTML above this is built in chunks instead of one innerHTML call.
    // Opening a large document is layout-bound, not parse-bound: a 1.2 MB
    // document spent ~133 ms parsing and ~1.9 s in the browser's layout passes, so
    // the win is painting the first chunk long before the last one is built.
    var PROGRESSIVE_HTML = 1 << 20;      // 1 MiB of HTML (~400 KiB of markdown)
    var PROGRESSIVE_CHUNK = 128 << 10;   // 128 KiB per chunk (measured sweet spot)

    // Elements that never need a matching close tag, so they must not change the
    // nesting depth while scanning.
    var VOID_ELEMENTS = {
      area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1,
      link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1
    };

    // Start of the tag that opens at `lt`, past any ">" that sits inside a quoted
    // attribute value (the sanitizer escapes "<", "&" and '"' but not ">", so a
    // link title can legitimately contain one).
    function tagEnd(html, lt) {
      var i = lt + 1;
      var quote = 0;
      while (i < html.length) {
        var c = html.charAt(i);
        if (quote) { if (c === quote) quote = 0; }
        else if (c === '"' || c === "'") quote = c;
        else if (c === ">") return i;
        i++;
      }
      return -1;
    }

    /* Split rendered HTML into chunks no larger than `maxBytes`, cutting only
     * where the nesting is back at the top level: each chunk is then a whole
     * sequence of block elements, so appending the chunks in order produces the
     * same DOM as inserting the string in one go. A single element bigger than
     * `maxBytes` is left intact (one oversized chunk) rather than torn apart. */
    function splitTopLevelHtml(html, maxBytes) {
      var chunks = [];
      var depth = 0;
      var start = 0;
      var i = 0;
      while (i < html.length) {
        var lt = html.indexOf("<", i);
        if (lt === -1) break;
        if (html.startsWith("<!--", lt)) {
          var close = html.indexOf("-->", lt + 4);
          i = close === -1 ? html.length : close + 3;
          continue;
        }
        var gt = tagEnd(html, lt);
        if (gt === -1) break;
        var tag = html.slice(lt + 1, gt);
        if (tag.charAt(0) === "/") {
          depth--;
        } else if (tag.charAt(tag.length - 1) !== "/") {
          if (!VOID_ELEMENTS[tag.split(/[\s/]/)[0].toLowerCase()]) depth++;
        }
        i = gt + 1;
        if (depth <= 0 && i - start >= maxBytes && i < html.length) {
          chunks.push(html.slice(start, i));
          start = i;
        }
      }
      if (start < html.length) chunks.push(html.slice(start));
      return chunks;
    }

    function render(pane, doc, options) {
      options = options || {};
      pane = pane || activePane;
      if (!doc) { showWelcome(); return; }
      if (doc.error) {
        var message = "Could not open " + (doc.path || "file") + "\n" + doc.error;
        if (pane.current && !options.reset) {
          // Keep the last good render on screen: an editor that saves by
          // deleting and rewriting the file must not blank the article.
          showDocError(pane, message, true);
        } else if (pane === paneA) {
          welcomeError.textContent = message;
          welcomeError.hidden = false;
          showWelcomeState();
        } else {
          clearPane(pane);
          showDocError(pane, message, false);
        }
        toast(doc.error);
        return;
      }

      var previousScroll = options.preserveScroll ? readingTop(pane) : 0;
      var sameFile = pane.current && pane.current.path === doc.path;

      pane.current = doc;
      rememberTab(doc);
      if (pane === activePane) {
        activePath = doc.path;
        // Each tab keeps its own find query. Restoring it here means finishRender()
        // re-collects matches for the document that is now on screen, not the last.
        syncFindInput();
      }
      welcome.hidden = true;
      welcomeError.hidden = true;
      pane.errorEl.hidden = true;
      pane.docEl.hidden = false;
      if (pane.emptyEl) pane.emptyEl.hidden = true;
      document.body.classList.add("has-doc");
      pane.footerEl.hidden = false;
      skipLink.hidden = false;
      pane.nameEl.textContent = doc.name || doc.path || "";
      pane.nameEl.title = doc.path || "";
      pane.closeEl.hidden = false;
      updateTitle();
      renderTabs();

      var token = ++pane.renderToken;

      // A large document is built and attached a chunk at a time so the first
      // screen paints long before the last chunk exists; a small one is faster
      // in a single pass.
      if ((doc.html || "").length >= PROGRESSIVE_HTML) {
        renderProgressive(pane, doc, options, previousScroll, sameFile, token);
        return;
      }

      // Mutating the live article is fine: the browser defers style/layout until
      // the task ends, so enhance + outline cost one pass (staging the tree in a
      // detached container and moving it in measured *slower* — an extra tree move
      // for no layout saving: 211 ms vs 131 ms on an 80 KiB document).
      pane.docEl.innerHTML = doc.html || "";

      pane.headings = enhance(pane.docEl);
      pane.headingTops = null;   // offsets changed with the document
      if (pane === activePane) buildToc(pane.headings);
      finishRender(pane, doc, options, previousScroll, sameFile);
    }

    /* Everything that needs the whole document already in the DOM. */
    function finishRender(pane, doc, options, previousScroll, sameFile) {
      updateFooter(pane, doc);
      rewriteLocalImages(pane, doc);

      // Local images can reflow the page when they finish loading, which moves
      // every heading after them; drop the cached offsets when that happens.
      pane.docEl.querySelectorAll("img").forEach(function (img) {
        if (img.complete) return;
        img.addEventListener("load", function () { pane.headingTops = null; }, { once: true });
      });

      if (sameFile && options.preserveScroll) {
        // A live reload of the document already on screen: keep reading position.
        readingTo(previousScroll, false, pane);
      } else if (sameFile) {
        // Explicitly re-opened the same file: start at the top.
        readingTo(0, false, pane);
      } else {
        // A different document: resume where it was left. Images may still be
        // loading, so the browser clamps this to the height that exists yet.
        var stored = resumeEnabled() ? readPositions()[doc.path] : null;
        var target = typeof stored === "number" ? stored : 0;
        readingTo(target, false, pane);
        if (target > 200 && pane === activePane) {
          setTimeout(function () {
            toast("Resumed where you left off — Home jumps to the top");
          }, 500);
        }
      }
      updateProgress();
      if (pane === activePane) {
        updateActiveHeading(true);
        find.refresh();
      }
      updateTitle();
      pushRecent(doc);

      if (doc.truncated && pane === activePane) {
        setTimeout(function () {
          toast("Large file — rendering the first " + fmtInt(16) + " MB only");
        }, 400);
      }
      if (options.notice && pane === activePane) toast(options.notice);
    }

    /* Build a large document in top-level chunks, yielding to the browser between
     * them. `pane.headings` grows as chunks arrive so the outline's scroll-spy stays
     * usable while the rest is still being attached. */
    function renderProgressive(pane, doc, options, previousScroll, sameFile, token) {
      var chunks = splitTopLevelHtml(doc.html || "", PROGRESSIVE_CHUNK);
      var state = { used: Object.create(null), found: [] };
      var stage = document.createElement("div");
      var index = 0;

      pane.headings = state.found;
      pane.docEl.textContent = "";
      if (pane === activePane) tocList.textContent = "";

      function step() {
        if (token !== pane.renderToken) return;   // a newer render has taken over
        stage.innerHTML = chunks[index++];
        var from = state.found.length;
        enhance(stage, state);
        if (pane === activePane) appendToc(state.found, from);
        var frag = document.createDocumentFragment();
        while (stage.firstChild) frag.appendChild(stage.firstChild);
        pane.docEl.appendChild(frag);
        if (index < chunks.length) { scheduleChunk(step); return; }
        pane.headingTops = null;
        if (pane === activePane && state.found.length < 2) buildToc(state.found);   // "no headings" note
        finishRender(pane, doc, options, previousScroll, sameFile);
      }
      step();
    }

    function showWelcomeState() {
      document.body.classList.remove("has-doc");
      welcome.hidden = false;
      paneA.docEl.hidden = true;
      paneA.footerEl.hidden = true;
      paneA.docEl.textContent = "";
      paneA.current = null;
      paneA.headings = [];
      paneA.headingTops = null;
      paneA.nameEl.textContent = "";
      paneA.closeEl.hidden = true;
      setActiveHeadings([]);
      updateTitle();
    }

    /* Add ids to headings, wrap tables/pre and give code blocks a toolbar.
     * A progressive render passes a shared `state` so ids stay unique and the
     * heading list accumulates across chunks. */
    function enhance(root, state) {
      var found = state ? state.found : [];
      var used = state ? state.used : Object.create(null);

      root.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach(function (el) {
        var id = el.getAttribute("id");
        if (!id) {
          var base = slugify(el.textContent);
          id = base;
          var n = 1;
          while (used[id]) { id = base + "-" + n++; }
          el.setAttribute("id", id);
        }
        used[id] = true;
        found.push({ id: id, level: parseInt(el.tagName.slice(1), 10), el: el });
      });

      root.querySelectorAll("table").forEach(function (table) {
        if (table.parentElement && table.parentElement.classList.contains("table-scroll")) return;
        var wrap = document.createElement("div");
        wrap.className = "table-scroll";
        table.replaceWith(wrap);
        wrap.appendChild(table);
      });

      root.querySelectorAll("pre").forEach(function (pre) {
        if (pre.parentElement && pre.parentElement.classList.contains("code-block")) return;
        var code = pre.querySelector("code");
        var lang = "";
        if (code) {
          var cls = code.className || "";
          var m = cls.match(/language-([\w+#.-]+)/);
          if (m) lang = m[1];
        }

        var block = document.createElement("div");
        block.className = "code-block";
        var head = document.createElement("div");
        head.className = "code-head";
        var label = document.createElement("span");
        label.className = "code-lang";
        label.textContent = lang || "code";
        var copy = document.createElement("button");
        copy.type = "button";
        copy.className = "copy-btn";
        copy.textContent = "Copy";
        copy.addEventListener("click", function () {
          copyText(pre.innerText).then(function (ok) {
            copy.textContent = ok ? "Copied" : "Failed";
            toast(ok ? "Code copied" : "Clipboard unavailable");
            setTimeout(function () { copy.textContent = "Copy"; }, 1400);
          });
        });
        head.append(label, copy);
        pre.replaceWith(block);
        block.append(head, pre);
      });

      root.querySelectorAll("li").forEach(function (li) {
        if (li.querySelector(":scope > input[type=checkbox]")) {
          li.classList.add("task-list-item");
        }
      });

      return found;
    }

    /* Markdown usually references sibling images: serve those through Tauri's
     * asset protocol. The folder itself was scoped by Rust when it opened the
     * file, and the path keeps the platform's separator style because that is
     * what `convertFileSrc` (and the scope it is checked against) expects. */
    function rewriteLocalImages(pane, doc) {
      var base = (doc.dir || "").replace(/[\\/]+$/, "");
      if (!base) return;

      var windows = /^[a-zA-Z]:/.test(base);
      var sep = windows ? "\\" : "/";
      var root = base.replace(/[\\/]/g, sep);

      pane.docEl.querySelectorAll("img[src]").forEach(function (img) {
        var src = img.getAttribute("src") || "";
        if (!src) return;
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(src) || src.startsWith("//")) return;
        if (src.startsWith("/") || src.startsWith("\\")) return;

        var decoded = src;
        try { decoded = decodeURI(src); } catch (_) {}
        var cleaned = decoded.split(/[?#]/)[0].replace(/[\\/]/g, sep);
        if (!cleaned) return;

        var stacked = root + sep + cleaned;
        var parts = stacked.split(sep);
        var head = parts.shift();
        var out = [];
        parts.forEach(function (part) {
          if (!part || part === ".") return;
          if (part === "..") { out.pop(); return; }
          out.push(part);
        });
        var abs = (head ? head + sep : sep) + out.join(sep);
        if (windows && !/^[a-zA-Z]:[\\/]/.test(abs)) return;
        try { img.src = convertFileSrc(abs); } catch (_) {}
      });
    }

    function tocAnchor(item) {
      var a = document.createElement("a");
      a.href = "#" + item.id;
      a.className = "lvl-" + item.level;
      a.textContent = item.el.textContent.trim();
      a.title = a.textContent;
      return a;
    }

    function buildToc(items) {
      tocList.textContent = "";
      if (items.length < 2) {
        tocList.innerHTML = '<div class="toc-empty">No headings in this document.</div>';
        return;
      }
      var frag = document.createDocumentFragment();
      items.forEach(function (item) { frag.appendChild(tocAnchor(item)); });
      tocList.appendChild(frag);
    }

    /* Append the outline entries a progressive chunk contributed, from index
     * `from` on, without rebuilding the links already on screen. */
    function appendToc(items, from) {
      if (from >= items.length) return;
      if (tocList.querySelector(".toc-empty")) tocList.textContent = "";
      var frag = document.createDocumentFragment();
      for (var i = from; i < items.length; i++) frag.appendChild(tocAnchor(items[i]));
      tocList.appendChild(frag);
    }

    function scrollToId(id, pane) {
      pane = pane || activePane;
      var el = headingEl(pane, id);
      if (!el) return;
      var top = readingOffset(el.getBoundingClientRect().top, pane) - 18;
      readingTo(top, true, pane);
    }

    function updateFooter(pane, doc) {
      var bits = [];
      if (doc.words) {
        bits.push(fmtInt(doc.words) + " words");
        bits.push(Math.max(1, Math.round(doc.words / 220)) + " min");
      }
      if (doc.truncated) bits.push("truncated");
      pane.footerWordsEl.textContent = bits.join(" · ");
      var stamp = fmtStamp(doc.modified);
      var path = doc.path || "";
      pane.footerPathEl.textContent = stamp ? path + "  ·  " + stamp : path;
    }

    /* Reading position per document: a long file reopens where it was left. The
     * map is capped so it cannot grow without bound. */
    function readPositions() {
      try {
        var stored = JSON.parse(localStorage.getItem(POSITION_KEY) || "{}");
        return stored && typeof stored === "object" ? stored : {};
      } catch (_) { return {}; }
    }

    function writePosition(pane) {
      var doc = pane && pane.current;
      if (!doc || !doc.path || !resumeEnabled()) return;
      var map = readPositions();
      map[doc.path] = Math.round(readingTop(pane));
      var keys = Object.keys(map);
      if (keys.length > 60) {
        keys.slice(0, keys.length - 60).forEach(function (key) { delete map[key]; });
      }
      try { localStorage.setItem(POSITION_KEY, JSON.stringify(map)); } catch (_) {}
    }

    /* Leading edge plus trailing debounce: the first scroll of a burst is written
     * straight away (so closing the window right after scrolling cannot lose it),
     * and the resting position is written when the burst stops. */
    function schedulePositionSave(pane) {
      if (!pane.current || !pane.current.path) return;
      if (!pane.positionDirty) {
        pane.positionDirty = true;
        writePosition(pane);
      }
      clearTimeout(pane.positionTimer);
      pane.positionTimer = setTimeout(function () {
        writePosition(pane);
        pane.positionDirty = false;
      }, 400);
    }

    /* Write a pane's position now (before moving or closing its document). */
    function savePositionNow(pane) {
      if (!pane || !pane.current || !pane.current.path) return;
      clearTimeout(pane.positionTimer);
      pane.positionDirty = false;
      writePosition(pane);
    }

    /* ---------- scroll: progress bar + active heading ---------- */

    function onPaneScroll(pane) {
      if (pane.scrollQueued) return;
      pane.scrollQueued = true;
      requestAnimationFrame(function () {
        pane.scrollQueued = false;
        updateProgress();
        if (pane === activePane) {
          updateActiveHeading();
          updateSticky();
        }
        schedulePositionSave(pane);
      });
    }

    function paneRatio(pane) {
      var height = pane.view.scrollHeight - pane.view.clientHeight;
      return height > 40 ? Math.min(1, Math.max(0, pane.view.scrollTop / height)) : 0;
    }

    function updateProgress() {
      panes.forEach(function (pane) {
        pane.progressEl.style.width = (paneRatio(pane) * 100).toFixed(2) + "%";
      });
      var ratio = paneRatio(activePane);
      progress.style.width = (ratio * 100).toFixed(2) + "%";
      progress.style.opacity = ratio > 0 ? "1" : "0";
    }

    /* Reading offsetTop for every heading on every scroll tick was the only part of
     * the UI that scaled linearly with document size (measured 0.75 ms per tick at
     * 500 headings, so ~7.5 ms at 5000). Measure once per layout, then binary
     * search: no layout reads and O(log n) per tick. */
    function measureHeadings(pane) {
      pane.headingTops = pane.headings.map(function (item) { return item.el.offsetTop; });
    }

    function headingIndexAt(pane, threshold) {
      if (!pane.headingTops || pane.headingTops.length !== pane.headings.length) measureHeadings(pane);
      var tops = pane.headingTops;
      var low = 0;
      var high = tops.length - 1;
      var found = -1;
      while (low <= high) {
        var mid = (low + high) >> 1;
        if (tops[mid] <= threshold) { found = mid; low = mid + 1; }
        else { high = mid - 1; }
      }
      return found;
    }

    function updateActiveHeading(force) {
      var pane = activePane;
      if (!pane.headings.length) {
        setActiveHeadings([]);
        return;
      }
      var threshold = readingTop(pane) + 40;
      var index = headingIndexAt(pane, threshold);
      var picked = index >= 0 ? pane.headings[index] : pane.headings[0];
      if (picked && (force || picked.id !== pane.activeId)) setActiveHeadings([picked.id]);
    }

    function setActiveHeadings(ids) {
      var pane = activePane;
      pane.activeId = ids.length ? ids[0] : null;
      tocList.querySelectorAll("a").forEach(function (a) {
        var on = ids.indexOf(a.getAttribute("href").slice(1)) !== -1;
        a.classList.toggle("active", on);
        // Screen readers get the same "you are here" signal as the highlight.
        if (on) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
      });
      // The pinned bar keeps the current section in view; before anything has been
      // picked it shows the document name.
      if (stickyHead) {
        var picked = headingEl(pane, pane.activeId);
        stickyHead.textContent = picked ? picked.textContent : (pane.current && pane.current.name) || "";
      }
      updateSticky();
    }

    /* The pinned bar repeats the heading you can already see, so it only paints once
     * that heading has scrolled under it. Measured from CSS rather than hard-coded,
     * and refreshed on resize; called on the scroll event itself so it never lags the
     * text by a frame. */
    function measureSticky() {
      var root = getComputedStyle(document.documentElement);
      var chrome = $("topbar").getBoundingClientRect().height;
      // Pane title + progress line are display:none in single view, so this adds 0
      // there and the split's own chrome when it is showing.
      var head = activePane.el.querySelector(".pane-head");
      var line = activePane.el.querySelector(".pane-progress");
      if (head) chrome += head.getBoundingClientRect().height;
      if (line) chrome += line.getBoundingClientRect().height;
      stickyLimit = chrome + (parseFloat(root.getPropertyValue("--sticky-h")) || 0) - 6;
    }
    function updateSticky() {
      if (!stickyLimit) measureSticky();
      var picked = headingEl(activePane, activePane.activeId);
      stickyHead.classList.toggle(
        "on",
        !!picked && picked.getBoundingClientRect().bottom < stickyLimit
      );
    }

    // Scroll events do not bubble and each pane body is a scroller, so this listens
    // on the containers themselves rather than on the window.
    panes.forEach(function (pane) {
      pane.view.addEventListener("scroll", function () {
        if (pane === activePane) updateSticky();
        onPaneScroll(pane);
      }, { passive: true });
    });
    window.addEventListener("resize", function () {
      panes.forEach(function (pane) { pane.headingTops = null; });   // wrapping and widths change with the viewport
      stickyLimit = 0;
      positionSticky();
      updateProgress();
      updateActiveHeading();
      updateSticky();
    });

    /* ---------- contents drawer ---------- */

    var tocOpen = false;
    function openToc() {
      if (tocOpen) return;
      tocOpen = true;
      toc.hidden = false;
      tocScrim.hidden = false;
      requestAnimationFrame(function () { toc.classList.add("open"); });
      $("btn-toc").setAttribute("aria-expanded", "true");
      // Move focus into the panel so it is reachable by keyboard, and so Escape
      // has somewhere to come back from.
      var close = $("toc-close");
      if (close) close.focus();
    }

    function closeToc() {
      if (!tocOpen) return;
      tocOpen = false;
      toc.classList.remove("open");
      tocScrim.hidden = true;
      $("btn-toc").setAttribute("aria-expanded", "false");
      setTimeout(function () { if (!tocOpen) toc.hidden = true; }, 240);
      var inside = toc.contains(document.activeElement);
      if (inside || document.activeElement === document.body) $("btn-toc").focus();
    }

    function toggleToc() {
      if (tocOpen) closeToc(); else if (activePane.current) openToc();
    }

    /* ---------- opening documents ---------- */

    /* Open a document into `pane` (the focused pane by default). A file that is
     * already on screen in the other pane is focused there rather than loaded twice:
     * the same document in both halves would scroll as two copies of one thing. */
    function openDocument(doc, pane, options) {
      if (!doc) return;
      pane = pane || activePane;
      if (doc.path) {
        var owner = paneShowing(doc.path);
        if (owner && owner !== pane) { setFocusedPane(owner); return; }
      }
      render(pane, doc, options || { reset: true });
    }

    function openPath(path, pane) {
      pane = pane || activePane;
      return invoke("load_path", { path: path })
        .then(function (doc) { if (doc) openDocument(doc, pane, { reset: true }); })
        .catch(function (error) { toast(String(error && error.message || error)); });
    }

    async function openDialog() {
      try {
        var doc = await invoke("open_dialog");
        if (doc) openDocument(doc, activePane, { reset: true });
      } catch (error) {
        toast("Open dialog failed: " + String(error.message || error));
      }
    }

    async function reloadFile(pane) {
      pane = pane || activePane;
      if (!pane.current) { openDialog(); return; }
      try {
        // load_path rather than reload: Rust's `reload` reads its one "current"
        // path, which in split view may be the other pane's document.
        var doc = await invoke("load_path", { path: pane.current.path });
        if (doc) render(pane, doc, { preserveScroll: true, notice: "Reloaded from disk" });
      } catch (error) {
        showDocError(pane, "Reload failed: " + String(error.message || error), true);
      }
    }

    /* Recents are only useful while the file is still there. Ask Rust which
     * paths still exist, drop the rest, and re-render. */
    function pruneRecent() {
      var items = readRecent();
      if (!items.length) return;
      invoke("filter_existing", { paths: items.map(function (item) { return item.path; }) })
        .then(function (kept) {
          if (!kept) return;
          var alive = Object.create(null);
          kept.forEach(function (path) { alive[path] = true; });
          var pruned = readRecent().filter(function (item) { return alive[item.path]; });
          if (pruned.length !== items.length) {
            try { localStorage.setItem(RECENT_KEY, JSON.stringify(pruned)); } catch (_) {}
            renderRecent();
          }
        })
        .catch(noop);
    }

    /* ---------- image lightbox ---------- */

    var lightbox = $("lightbox");

    function closeLightbox() {
      lightbox.hidden = true;
      $("lightbox-img").removeAttribute("src");
    }

    // Bound to both articles so an image wrapped in
    // a link opens the picture instead of navigating away.
    panes.forEach(function (pane) {
      pane.docEl.addEventListener("click", function (event) {
        var img = event.target.closest && event.target.closest("img");
        if (!img || !img.getAttribute("src")) return;
        event.preventDefault();
        event.stopPropagation();
        var big = $("lightbox-img");
        big.src = img.getAttribute("src");
        big.alt = img.alt || "";
        lightbox.hidden = false;
        $("lightbox-close").focus();
      });
    });

    lightbox.addEventListener("click", function (event) {
      if (event.target === lightbox || event.target.id === "lightbox-close") closeLightbox();
    });

    // Bound to the overlay rather than the document: the close button holds focus,
    // so Escape arrives here first and stopping it keeps the global shortcut
    // handler (which closes find and the outline) out of the way.
    lightbox.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      closeLightbox();
    });

    /* ---------- links ---------- */

    document.addEventListener("click", async function (event) {
      var anchor = event.target.closest && event.target.closest("a[href]");
      if (!anchor) return;
      event.preventDefault();
      var pane = paneOf(anchor) || activePane;
      var href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) {
        if (href && href.length > 1) scrollToId(decodeURIComponent(href.slice(1)), pane);
        return;
      }
      try {
        // A relative link resolves against the folder of the document it was
        // clicked in, which in split view need not be Rust's last-opened file.
        var result = await invoke("open_link", {
          href: href,
          base: pane.current && pane.current.path ? pane.current.path : null
        });
        if (!result) return;
        if (result.kind === "external") return;
        if (result.kind === "document" && result.doc) {
          openDocument(result.doc, pane, { reset: true });
          return;
        }
        if (result.kind === "missing") toast("Not found: " + href);
      } catch (error) {
        toast("Could not follow link: " + String(error.message || error));
      }
    });

    /* ---------- find (CSS Custom Highlight API) ---------- */

    var find = (function () {
      var input = $("find-input");
      var count = $("find-count");
      var bar = $("findbar");
      var ranges = [];
      var index = -1;
      var total = 0;
      var HIGHLIGHT_CAP = 1500;
      var options = readOptions();
      var supported = typeof window.Highlight === "function" &&
        !!(window.CSS && CSS.highlights);

      function readOptions() {
        try {
          var raw = JSON.parse(localStorage.getItem("mdviewer.find") || "{}");
          return { caseSensitive: !!raw.caseSensitive, wholeWord: !!raw.wholeWord };
        } catch (_) { return { caseSensitive: false, wholeWord: false }; }
      }

      function saveOptions() {
        try { localStorage.setItem("mdviewer.find", JSON.stringify(options)); } catch (_) {}
      }

      function escapeRegExp(text) {
        return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }

      function buildMatcher(term) {
        var flags = options.caseSensitive ? "g" : "gi";
        var pattern = escapeRegExp(term);
        if (options.wholeWord) pattern = "\\b" + pattern + "\\b";
        return new RegExp(pattern, flags);
      }
      var matchHighlight = supported ? new Highlight() : null;
      var currentHighlight = supported ? new Highlight() : null;

      if (supported) {
        CSS.highlights.set("find-match", matchHighlight);
        CSS.highlights.set("find-current", currentHighlight);
      }

      function clear() {
        ranges = [];
        index = -1;
        total = 0;
        if (supported) { matchHighlight.clear(); currentHighlight.clear(); }
        count.textContent = "0/0";
        count.title = "";
      }

      /* Counts every match but only builds Range objects for the first
       * HIGHLIGHT_CAP, so a pathological document cannot freeze the UI while the
       * counter still tells the truth. */
      function collect(term) {
        clear();
        var doc = activePane.docEl;
        if (!term || term.length < 2 || doc.hidden) return;

        var matcher;
        try { matcher = buildMatcher(term); } catch (_) { return; }

        var walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT, {
          acceptNode: function (node) {
            if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
            var parent = node.parentElement;
            if (parent && parent.closest("script, style")) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        var node;
        while ((node = walker.nextNode())) {
          var text = node.nodeValue;
          var match;
          matcher.lastIndex = 0;
          while ((match = matcher.exec(text))) {
            total += 1;
            if (ranges.length < HIGHLIGHT_CAP) {
              var range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              ranges.push(range);
            }
            if (match[0].length === 0) matcher.lastIndex += 1; // zero-width safety
          }
        }
        if (supported) ranges.forEach(function (range) { matchHighlight.add(range); });
        if (total > ranges.length) {
          count.title = "Highlighting the first " + ranges.length + " of " + total + " matches";
        }
        count.textContent = total ? "1/" + total : "0/0";
        if (ranges.length) go(0);
      }

      function go(next) {
        if (!ranges.length) return;
        index = ((next % ranges.length) + ranges.length) % ranges.length;
        var range = ranges[index];
        if (supported) {
          currentHighlight.clear();
          currentHighlight.add(range);
        }
        count.textContent = (index + 1) + "/" + total;
        var rect = range.getBoundingClientRect();
        var pane = activePane;
        var target = readingOffset(rect.top, pane) - readingHeight(pane) / 2;
        readingTo(target, true, pane);
      }

      function open() {
        if (bar.hidden) lastFocus = document.activeElement;
        bar.hidden = false;
        input.focus();
        input.select();
        if (input.value) collect(input.value);
      }

      function close() {
        bar.hidden = true;
        clear();
        // Give focus back to whatever had it (usually the article or a button).
        if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === "function") {
          lastFocus.focus();
        } else {
          activePane.docEl.focus();
        }
        lastFocus = null;
      }

      var debounce = null;
      var lastFocus = null;

      var caseBtn = $("find-case");
      var wordBtn = $("find-word");

      function syncToggles() {
        caseBtn.setAttribute("aria-pressed", String(options.caseSensitive));
        wordBtn.setAttribute("aria-pressed", String(options.wholeWord));
        caseBtn.title = "Match case (Alt+C)";
        wordBtn.title = "Whole word (Alt+W)";
      }

      function rerun() {
        if (input.value.trim()) collect(input.value.trim());
      }

      function toggleCase() {
        options.caseSensitive = !options.caseSensitive;
        saveOptions();
        syncToggles();
        rerun();
        input.focus();
      }

      function toggleWord() {
        options.wholeWord = !options.wholeWord;
        saveOptions();
        syncToggles();
        rerun();
        input.focus();
      }

      caseBtn.addEventListener("click", toggleCase);
      wordBtn.addEventListener("click", toggleWord);
      syncToggles();

      input.addEventListener("input", function () {
        clearTimeout(debounce);
        debounce = setTimeout(function () { collect(input.value.trim()); }, 140);
      });

      input.addEventListener("keydown", function (event) {
        if (event.altKey && (event.key === "c" || event.key === "C")) {
          event.preventDefault();
          toggleCase();
          return;
        }
        if (event.altKey && (event.key === "w" || event.key === "W")) {
          event.preventDefault();
          toggleWord();
          return;
        }
        if (event.key === "Enter") {
          event.preventDefault();
          if (!ranges.length) collect(input.value.trim());
          else go(index + (event.shiftKey ? -1 : 1));
        } else if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      });

      $("find-next").addEventListener("click", function () { go(index + 1); });
      $("find-prev").addEventListener("click", function () { go(index - 1); });
      $("find-close").addEventListener("click", close);

      return {
        open: open,
        close: close,
        isOpen: function () { return !bar.hidden; },
        readOptions: function () {
          return { caseSensitive: options.caseSensitive, wholeWord: options.wholeWord };
        },
        setOptions: function (caseSensitive, wholeWord) {
          options.caseSensitive = !!caseSensitive;
          options.wholeWord = !!wholeWord;
          saveOptions();
          syncToggles();
          rerun();
        },
        refresh: function () {
          if (!bar.hidden && input.value.trim()) collect(input.value.trim());
          else clear();
        },
        supported: supported
      };
    })();

    /* ---------- theme cycling ---------- */

    var order = ["auto", "light", "dark"];
    var themeLabels = { auto: "system", light: "light", dark: "dark" };

    function setTheme(pref) {
      themePref = order.indexOf(pref) === -1 ? "auto" : pref;
      setPref(THEME_KEY, themePref);
      applyTheme();
    }

    function cycleTheme() {
      setTheme(order[(order.indexOf(themePref) + 1) % order.length]);
      toast("Theme: " + themeLabels[themePref]);
    }

    /* ---------- settings ---------- */

    var RESUME_KEY = "mdviewer.resume";
    var REOPEN_KEY = "mdviewer.reopen";
    var GEOMETRY_KEY = "mdviewer.geometry";
    var UPDATE_KEY = "mdviewer.updates";

    function resumeEnabled() { return getPref(RESUME_KEY, "on") !== "off"; }
    function reopenEnabled() { return getPref(REOPEN_KEY, "off") === "on"; }
    function rememberEnabled() { return getPref(GEOMETRY_KEY, "on") !== "off"; }
    // On by default: an updater most people never enable is an updater most people
    // never use. The automatic check runs at most once a day - Rust owns that
    // throttle - and it asks GitHub for a public manifest that says nothing about
    // who is asking. `!== "off"` matches the Rust side, which treats a missing file
    // as on.
    function updateLaunchEnabled() { return getPref(UPDATE_KEY, "on") !== "off"; }

    var versionLoaded = false;

    function markSegment(selector, attr, current) {
      var first = $("settings").querySelector(selector);
      if (!first) return;
      first.parentNode.querySelectorAll("button").forEach(function (button) {
        button.setAttribute("aria-pressed", String(button.getAttribute(attr) === current));
      });
    }

    function syncSettings() {
      markSegment("button[data-theme]", "data-theme", themePref);
      markSegment(
        "button[data-width]",
        "data-width",
        document.documentElement.getAttribute("data-width") || "medium"
      );
      $("opt-scale-value").textContent = Math.round(readingScale * 100) + "%";
      $("opt-position").checked = resumeEnabled();
      $("opt-reopen").checked = reopenEnabled();
      $("opt-geometry").checked = rememberEnabled();
      $("opt-update-launch").checked = updateLaunchEnabled();
      renderUpdate();
      $("opt-recent-count").textContent = String(readRecent().length);

      var options = find.readOptions();
      $("opt-case").setAttribute("aria-pressed", String(options.caseSensitive));
      $("opt-word").setAttribute("aria-pressed", String(options.wholeWord));

      invoke("default_status")
        .then(function (state) {
          if (!state || !state.extensions) return;
          $("opt-exts").textContent = state.extensions.map(function (ext) { return "." + ext; }).join("  ");
          $("opt-default-status").hidden = false;
          $("opt-default-status").textContent = state.isDefault ? "Already the default" : "Not the default";
          $("opt-default").textContent = state.isDefault ? "Re-register" : "Set as default";
        })
        .catch(noop);
    }

    function openSettings() {
      syncSettings();
      if (!versionLoaded) {
        versionLoaded = true;
        invoke("app_version")
          .then(function (version) { if (version) $("opt-version").textContent = version; })
          .catch(noop);
      }
      $("settings").showModal();
      document.documentElement.classList.add("modal-open");
    }

    $("btn-settings").addEventListener("click", openSettings);

    // Native dialogs usually restore focus to the opener; this makes it certain. The
    // scroll lock is released here, so one handler covers the close button, Esc and
    // the backdrop.
    $("settings").addEventListener("close", function () {
      document.documentElement.classList.remove("modal-open");
      $("btn-settings").focus();
    });

    // The form fills the dialog, so a click whose target is the dialog itself came
    // from the backdrop.
    $("settings").addEventListener("click", function (event) {
      if (event.target === $("settings")) $("settings").close();
    });

    ["auto", "light", "dark"].forEach(function (name) {
      $("settings").querySelector('button[data-theme="' + name + '"]').addEventListener("click", function () {
        setTheme(name);
        syncSettings();
      });
    });

    ["narrow", "medium", "wide"].forEach(function (name) {
      $("settings").querySelector('button[data-width="' + name + '"]').addEventListener("click", function () {
        applyWidth(name);
        syncSettings();
      });
    });

    $("opt-scale-down").addEventListener("click", function () {
      readingScale = applyScale(readingScale - 0.1);
      syncSettings();
    });
    $("opt-scale-up").addEventListener("click", function () {
      readingScale = applyScale(readingScale + 0.1);
      syncSettings();
    });

    $("opt-position").addEventListener("change", function (event) {
      setPref(RESUME_KEY, event.target.checked ? "on" : "off");
      toast(event.target.checked ? "Reading position will be remembered" : "Reading position will not be saved");
    });

    $("opt-reopen").addEventListener("change", function (event) {
      setPref(REOPEN_KEY, event.target.checked ? "on" : "off");
    });

    $("opt-geometry").addEventListener("change", function (event) {
      setPref(GEOMETRY_KEY, event.target.checked ? "on" : "off");
      invoke("set_remember_geometry", { on: event.target.checked }).catch(noop);
    });

    $("opt-update-launch").addEventListener("change", function (event) {
      setPref(UPDATE_KEY, event.target.checked ? "on" : "off");
      // The flag has to live in Rust too: the check runs before the window exists,
      // so `setup()` reads a file rather than asking the webview.
      invoke("set_check_updates", { on: event.target.checked }).catch(noop);
    });
    $("opt-update-check").addEventListener("click", checkUpdates);
    $("opt-update-install").addEventListener("click", installUpdate);

    $("opt-case").addEventListener("click", function () {
      var options = find.readOptions();
      find.setOptions(!options.caseSensitive, options.wholeWord);
      syncSettings();
    });
    $("opt-word").addEventListener("click", function () {
      var options = find.readOptions();
      find.setOptions(options.caseSensitive, !options.wholeWord);
      syncSettings();
    });

    // These two reuse the buttons that already own the behaviour, so the welcome
    // screen and the panel cannot drift apart.
    $("opt-clear-recent").addEventListener("click", function () {
      $("recent-clear").click();
      syncSettings();
    });
    $("opt-default").addEventListener("click", function () {
      $("welcome-default").click();
      syncSettings();
    });

    /* ---------- keyboard ---------- */

    document.addEventListener("keydown", function (event) {
      var mod = event.ctrlKey || event.metaKey;
      var target = event.target;
      var typing = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (event.key === "Escape") {
        if (find.isOpen()) { find.close(); return; }
        if (tocOpen) { closeToc(); return; }
      }
      if (event.key === "F5" || (mod && !event.shiftKey && event.key.toLowerCase() === "r")) {
        event.preventDefault();
        reloadFile();
        return;
      }
      if (mod && event.key.toLowerCase() === "o") {
        event.preventDefault();
        openDialog();
        return;
      }
      if (mod && event.key.toLowerCase() === "f") {
        event.preventDefault();
        find.open();
        return;
      }
      if (mod && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleToc();
        return;
      }
      if (mod && (event.key === "\\" || event.code === "Backslash")) {
        event.preventDefault();
        toggleSplit();
        return;
      }
      if (mod && event.shiftKey && event.key.toLowerCase() === "l") {
        event.preventDefault();
        cycleTheme();
        return;
      }
      if (mod && (event.key === "=" || event.key === "+" || event.key === "-" || event.key === "0")) {
        event.preventDefault();
        if (event.key === "0") readingScale = applyScale(1);
        else readingScale = applyScale(readingScale + (event.key === "-" ? -0.1 : 0.1));
        return;
      }
      if (mod && event.key === "Tab") {
        // Tabs are the window's documents, so Ctrl+Tab walks them like a browser.
        if (tabs.length < 2) return;
        event.preventDefault();
        var from = tabIndex(activePath);
        var step = event.shiftKey ? -1 : 1;
        var to = from === -1 ? 0 : (from + step + tabs.length) % tabs.length;
        activateTab(tabs[to].path);
        return;
      }
      if (mod && !event.shiftKey && event.key.toLowerCase() === "w") {
        if (!activePath) return;
        event.preventDefault();
        closeTab(activePath);
        return;
      }
      if (!mod) {
        // Never hijack plain letters while the user is typing (the find field).
        if (typing) return;
        var key = event.key.toLowerCase();
        if (key === "j" || key === "k") {
          event.preventDefault();
          activePane.view.scrollBy({
            top: (key === "j" ? 1 : -1) * Math.round(readingHeight() * 0.42),
            behavior: "smooth"
          });
        }
      }
    });

    /* ---------- Ctrl + wheel zoom ---------- */

    /* The gesture every viewer has: Ctrl (or Cmd) plus the wheel scales the article,
     * the same thing Ctrl + and Ctrl - do. Steps are smaller than the keyboard's
     * because the wheel repeats quickly, and the listener is non-passive so the
     * webview's own page zoom can be prevented. */
    document.addEventListener(
      "wheel",
      function (event) {
        if (!event.ctrlKey && !event.metaKey) return;
        event.preventDefault();
        readingScale = applyScale(readingScale + (event.deltaY < 0 ? 0.05 : -0.05));
      },
      { passive: false }
    );

    /* ---------- wire the chrome ---------- */

    $("welcome-open").addEventListener("click", openDialog);
    $("welcome-reopen").addEventListener("click", function () {
      var last = readRecent()[0];
      if (last && last.path) openPath(last.path);
    });

    // Focus follows the pointer and the keyboard: pressing anywhere in a pane (its
    // title line, its article, its empty state) makes it the one the strip, outline,
    // find bar and title follow.
    panes.forEach(function (pane) {
      pane.el.addEventListener("pointerdown", function () { setFocusedPane(pane); });
      pane.el.addEventListener("focusin", function () { setFocusedPane(pane); });
      pane.errorRetryEl.addEventListener("click", function () { reloadFile(pane); });
      pane.closeEl.addEventListener("click", function () {
        if (pane.current && pane.current.path) closeTab(pane.current.path);
      });
    });
    $("pane-b-open").addEventListener("click", function () {
      setFocusedPane(paneB);
      openDialog();
    });

    splitBtn.addEventListener("click", toggleSplit);

    // Divider drag: the left pane takes the pointer's width, the right takes the rest.
    // Double-click returns to an even split; arrow keys nudge it for keyboard users.
    var dividerDragging = false;
    divider.addEventListener("pointerdown", function (event) {
      if (!splitOn) return;
      dividerDragging = true;
      divider.classList.add("dragging");
      if (divider.setPointerCapture) {
        try { divider.setPointerCapture(event.pointerId); } catch (_) {}
      }
      event.preventDefault();
    });
    divider.addEventListener("pointermove", function (event) {
      if (!dividerDragging) return;
      setSplitWidth(event.clientX - splitEl.getBoundingClientRect().left);
    });
    function endDividerDrag() {
      if (!dividerDragging) return;
      dividerDragging = false;
      divider.classList.remove("dragging");
      panes.forEach(function (pane) { pane.headingTops = null; });
    }
    divider.addEventListener("pointerup", endDividerDrag);
    divider.addEventListener("pointercancel", endDividerDrag);
    function resetSplitWidth() {
      paneA.el.style.flex = "";
      paneB.el.style.flex = "";
      panes.forEach(function (pane) { pane.headingTops = null; });
      positionSticky();
    }
    divider.addEventListener("dblclick", resetSplitWidth);
    divider.addEventListener("keydown", function (event) {
      if (!splitOn) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        var width = paneA.el.getBoundingClientRect().width + (event.key === "ArrowLeft" ? -24 : 24);
        setSplitWidth(width);
      } else if (event.key === "Home") {
        event.preventDefault();
        resetSplitWidth();
      }
    });

    // Remember each tab's find query, so switching documents switches the search
    // with it. The find module listens on the same input for collection.
    $("find-input").addEventListener("input", function () {
      var tab = tabs[tabIndex(activePath)];
      if (tab) tab.query = $("find-input").value;
    });
    $("recent-clear").addEventListener("click", function () {
      try { localStorage.removeItem(RECENT_KEY); } catch (_) {}
      renderRecent();
      toast("Recent list cleared");
    });

    /* ---------- "set as default" ---------- */

    function refreshDefaultStatus() {
      var status = $("default-status");
      invoke("default_status")
        .then(function (state) {
          if (!state || !state.supported) {
            $("welcome-default").hidden = true;
            status.hidden = true;
            return;
          }
          status.hidden = false;
          if (state.isDefault) {
            status.textContent = "MD Viewer is the default app for .md files.";
            status.classList.add("is-default");
            $("welcome-default").textContent = "Re-register the association";
          } else {
            status.textContent = "Not the default app for .md files yet.";
            status.classList.remove("is-default");
            $("welcome-default").textContent = "Set as default for .md files";
          }
        })
        .catch(function () {
          $("welcome-default").hidden = true;
          status.hidden = true;
        });
    }

    $("welcome-default").addEventListener("click", function () {
      var button = this;
      button.disabled = true;
      invoke("make_default")
        .then(function (report) {
          toast(report && report.message ? report.message : "Registered.");
          // Windows asks in its own dialog; re-read the state a few times so the
          // label catches up once the user has finished choosing.
          [1200, 4000, 9000].forEach(function (delay) {
            setTimeout(refreshDefaultStatus, delay);
          });
        })
        .catch(function (error) {
          toast("Could not register: " + String((error && error.message) || error));
        })
        .finally(function () {
          setTimeout(function () { button.disabled = false; }, 800);
        });
    });
    $("btn-toc").addEventListener("click", toggleToc);
    $("toc-close").addEventListener("click", closeToc);
    tocScrim.addEventListener("click", closeToc);
    // One delegated listener instead of 500 per-link ones.
    tocList.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest("a[href^='#']");
      if (!link) return;
      event.preventDefault();
      scrollToId(link.getAttribute("href").slice(1));
      if (window.matchMedia("(max-width: 1100px)").matches) closeToc();
    });
    $("skip-link").addEventListener("click", function (event) {
      event.preventDefault();
      activePane.docEl.focus();
      activePane.docEl.scrollIntoView({ block: "start", behavior: "smooth" });
    });

    function setDragOverlay(active) {
      if (active) { dropzone.hidden = false; } else { dropzone.hidden = true; }
    }

    /* ---------- updates ---------- */

    // The check lives in Rust and reports by event; this side only reflects what it
    // was told. "Nothing newer" and "no check yet" look identical on screen, which is
    // the point - neither is worth a message.
    var updatePhase = "idle";
    var updateFound = null;
    var updateError = null;
    // The bytes of the payload being fetched. `total` is 0 until the server has said
    // how large it is, which is why the text falls back to "Downloading X MB".
    var updateBytes = { downloaded: 0, total: 0 };
    var updateInstalling = false;

    function updatePercent() {
      if (updateInstalling) return 100;
      if (!updateBytes.total) return 0;
      return Math.min(100, Math.max(0, (updateBytes.downloaded / updateBytes.total) * 100));
    }

    function megabytes(bytes) {
      return (bytes / (1024 * 1024)).toFixed(bytes >= 10 * 1024 * 1024 ? 0 : 1) + " MB";
    }

    function renderUpdate() {
      var status = $("opt-update-status");
      var check = $("opt-update-check");
      var install = $("opt-update-install");
      var bar = $("opt-update-progress");
      var fill = $("opt-update-progress-fill");
      if (!status || !check || !install || !bar || !fill) return;

      var text = "";
      if (updateError) text = updateError;
      else if (updatePhase === "checking") text = "Checking...";
      else if (updatePhase === "installing") {
        if (updateInstalling) text = "Installing; the app will restart.";
        else if (updateBytes.total) text = "Downloading " + Math.round(updatePercent()) + "% of " + megabytes(updateBytes.total) + "...";
        else text = "Downloading " + megabytes(updateBytes.downloaded) + "...";
      }
      else if (updatePhase === "current") text = "You are up to date.";
      else if (updatePhase === "available" && updateFound) text = "Version " + updateFound.version + " is available.";

      status.textContent = text;
      check.disabled = updatePhase === "checking" || updatePhase === "installing";
      install.hidden = !(updatePhase === "available" && updateFound);
      if (!install.hidden) install.textContent = "Install " + updateFound.version + " and restart";

      // The bar exists only while bytes are moving; between updates it would be a
      // permanently empty slot in the panel.
      var busy = updatePhase === "installing";
      bar.hidden = !busy;
      if (busy) {
        var percent = updatePercent();
        fill.style.width = percent.toFixed(1) + "%";
        bar.setAttribute("aria-valuenow", String(Math.round(percent)));
      }
    }

    function onUpdateProgress(progress) {
      if (!progress) return;
      updateInstalling = !!progress.installing;
      if (!updateInstalling) {
        if (typeof progress.downloaded === "number") updateBytes.downloaded = progress.downloaded;
        if (typeof progress.total === "number") updateBytes.total = progress.total;
      }
      updatePhase = "installing";
      updateError = null;
      renderUpdate();
    }

    function announceUpdate(info) {
      if (!info || !info.version) return;
      // The event and the catch-up read can both deliver the same update. Say it once.
      if (updatePhase === "available" && updateFound && updateFound.version === info.version) return;
      updatePhase = "available";
      updateFound = info;
      updateError = null;
      renderUpdate();
      toast("Version " + info.version + " is available - open Settings to install it");
    }

    function checkUpdates() {
      updatePhase = "checking";
      updateError = null;
      renderUpdate();
      invoke("update_check")
        .then(function (found) {
          if (found) { announceUpdate(found); return; }
          updatePhase = "current";
          updateFound = null;
          renderUpdate();
          toast("You are up to date");
        })
        .catch(function (error) {
          updatePhase = "idle";
          updateError = "Could not check for updates: " + String((error && error.message) || error);
          renderUpdate();
        });
    }

    function installUpdate() {
      updatePhase = "installing";
      updateError = null;
      updateInstalling = false;
      updateBytes = { downloaded: 0, total: 0 };
      renderUpdate();
      invoke("update_install")
        .then(function () {
          // Reaching here means the process did not go away, which is not what a
          // finished install looks like. Put the button back rather than claim it
          // worked.
          updatePhase = "available";
          renderUpdate();
        })
        .catch(function (error) {
          updatePhase = "available";
          updateError = "Could not install: " + String((error && error.message) || error);
          renderUpdate();
        });
    }

    /* ---------- Tauri events ---------- */

    function subscribe() {
      listen("md://open", function (event) {
        if (event.payload) openDocument(event.payload, activePane, { reset: true });
      });
      listen("md://reload", function (event) {
        if (!event.payload) return;
        // A file changed on disk: update whichever pane is showing it. A background
        // tab is not loaded at all, and will be re-read fresh when it is opened.
        var pane = paneShowing(event.payload.path);
        if (pane) render(pane, event.payload, { preserveScroll: true, notice: "Reloaded from disk" });
      });
      listen("md://error", function (event) {
        var message = (event.payload && event.payload.message) || "Unknown error";
        if (activePane.current) showDocError(activePane, message, true);
        else { welcomeError.textContent = message; welcomeError.hidden = false; }
        toast(message);
      });
      listen("md://notice", function (event) {
        toast((event.payload && event.payload.message) || "");
      });
      listen("md://drag", function (event) {
        setDragOverlay(!!(event.payload && event.payload.active));
      });
      // Subscribe first, then read the last result: a launch check that finished
      // while the page was loading has already emitted, so the event is gone and
      // only the recorded answer remains.
      listen("md://update", function (event) { announceUpdate(event.payload); })
        .then(function () { return invoke("update_pending"); })
        .then(function (found) { if (found) announceUpdate(found); })
        .catch(noop);
      // Progress is fire-and-forget: it only ever paints a bar that is already on
      // screen, and a missed tick is invisible because the next one is 120 ms away.
      listen("md://update-progress", function (event) { onUpdateProgress(event.payload); });
    }

    /* ---------- startup ---------- */

    // The welcome screen is the only thing that ever reads the recent list or the
    // shell's default-app status, and a launch that names a document never shows
    // it. Building both here meant doing visible-to-nobody work (a registry read
    // for the default handler, among it) before the document was even fetched,
    // so they are built when a welcome screen is actually shown instead.
    subscribe();
    initWindowControls();

    invoke("initial_document")
      .then(function (doc) {
        if (doc) { render(paneA, doc, { reset: true }); return; }
        // "Reopen the documents I had open" is safe to persist now that the settings
        // panel is a permanent place to turn it back off.
        var last = reopenEnabled() ? readRecent()[0] : null;
        var saved = reopenEnabled() ? readTabSet() : null;
        if (!saved) {
          if (last && last.path) openPath(last.path, paneA);
          else showWelcome();
          return;
        }
        return restoreTabs(saved).then(function (restored) {
          if (restored) return;
          if (last && last.path) openPath(last.path, paneA);
          else showWelcome();
        });
      })
      .catch(function (error) {
        showWelcome();
        welcomeError.textContent = "Startup failed: " + String(error && error.message || error);
        welcomeError.hidden = false;
      })
      .finally(function () {
        // Tell Rust the first paint is done so it can show the window without a flash.
        invoke("ready").catch(noop);
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();

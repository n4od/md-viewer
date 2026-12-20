# Changelog

All notable changes to MD Viewer are documented here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Changes land under `[Unreleased]` first, in whichever of *Added*, *Changed*,
*Fixed* or *Removed* fits; cutting a release renames that section to the version.

## [0.9.0] - 2026-12-20

### Added

- **Split view: two full reading panes side by side.** The new split button in the
  toolbar, or `Ctrl+\`, opens a second pane. Each pane is a complete reader with its own
  document, scroll position, find, progress line, footer and title line; the focused pane
  (marked by an accent top edge) owns the active tab in the shared strip, the outline
  drawer, the find bar, the pinned section heading and the window title.
- **The tab strip understands panes.** Clicking a tab whose document is already in the
  other pane focuses that pane instead of loading a second copy; clicking any other tab
  loads it into the focused pane, and opening a file that is already on screen does the
  same. Splitting with only one document open gives the new pane an *Open a Markdown
  file* empty state instead of duplicating the file; with another tab open it shows the
  next document straight away.
- **The divider drags.** Drag it to size the panes (240 px minimum), double-click it or
  press `Home` to return to 50/50, or nudge it with the arrow keys when it has focus.
  Closing the last document in a pane folds the split back to a single full-width pane
  showing the focused pane's document.
- **Live reload follows every open document.** Rust keeps a watcher per loaded document
  rather than only for the last file opened, and the frontend routes each `md://reload`
  event by path to whichever pane is showing it. Relative links resolve against the
  document they were clicked in rather than the last file Rust loaded.

### Changed

- **The Rust watcher and title APIs moved with split view.** `Viewer.watchers` maps each
  loaded path to its watcher and generation, `release_path` drops a watcher when its tab
  closes, `set_title` mirrors the focused pane into the native title bar, and
  `open_link` accepts an optional `base` document path for relative links.
- **The front-end size budget moved 124/75 → 150/94 KB** for split view: two per-pane
  reader states, pane focus/tab routing, the divider drag and per-pane progress, find
  and outline wiring. `src/` is 143.8 KB of 150 and `app.js` 89.6 KB of 94 — still no
  framework, no bundler and no frontend dependency.
- **The front-end suite grew from 104 to 161 checks**, adding split-view coverage for
  focus switching, tab routing, per-pane find and outline, per-pane scroll/progress,
  reload routing, the divider and closing a pane's document. The docs, architecture
  notes and `AGENTS.md` describe the pane model.

## [0.8.5] - 2026-12-10

### Fixed

- **`H~2~O` and `E = mc^2^` render as subscript and superscript.** The changelog has
  claimed this since 0.1.0, and both extensions *were* switched on in the parser — but
  pulldown-cmark applies the **emphasis flanking rules** to `~` and `^`, so a delimiter
  only fired at a word boundary. `~sub~` on its own worked; every case anyone actually
  writes came out literal, because the opening delimiter follows a letter.
- The fix is a scan over the source that applies the rule this syntax was borrowed from:
  the pair only has to hug text with no space on either side. It is a scanner rather than
  a regex because code and escapes have to be left alone — `H~2~O` inside a fence, inside
  a `` `code span` ``, or behind a backslash still comes out exactly as typed, as do
  `~~strikethrough~~`, a home directory like `~/notes`, tildes with spaces around them,
  HTML attributes and link destinations. Four tests hold those cases, not just the happy
  path.

## [0.8.4] - 2026-12-09

### Changed

- **The app checks for updates on start-up by default.** It used to be opt-in, off,
  which kept a promise — "no network requests at start-up" — but made the updater
  pointless: an update nobody is offered is an update nobody installs, and the people who
  most need a fix are the ones who never open Settings. The check is one request for a
  public release manifest and carries nothing about the user. It can still be turned off
  in Settings, and the README now says what actually happens rather than claiming
  silence.
- **The automatic check runs at most once a day.** The button in Settings always checks
  immediately; only the one that happens unbidden is throttled, and across restarts, not
  just within a session. A check that fails — no network — does not count, so an offline
  launch is not the one that loses its turn.
- The settings line now reads *"The button always checks; that box adds one at start-up,
  at most once a day."*

## [0.8.3] - 2026-12-09

A patch that exists to be installed *by* 0.8.2. The progress bar added in 0.8.2 is drawn
by the app doing the downloading, so 0.8.2 can never show it: it is already the newest
release, and the older builds that *could* fetch something do not contain the bar. This
version is what an installed 0.8.2 finds, and updating to it is the first time the whole
path runs in one go — check, download with progress, verify the signature, replace,
restart. There is no behaviour change here.

## [0.8.2] - 2026-12-09

### Added

- **The update shows its progress.** Downloading used to be one static sentence, which
  does not survive contact with the payload: the Linux AppImage is **81 MB**. The Updates
  section now has a thin bar and a line that counts up — *Downloading 42% of 81 MB…*, then
  *Installing; the app will restart.* Progress is emitted from Rust as chunks arrive, and
  throttled to about eight updates a second so an 80 MB download cannot flood the IPC
  channel. The first chunk is sent immediately, so the bar appears at once rather than
  after the first 120 ms of silence.
- **The bar only exists while bytes are moving.** Between updates it would be a
  permanently empty slot in the panel, so it stays hidden until an install starts.

## [0.8.1] - 2026-12-09

A patch that exists to be found. 0.8.0 introduced the updater, and a release that
introduces the updater cannot update itself — nothing older knows how to look. There is no
behaviour change here. This version is what an installed 0.8.0 finds when it checks, and
installing it from 0.8.0's *Check for updates* is what proves the channel end to end.

## [0.8.0] - 2026-12-09

### Added

- **MD Viewer can update itself.** Settings has an *Updates* section: **Check for
  updates** asks GitHub whether a newer release exists, and when one does it offers to
  install it — download, verify, replace, restart. A launch check is available but
  **off by default**, because the app has always promised no network request at
  start-up, and that promise only holds while the check is something you opt into.
- **The download is verified before it installs.** Releases are signed with a minisign
  key whose public half is compiled into the app, and a manifest or payload that does not
  match is refused rather than installed. This is *not* code signing: the installers stay
  unsigned, so SmartScreen and Gatekeeper still warn on a first install. The key is what
  stops a substituted download, not what removes the OS warning.
- **The first release carrying this cannot update itself** — nothing older knows how to
  look. 0.8.0 is the version to install by hand; 0.8.1 exists so that an installed 0.8.0
  has something to find, and is the release that proves the channel end to end.

### Changed

- **The version shown in Settings is now the packaged one** (`tauri.conf.json`) rather
  than `CARGO_PKG_VERSION`. The updater compares against the packaged number, so the
  About line and the thing being checked against can no longer disagree.
- **The front-end size budget moved 118/70 → 124/75 KB** to pay for the Updates section,
  the check/install flow with its five states, and the event subscription that has to
  precede the catch-up read. `src/` is 120.0 KB of 124 and `app.js` 72.3 KB of 75.
- **Building an installer locally now needs the updater key.** `createUpdaterArtifacts`
  is on, so a `tauri build` without `TAURI_SIGNING_PRIVATE_KEY` set fails with *"A public
  key has been found, but no private key"*. `cargo build` and `tauri build --no-bundle`
  are unaffected, and CI sets both secrets.

## [0.7.0] - 2026-12-09

### Added

- **macOS and Linux builds.** Releases are no longer Windows-only: each one carries a
  `.dmg` for Apple Silicon and for Intel, and a `.deb` plus an `.AppImage` for Linux x64,
  alongside the NSIS installer and the portable `.exe`. They are built by
  `.github/workflows/release.yml` from a tag, and every asset name is now version-less so
  the README's `/releases/latest/download/…` links keep resolving from release to release.
  The builds are unsigned, so Windows SmartScreen warns on first run and macOS Gatekeeper
  needs a right-click → **Open**.
- **The macOS and Linux builds are viewers only.** Reading, tabs, find, the outline, live
  reload and the settings panel all work; claiming a file type does not. The *Set as
  default* controls hide themselves when the platform reports no association support,
  because registering a handler is a per-user registry task on Windows with no portable
  equivalent.

### Changed

- **Start-up is about 9% faster.** Every launch built the welcome screen's recent list,
  pruned it against the filesystem and read the registry for the default-handler status —
  all before the document was even fetched. Launched with a document, which is how the app
  is normally started, that screen is never shown, so it was work nobody could see, queued
  ahead of the request for the document itself. Those three now run when a welcome screen
  is actually shown. Five measured runs each on the release build: 1080 ms median to a
  visible window before, 986 ms after.

### Fixed

- **A tag published without bumping the version fails the release** instead of shipping
  the previous version's artifacts under the new tag's name. The collector matches bundle
  filenames against the version in `Cargo.toml` rather than the tag, which also stops a
  stale installer left in the target directory from being published.

## [0.6.1] - 2026-11-16

### Fixed

- **Dropping a file onto the window works.** It never did. The drop handler listened for
  `tauri::WebviewEvent::DragDrop`, which the runtime only sends for a separate child
  webview; this window's webview is its whole content, so its drops arrive as a
  `WindowEvent::DragDrop` instead, and nothing was listening. The overlay stayed away and
  the drop was discarded in silence. The same handler now runs on the window event, so
  hovering a file shows the overlay and releasing it opens the document — which is what
  the 0.1.0 notes claimed all along.

## [0.6.0] - 2026-11-14

### Changed

- **The window is frameless.** The OS title bar is gone and the toolbar row is the title
  bar: it draws its own minimize, maximize/restore and close buttons, drags the window
  when you drag it, and maximizes on a double-click. The document's name moves into that
  row — the tab strip still takes over once a second document is open — so there is one
  48px band of chrome instead of a caption stacked on a toolbar, and about 30px more text
  on screen. Snapping (`Win`+arrow, drag to a screen edge) and edge-resizing are
  unchanged, because the drag is still the native caption drag; the Windows 11
  snap-layouts flyout on hover is the one thing a custom caption cannot reproduce.
- **The reading surface scrolls, not the page.** The scrollbar now starts below the
  toolbar instead of running the full height of the window beside it, and the toolbar
  spans the full width, so the window buttons sit flush against the window edge. The
  reading position, the pinned section bar, the progress bar, find-scroll and `J`/`K` all
  work as before; only the surface they measure has changed.

## [0.5.0] - 2026-11-12

### Added

- **`Ctrl` + wheel zooms the text**, on the same 80–160% scale as `Ctrl` `+` / `-` / `0`
  and with smaller steps, because a wheel repeats faster than a key. The event is
  intercepted, so the webview does not page-zoom instead.

### Changed

- **The chrome is one row instead of three.** The tab strip now lives inside the toolbar,
  so the window keeps a single 48px band above the text instead of stacking a toolbar, a
  tab strip and a pinned bar; `--tabs-h` is gone with it, and headings' scroll margin, the
  outline drawer and the pinned bar all key off `--topbar-h` alone.
- **The toolbar no longer repeats what is already on screen.** The document name (in the
  window title bar, and again in the active tab), the folder path (in the footer) and the
  word count (in the footer) are gone from it, as is the "M" mark, which only duplicated
  the app icon. The footer now carries words and reading time together.
- **The pinned section bar appears only once it is not a duplicate** — that is, after the
  heading it names has scrolled under it. Previously it sat under the toolbar showing the
  same words as the heading directly beneath it.

### Fixed

- **The sample documents show their images again.** When the samples moved into
  `samples/`, their images kept pointing at `../src-tauri/icons/`, which the asset
  protocol refuses by design — it grants the open document's folder and nothing above it.
  They now live in `samples/images/` and are referenced relatively, which is also what the
  document itself explains.

### Removed

- **The hover `#` beside headings, which copied a section link.** Headings keep their
  ids, so the outline and in-document links (`[text](#heading)`) behave exactly as
  before; the affordance, its styles and its click handler are gone, and the front-end
  suite now fails if one reappears by accident.

## [0.4.0] - 2026-11-12

### Added

- **Tabs you can drive from the keyboard.** The strip is a real tablist now: each tab
  reports whether it is selected, the strip is a single tab stop, and left/right plus
  Home/End move between tabs and activate as they go. `Ctrl+Tab` / `Ctrl+Shift+Tab`
  walk the strip and wrap around, `Ctrl+W` closes the document you are reading, and a
  middle-click closes the tab under the pointer. Focus now stays inside the strip when
  it is rebuilt — before this, switching dropped focus to the page and the strip became
  un-navigable after the first key press.
- **The documents you had open come back.** The tab set is remembered and restored at
  start-up when *Reopen the documents I had open* is on, capped at twelve. Only the
  document you were reading is read at start-up; the other tabs load the first time you
  switch to them, and tabs whose file has been moved or deleted are pruned. A file named
  on the command line still wins over the stored session.
- **A front-end test suite, and CI runs it.** `preview/tests.html` loads the preview
  harness in an iframe and drives the real `app.js` inside it: 68 checks over the render
  path (heading ids, outline parity, table wrappers, copy buttons, every token class,
  rewritten image sources), the pinned title, the image lightbox, tabs (semantics,
  keyboard, focus, middle-click, persistence), the settings dialog and its scroll lock,
  per-document reading position, progressive rendering across the 1 MiB threshold, and
  session restore. It is a page rather than a package — nothing to install, no bundler,
  nothing added to the size budget.
- CI asks a headless browser for the settled DOM and fails unless the page reports
  `data-result="pass"`. Edge is tried first, then Chrome, and the browser is given a
  three-minute ceiling so a hang cannot stall the job. The suite names the stage it is
  in and fails after 20 seconds of idle time, and the step prints that stage plus the
  tail of the check log, so a stall is diagnosable rather than silent.
- **`cargo fmt --check` and `cargo clippy --all-targets -- -D warnings` are part of CI.**
  This needed a one-time formatting pass over the backend and two `manual_strip`
  cleanups in the code highlighter; they were the last open item from Phase 1.

### Changed

- The frontend size budget is raised from 108 KB / 62 KB to 112 KB / 66 KB
  (`src/` and `app.js`) to pay for the tab keyboard model and session restore.
- The setting is now labelled *Reopen the documents I had open*, because it restores a
  session rather than one document.

## [0.3.4] - 2026-11-11

### Added

- **A document icon for Markdown files.** Explorer used to draw the app tile for every
  `.md`, which made a folder of notes look like a folder of applications. Markdown
  files now get a page with a folded corner, in the same palette, the same serif "M"
  and the same accent caret as the app icon. The artwork travels inside the binary and
  is written beside the app's other per-user state, so a portable copy gets it too —
  and the "Open with" entry keeps the app icon, because that row is the app rather
  than the file.
- The installer's own registration still points at the executable until the app has
  run once; the first launch corrects it quietly. Nothing to do by hand.

## [0.3.3] - 2026-11-11

### Added

- **A settings panel.** A gear in the toolbar opens a dialog holding every preference
  the app had been keeping to itself: theme, text size (previously keyboard-only),
  reading width, whether the reading position is remembered, whether the last
  document reopens at start, the default find options, the recent list, the file
  types it claims with the default-app action, whether window size and position are
  remembered, and an About line with the running version. It is a native `<dialog>`,
  so Esc and focus handling come from the platform, and the two actions it shares
  with the welcome screen reuse those buttons rather than duplicating them. The
  separate theme button is gone, since the panel now owns it; `Ctrl+Shift+L` still
  cycles the theme. The toolbar also lost its open-file button — `Ctrl+O`, drag and
  drop, the welcome screen and Explorer all still open files, and the toolbar is down
  to two buttons.
- **"Reopen the last document at start" is now a real setting.** It had been left as
  a one-shot offer because a persisted switch had nowhere to live; the panel is a
  permanent place to turn it back off.

### Changed

- The CI frontend size budget moves from 96/56 KB to 108/62 KB, because the settings
  panel is the largest single frontend change so far. The guard still rules out a
  bundler or a framework.
- The toolbar is down to two buttons — contents and settings. The theme button went
  with the setting it duplicated, and the open-file button went because `Ctrl+O`,
  drag and drop, the welcome screen and Explorer already cover opening a file.

### Fixed

- **The reading pane no longer shifts sideways** when the scrollbar appears or
  disappears. Opening the settings dialog caused it every time, by hiding the
  scrollbar while it locked scrolling; the same jump happened whenever a short
  document followed a long one. `scrollbar-gutter: stable` reserves the space
  instead, so nothing moves either way.
- **The settings dialog no longer scrolls the page behind it**, and a click outside
  it dismisses it, as Esc and the close button already did.

## [0.3.2] - 2026-11-11

### Added

- **A pinned section title.** While a document is open, the section the scroll-spy
  says you are in stays visible under the toolbar, so a long file keeps its place.
  It shows the document name until a section has been picked.
- **An image lightbox.** An image in the article is capped at the article's width,
  which makes a screenshot hard to read; clicking one now shows it at full size over
  a dimmed backdrop. Esc, the close button or a click on the backdrop dismisses it.
- **The window reopens where you left it.** Size and position are saved when the
  window closes and restored on the next launch, in logical pixels so a DPI change
  does not resize it. A position that no longer lands on a monitor is ignored, so
  unplugging a display cannot strand the window off-screen.

### Changed

- The CI frontend size budget moves from 88/52 KB to 96/56 KB (`src/` total and
  `app.js`): tabs, the pinned title and the lightbox took the frontend past the old
  ceiling. The guard still rules out a bundler or a framework.

## [0.3.1] - 2026-11-11

### Added

- **Tabs.** More than one document can be open at once: open, close and switch
  between them in the one window. The strip only appears once a second document is
  open, so reading a single document looks exactly as it did before, and each tab
  keeps its own scroll position, section marker and find query. This reverses the
  earlier "tabs or multiple windows" decision — multiple windows stay declined,
  because a window is a whole WebView2 process tree (~320 MB working set measured)
  while extra tabs cost nothing beyond the documents themselves. Switching a tab is
  `load_path`, so the file watcher, the asset scope and the window title follow the
  active document without any new Rust state.

## [0.3.0] - 2026-11-11

### Added

- **Syntax highlighting for fenced code.** The renderer tokenises a fenced block
  when it knows the language (Rust, JS/TS, Python, JSON, shell, PowerShell, SQL,
  YAML/TOML, CSS, HTML/XML, and the C family) and emits class-carrying spans; the
  stylesheet colours them, and every token colour measures at least 4.5:1 against
  the code background in both themes. There is no highlighter bundle and no
  client-side tokenising — the work happens in Rust on the render path, and a
  language it does not know is left exactly as it was. Measured cost on a
  deliberately code-heavy document: 124 KiB of Markdown now renders to 357 KiB of
  HTML in ~94 ms, against ~69 ms and 310 KiB before.
- **Reopen the last document.** Starting with no file on the command line, the
  welcome screen offers the document that was last on screen as its lead action
  ("Reopen sample.md"), so resuming is one click. The last document is simply the
  top of the recent list — nothing extra is stored, and there is no auto-open
  setting that could leave you with no way to turn it off.

### Changed

- The CI frontend size budget moves from 80/46 KB to 88/52 KB (`src/` total and
  `app.js`). The 0.2.0 batch of user-facing features took the frontend from 60.7 KB
  at v0.1.1 to 82.2 KB of dependency-free code, reaching the old ceiling; the guard
  still rules out a bundler or a framework.

### Removed

- **Print styles.** MD Viewer is a reader and exposes no print action, so the
  `@media print` rules and the `@page` margin that shipped in 0.2.0 are gone; the
  stylesheet is now screen-only and about 2.3 KB lighter. Printing was never
  reachable from the app, so this changes nothing for anyone using it.

## [0.2.0] - 2026-11-11

### Added

- **Accessibility pass**: muted text now meets WCAG AA in both themes (the faintest
  token measures 4.65:1 on light and 5.97:1 on dark); a skip-to-content link; the
  outline and find bar move focus in on open and hand it back on close; the outline
  toggle reports `aria-expanded`, the current section `aria-current`, the find
  match count is a live region, and the theme button names the active mode.
- **Per-document reading position**: reopening a long document resumes where it was
  left. Written on the leading edge of a scroll burst (so closing the window right
  after scrolling cannot lose it) with a trailing debounce for the resting
  position, keyed by path and capped at 60 documents.
- **Find upgrades**: match-case and whole-word toggles in the find bar (also
  Alt+C / Alt+W), persisted across sessions. The counter now reports every
  occurrence; only the first 1500 are turned into highlight ranges, so a document
  with thousands of hits stays responsive while the count remains truthful.
- **Progressive rendering for large documents.** Above 1 MiB of rendered HTML the
  document is split at top-level element boundaries and attached 128 KiB at a
  time, yielding to the browser between chunks, so the top of the file paints in
  tens of milliseconds instead of after the whole thing has been laid out. A
  document that took ~2.4 s to appear now shows its first chunk in ~70 ms (and
  finishes a few hundred milliseconds later — the cost of the extra layout
  passes). Appending the chunks produces the same DOM as inserting the HTML in one
  go, and a render that is superseded (a newer file opened mid-pump) stops
  cleanly.
- **Heading anchors.** A "#" appears beside a heading on hover (or keyboard focus)
  and copies a link to that section — the file path with the heading's anchor, e.g.
  `C:\notes\a.md#setup`. The glyph is a CSS pseudo-element, so it never leaks into
  the heading's text (which the ids, the outline labels and find all read), and each
  heading keeps a clean accessible name rather than announcing the copy link.
- **Image placeholders.** A local image now carries its real pixel dimensions,
  read from the file header (PNG, JPEG, GIF, WebP — no decoding, no new
  dependency), so the page reserves the correct box before the file loads and the
  text no longer jumps when it appears. Author-supplied `width`/`height` still win,
  and remote or `data:` images are left alone.

### Changed

- The outline's scroll-spy measures heading offsets once per layout and
  binary-searches them, instead of reading `offsetTop` for every heading on every
  frame. On a 500-heading document that took the per-tick cost from 0.75 ms (and
  scaling with document size) to about 0.0004 ms, at the price of one 0.7 ms
  measurement pass whenever the layout changes (open, resize, an image loading).
- CI enforces a frontend size budget (`src/` ≤ 80 KB, `app.js` ≤ 46 KB), so the
  "three static files, no framework" promise is checked rather than remembered.
- Opening a document got a little cheaper. `slugify` now takes an ASCII fast path
  (the unicode property escapes were re-run for every heading), and the outline
  uses one delegated click listener instead of one per link. On a 500-section
  document the whole open measured about 42 ms plain / 75 ms mixed (best of six),
  down from 67 ms / 131 ms; a profiled breakdown puts parsing at ~4 ms and each
  enhancement pass at 1–3 ms, so the remainder is the layout pass the browser owes
  the visible article.
- Two ideas were measured and rejected, and the numbers are recorded in the code
  so they are not retried: building the article in a detached container and moving
  it in was *slower* (211 ms vs 131 ms on an 80 KiB document — the extra tree move
  buys no layout savings, because the browser already batches layout within a
  task), and delegating the code-copy buttons or building the toolbar with
  `innerHTML` saved nothing and cost more respectively.

### Fixed

- **Printing in dark mode.** The print styles now force the light palette, so a
  reader in dark mode no longer prints near-white text on white paper (the palette
  is resolved to a concrete `data-theme` before first paint, so the print block has
  to override `:root[data-theme]`, not just `body`).
- **Print clipping.** Wide tables and long code lines scrolled sideways on screen
  and were simply cut off on paper; they now wrap (tables also drop to 9pt, and
  their header rows repeat across pages). Breaks are avoided inside code blocks,
  tables, rows and images, and a page margin is set.

## [0.1.1] - 2026-11-11

### Added

- **Retry** on the document error card: a reload that fails (file deleted or
  renamed by an editor mid-save) keeps the last good render on screen and names
  the file instead of blanking the reading pane. Clicking Retry re-reads it.
- **Recent-list housekeeping**: entries whose file no longer exists are dropped on
  start-up, and the list has a **Clear** action. Backed by a new `filter_existing`
  command, so the check happens in Rust rather than trusting the webview.
- **Command line flags**: `--version` (`-V`), `--help` (`-h`) and
  `--register-default`. The last writes the per-user association keys for the
  running executable and refreshes the shell without opening a window, which is
  what scripted installs (a Windows Sandbox `.wsb` logon command, a CI smoke test)
  need. The binary re-attaches to the parent console, so the output appears when it
  is run from a terminal even though it ships as a windowed app.

### Changed

- The bundle identifier is `mdviewer` instead of `dev.mdviewer.app`, which made the
  bundle step warn that the `.app` suffix collides with macOS bundles. Note the
  side effect: WebView2's data directory moves to `%LOCALAPPDATA%\mdviewer`, so the
  stored theme and recent-files list reset once on the next run.
- Recorded that the NSIS installer was exercised end to end and re-run inside
  Windows Sandbox (2026-11-11), which supersedes the 0.1.0 note that the installer
  path had not been exercised.
- Publishing guidance lives in the `github-publish-release` skill; the repository
  deliberately keeps no second copy of it.

## [0.1.0] - 2026-11-10

First release: a read-only, single-window Markdown viewer built with Tauri v2 and
Rust, with first-class Windows file association. The app is a single ~4.3 MB
executable (WebView2 runtime aside).

### Added

**Viewer**

- Markdown rendered in Rust with `pulldown-cmark` (CommonMark plus GFM tables,
  task lists, strikethrough, footnotes, alerts, definition lists, superscript and
  subscript); YAML/TOML-style front matter is parsed and hidden.
- Startup path capture: `std::env::args()` is scanned for a file argument, so
  double-clicking a `.md` in Explorer opens it directly. Handles quoted paths,
  `file://` URLs, switches and `--`.
- The startup document is read and rendered during `setup()`, before the webview
  exists; the window is created hidden and shown after the first paint (with a
  3-second watchdog so it can never stay invisible).
- Single-instance behaviour via `tauri-plugin-single-instance`: opening another
  file focuses the running window and switches documents instead of spawning a
  second one.
- Opening paths dynamically through a native file dialog (`Ctrl+O`) and through
  drag & drop, with a full-window drop overlay.
- Relative links between Markdown files open in place; external `http(s)`/`mailto`
  links go to the OS handler; `javascript:` and `data:` links are ignored.
- Live reload with `notify`: the document's **folder** is watched (atomic saves by
  editors replace the file), events are debounced by 180 ms, and the re-render
  preserves scroll position. A toast confirms the reload.
- Local images referenced relatively are served through Tauri's asset protocol;
  the document's folder is granted recursively at open time and nothing else is.
- Recently opened files (last 6, per user) on the empty state, stored in
  `localStorage`.

**File association**

- `bundle.fileAssociations` in `tauri.conf.json` for `md`, `markdown`, `mdown`,
  `mkd`, `mkdn`, `mdwn`, `mdtxt`, `mdtext` (plus `txt`), with a per-user NSIS
  installer.
- `scripts/register-file-association.ps1` / `...unregister-file-association.ps1`
  for unpackaged builds. Writes, under `HKCU\Software\Classes`: the ProgId and its
  icon/command, `Applications\<exe>` with `FriendlyAppName`, `ApplicationIcon`,
  `SupportedTypes`, per-extension `OpenWithProgids`, Explorer's `OpenWithList` MRU
  and `ApplicationAssociationToasts`. No administrator rights required.
- In-app **Set as default for .md files** action (`make_default`), with a
  `default_status` command driving a live status line on the empty state. It
  registers the *currently running* executable (so portable/moved/Sandbox copies
  register themselves), calls `SHChangeNotify`, then opens the Windows
  "How do you want to open this file?" picker via `SHOpenWithDialog` with
  `OAIF_ALLOW_REGISTRATION | OAIF_REGISTER_EXT`.
- `scripts/show-open-with.ps1`, which lists what the shell actually offers for an
  extension by calling `SHAssocEnumHandlers` — the API the picker itself uses.

**Interface**

- Clean reading surface: system font stack, serif display headings, 46 rem
  measure, automatic light/dark following the OS, plus a manual
  system → light → dark cycle (`Ctrl+Shift+L`) resolved before first paint.
- Outline drawer built from the rendered headings (ids are slugified in the
  webview), with scroll-spy highlighting (`Ctrl+B`).
- Find in document using the CSS Custom Highlight API, so matches never mutate the
  DOM (`Ctrl+F`, Enter / Shift+Enter, `Esc`).
- Reading progress bar, word count and reading-time estimate, path/timestamp
  footer, code blocks with language label and copy button, task-list checkboxes,
  styled alerts, tables with preserved column alignment, print stylesheet.
- Reading-size scaling (`Ctrl` + `+` / `-` / `0`), `J`/`K` page scrolling, smooth
  scrolling with `scroll-margin` for the sticky bar, and `prefers-reduced-motion`
  support.
- Empty, error and loading states, including an inline error when a reloaded file
  disappears.

**Developer tooling**

- `scripts/make-icons.ps1` generates the PNG/ICO icon set with GDI+ (no external
  tools); 7 sizes in `icon.ico`.
- `scripts/measure.ps1` reports time-to-visible-window and memory for the app
  process and its WebView2 children, optionally writing `PERFORMANCE.md`.
- `preview/harness.html` + `scripts/dev-server.js`: the real `index.html` /
  `styles.css` / `app.js` run in any Chromium browser against a fake Tauri bridge,
  so UI work does not require a Rust rebuild. `preview/wide.html` forces a
  1280×900 viewport for desktop-layout checks.
- 19 unit tests covering argument parsing, `file://` handling, BOM/UTF-16
  decoding, truncation, GFM rendering, sanitising, alignment, open-command
  quoting, ProgId matching, picker arguments, installer/config consistency and
  render speed. One opt-in integration test (`--ignored`) writes and verifies the
  real registry keys.
- Repository metadata: MIT `LICENSE`, `ROADMAP.md`, author credit, and
  `AGENTS.md` notes for future contributors.

**Packaging**

- NSIS installer hooks (`src-tauri/windows/hooks.nsh`, wired through
  `nsis.installerHooks`) that write the `Applications\<exe>` entries
  (`FriendlyAppName`, icon, command, `SupportedTypes`) and the per-extension
  `OpenWithProgids` candidates Tauri's template omits. They also make uninstall
  remove those keys, the `*_backup` values, a stale extension default and
  WebView2's data folder.
- CI (`.github/workflows/ci.yml`): `cargo check --all-targets` and `cargo test`
  on `windows-latest`, with a Cargo cache.

### Changed

- `fileAssociations[].name` is the runtime ProgId (`MDViewer.Markdown` /
  `MDViewer.Text`) rather than a display string, so the installer, the in-app
  action and the scripts register one handler instead of two.
- The installer path is verified end to end: silent install, a single ProgId,
  one named "Open with" entry, double-click launch, and an uninstall with no
  registry, install-directory or app-data residue. The WebView2
  download-bootstrapper path stays untested (no machine without the runtime).
- Performance figures in the README point at `PERFORMANCE.md` instead of copying
  one run's numbers, which drift between runs.

### Security

- Raw HTML in documents is allow-list sanitised with `ammonia`: no `<script>`,
  `<iframe>`, `<svg>`, `<form>`, no `on*` handlers, no `javascript:`/`data:`
  URLs; inline styles are dropped entirely (table alignment is emitted as a
  class, because the CSP blocks inline styles).
- CSP locks the webview down (`default-src 'self'`, `script-src 'self'`,
  `object-src 'none'`, `base-uri 'none'`, `form-action 'none'`, IPC-only
  `connect-src`).
- The frontend has no filesystem plugin and no shell access; all file reads happen
  in Rust. The capability file grants only `core:default`.
- The asset protocol scope starts empty and is extended per document folder, so an
  opened file cannot expose unrelated directories.
- External navigation is filtered by scheme in Rust before reaching the OS opener.

### Fixed

Issues found and fixed during verification, before the first release:

- The "Open with" list did not show MD Viewer: the `Applications\<exe>` entry
  lacked `FriendlyAppName`, so it was rendered blank or dropped. Fixed, together
  with the icon, `SupportedTypes`, MRU and toast entries.
- Registration overwrote Explorer's per-extension `OpenWithList` order, displacing
  other apps. It now merges: reuses an existing slot, takes the first free letter,
  and repairs a truncated `MRUList`.
- `scripts/register-file-association.ps1` aborted at the MRU step because
  `'a'..'z'` is not valid PowerShell (the range operator is integer-only).
- Uninstall left `Applications\mdviewer*.exe` keys, MRU letters and the toast
  values Windows writes (`Applications\mdviewer.exe_.md`,
  `MDViewer.Markdown_.md`) behind; teardown now removes all of them while leaving
  other applications untouched.
- GFM alert styling never applied: `pulldown-cmark` emits
  `markdown-alert-<kind>`, not `markdown-alert`.
- Footnote and table-alignment styling was written against markup the renderer
  does not produce; both were corrected and covered by tests.
- Heading ids are generated in the webview (slugified, de-duplicated), so the
  outline and in-document anchors work even though `pulldown-cmark` emits plain
  `<h1>`–`<h6>` without `id` attributes.
- `winreg` 0.56 stores value bytes as `Cow<[u8]>`; the `OpenWithProgids` value is
  written as `REG_NONE` accordingly.
- Removed a hanging COM `IAssocHandler::Invoke` probe (no message pump) from the
  tooling rather than shipping a foot-gun.

- Table column alignment relied on an inline `style` attribute, which the app's
  own CSP (`style-src 'self'`) blocks, so it never rendered in the app. Alignment
  is emitted as `align-left|center|right` classes before sanitising, and inline
  styles are now rejected outright.
- The installer derived its ProgId from the association display name
  (`"Markdown Document"`), so a machine that also had the per-user registration
  ended up with two MD Viewer entries in "Open with" and two competing ProgIds.
- Uninstall left the `*_backup` registry values behind, could leave an extension
  default pointing at the ProgId it had just deleted, and never removed WebView2's
  data folder. The uninstall hook now finishes all three.
- Removed a dead variable in the webview's link click handler.

### Measured

Recorded on the development machine with the release build (see `PERFORMANCE.md`,
reproducible with `scripts/measure.ps1`):

| Metric | Value |
| :-- | :-- |
| Portable executable | 4.35 MB |
| Time to visible window | 891–1118 ms across runs |
| `mdviewer.exe` working set / private | 22–23 MB / ~5 MB |
| WebView2 processes (working set sum / private) | 291–298 MB / ~132 MB |
| Render 124 KiB Markdown (release) | 56.7 ms |
| Render `sample.md` (8 KiB) | ~4 ms |

### Known limitations

- Read-only by design: no editing, no saving, no multiple documents per window.
- Files larger than 16 MB are truncated with a visible notice.
- Remote images (badges) load over the network; tighten `img-src` for a fully
  offline viewer.
- Windows is the verified target. macOS/Linux code paths exist but are untested
  here, and in-app association registration is Windows-only.
- Windows reserves the choice of default application for the user: the in-app
  action registers the app and opens the system picker, but the final
  confirmation is always a user action.
- The NSIS installer path is configured and documented; it had not been exercised
  at the time of this entry (verified afterwards — see `[Unreleased]`).

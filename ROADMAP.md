# Roadmap

Where MD Viewer is going, and what it deliberately is not. The phases below are a
delivery order, not release numbers: what actually shipped, and in which release,
is recorded in [CHANGELOG.md](CHANGELOG.md).

## Guiding principles

These constrain every item below; an idea that breaks one needs an explicit
decision, not a pull request.

- **Read-only.** MD Viewer opens files and never writes them. Features that need
  an editor belong in another app.
- **No frontend framework, bundler, or web fonts.** Three static files stay
  three static files; Rust does the heavy lifting.
- **Optimise what we own.** Startup and memory are dominated by WebView2, so the
  budget is spent on the ~4.3 MB binary, the render path, and the first frame —
  not on chasing numbers the platform sets.
- **Windows first.** Other platforms are welcome once their association and
  packaging stories are actually exercised.

## Phase 1 — foundation (done)

Packaging, continuous integration, and the ground the reader stands on.

- [x] **Exercise the installer end to end.** Silent install, one
      `MDViewer.Markdown` ProgId pointing at the installed executable, a single
      named "Open with" entry, double-click launch, and an uninstall with no
      registry, install-directory or app-data residue. Re-run in Windows Sandbox
      (2026-11-11). The one branch a machine with WebView2 present cannot exercise
      is the download-bootstrapper, which only runs where the runtime is absent.
- [x] **Add CI** (GitHub Actions, `windows-latest`): a frontend size budget, the
      front-end test suite in a headless browser, `cargo fmt --check`,
      `cargo check --all-targets`, `cargo clippy --all-targets -- -D warnings` and
      `cargo test`, with a Cargo cache; green on `main`. The formatter and the linter
      needed a one-time formatting pass first; that is done.
- [x] **Settle the CSP question for table alignment.** Alignment is emitted as
      `align-left|center|right` classes before sanitising and inline `style` is
      rejected outright, so the CSP can never block it. Covered by tests.
- [x] **Rename the bundle identifier** to `mdviewer` (was `dev.mdviewer.app`,
      which made Tauri warn about a macOS bundle-extension clash). A macOS target
      would need a reverse-DNS identifier of its own — see the macOS item below.
- [x] **CLI flags**: `--version`, `--help` and `--register-default` for scripted
      installs (`.wsb` logon commands, CI smoke tests), with exit codes and console
      output on demand; Windows still keeps the final default-app choice.
- [x] **Keep the last good render.** A failed reload keeps the article on screen
      and shows a notice naming the file, with a **Retry** action, instead of
      blanking the reading pane.
- [x] **Accessibility pass**: skip-to-content link; focus moves into the outline
      and find bar and returns to where it came from; the outline toggle reports
      `aria-expanded` and the current section `aria-current`; icon buttons carry
      labels; plain `j`/`k` no longer scroll while typing in the find field; muted
      text measures 4.65:1 (light) and 5.97:1 (dark), past WCAG AA.

## Phase 2 — reading and rendering (done)

The things you reach for while reading, and the render path underneath them.

- [x] **Find upgrades**: match-case and whole-word toggles (buttons, plus Alt+C /
      Alt+W), remembered across sessions, and a count that reports every occurrence
      even when only the first 1500 are highlighted.
- [x] **Heading anchors**: a "#" beside a heading, shown on hover or keyboard
      focus, copies a link to that section — the file path plus the heading's
      anchor (`C:\notes\a.md#setup`). The glyph is a CSS pseudo-element so it stays
      out of the heading's text, and headings keep a clean accessible name.
- [x] **Recent files housekeeping**: entries whose file no longer exists are
      pruned from the list and from storage on start-up, and there is a "Clear"
      action.
- [x] **Per-document reading position**, so reopening a long file returns to
      where you stopped. Written on the leading edge of a scroll burst (so closing
      the window right after scrolling cannot lose it) and refreshed when the burst
      settles; capped at 60 documents.
- [x] **Progressive rendering** for documents over ~1 MB. Measured first: opening
      is layout-bound, not parse-bound (a 1.2 MB document spent ~130 ms parsing and
      ~1.9 s in layout), so the lever is attaching the document in pieces rather
      than shortening `push_html`. The rendered HTML is split at top-level element
      boundaries and attached 128 KiB at a time, yielding to the browser between
      chunks: the first chunk paints in ~70 ms instead of after ~2.4 s, at the cost
      of ~25% more total time from the extra layout passes.
- [x] **Image placeholders**: local images gain their real `width`/`height` from
      the file header (PNG/JPEG/GIF/WebP, header only — never decoded; cached per
      render), so the browser reserves the correct box before the file loads and
      the text below no longer shifts. Author values win, remote/`data:` images are
      skipped, and a render with no document folder does no I/O. Rust-side, so it
      costs nothing in the frontend size budget.
- [x] **Session continuity.** With no file on the command line, the welcome screen
      offers the last document as its lead action ("Reopen sample.md"), so resuming
      is one click. Nothing is persisted and there is no auto-open setting: the last
      document is simply the top of the recent list, which avoids a switch that
      could leave the welcome screen — the only place to turn it off — unreachable.

## Phase 3 — multiple documents (done)

Several documents open in the one window, as tabs.

Chosen over multiple windows deliberately: a window is a whole WebView2 process
tree (measured at ~320 MB working set for one), so N windows cost N × that while N
tabs cost one. This also reverses an earlier decision — "tabs or multiple windows"
sat under *Not planned* until now — and the multiple-window half stays declined.

- [x] **Open more than one document**: open, close and switch between tabs. The
      strip appears once a second document is open, so reading one document keeps
      exactly the chrome it had before; the welcome screen stays the no-document
      state you see at start-up.
- [x] **Per-tab reading state**: switching returns to each document's own scroll
      position (the per-path reading position already provided this), its current
      section, and its own find query.
- [x] **Route opens into tabs**: any document that reaches the renderer becomes a
      tab, so a second double-click on a file activates the tab that already has it
      instead of replacing the screen, and the recent list opens one.
- [x] **Not doing**: multiple windows — the same feature at N times the memory, and
      it would undo the single-instance behaviour.

## Phase 4 — exploring (done)

Ideas that were proposed, decided and built. New ones would start here.

- [x] **Syntax highlighting** for fenced code, done in Rust on the render path: a
      small tokeniser for the languages a note is likely to use (Rust, JS/TS,
      Python, JSON, shell, SQL, YAML/TOML, CSS, HTML/XML, the C family), emitting
      class spans the stylesheet colours. No highlighter bundle and no client-side
      work; unknown languages are left untouched. Measured cost on a code-heavy
      document: ~26% more render time and ~15% more payload. Every token colour
      measures at least 4.5:1 against the code background in both themes.
- [x] **Sticky current heading**: keep the section you are reading in view under the
      toolbar, so a long document keeps its place instead of losing it on every
      scroll. The scroll-spy already knows the active heading, so it only has to
      write it.
- [x] **Image lightbox**: click an image to see it full size instead of at the
      article's width, and close it with Esc, the close button or a click on the
      backdrop. Matters for screenshots in notes, which are usually downscaled.
- [x] **Remember window size and position**: reopen at the size and place you last
      left the window rather than at the configured default. Saved as logical pixels
      next to the WebView2 profile, and ignored if that spot is no longer on a
      monitor.
- [x] **A settings panel**: one dialog holding theme, text size, reading width, the
      reading-position and reopen-at-start toggles, the default find options, the
      recent list and claimed file types with the default-app action, remembered
      window geometry, and an About line with the running version.

## Phase 5 — tabs, finished (done)

Phase 3 gave the window tabs, but only for a mouse: the strip had no keyboard model and
a session survived as one document rather than as the set. This phase closed that gap,
and it was chosen over new reader features because the app had already committed to
accessibility in Phase 1.

- [x] **A real tablist**: `role="tab"` and `aria-selected` per tab, one tab stop for the
      strip, roving `tabindex`, and left/right plus Home/End activating as they move.
- [x] **Keyboard and pointer commands**: `Ctrl+Tab` / `Ctrl+Shift+Tab` with wrapping,
      `Ctrl+W` to close the document being read, and middle-click to close the tab under
      the pointer.
- [x] **Focus survives the rebuild.** The strip is rebuilt whenever the set changes, so
      the renderer records what had focus and restores it; closing a tab hands focus to
      the neighbour, and closing down to one document hands it back to the page instead
      of to `<body>`.
- [x] **The session is the tab set.** `mdviewer.tabs` stores the paths and the active
      one; "reopen the documents I had open" restores them as placeholders, reading only
      the document that was on screen, and prunes any file that has since gone. A file
      named on the command line still wins.
- [x] **Covered by the suite**: semantics, roving tabindex, arrows, Home/End, both Ctrl
      shortcuts, middle-click, focus retention, persistence and restore (68 checks).

## Not planned

Listed so the answer is explicit, not to invite debate:

- **Editing, saving, formatting** — the product is a reader.
- **Printing and PDF export** — a reader with no print action has no route to it.
  Print styles were written and then removed again rather than left in the sheet
  unreachable.
- **Telemetry and accounts.** The app reports nothing about you anywhere. The one
  request it makes on its own is the update check — a single GET for a public release
  manifest, at most once a day, carrying nothing but the request itself. That is not
  telemetry, and it turns off in one click. Everything else the app fetches is either
  the document on disk or an image the document points at, which is the user's content
  rather than our traffic.
- **Bundling a browser engine** (Electron-style) — WebView2 is the platform.
- **A "total memory < 30 MB" target** — that requires dropping the webview
  entirely; the measured tradeoff is documented in [PERFORMANCE.md](PERFORMANCE.md).
- **A plugin system** — the security surface is not worth it for a viewer.

Two entries left this list by shipping rather than by changing our minds: **macOS and
Linux packages** (0.7.0) and **auto-update** (0.8.0). They are recorded in
[CHANGELOG.md](CHANGELOG.md), which is where a shipped feature belongs — this list is
for what is *not* planned.

## Contributing to the roadmap

Open an issue on GitHub ([@n4od](https://github.com/n4od)) before starting anything
new; Phase 4 is where the next idea would be listed once it is decided. User-visible
changes get an entry in [CHANGELOG.md](CHANGELOG.md), and the verification habits in
[AGENTS.md](AGENTS.md) apply to roadmap work too.

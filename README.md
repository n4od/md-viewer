![MD Viewer on a dark background: the app window with two documents open as tabs in its toolbar, a code block and two alerts](docs/images/banner-studio.png)

# MD Viewer

[![CI](https://github.com/n4od/md-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/n4od/md-viewer/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/n4od/md-viewer?sort=semver&color=0a5a50&label=release)](https://github.com/n4od/md-viewer/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/n4od/md-viewer/total?color=0a5a50)](https://github.com/n4od/md-viewer/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-0a5a50)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-0078D6)](#requirements)

**A small, fast desktop reader for Markdown files.** Double-click a `.md` file in
Windows Explorer and it opens, rendered — no browser, no editor chrome, no white
flash before the text appears.

## Install

Every asset name is **version-less** and identical in each release, so these links keep
resolving as new versions ship — they always point at the newest one. Each release also
publishes `SHA256SUMS.txt`.

| Platform | Installer | Portable |
| :-- | :-- | :-- |
| **Windows 10/11** (x64) | [`.exe` (NSIS)](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-windows-x64-setup.exe) | [`.exe`](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-windows-x64-portable.exe) |
| **macOS** (Apple Silicon) | [`.dmg`](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-macos-arm64.dmg) | — |
| **macOS** (Intel) | [`.dmg`](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-macos-x64.dmg) | — |
| **Linux** (x64) | [`.deb`](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-linux-x64.deb) | [`.AppImage`](https://github.com/n4od/md-viewer/releases/latest/download/MD-Viewer-linux-x64.AppImage) |

On Windows the installer registers the `.md` handler (and offers `.txt`) and pulls in the
WebView2 runtime when the machine lacks it. The portable `.exe` is the same build as a
single file: run it from anywhere, and use *Set as default* in Settings, or
`--register-default`, when you want it to claim the file types.

**The file-association work is Windows-only.** On macOS and Linux the app is a plain
viewer — the *Set as default* controls are hidden there, because claiming a file type is
a per-user registry or launcher task that no cross-platform build can do for you.

The binaries are **not code-signed**, so Windows SmartScreen may warn on first run
(*More info → Run anyway*) and macOS Gatekeeper needs a right-click → **Open** the first
time.

For scripted or headless setups, `mdviewer.exe --register-default` writes the per-user
association and exits with 0 or 1, with no UI. Maintenance scripts live in
[`scripts/`](scripts) and are documented in
[docs/build-and-package.md](docs/build-and-package.md).

## What it does

- **Opens Markdown the way Windows expects.** Double-click, drag & drop, *Open with*,
  a second double-click while it is running (the file opens as a new tab in the
  existing window), or `Ctrl+O`.
- **Markdown files look like documents.** The `.md` type gets a page icon of its own in
  Explorer, not a copy of the app tile, and the "Open with" row keeps the app icon
  because that row represents the app.
- **Reading first.** Progress bar, outline drawer, find (match case / whole word),
  per-document reading position, a pinned section title (only once its heading scrolls out of view), and an image lightbox. No
  editing controls, because it is a viewer.
- **Renders GitHub-flavoured Markdown:** tables, task lists, alerts, footnotes,
  definition lists, autolinks — sanitised through an allow-list before it reaches the
  page.
- **Syntax highlighting without a highlighter bundle.** Fenced code is tokenised in
  Rust on the render path for the languages notes actually use; unknown languages are
  left alone.
- **Several documents, one window.** Tabs, each with its own scroll position, find
  query and document. The strip appears once a second document is open.
- **Split view.** Two full reading panes side by side, each with its own document,
  scroll, find and outline. Drag the divider (double-click to reset) or press `Ctrl+\`
  to toggle; the focused pane owns the active tab, the outline and the find bar.
- **Follows the file on disk.** The open document is watched; edit it in another editor
  and the view updates, keeping your place.
- **Yours to adjust.** System/light/dark theme, text size, reading width, reading
  position, session restore, find defaults and remembered window geometry, all in one
  settings dialog.
- **Updates itself.** Settings has *Check for updates*, and the app also checks once a
  day at start-up unless you turn that off. A download is verified against a signing key
  before it installs, and the app restarts into the new version. The installer itself is
  still unsigned, so the first install is the one SmartScreen and Gatekeeper warn about.

![MD Viewer showing the same Markdown document in its light theme and its dark theme, side by side](docs/images/banner-themes.png)

![The MD Viewer settings dialog: theme, text size, reading width, reading and document options](docs/images/banner-settings.png)

## Keyboard

| Key | Action |
| :-- | :-- |
| `Ctrl+O` | Open a file |
| `Ctrl+F` | Find; `Enter` / `Shift+Enter` step through matches, `Esc` closes |
| `Ctrl+B` | Contents drawer |
| `Ctrl+\` | Toggle split view |
| `Ctrl+Tab` / `Ctrl+Shift+Tab` | Next / previous document (wraps) |
| `Ctrl+W` | Close the document in the focused pane |
| `Ctrl+R` / `F5` | Reload from disk |
| `Ctrl+Shift+L` | Cycle *system → light → dark* |
| `Ctrl` `+` / `-` / `0` | Text size up / down / reset |
| `Ctrl` + wheel | Text size, the same scale as above |
| `J` / `K` | Scroll a page down / up |
| `Alt+C` / `Alt+W` | Find: match case / whole word |
| `Esc` | Close the find bar, drawer, lightbox or settings |

Inside the tab strip: `←` `→` move between tabs, `Home` / `End` jump to the first and
last, and a middle-click closes the tab under the pointer. In split view, clicking a
pane focuses it; clicking the tab of a document already in the other pane focuses that
pane instead of opening a second copy. The divider also takes `←` / `→` and `Home`
(reset) when it has keyboard focus.

## Requirements

- **Windows 10 or Windows 11**, x64 — the packaged target, and the only platform where
  the file association exists.
- **WebView2 runtime** — preinstalled on Windows 11 and most Windows 10 machines; the
  installer fetches it when it is missing. A portable copy cannot install it, so a
  clean image without the runtime needs the installer first.
- **macOS** (10.15+, Intel or Apple Silicon) and **Linux** (x64, WebKitGTK) builds are
  published too. Both use the system webview rather than WebView2, and neither can
  register itself as a `.md` handler.
- Nothing else: no .NET, no Node, no browser.

## Deliberate limitations

A viewer, by design: **read-only**, **no printing or PDF export**, **no telemetry or
account** and **no plugin system**. The one request it makes on its own is the update
check — at start-up, at most once a day, asking GitHub for a public release manifest that
says nothing about who is asking. Turn that off in Settings and an ordinary launch opens a
file and nothing else. Multiple windows are also a non-goal — a window is a whole WebView2
process tree, so tabs carry several documents at flat cost.

Each of these is argued rather than assumed, together with the things that *are*
missing for smaller reasons, in [docs/limitations.md](docs/limitations.md).

## Documentation

| Document | Covers |
| :-- | :-- |
| [docs/architecture.md](docs/architecture.md) | Project layout, the Rust render path and IPC surface, and the three-file frontend. |
| [docs/file-association.md](docs/file-association.md) | How the `.md` association, the ProgIds, the document icon and "Open with" are wired. |
| [docs/build-and-package.md](docs/build-and-package.md) | Debug and release builds, the NSIS installer, registration scripts, the verification checklist and troubleshooting. |
| [docs/performance.md](docs/performance.md) | What the numbers mean, and where the `<100 ms` / `<30 MB` targets came from. |
| [docs/limitations.md](docs/limitations.md) | What the app deliberately does not do, and why. |
| [PERFORMANCE.md](PERFORMANCE.md) | The latest measurement, regenerated by `scripts/measure.ps1`. |
| [ROADMAP.md](ROADMAP.md) | What is planned, what was rejected, and how a new idea gets considered. |
| [CHANGELOG.md](CHANGELOG.md) | Release history. |
| [AGENTS.md](AGENTS.md) | The maintenance contract: architecture notes, invariants and verification habits (written for coding agents, useful to anyone changing the internals). |

## Development

Most of the project can be worked on without Windows, Rust or the Tauri CLI.

**Frontend and docs** — Node only, and no install step:

```bash
node scripts/dev-server.js
# http://127.0.0.1:8123/preview/harness.html   the app, with a fake Tauri bridge
# http://127.0.0.1:8123/preview/tests.html    91 behavioural checks
```

**Rust renderer and tests** — any OS with Rust (on Linux this also needs Tauri's system
packages; see [CONTRIBUTING.md](CONTRIBUTING.md)):

```bash
cargo test --manifest-path src-tauri/Cargo.toml     # 33 tests, 1 opt-in registry test
cargo run --manifest-path src-tauri/Cargo.toml -- samples/sample.md
```

**Windows app and installer** — needs Windows, WebView2 and the Tauri CLI. The macOS
and Linux bundles are built by the release workflow rather than locally, so this is the
only packaging path a developer runs by hand:

```powershell
npm install
npm run bundle
```

CI enforces the constraints as well as the tests: a **frontend size budget**
(`src/` ≤ 150 KB, `app.js` ≤ 94 KB), the front-end suite in a headless browser,
`cargo fmt --check`, `cargo clippy -- -D warnings` and `cargo test` on Windows; on
Ubuntu the same front-end suite runs in headless Chromium alongside
`cargo check --all-targets` and `cargo test`, so neither the browser suite nor the Rust
side depends on Windows.

Full walkthrough, including the file-association registration and the installer checks:
[docs/build-and-package.md](docs/build-and-package.md).

## Contributing

Issues and questions are welcome — use the issue templates for bugs and feature
requests, and [Discussions](https://github.com/n4od/md-viewer/discussions) for
questions and ideas. Two things worth knowing before proposing a change:

- **The constraints are architectural.** Three static files, no bundler or framework,
  a hard size budget, no new frontend dependencies, and read-only behaviour. A change
  that trades those away needs an explicit decision, not a patch.
- **The roadmap says no on purpose.** [ROADMAP.md](ROADMAP.md) lists what is refused as
  well as what is planned; a feature there marked *not planned* has a reason attached.

The details — how to build, what CI enforces, what a pull request should contain — are
in [CONTRIBUTING.md](CONTRIBUTING.md). Participation is covered by the
[Code of Conduct](CODE_OF_CONDUCT.md).

Security issues: please report them privately through
[GitHub security advisories](https://github.com/n4od/md-viewer/security/advisories/new)
rather than in a public issue, as described in [SECURITY.md](SECURITY.md).

## Credits & licence

**MD Viewer** is created and maintained by **[N4OD](https://github.com/n4od)**.

It stands on other people's work: [Tauri](https://tauri.app),
[pulldown-cmark](https://github.com/raphlinus/pulldown-cmark),
[ammonia](https://github.com/rust-ammonia/ammonia) and
[notify](https://github.com/notify-rs/notify). The Markdown dialect follows
[CommonMark](https://commonmark.org) plus GitHub's extensions, and the icon set is
generated from scratch by `scripts/make-icons.ps1`.

Released under the [MIT License](LICENSE) © 2026 N4OD.
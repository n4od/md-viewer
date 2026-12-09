# Release v0.7.0 — Three Platforms, and a Faster Start

MD Viewer is no longer a Windows-only download. Every release now carries a macOS build
for both Apple Silicon and Intel, and a Linux build as a `.deb` and an `.AppImage` —
alongside the same NSIS installer and portable `.exe` as before. The start-up path also
lost about 90 ms of work that nobody could ever see.

## ✨ Added

### 🍎 macOS and Linux Builds

- **Six downloads, one tag.** `MD-Viewer-windows-x64-setup.exe` (NSIS, with the file
  association and the WebView2 bootstrap), `MD-Viewer-windows-x64-portable.exe` (the same
  binary, nothing to install), `MD-Viewer-macos-arm64.dmg` and `MD-Viewer-macos-x64.dmg`,
  and `MD-Viewer-linux-x64.deb` plus `MD-Viewer-linux-x64.AppImage`. Every release also
  publishes `SHA256SUMS.txt`.
- **The names never change.** They carry no version, so
  [`/releases/latest/download/…`](https://github.com/n4od/md-viewer/releases/latest)
  keeps resolving as new versions ship. The version you downloaded is the one in the
  release title, and inside the package: Add/Remove Programs on Windows, Get Info on
  macOS, `dpkg -I` on Linux.
- **They are unsigned.** There is no Authenticode certificate and no Apple Developer
  account behind these builds, so Windows SmartScreen shows *More info → Run anyway* and
  macOS Gatekeeper needs a right-click → **Open** the first time. That is also why the
  checksums exist: on an unsigned release, a checksum is the only integrity signal you
  have.

### 🧭 What Works Where

- **Everything that reads works everywhere.** Rendering, tabs with per-document scroll
  and find state, the outline, live reload, the image lightbox, the settings panel and the
  keyboard map are the same code on all three platforms; macOS and Linux use the system
  webview (WKWebView, WebKitGTK) instead of WebView2.
- **Claiming a file type is still Windows-only.** On macOS and Linux the *Set as default*
  controls hide themselves rather than pretending, because registering a default handler
  is a per-user registry task on Windows and has no portable equivalent.
- **These two are new.** The Windows build has been used by hand since the first release;
  the macOS and Linux bundles are compiled, tested and packaged in CI but have not yet
  been exercised by hand on either platform. If something is off there, that is why.

## ⚡ Changed

### 🏁 About 9% Off Start-up

- **The welcome screen was being built on every launch, including the ones that never show
  it.** Start-up assembled the *Recently opened* list, pruned it against the filesystem,
  and read the registry to decide whether MD Viewer was the default `.md` handler — all of
  it before the document you actually asked for was fetched, and none of it visible when a
  document was given on the command line. Which is how the app is normally started, by
  double-clicking a file.
- **It is built when a welcome screen is shown now**, and nowhere else. The recent list is
  still written on every open; only the drawing of it moved.
- **Measured, not estimated.** Five runs each on the release build, median time to a
  visible window: **1080 ms before, 986 ms after**. The rest of the start-up is WebView2
  standing up its process tree, which is 560–860 ms of it and not ours to change.

## 🛡️ Fixed

### 🏷️ A Tag That Didn't Bump the Version

- Cutting a release from a checkout whose version was not bumped used to ship the
  *previous* version's installers under the new tag. The pipeline now matches bundle
  filenames against the version in `Cargo.toml` — the version that actually names them —
  and refuses to publish when the tag disagrees with it.
- This also closed a quieter hole: Tauri never cleans its bundle directory, so a
  filesystem left with one installer per release back to v0.1.0 could hand a glob the
  oldest file in the folder. Matching on the version cannot pick the wrong one.

## 📅 Recent Version History

- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.
- **v0.6.1**: Drag & drop works.
- **v0.6.0**: A frameless window whose toolbar is the title bar, and a reading surface that scrolls.
- **v0.5.0**: One band of chrome, Ctrl+wheel zoom, and the heading `#` removed.
- **v0.4.0**: Keyboard-driven tabs, session restore, front-end tests and a fmt/clippy gate.
- **v0.3.4**: Markdown files get a document icon of their own.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

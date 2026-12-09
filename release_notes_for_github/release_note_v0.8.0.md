# Release v0.8.0 — It Updates Itself

MD Viewer can now update itself. Settings has an *Updates* section: ask it to check, and
when a newer release exists it offers to install it — download, verify, replace, restart.
A launch check exists too, but it is **off by default**, so an ordinary start still makes
no network request.

> **Install this one by hand.** Nothing older knows how to look for an update, so this
> release cannot install itself. v0.8.1 exists so that an installed v0.8.0 has something
> to find, and is the release that proves the channel works.

## ✨ Added

### ⬆️ Ask, and It Installs

- **Settings → Updates.** A *Check for updates* button, and an **Install x.y.z and
  restart** button that appears only when there is something to install. The line above
  them says what is going on — checking, up to date, or which version is available.
- **The launch check is opt-in.** *Check for updates when the app starts* is off until
  you turn it on, because "no network requests at start-up" was a promise this app made
  and it should stay true unless you ask otherwise. With it on, the check runs in the
  background at start-up and the app tells you if there is something waiting.
- **No progress bars, on purpose.** The update is a few megabytes and the UI already says
  an install is in flight; a spinner that finishes before you read it is noise.

### 🔐 Signed Downloads

- **Releases are signed, and the app checks.** Each build is signed with a minisign key
  whose public half is compiled into the binary. The manifest and the downloaded bytes
  are verified against it, and a mismatch is refused rather than installed.
- **This is not code signing, and it does not remove the OS warning.** The installers are
  still unsigned, so Windows SmartScreen and macOS Gatekeeper behave exactly as they did
  before on a *first* install. What the key adds is that a later download cannot be
  substituted for the one the release published. The two are separate: one protects the
  first install, the other protects every install after it.
- **`SHA256SUMS.txt` still ships** for anyone verifying a download by hand.

## 🔧 Changed

### 🏷️ One Version Number, Not Two

- The version in Settings now comes from the packaged app (`tauri.conf.json`) rather than
  from `Cargo.toml`. That is the number the updater compares against and the number in
  the manifest, so the About line can no longer claim a version the updater disagrees
  with — which is exactly the kind of thing nobody notices until an update refuses to
  appear.

### 📏 The Size Budget Moved

- **118/70 → 124/75 KB.** The Updates section, the check/install flow with its five
  states, and the event subscription that has to be registered *before* the catch-up read
  cost about 2.3 KB of `app.js` and 2 KB of markup. `src/` is 120.0 KB of 124 and
  `app.js` 72.3 KB of 75. That ceiling is still doing its job: there is no framework, no
  bundler and no new dependency in the frontend.

### 🔑 Building Locally Needs the Key

- `createUpdaterArtifacts` is on, so a local `tauri build` now requires
  `TAURI_SIGNING_PRIVATE_KEY`. Without it the build fails with *"A public key has been
  found, but no private key"* — deliberately, because a release whose update nobody can
  verify is worse than one with no updater at all. `cargo build`, `cargo test` and
  `tauri build --no-bundle` are unaffected, and the key lives outside the repository.

## 📅 Recent Version History

- **v0.8.0**: The app updates itself, and downloads are signed.
- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.
- **v0.6.1**: Drag & drop works.
- **v0.6.0**: A frameless window whose toolbar is the title bar.
- **v0.5.0**: One band of chrome, Ctrl+wheel zoom.
- **v0.4.0**: Keyboard-driven tabs, session restore, front-end tests.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

# Release v0.8.2 — Now With a Progress Bar

Downloading an update used to be one static sentence: *"Downloading and installing; the
app will restart."* That was a bad call. The payload is up to **81 MB** — the Linux
AppImage — and a sentence that never changes tells you nothing about whether anything is
happening at all.

Now there is a bar, and it moves.

## ✨ Added

### 📊 It Shows What It Is Doing

- **A thin bar and a counting line.** *Downloading 42% of 81 MB…* as the bytes arrive,
  then *Installing; the app will restart.* when the download is done and the installer
  takes over.
- **The percentage comes from real progress**, not a timer: Rust reports each chunk the
  updater receives, so the bar reflects bytes actually on disk.
- **Throttled, deliberately.** Chunks arrive far faster than a panel can redraw — tens of
  thousands of them for an 81 MB payload — so updates are limited to about eight a second.
  The first one is sent immediately, so the bar appears the instant the download starts
  instead of after a moment of looking broken.
- **Hidden when idle.** The bar only exists while something is being fetched; between
  updates an empty track in the panel would be a permanent reminder of nothing.

### 🔐 Unchanged

- Downloads are still verified against the minisign key compiled into the app before they
  are installed, and the installers are still unsigned — SmartScreen and Gatekeeper warn
  on a **first** install exactly as before. One protects the download, the other protects
  the first install; they are different jobs.

## 📅 Recent Version History

- **v0.8.2**: The update shows a progress bar while it downloads.
- **v0.8.1**: A patch that exists so v0.8.0 can find it.
- **v0.8.0**: The app updates itself, and downloads are signed.
- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.
- **v0.6.1**: Drag & drop works.
- **v0.6.0**: A frameless window whose toolbar is the title bar.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

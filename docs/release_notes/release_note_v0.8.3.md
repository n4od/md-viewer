# Release v0.8.3 — The One That Shows You the Bar

There is nothing new to try in this release. It exists so the previous one can be *seen*
working.

v0.8.2 added a progress bar to the updater. But the bar is drawn by the app that is doing
the downloading, and v0.8.2 is already the newest release — so it has nothing to fetch,
and the builds that could fetch it (v0.8.0, v0.8.1) predate the bar entirely. A release
can add a progress bar; it cannot be the release that displays it.

v0.8.3 is that other release. Install v0.8.2, press **Check for updates**, and while it
downloads this version the bar moves: *Downloading 38% of 6 MB…*, then *Installing; the
app will restart.* That first update is also the first time the whole path runs end to
end — check, download, **verify the signature**, replace, restart.

## 🔧 What Changed

- **Nothing, in behaviour.** Same application. The version number moved so that an
  installed copy has something newer to find.

## 📊 What to Watch

- The percentage should climb smoothly and then hand over to *Installing* — not jump from
  nothing to done, and not sit at a fixed sentence.
- The bar disappears once the app restarts. It is only there while bytes are moving.
- If the download is very fast the bar may be brief. That is the throttle doing its job
  at one end and a small payload at the other, not a missing bar.

## 📅 Recent Version History

- **v0.8.3**: A patch that exists so v0.8.2 can show you its progress bar.
- **v0.8.2**: The update shows a progress bar while it downloads.
- **v0.8.1**: A patch that exists so v0.8.0 can find it.
- **v0.8.0**: The app updates itself, and downloads are signed.
- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.
- **v0.6.1**: Drag & drop works.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

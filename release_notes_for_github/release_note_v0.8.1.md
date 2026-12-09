# Release v0.8.1 — The One That Gets Found

There is nothing to try in this release. It exists so the previous one has something to
find.

v0.8.0 added the updater, and a release that adds the updater cannot update itself —
nothing older knows how to look for one. v0.8.1 is the first version an installed copy can
discover, so this is the release that proves the channel works end to end: install v0.8.0
by hand, open Settings, press **Check for updates**, and it should offer this.

## 🔧 What Changed

- **Nothing, in behaviour.** Same application, same features, same size. The version
  number moved, the changelog says why, and the installers are rebuilt and re-signed under
  the new number.

## 🔐 Still Not Code Signing

- The update *download* is signed and verified against a minisign key compiled into the
  app, so a substituted payload is refused. The installers themselves remain unsigned:
  Windows SmartScreen and macOS Gatekeeper still warn on a **first** install, exactly as
  they did before. The two are separate jobs — one protects the first install, the other
  protects every install after it.

## 📅 Recent Version History

- **v0.8.1**: A patch that exists so v0.8.0 can find it.
- **v0.8.0**: The app updates itself, and downloads are signed.
- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.
- **v0.6.1**: Drag & drop works.
- **v0.6.0**: A frameless window whose toolbar is the title bar.
- **v0.5.0**: One band of chrome, Ctrl+wheel zoom.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)
# Release v0.8.4 — It Checks Without Being Asked

The updater was opt-in and off, which was a mistake of the well-intentioned kind. It kept
a promise — *no network requests at start-up* — but it made the feature pointless: an
update nobody is offered is an update nobody installs, and the people who most need a fix
are exactly the ones who never open Settings.

From this release, the app checks for updates **once a day on start-up**, and there is a
row in Settings to turn that off.

## 🔄 Changed

### 🔍 On by Default

- **One request, at most once a day.** On launch the app asks GitHub for the public
  release manifest — a couple of kilobytes — and tells you if there is something newer.
  It says nothing about you; there is no account, no identifier, no telemetry.
- **The throttle is across restarts, not just within a session.** Checking is remembered
  per day, so opening the app ten times does not mean ten requests. The *Check for
  updates* button always checks immediately, because you asked.
- **A failed check does not use up the day.** Launch with no network, and the next launch
  tries again rather than waiting 24 hours for a request that never happened.
- **Off is still one click.** Settings → Updates → *Check for updates when the app
  starts*. Untick it and an ordinary launch opens a file and does nothing else.

### 📢 And the README Says So

- The deliberate-limitations line used to claim **no network requests at start-up**. That
  is no longer true, so it no longer says it. It now describes the one request the app
  makes on its own, so the claim matches the behaviour instead of the other way round.

## 🔐 Unchanged

- Downloads are verified against the minisign key compiled into the app before they are
  installed, and the installers remain unsigned — SmartScreen and Gatekeeper warn on a
  **first** install exactly as before.

## 📅 Recent Version History

- **v0.8.4**: It checks for updates on start-up, once a day, unless you say otherwise.
- **v0.8.3**: A patch that exists so v0.8.2 can show you its progress bar.
- **v0.8.2**: The update shows a progress bar while it downloads.
- **v0.8.1**: A patch that exists so v0.8.0 can find it.
- **v0.8.0**: The app updates itself, and downloads are signed.
- **v0.7.0**: macOS and Linux builds, and about 9% off start-up.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

# Release v0.9.0 — Two Panes, One Window

MD Viewer can now show two Markdown documents side by side. Each pane is a full reader
with its own scroll position, find, outline, progress line and footer; the tab strip,
outline drawer and window title follow whichever pane has focus.

## ✨ Added

### 🪟 Two Full Reading Panes

- **Split view.** The new toolbar button or `Ctrl+\` opens a second pane. With another
  tab open it shows that document straight away; with only one document open the right
  pane shows an *Open a Markdown file* prompt rather than duplicating the file.
- **Each pane is a complete reader.** Two independent scroll positions, reading-progress
  lines, document title lines, footers, find queries and outlines. The focused pane is
  marked with an accent top edge, and its document is the one named by the window title,
  the active tab, the outline, the find bar and the pinned section heading.
- **Panes share one tab strip.** Clicking a tab whose document is already in the other
  pane focuses that pane instead of loading a second copy; any other tab loads into the
  focused pane. Opening a file that is already on screen focuses its pane too.
- **Draggable divider.** Drag between the panes to set the split (240 px minimum),
  double-click it or press `Home` to reset to 50/50, or nudge it with `←` / `→` while it
  has focus.
- **A tidy exit.** Closing the last document in a pane folds the split back to one
  full-width pane, keeping the focused pane's document.

### 🔄 Live Reload, Both Sides

- **Every loaded document is watched.** Rust keeps one watcher per loaded document
  instead of replacing the previous one, and routes each `md://reload` to the pane that
  is showing that file. A background tab is simply re-read when opened.
- **Relative links stay in their pane.** A link in either document resolves against
  that document's folder, even when the other pane was opened more recently.

## 🔧 Changed

### 🧭 Pane-aware Backend

- `Viewer.watchers` maps each loaded path to its watcher and generation; `release_path`
  drops a watcher when its tab closes, `set_title` keeps the native title bar on the
  focused pane, and `open_link` accepts an optional `base` document path.

### 📏 The Size Budget Moved

- **124/75 → 150/94 KB.** Split view adds two per-pane reader states, focus and tab
  routing, the divider and per-pane find/outline/progress wiring. `src/` is 143.8 KB of
  150 and `app.js` 89.6 KB of 94. Still three static files, no framework, no bundler and
  no new frontend dependency.

### 🧪 More Coverage

- **104 → 161 front-end checks.** The suite now covers split focus switching, tab and
  pane routing, per-pane find and outline, per-pane scrolling and progress, reload
  routing, divider drag/reset, and closing a pane's document.

## 📅 Recent Version History

- **v0.9.0**: Split view — two full reading panes with shared tabs.
- **v0.8.5**: Subscript and superscript actually render.
- **v0.8.4**: It checks for updates on start-up, once a day, unless you say otherwise.
- **v0.8.3**: A patch that exists so v0.8.2 can show you its progress bar.
- **v0.8.2**: The update shows a progress bar while it downloads.
- **v0.8.1**: A patch that exists so v0.8.0 can find it.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)

# Release v0.8.5 — H₂O, Finally

Two characters that have been lying in the changelog since 0.1.0 now do what it says.

## 🐛 Fixed

### ⚗️ Subscript and Superscript

- **`H~2~O` rendered as literal `H~2~O`.** So did `E = mc^2^`. The changelog has claimed
  both since the first release, and the parser *did* have both extensions switched on —
  which is why nobody looked: the feature was enabled, so it must work.
- **It didn't, because of a rule in the wrong place.** pulldown-cmark applies the
  *emphasis* flanking rules to `~` and `^`, so a delimiter pair only counted when it sat
  at a word boundary. `~sub~` on its own became a subscript, and every case anyone
  actually writes — a chemical formula, a power — came out literal, because the opening
  delimiter follows a letter.
- **Now the pair only has to hug text**, with no space on either side. That is the rule
  this syntax came from, and it makes `H~2~O`, `CO~2~`, `x^2^` and `E = mc^2^` all work.
- **And the things around it still behave.** `~~strikethrough~~` is still a strike, a
  `` `code span` `` and a fenced block are untouched, a backslash still escapes, `~/notes`
  is still a home directory, `a ~ b ~ c` is still prose, and a `~` inside an HTML
  attribute or a link destination is left alone. Those are the cases a regex would have
  eaten, which is why the fix is a scanner — and why each one has a test.

## 📅 Recent Version History

- **v0.8.5**: Subscript and superscript actually render.
- **v0.8.4**: It checks for updates on start-up, once a day, unless you say otherwise.
- **v0.8.3**: A patch that exists so v0.8.2 can show you its progress bar.
- **v0.8.2**: The update shows a progress bar while it downloads.
- **v0.8.1**: A patch that exists so v0.8.0 can find it.
- **v0.8.0**: The app updates itself, and downloads are signed.

---

**Full Changelog**: [CHANGELOG.md](https://github.com/n4od/md-viewer/blob/main/CHANGELOG.md)
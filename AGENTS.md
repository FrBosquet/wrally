# Wrally

## Changelog

- Update the root `CHANGELOG.md` before every commit and include it in that same commit. Check the staged diff and write a precise technical commit subject in English.
- Keep a flat Markdown list, newest first, with one line per commit including merges and internal changes. Use the commit date, abbreviated hash and English subject. Do not add a title, section headings, editorial notes or newsletter copy.
- Refresh the existing history with `git log --date-order --format='- %cs %x60%h%x60 %s' HEAD`. Then prepend a line for the commit being prepared using `- YYYY-MM-DD Commit subject`. Its hash is only available after committing, so the next refresh fills it in. Never amend a commit to insert its own hash.

## Player announcements

- Review the staged changes before each commit. Update the root `FEATURES.md` in the same commit only for a new or substantially changed feature worth announcing to players. Correct or remove entries when the behavior changes or disappears.
- Write one short English bullet per feature, with a bold lead and a concrete way to try it. Use the actual menu labels, car names and controls. Put new features first and consolidate related commits into one entry.
- Keep the list free of headings, dates, hashes, internal work, minor fixes and speculative features. Verify each claim against the playable game or its code and tests. Do not imply that a local feature has shipped.

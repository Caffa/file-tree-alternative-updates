# Upstream Status

This fork tracks [ozntel/file-tree-alternative](https://github.com/ozntel/file-tree-alternative).

**Upstream ACTIVE (verified 2026-12-24).** Upstream shipped 2.6.5 (2026-12-13), 2.6.6 and 2.6.7 (2026-12-23/24) after a long pause; earlier it had been dormant for roughly two years.

- **Live line:** branch `merge/upstream-2-6-4` (package `file-tree-alternative-fork`, version 2.6.99). All upstream tracking merges land here.
- **`main` is stale** at 2.6.1 and is not the tracking branch.

| Release | Upstream commit | Topic | Verdict | Reason |
|---|---|---|---|---|
| 2.6.5 | `b65197f` | Ctrl/Cmd+Click opens new tab, split with Shift; multiselect moved to Alt/Option | **COVERED (recommended, not adopted)** | Click-semantics change to user muscle memory; deferred, see below |
| 2.6.6 | `3f12c0a` | Perf fix: file-list rows render in blocks of 25 per IntersectionObserver instead of one observer per row | **SKIPPED** | Fork uses a TanStack virtualizer (`@tanstack/react-virtual`); no `react-lazy-load`/`LazyLoad` anywhere, only visible rows mount, so the placeholder flood upstream fixes does not exist here |
| 2.6.7 | `ade616a` | Mobile: fix blank area in file list above the open Android keyboard | **PORTED** | See below |

## 2.6.5 — Click semantics: recommended, not adopted

Upstream aligned `NavFile` click handling with Obsidian's native file explorer:

| Gesture | Upstream 2.6.5 | This fork (current) |
|---|---|---|
| Ctrl/Cmd + Click | Opens the file in a new tab (with Shift: split to the right) | Toggles multiselect |
| Alt/Option + Click | Toggles multiselect | — (no effect) |
| Shift + Click | Range select | Range select (same) |
| Plain click | Opens file / toggles selection in selection mode | Opens file / toggles selection in selection mode (same) |

Why adopt eventually:

- Matches Obsidian's native explorer behavior — Ctrl/Cmd+Click = new tab is deep muscle memory; the current fork semantics (Ctrl/Cmd toggles selection) fight it.
- Alt/Option for multiselect removes the conflict with new-tab expectations entirely.
- It is upstream's future direction; staying closer to upstream shrinks future merge cost.

Why NOT adopted in this pass:

- It changes click behavior every existing user has learned; not something to slip into a merge branch.
- Requires on-device smoke testing (new-tab/split/multiselect on desktop and mobile), which was not available for this pass.

**Adopt only after Pamela explicitly signs off.**

## 2.6.6 — Skipped (virtualizer makes it moot)

Upstream's fix targets its `react-lazy-load` rendering, which mounts placeholder blocks for thousands of offscreen rows per keystroke. The fork's TanStack virtualizer mounts only visible rows, so the problem does not exist here. Verified: no `react-lazy-load` / `LazyLoad` usage in `src/` or `package.json`.

## 2.6.7 — Ported (mobile keyboard blank list)

`src/FileTreeView.tsx`: `constructFileTree(...)` adds `oz-file-tree-view-content` to `contentEl` after `this.destroy()`; `styles.css` gains the `.is-mobile ... padding-bottom` rule that subtracts `var(--keyboard-height, 0px)` from the bottom safe area. CSS var fallbacks (`0px`, `32px`) keep the rule safe on Obsidian versions without those vars — no `requireApiVersion` needed.

## Prior work

Upstream 2.6.0 → 2.6.4 was merged previously on this branch; see `research/upstream-merge/merge-notes.md` (untracked working notes, not part of the repo).

## Present on `main` only (informational, not ported)

- `703cfe7` — virtual-scroll-margin re-sync on tree visibility change, debounced header remeasure, measure-before-reveal. Content **partially missing** on this branch: the pluginStore `treeVisible`/`setTreeVisible` slice arrived via the 2.6.4 merge, but the FileComponent-side changes (re-measure on `treeVisible` flip, debounced + cancelable ResizeObserver with isTreeHidden guard, `Math.round` on scroll margin, `measure()` before `scrollToIndex` in the reveal callback) are absent. Candidate follow-up for mobile keyboard / scroll-drift hardening.
- `b94f80a` — settings-tab control-key cast. Content **already present** here via independent commit `b949c67` (`src/settings.ts` line 183, identical cast). The commit itself is not an ancestor of this branch — harmless.

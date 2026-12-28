# Upstream Status

This fork tracks [ozntel/file-tree-alternative](https://github.com/ozntel/file-tree-alternative).

**Upstream ACTIVE (verified 2026-12-24).** Upstream shipped 2.6.5 (2026-12-13), 2.6.6 and 2.6.7 (2026-12-23/24) after a long pause; earlier it had been dormant for roughly two years.

- **Live line:** branch `merge/upstream-2-6-4` (package `file-tree-alternative-fork`, version 2.6.99). All upstream tracking merges land here; `main` is flipped forward after them.
- **`main` now points at the same history as `merge/upstream-2-6-4`** (as of 2026-12-28).

| Release | Upstream commit | Topic | Verdict | Reason |
|---|---|---|---|---|
| 2.6.5 | `b65197f` | Ctrl/Cmd+Click opens new tab, split with Shift; multiselect moved to Alt/Option | **PORTED** | Adopted 2026-12-25 with Pamela's explicit sign-off (was COVERED, recommended-not-adopted); ported by hand, see below |
| 2.6.6 | `3f12c0a` | Perf fix: file-list rows render in blocks of 25 per IntersectionObserver instead of one observer per row | **SKIPPED** | Fork uses a TanStack virtualizer (`@tanstack/react-virtual`); no `react-lazy-load`/`LazyLoad` anywhere, only visible rows mount, so the placeholder flood upstream fixes does not exist here |
| 2.6.7 | `ade616a` | Mobile: fix blank area in file list above the open Android keyboard | **PORTED** | See below |

## 2.6.5 — Click semantics: ADOPTED (2026-12-25, Pamela sign-off)

Upstream aligned `NavFile` click handling with Obsidian's native file explorer; the fork now matches:

| Gesture | Upstream 2.6.5 | This fork (current) |
|---|---|---|
| Ctrl/Cmd + Click | Opens the file in a new tab (with Shift: split to the right) | Same (adopted) |
| Alt/Option + Click | Toggles multiselect | Same (adopted) |
| Shift + Click | Range select | Range select (same) |
| Plain click | Opens file / toggles selection in selection mode | Opens file / toggles selection in selection mode (same) |

History: this was previously **RECOMMENDED, NOT ADOPTED** — deferred pending Pamela's sign-off on the muscle-memory change. Signed off 2026-12-25 in the job thread.

Why adopted:

- Matches Obsidian's native explorer behavior — Ctrl/Cmd+Click = new tab is deep muscle memory; the old fork semantics (Ctrl/Cmd toggles selection) fight it.
- Alt/Option for multiselect removes the conflict with new-tab expectations entirely.
- It is upstream's future direction; staying closer to upstream shrinks future merge cost.

How it was ported: by hand onto the fork's TanStack-virtualized / Zustand rows — only `handleFileClick` in `FileComponent.tsx` changed branch order; the fork's `FileViewHandlers.openFile` and `newFileUtils.openFile` already computed `newLeaf`/`leafBySplit` from the same modifiers, so no handler changes were needed. Selection-mode taps keep toggling selection, so mobile selection (no Alt key) is unchanged. On-device smoke test of the full matrix (desktop new-tab/split, mobile long-press selection) still recommended.

## 2.6.6 — Skipped (virtualizer makes it moot)

Upstream's fix targets its `react-lazy-load` rendering, which mounts placeholder blocks for thousands of offscreen rows per keystroke. The fork's TanStack virtualizer mounts only visible rows, so the problem does not exist here. Verified: no `react-lazy-load` / `LazyLoad` usage in `src/` or `package.json`.

## 2.6.7 — Ported (mobile keyboard blank list)

`src/FileTreeView.tsx`: `constructFileTree(...)` adds `oz-file-tree-view-content` to `contentEl` after `this.destroy()`; `styles.css` gains the `.is-mobile ... padding-bottom` rule that subtracts `var(--keyboard-height, 0px)` from the bottom safe area. CSS var fallbacks (`0px`, `32px`) keep the rule safe on Obsidian versions without those vars — no `requireApiVersion` needed.

## Prior work

Upstream 2.6.0 → 2.6.4 was merged previously on this branch; see `research/upstream-merge/merge-notes.md` (untracked working notes, not part of the repo).

## Historical — commits once present on `main` only (superseded 2026-12-28)

- `703cfe7` — virtual-scroll-margin re-sync on tree visibility change, debounced header remeasure, measure-before-reveal. Content fully landed on the branch since 2026-12-28: the pluginStore `treeVisible`/`setTreeVisible` slice arrived via the 2.6.4 merge, and the FileComponent-side changes (re-measure on `treeVisible` flip, debounced + cancelable ResizeObserver with isTreeHidden guard, `Math.round` on scroll margin, `measure()` before `scrollToIndex` in the reveal callback) were restored by `26890ba` + `3564bc1` (grep-verified). The earlier "partially missing / candidate follow-up" state no longer exists.
- `b94f80a` — settings-tab control-key cast. Content **already present** here via independent commit `b949c67` (`src/settings.ts` line 183, identical cast). At write time the commit itself was not an ancestor of this branch; it entered shared ancestry on 2026-12-28 (see closing note).

Closing note (2026-12-28): both commits are now in the shared ancestry (`main` flipped onto the tracking-branch history) and their content is fully present on the branch; the original bullet wording predates the 2.6.4-merge follow-ups and is preserved in git history.

## 2026-12-28 — 2.6.7 sync merge (graph alignment)

2.6.7 sync merge: 7 conflicts all FORK-resolved, 2.6.6 residue removed, pure graph alignment. `upstream/main` (`b19c69a`) merged into `merge/upstream-2-6-4` as `3ddda4d`; the merged tree is byte-identical to the pre-merge tip — everything in 2.6.5–2.6.7 was already hand-ported (byte-verified) or rejected per the verdicts above, so the merge is pure history alignment with zero content change. The auto-merged orphan `NavFileBlock` (2.6.6 block-render residue) was deleted during conflict resolution; zero-result sweep confirmed. Long-form run notes: `research/upstream-merge/merge-notes-2.6.7-sync.md` (untracked working notes).

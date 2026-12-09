# Upstream v2.6.0 → v2.6.4 merge notes

Branch: `merge/upstream-2-6-4` (not `main`). Upstream HEAD `e5a11c3` (v2.6.4 release), merge base `80158a4`. Fork identity and local vault-deploy workflow preserved.

## Commits on this branch (top to bottom)

1. `4408ba2` MERGE: integrate upstream v2.6.0->v2.6.4 (fixes + features staged, multiselect/previews deferred to adaptation commits)
2. `32fbbe5` CHORE: exclude upstream release automation and restore fork README/releases
3. `78358fe` FEAT: adopt upstream fuzzy search with query functionality (adapted to virtual list pipeline)
4. `18b8a25` FEAT: adopt note previews in file list (adapted to virtualized rows)
5. `1a544b2` FEAT: adopt upstream multiselect with path-keyed Zustand selection state
6. (this commit) DOCS: add upstream v2.6.4 merge notes

Typecheck gate (post review fixes F1-F8): `npx tsc --noEmit` reports 0 errors (4 `settings.ts` TS7053 + 8 `treeVisible` resolved). Production build exits 0.

## Taken (adopted as-is / cleanly merged)

- FileDisappearFix chain (upstream e98662c/afb8bca/514b90b/6bf7594/5a6e781): drop handling guards (`dropFileOrFolder`, `handleNativeDrop`), context-menu copy path normalizePath + TFile check, MainComponent normalization, Utils root-safe resolution.
- Fuzzy query search upstream v2.6.1 (2749ecb/h1-2, `src/utils/searchQuery.ts`): AND (`a b`), OR (`a | b`), NOT (`-a`), fuzzy (`~a`). Search input placeholder documents syntax.
- Note previews (0433128/393e178): preview cache + `usePreview` hook, excerpt/date/tags/aliases/property/thumbnail rendering via `NavFilePreview`.
- Multiselect (eab059e/21839c8): checkbox rows, Ctrl/Cmd toggle, Shift range, selection mode header + action bar (Move/Pin/Delete).
- Mobile usability (44db346/393e178): sidebar close on phones, touch-friendly mode toggle.
- Performance units (17798a0/87d1bab): deferred vault event registration via onLayoutReady, pinned-paths Set, memoized collator sort, collapsed subtree unmount, will-change removal, NavFile memo with primitive flags (fork's `isPinned`/`recentRank`/`subfolderIndex` props already mirror this).
- Manifest version bumped to upstream's, fork identity/author retained.

## Adapted (fork-specific changes)

- Exclusions: `.github/` workflows, `scripts/release.mjs`, `rollup.config.cjs` removed; fork README + Releases.md + versions.json identity restored (`32fbbe5`).
- Search/fuzzy: ported into fork's already-virtualized list pipeline instead of upstream's `react-lazy-load` rows; no new `react-lazy-load`/`dayjs`/`common-tags` dependencies added.
- Note previews: grafted onto the virtualized rows (TanStack `measureElement`, no `LazyLoad` wrapper); recent-file star/tint classes still applied to the row title; preview cache invalidation wired into fork's vault onRename/onDelete/onload hooks.
- Multiselect state: migrated from upstream's Recoil `selectedFiles` atom to the fork's Zustand `pluginStore.ts` slice (`selectedFiles` + `setSelectedFiles` + `selectionMode` + `setSelectionMode`), path-keyed so it survives virtual row recycling. `setOzPinnedFiles` (pinned-file bulk action in `SelectionActionBar`) ported honestly per upstream.
- NavFile multiselect behaviors: selection-aware `handleFileClick` (Ctrl/Cmd toggle, Shift range, plain open), `selectedFiles` passed into `dragStarted`, `triggerContextMenu` forwards `selectedFiles`/`setSelectedFiles`/`onEnterSelectionMode`; checkbox rendered in both compact and preview row modes.
- COMBINE NavFile unit left as documented: fork's memoized `NavFileProps {recentRank,isPinned,subfolderIndex}` already implements the perf unit, so no code change; noted here instead of a commit.

- Drop hardening (F4): folder-tree drop now handles `filePaths` (multi) and legacy `filePath`, uses normalizePath + `fileManager.renameFile` with try/catch + existence checks, applies isSelfOrChild guard (root-safe; folder-onto-root works, only invalid nesting rejected), and root-safe external binary drops.
- Mobile touch-friendly toggle (F3): toggle surfaced in the declarative settings item definitions; body-class wiring in main.ts.
- listStateRef deviation: selection state is read at event time via `usePluginStore.getState().selectedFiles` instead of upstream's `listStateRef` (see merge-plan).
- Preview row-height note: preview rows use dynamic measured height via TanStack `measureElement` (no fixed row height / no `LazyLoad` placeholder height).

## Parked

- None at close of this phase. (Multiselect, at risk of parking per the phase brief, was completed in `1a544b2`.)
- Deferred to caller/user verification (see manual smoke below): real-vault preview rendering, selection behaviors on touch devices, perf subjective feel.

## Skipped

- Upstream infra/release tooling (`.github/scripts/rollup/README rewrite`) — fork keeps its own release workflow.
- `react-lazy-load` wrappers — incompatible with fork's TanStack virtualizer; variable row height handled by `measureElement`.

## Manual smoke (only the user can verify)

- Search syntax in a real vault: `a b` (AND), `a | b` (OR), `-a` (NOT), `~term` (fuzzy).
- Note previews render correctly in a real vault (excerpt, date, tags ≤3, aliases ≤2, property, thumbnail) in both compact/preview setting; thumbnail lazy-load no CLS.
- Multiselect behaviors: Ctrl/Cmd-click toggle, Shift-click range, plain-click open, touch long-press → "Select" entry, SelectionHeader select-all/deselect-all/done, action bar Move/Pin/Delete.
- Recent-file highlight visibility (star variant when subfolder tint active) survives.
- Reveal-to-file while scrolled (virtualizer scrolls to unmounted rows by index).
- Mobile: no duplicate panes, long-press opens context menu instead of drag, touch-friendly spacing toggle.
- FileDisappearFix scenario: drag/move files between folders without files disappearing; folder self/child guard on drop.
- Preview cache invalidation on rename/delete so stale excerpts do not linger.

## Verification at close

- `npx tsc --noEmit` → 0 errors, build exit 0.
- `git grep` conflict markers: none.
- No Recoil library imports (only local `recoil/pluginStore.ts` Zustand path).
- Recency code intact: `recentFileRanks`/`recentFileClass` present (count 4).
- Single virtualized list section (`getVirtualItems` count 1); `NavFilePreview` intact.

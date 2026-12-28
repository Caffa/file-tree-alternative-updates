# Mobile blank-pane / missing-chapters: mechanical evidence checklist (branch `merge/upstream-2-6-4`)

Date: 2026-12-26 · READ-ONLY pass · all line numbers from current HEAD unless noted.

## Verdict table

| Hypothesis | Verdict | Evidence | Symptom(s) |
|---|---|---|---|
| **B1** — 703cfe7's treeVisible-keyed scrollMargin re-sync was dropped in the merge, leaving no re-measure on visibility change | **CONFIRMED-in-code** (absence verified) | `git merge-base --is-ancestor 703cfe7 HEAD` → NOT ancestor; `345f2a6` IS ancestor and touched only `src/recoil/pluginStore.ts` (+4). HEAD `FileComponent.tsx` has zero `treeVisible` references (`grep` exit 1). `Utils.ts:542` `scrollMarginRemeasureMs: isMobileDevice ? 150 : 50` has no consumer (only hit is its own definition). | A (blank pane), also B via virtual-window drift |
| **B2** — chunked list build can be cancelled with no restart, leaving a partial list in the store | **CONFIRMED-in-code** (cancel-only paths exist and are reachable in her config; on-device reachability unverified) | Cancel-only sites: `MainComponent.tsx:199` (unmount), `MainComponent.tsx:305-308` (focusedFolder change when `activeFolderPath === ''`), `handlers.ts:224` (search input — search writes its own list), plus cross-leaf kill via module-level token (`Utils.ts:82-87`) when dedupe destroys a duplicate leaf mid-build. | B (missing chapters) |
| **B3** — folder-pane saved pixel height collapses the file-list pane | **PLAUSIBLE-unverified** (mechanism exists in code; needs device check of her saved `customHeightKey` value) | `SingleView.tsx:57` inline `height: folderPaneHeight ? px : heightSetting ? px : '50%'`; `styles.css:642-647` `.file-tree-container { display:flex; flex-direction:column; height:100%; max-height:100% }`; `styles.css:659-666` `.oz-file-list-pane { flex:1 }` gets whatever is left after a fixed-px folder pane. If saved px ≥ container height, list pane squeezes toward 0. Keyboard interplay: `styles.css:1145-1147` pads view-content by `max(safe-area − keyboard-height, 32px)` on `.is-mobile`. | A |
| **A1** — scrollElement resolved once with `[]` deps; wrong-at-mount ⇒ never corrected | **CONFIRMED-in-code** (pattern verified; whether it ever resolves wrong on device unverified) | `FileComponent.tsx:244-250` `useLayoutEffect(() => { setScrollElement(fileListRef.current?.closest('.oz-file-list-pane, ...') ?? ... ) }, [])` — no retry, no re-resolve on layout change. | A |
| **A2** — leaf ends up with contentEl but no mounted React root | **REFUTED** for all normal flows | `FileTreeView.tsx:34-39` `destroy()` null-checks and nulls `root`; `onOpen` (41-44) destroys then constructs; `constructFileTree` (46-55) destroys at top then `createRoot(contentEl)` and renders — every entry path re-creates the root. Only an exotic deferred-load race (leaf restored from workspace JSON, `onOpen` never called, revealed without load) could show an empty contentEl — not producible from this code. | A |
| **A3** — treeVisible/IntersectionObserver gate stuck false so hidden-time work never flushes | **PLAUSIBLE-unverified**, partially mitigated | `MainComponent.tsx:203-211` IO on `props.fileTreeView.contentEl`, `threshold: 0`, sole writer of `setTreeVisible(entry.isIntersecting)`; drawer swipe-open does NOT call `revealLeaf`, so IO is the only writer in that flow. Mitigation: `main.ts:529/543/549` set `treeVisible: true` unconditionally on every `openFileTreeLeaf` path (startup, command, ribbon). If IO never fires true, `isTreeHidden()` (`Utils.ts:550`) stays true → `MainComponent.tsx:191` flush no-ops and `:446` defers every vault event. | A and B (deferred/coalesced updates never drain) |

Note: the orchestrator's exact definitions of B4–B6 were not included in my brief; the checks I ran map onto B1/B2/B3/A1–A3 above. If B4–B6 name other mechanisms, I did not test them.

## B1 specifics — exact 703cfe7 hunks absent from HEAD

703cfe7 (on `main`, parent `c7eccc1` = the merge branch's cut point, which is why it never entered the merge) changed `FileComponent.tsx` in 4 ways, **all absent from HEAD**:

1. **Store subscription** (703cfe7 @ old line ~58):
   `+ const treeVisible = usePluginStore((s) => s.treeVisible);`
   HEAD: no `treeVisible` anywhere in FileComponent.tsx.
2. **Visibility re-measure effect** (the core of B1):
   `+ useEffect(() => { if (treeVisible) measureScrollMargin(); }, [treeVisible, measureScrollMargin]);`
   HEAD's only re-measure triggers: `FileComponent.tsx:263-265` `useLayoutEffect(..., [scrollElement, searchBoxVisible, measureScrollMargin])` and the header ResizeObserver at 270-276. **No visibility-change re-measure exists.**
3. **Debounced, hidden-guarded ResizeObserver**:
   703cfe7: `const remeasure = Util.debounce(() => { if (Util.isTreeHidden()) return; measureScrollMargin(); }, Util.MOBILE_TUNING.scrollMarginRemeasureMs);`
   HEAD:273 is the pre-fix version: `const observer = new ResizeObserver(() => measureScrollMargin());` — undebounced, no hidden guard. This is why `scrollMarginRemeasureMs` (Utils.ts:542) is an orphan.
4. **Measure before virtual reveal**:
   703cfe7 added `measureScrollMargin` to `revealStateRef` and `measure();` before `v.scrollToIndex(...)`.
   HEAD:298-306 has neither (`revealStateRef = useRef({ listIndexByPath, virtualizer })`; callback goes straight to `v.scrollToIndex`).

**Is restoring mechanical?** Yes. The surrounding code at HEAD (241-311) is byte-identical to 703cfe7's context lines (the merge adapted other regions of the file — previews/multiselect/click semantics — but not these). `git cherry-pick 703cfe7` will conflict on pluginStore.ts (already restored by 345f2a6 — take theirs/ours = keep current) or, cleaner, apply just the FileComponent hunks by hand: 4 small edits, all self-contained. One caveat: 703cfe7's commit message says the store slice was "read-side only ... no writer yet" — the writer side now exists (`MainComponent.tsx:207`, `main.ts:529/543/549`), so the restored effect will actually fire.

**Why it was dropped** (merge-notes.md:3,14): branch cut from `c7eccc1`; merge-notes lists the branch's commits starting at `4408ba2` — 703cfe7 is not in its history. The typecheck note records the residue: "`npx tsc --noEmit` reports 0 errors (4 `settings.ts` TS7053 + **8 `treeVisible` resolved**)" — i.e. the merge resolution stripped the FileComponent reads to make typecheck pass, and `345f2a6` ("restore treeVisible store slice dropped in merge") later re-added only the store slice. merge-plan.md:98's FileComponent hunk list ("FORK in all 10 hunks...") does not include the treeVisible/scrollMargin hunks — the plan omitted them.

**Original margin diagnosis** (commit `ed62d4f`, the ancestor of 703cfe7): "BLOCKER: TanStack virtual-core includes scrollMargin in virtualRow.start but excludes it from getTotalSize() ... Rows rendered ~header-height too low: **blank band under the sticky header at list top, missing bottom band while scrolled, mis-centered reveal.**" And 703cfe7 itself: "re-measures scrollMargin when the pane becomes visible again ... debounces ResizeObserver remeasure ... re-measures before virtual reveal."

## B2 specifics — her config walk

Chunked build mechanics (`Utils.ts:82-160`): module-level `fileListBuildToken`/`fileListBuildTimer`/`fileListBuildActive`; mobile lists > `listChunkSize` (2000, `Utils.ts:540`) append `TFile2OZFile` slices via `setTimeout(step, 0)`; any token bump makes the next step discard itself (`142-147`). `getVisibleTFilesUnderPath` (`Utils.ts:40-65`) walks live `TFolder.children` once at build start and returns the full snapshot — the snapshot is complete; partiality only comes from cancelled builds.

Her exposure: 13,499 md files, `showFilesFromSubFolders=true` (persisted to `showSubFolders` at `MainComponent.tsx:287`). `getVisibleTFilesUnderPath` recurses into subfolders when `showFilesFromSubFolders` (`Utils.ts:60`) and resolves `''`/`'/'` to `vault.getRoot()` (`Utils.ts:42`). So **any root-level reading (or a top-level folder containing most of the vault) lists ≫2,000 files → chunked build, ~7 slices** — a wide window for every cancel path below.

Cancel-site classification (all `cancelChunkedFileListBuild` callers):

| Site | Classification |
|---|---|
| `Utils.ts:121` (inside `setFileListUnderPath`) | cancel-then-restart (every build supersedes the last) |
| `MainComponent.tsx:155` (modify flush hits active build) | cancel-then-restart (`156-161`) |
| `MainComponent.tsx:219` (visible-flush after hidden period) | cancel-then-restart (`222-228`) |
| `MainComponent.tsx:306` (focusedFolder change) | cancel-then-restart **only if** `activeFolderPath !== ''` (`307`); **cancel-only** otherwise |
| `MainComponent.tsx:487` (vault TFile event during build) | cancel-then-restart (`489-494`) |
| `MainComponent.tsx:199` (unmount) | **cancel-only**; restart depends on the next mount re-running the `activeFolderPath` effect (`351-357`), which fires on remount only when `activeFolderPath !== ''` |
| `handlers.ts:224` (search input) | cancel-only, but search immediately writes its own list — not a stale-list cause |
| `FileComponent.tsx:324` (`toggleSearchBox`) | cancel-then-restart (synchronous `getFilesUnderPath` — note: full sync conversion of >2,000 files on mobile, the exact pattern C2 removed elsewhere; jank/flash risk, not a completeness bug) |

Reachable in her setup:

1. **Drawer-close → destroy → reopen** (if the mobile drawer destroys rather than hides the leaf): unmount cancel (`:199`) leaves the last partial slice in the singleton store; remount rebuilds via `:351-357` — but only if `activeFolderPath !== ''`. In folder view (`''`) there is no restart, and the stale partial list sits in the store. Whether the swipe drawer destroys leaves is a device question (see research/obsidian-mobile-duplicate-leaf-lifecycle.md).
2. **Cross-leaf kill during dedupe**: `main.ts:492-493` `destroy()` + `detach()` on duplicate leaves fires `MainComponent` unmount → `:199` cancel → the **module-level** build token dies while the **surviving** leaf shows a partial list, and nothing restarts it (surviving leaf never unmounts; subsequent `modify` events take the patch path because `fileListBuildActive` is now false, and patch no-ops for files absent from the partial list, `MainComponent.tsx:181`). Dedupe runs debounced on every `layout-change` (`main.ts:91-95`) — exactly the mobile-restore race it exists for. **This is the sharpest missing-chapters path found.**
3. **Same-folder retap no-op**: focusedFolder-change cancel-only branch (`:305-308`) plus the `activeFolderPath` effect's dep on value identity (`:357`): re-tapping the already-active folder calls `setActiveFolderPath` with an unchanged string → zustand no-op → effect never re-runs → partial list persists. Concrete in code; device verification needed.
4. The hidden-tree paths themselves are safe: `:446-452` defers with `pendingVaultRefreshRef`, and the visible-flush (`:215-245`) is cancel-then-restart. Cancel-and-restart on TFile events during a build (`:481-495`) is likewise safe.

Also confirmed while here: `pendingVaultRefreshRef`/`pendingModifiedPathsRef` are instance refs (`MainComponent.tsx:141-142`), so deferred work dies with the component — consistent with #1's unmount gap. Mount-time list build (`:351-357`) and initial state (`:281-297`) match the claimed behavior; `setInitialActiveFolderPath` (`:82-92`) only restores for Horizontal/Vertical.

## Minimal fix shape (CONFIRMED items only)

1. **Restore 703cfe7's four FileComponent hunks** (FileComponent.tsx ~241-311): treeVisible subscription; `useEffect(() => { if (treeVisible) measureScrollMargin(); }, ...)`; debounced + `isTreeHidden()`-guarded header ResizeObserver using the currently-orphaned `MOBILE_TUNING.scrollMarginRemeasureMs` (Utils.ts:542); `measureScrollMargin` in `revealStateRef` + `measure()` before `scrollToIndex`. Mechanical (cherry-pick with pluginStore.ts conflict resolved as "keep current"). Addresses B1's blank-pane/drift. **Needs on-device verification** (keyboard open/close, drawer swipe, folder switch).
2. **Close the cancel-only restart gaps** (MainComponent.tsx): (a) at `:305-308`, also restart when the store's `view === 'file'` (not only `activeFolderPath !== ''`); (b) after the dedupe-destroy cancel, make the surviving leaf rebuild — smallest shape: in `deduplicateFileTreeLeaves` (main.ts:490-494) or on `MainComponent` mount, if a build was active, re-run `setFileListUnderPath` from current state; (c) optionally force-rebuild when `setActiveFolderPath` is called with the current value while `isChunkedFileListBuildActive()` was recently true. **Needs on-device verification** (mobile restart with duplicate panes; same-folder retap mid-build).
3. **No code change for A2** (refuted) or B3/A1/A3 yet — those need device repro first (saved `customHeightKey` value; whether IO fires on swipe-open; whether scrollElement ever resolves null).
4. Note for later (not her symptom): `toggleSearchBox`'s synchronous full-list rebuild (FileComponent.tsx:324-329) bypasses the mobile chunking for >2,000-file lists.

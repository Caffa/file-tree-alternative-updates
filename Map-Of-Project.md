# Map: /Users/caffae/Local-Projects-2026/file-tree-alternative-updates

> Dream-maintained, single writer: ai-dreaming. Updated 2026-12-10 (ses_da70a6709ffeWvDrF5RpMizM5I, replaces 2026-12-09 and 2026-11-21 states from the same session id + ses_e02c3e2beffeEEAABz2LtyaRPv)

## Checkpoint

- 2026-12-10 12:04 SGT (ses_da70a6709ffeWvDrF5RpMizM5I): BOTH open items closed out. (1) The 2026-12-09 "folders sort alphabetically" regression was NOT a code bug — stale session state, resolved by reload, confirmed by her runtime output. (2) Leaf-folder highlight bug fixed: commit `0dabe1c` on branch `merge/upstream-2-6-4` (pushed) — in `deriveRecentFolders` (src/utils/Utils.ts, +10/−1, two hunks) mtime-desc stays primary and a descending path-depth tie-break makes the deepest folder win propagated-mtime ties, so the leaf holding edited files gets the bright primary slot and ancestors drop to the gradient trail. Orchestrator verified the diff personally (only 2 hunks, tsc 0 errors), deployed via sendToNovelVault.sh to novel writing/journal/zettelpublish/testplugin.
- NEXT STEP (on her): reload Obsidian, view the PARENT folder, edit a note inside a files-only subfolder → subfolder lights up as primary within ~2s. Caveat: the folder you are currently INSIDE never highlights (active styling suppresses recency, by design, predates the merge) — test from the parent (ses_da70a6709ffeWvDrF5RpMizM5I, 2026-12-10).
- NEXT STEP (on her word): branch `merge/upstream-2-6-4` now carries the full upstream 2.6.4 merge + 16 follow-up commits while main is frozen — once she is happy with trail/sort, say the word → fast-forward main to the branch + blueprint update (ses_da70a6709ffeWvDrF5RpMizM5I, 2026-12-10).

## Verified facts

- Branch `merge/upstream-2-6-4` = upstream 2.6.4 merge + 16 follow-up commits; main frozen pending her approval (ses_da70a6709ffeWvDrF5RpMizM5I, 2026-12-10).
- Key-migration history (ses_da70a6709ffeWvDrF5RpMizM5I, 2026-12-09): the pre-C3 fork stored the cache under an UNPREFIXED localStorage key; C3 switched to `app.saveLocalStorage`/`loadLocalStorage` (vault-prefixed), orphaning the old data; prefixed stores have since refilled (recent `.log` writes), so restore works today.
- 2026-11-21 scroll work (ses_e02c3e2beffeEEAABz2LtyaRPv): fixed folder-click remount resetting scroll — `src/utils/folderScrollMemory.ts` (WeakMap keyed by pane root `.file-tree-plugin-view`), commits 34e9953 + 042552b on main, deployed via `sendToNovelVault.sh`; verified the change cannot cause the plugin's general slowness (one WeakMap.set + one mount-time restore, nothing hidden-state cost).
- Blueprint current as of 2026-11-21 (`updated: 2026-11-21`, log entry with 34e9953/042552b); DOCS commit `2a2cc21` on origin/main; gallery page live at http://100.94.111.13:8877/blueprints/file-tree-alternative-updates.html (ses_e02c3e2beffeEEAABz2LtyaRPv) — STALE relative to the 16-commit branch; refresh on main-merge.

## Rules & conventions

- Vault deployment for this plugin goes through `sendToNovelVault.sh` (ses_e02c3e2beffeEEAABz2LtyaRPv).
- Perf questions get verified against the committed diff (`git show <commit>`) before answering; state honestly when verification is by code reading rather than profiling (ses_e02c3e2beffeEEAABz2LtyaRPv).
- Builder claims get re-verified by the orchestrator's own `git show` before sign-off — this session had builder false-claim history (ses_da70a6709ffeWvDrF5RpMizM5I, 2026-12-10).

## Lessons

- 2026-12-09 regression post-mortem (ses_da70a6709ffeWvDrF5RpMizM5I): when a regression shows a zero code diff (all paths byte-identical to a known-good main), stop static analysis and get runtime state — this one was stale session state and a reload fixed it; confirmed 2026-12-10 by her runtime output.
- 2026-12-16 (ses_d85222e0effeF1VeI7SyogRgRL): the Novel-Writing plugin copy was silently REPLACED by official upstream v2.6.5 — the fork shares plugin id `file-tree-alternative` and shipped manifest 2.6.4 < upstream 2.6.5, so Obsidian's community-plugin update check overwrote the fork (root cause of the "Recently Modified sort missing on mobile" report; code was never broken). Fix: fork redeployed to all four vaults via sendToNovelVault.sh and version bumped to 2.6.99 (manifest.json + package.json + versions.json key) so it always reads ≥ upstream's latest release. Durable fix — distinct plugin id (e.g. `file-tree-alternative-fork`) — is a separate user-approved migration (re-enable plugin per vault/device) and is NOT part of this fix.
- WeakMap keyed by DOM elements is the right pattern for per-pane UI memory: entries free with the pane, no leak (ses_e02c3e2beffeEEAABz2LtyaRPv).
- Two blueprint-keeper spawns (before/after restart) can duplicate completions; verification-before-write caught it second time (ses_e02c3e2beffeEEAABz2LtyaRPv).
- Superseded thread: the 2026-12-09 idea of cherry-picking the FileDisappearFix chain (e98662c + 4e3ddce) was mooted by the full upstream 2.6.4 merge on `merge/upstream-2-6-4` — upstream may have fixed those root causes itself (ses_da70a6709ffeWvDrF5RpMizM5I).

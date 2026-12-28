<!--
Blueprint conventions:
- status is one of: active | paused | done | shelved
- Log entries are newest-first, one per work session.
- Agents edit this file; the gallery page is generated from it — never edit the HTML.

Optional icon frontmatter (the Blueprints gallery shows one generated icon per
project; without these keys the prompt is auto-built from title, one_liner, and
the bullets below):
- icon_prompt: full prompt override for the icon image (sanitized, capped at 700 chars)
- icon_seed:   integer; rerolls the icon without changing the prompt
Regenerate an icon with: ./scripts/generate-blueprint-icons.sh --slug <slug> --force
-->
---
title: File Tree Alternative Updates
one_liner: Obsidian plugin (maintained fork of ozntel/file-tree-alternative) that splits the file explorer into separate folder and file views; this fork keeps bug fixes and mobile improvements coming.
status: active
updated: 2026-12-29
discord_channel: https://discord.com/channels/1486966847810043924/1514919357652926527
---

## Where it stands

- Active maintenance fork of the file-tree-alternative Obsidian plugin (separate folder and file views), focused on bug fixes and mobile behavior.
- Upstream sync is complete through 2.6.7 and main now shares history with the live line branch `merge/upstream-2-6-4` (all refs on one sha since the 2026-12-28 flip): upstream/main (b19c69a, the v2.6.7 tip of ozntel/file-tree-alternative, revived Oct 2026 after ~2 years dormant) was merged as merge commit 3ddda4d — a pure git-graph alignment, the tree verified byte-identical since every upstream change was already hand-ported (2.6.5 click semantics adopted with Pamela's sign-off, 2.6.7 mobile keyboard fix) or deliberately skipped (2.6.6, moot under the fork's TanStack virtualizer) — and, before the flip, main was merged into the tracking branch (eaf11dc) so the empty-diff gate could prove main's two main-only commits (703cfe7, b94f80a) were fully content-ported. Standing rule: tracking merges land on merge/upstream-2-6-4, and main is flipped forward after each turn. Verdicts and reasons live in root UPSTREAM-STATUS.md.
- Clobber protection is durable: plugin id `file-tree-alternative-fork` at version 2.6.99 (always above upstream's latest; bump before merging any upstream release past 2.6.98), and the obsidian dependency is pinned to exactly 1.16.0 with zero code changes needed at that API level.
- Mobile performance work remains in place: chunked startup folder counts and OZFile conversion, vault-scoped localStorage caches, one tuning gate for list/persist/overscan timers, plus the duplicate-pane fix; the folder tree keeps its scroll position across view switches, and new empty folders sort to the top under last-update sorting. On-device smokes still owed on Pamela's phone: the full click matrix, mobile long-press, mobile keyboard blank-list, recent-file star/tint/sort/scroll spot checks, and the long-pending "Recently Modified" sort-menu check.
- Every code change is built and deployed to all four vault targets (Novel-Writing, ZettelPublish, Journal, TestPlugin) via sendToNovelVault.sh.

## Log

### 2026-12-28 — Flipped main onto the tracking branch's shared history

Second phase of the sync, on Pamela's "Fast-forward main to merge branch" click: a true fast-forward was impossible because main had exactly two commits the branch didn't (703cfe7, b94f80a — both content-ported per UPSTREAM-STATUS), so main was merged into merge/upstream-2-6-4 as eaf11dc (both conflicts FORK-resolved, and the empty-diff gate held — the staged tree was byte-identical to aa3f9ba, proving both main-only commits fully ported) and main was then flipped forward, so main, origin/main, and the tracking branch now share one sha. UPSTREAM-STATUS.md recorded the flip and the standing rule (tracking merges land on the branch, main flips forward after each turn) plus follow-up corrections with content grep-verified landed; the now-redundant rollback branch premerge-2026-12-28-snapshot was deleted since ff71d09 sits inside main's ancestry (pre-flip main was b94f80a if ever needed). Gates re-ran green (tsc clean, vitest 27/27, build green); no redeploy was needed — tree content was unchanged all turn.

Next: Pamela's on-device smokes are still owed (full click matrix, mobile long-press, mobile keyboard blank-list, recent-file star/tint/sort/scroll spot checks, "Recently Modified" sort menu).

https://discord.com/channels/1486966847810043924/1586974246968492054

### 2026-12-28 — Sync-merged upstream 2.6.5–2.6.7 (git-graph alignment)

Upstream/main (b19c69a, the v2.6.7 tip of ozntel/file-tree-alternative) is merged into the live branch merge/upstream-2-6-4 as merge commit 3ddda4d, with the resolved tree verified byte-identical to the pre-merge tip ff71d09 — a pure git-graph alignment with zero content change, since every upstream 2.6.5–2.6.7 change was already hand-ported (2.6.5 click semantics, 2.6.7 mobile keyboard fix) or deliberately skipped (2.6.6, moot under the TanStack virtualizer). All 7 conflict files were resolved FORK-side, the auto-merged orphan NavFileBlock residue was deleted, fork identity stayed intact (file-tree-alternative-fork, 2.6.99, obsidian 1.16.0 pin), docs commit f188a71 records the merge in UPSTREAM-STATUS.md, and all gates are green (tsc clean, vitest 27/27, production build exit 0, 12/12 feature greps) with the build deployed to all four vaults via sendToNovelVault.sh; both commits are pushed. Rollback point is the local branch premerge-2026-12-28-snapshot at ff71d09, unpushed by design until Pamela confirms the merge is good; main stays frozen at 2.6.1 until her word on the fast-forward. The plan and run notes are the working docs research/upstream-merge/merge-plan-2.6.7-sync.md and merge-notes-2.6.7-sync.md (intentionally untracked).

Next: Pamela's on-device smokes (full click matrix, mobile long-press, mobile keyboard blank-list, recent-file star/tint/sort/scroll spot checks, "Recently Modified" sort menu); on her word, drop the snapshot branch and fast-forward main.

https://discord.com/channels/1486966847810043924/1586974246968492054

### 2026-12-26 — Fixed mobile blank-pane / missing-chapters bug

Diagnosed and fixed the mobile blank-pane / missing-chapters bug. Two root causes, both landed on branch merge/upstream-2-6-4: the treeVisible scrollMargin re-sync from 703cfe7 was dropped in the 2.6.4 merge and is restored (commit 26890ba), and every chunked file-list cancel is now self-healing — a cancel that kills a build mid-flight restarts it once, coalesced onto a single heal timer so cancel storms never multiply rebuilds (commit 3564bc1), plus a new disposeFileListBuild teardown wired into plugin onunload so a pending heal can never start a build against a dead plugin instance after a ghost-leaf detach (review finding L1, commit e5c9fcf). Tests grew 26 → 27 (vitest 27/27, tsc clean, production build exit 0) and the plugin is deployed to all four vault targets via sendToNovelVault.sh. Deep review verdict: SHIP, backed by 900-run fuzz validation of the cancel/heal state machine.

Next: none — verified on-device 2026-12-29 (Pamela: "the bug seems to be gone" after normal iPhone use; iOS, warm drawer reopen, Obsidian Sync). Investigation evidence: research/mobile-blank-pane-missing-chapters-evidence.md.

https://discord.com/channels/1486966847810043924/1586387322377732106

### 2026-12-25 — Adopted upstream 2.6.5 click semantics after Pamela's sign-off

Upstream 2.6.5's click-semantics change is now ADOPTED after Pamela's explicit sign-off; the earlier recommended-not-adopted verdict line stays preserved in UPSTREAM-STATUS.md (commit 8dcf781). Commit fced890 (FEAT) ports `handleFileClick` in src/components/FileView/FileComponent.tsx verbatim from upstream b65197f — the fork's `FileViewHandlers.openFile` modifier math (newLeaf/leafBySplit) was already byte-identical to upstream, so only the click handler changed (+17/−2): Ctrl/Cmd+Click opens a new tab, Ctrl/Cmd(+Shift/Alt)+Click opens a split right, Alt/Option+Click toggles multiselect (enters selection mode), Shift+Click range select is kept, and in selection mode a plain click toggles, mobile-safe with no new Platform branching. Analytic review PASS on all 7 checks (semantic fidelity byte-identical, fork features intact, scope clean); deep review was skipped as there is no divergence surface. Gates green at both commits (vitest 12/12, tsc 0 errors, build exit 0) and the plugin is deployed to the Novel-Writing, Journal, ZettelPublish, and TestPlugin vaults via sendToNovelVault.sh.

Next: on-device smoke of the full click matrix (tracked in UPSTREAM-STATUS.md; the repo has no runtime test harness for the handler).

https://discord.com/channels/1486966847810043924/1585789641565544519

### 2026-12-25 — Triaged revived upstream 2.6.5–2.6.7; ported 2.6.7; Obsidian 1.16 compat pass

Confirmed upstream is active again after ~2 years dormant and recorded every verdict with its reason in a new root UPSTREAM-STATUS.md (commit ee24756): 2.6.5's Ctrl/Cmd+Click-opens-new-tab change is recommended but NOT adopted (it rewrites learned click semantics and needs Pamela's sign-off plus an on-device smoke test), 2.6.6's LazyLoad perf fix is skipped because the fork's TanStack virtualizer means the placeholder-flood problem doesn't exist here, and 2.6.7's blank-area-above-Android-keyboard fix is ported verbatim (commit bf1f2b0). Ran an Obsidian 1.16 compatibility pass: obsidian pinned to exactly 1.16.0 with zero code changes required — setTooltip still exists non-deprecated in the real 1.16.0 typings (an earlier ariaLabel scan claim was wrong) and menus/body-class/bookmark queries check out, while the activeLeaf deprecation at NestedFolders.tsx:181 is flagged as a follow-up (commit 1441752; README fork notice fixed in 3774e7f). All gates green at every commit (vitest 12/12, tsc clean, production build exit 0) and the plugin is deployed to the Novel-Writing, Journal, ZettelPublish, and TestPlugin vaults via sendToNovelVault.sh; all of this landed on branch merge/upstream-2-6-4, main untouched.

Next: port 2.6.5's click semantics after Pamela signs off, with an on-device smoke test of new-tab / split / multiselect.

https://discord.com/channels/1486966847810043924/1585789641565544519

### 2026-12-16 — Plugin id renamed to file-tree-alternative-fork, all four vaults migrated

The plugin id changed from `file-tree-alternative` to `file-tree-alternative-fork` (display name "File Tree Alternative (Fork)"), finishing the durable fix for the clobber incident earlier today. Commits bf47e31, 8010662, 8a2b9a5, c834960, 7720b3b, and 681f85d are pushed; the window API key now uses the fork id while the view type, CSS, and event names stay unchanged, and the manifest version convention (2.6.99, always above upstream's latest release) is recorded in the repo. All four vaults (Novel-Writing, ZettelPublish, Journal, TestPlugin) migrated: plugin folders renamed with data.json carried over, community-plugins.json / lazy-plugins / quick-plugin-switcher / plugin-manager / sequence-hotkeys rewritten to the fork id, and the deployed builds verified byte-identical; analytic review PASS.

Next: re-enable the plugin in the Novel-Writing vault's Community plugins (it was disabled before the migration, so it's one click).

https://discord.com/channels/1486966847810043924/1582456161930838076

### 2026-12-16 — Fork version bumped to 2.6.99 after upstream overwrote the vault install

Investigated "Recently Modified" missing on mobile and confirmed it was not a code bug: Obsidian's community-plugin update check silently replaced the deployed fork copy in the Novel-Writing vault with official upstream v2.6.5 on 2026-12-15 (both share plugin id "file-tree-alternative" and the fork's manifest said 2.6.4, so fork features like the folder "Recently Modified" sort vanished from the build). Fixed by bumping the fork to 2.6.99 in manifest/package.json/versions.json — always above upstream's latest release, so repeat the bump before merging any upstream version past 2.6.98 — then rebuilt and redeployed to all four vaults and verified the fork author, "Recently Modified" sort, and recentFolderMtimes are back with data.json preserved. Commits a3547fc (FIX) and ec7c376 (DOCS: postmortem note in Map-Of-Project.md) pushed to origin; analytic review PASS.

Next: done on 2026-12-16 — plugin id renamed to file-tree-alternative-fork (see the entry above).

https://discord.com/channels/1486966847810043924/1582456161930838076

### 2026-12-05 — New folders sort to top by last-update

Fixed sorting so that newly created empty folders no longer sink to the bottom when folders are sorted by last update. Commit a301677 (pushed to origin main) added a TFolder branch in `applyRecentFolderEvent` in src/main.ts that stamps `Date.now()` on folder create and propagates the max up the ancestor chain. Verified by production build plus a sendToNovelVault.sh deploy to 4 vault targets, with an analytic review pass.

https://discord.com/channels/1486966847810043924/1578663544654921829

### 2026-11-21 — Folder tree scroll position remembered

Fixed a UX bug where clicking a folder remounted the folder tree (MainFolder) and reset its scroll to the top. New src/utils/folderScrollMemory.ts keeps a WeakMap keyed by each pane root (`.file-tree-plugin-view`), captures scroll on the fly, and restores it in a useLayoutEffect when MainFolder mounts. Commits 34e9953 and 042552b pushed to main; deployed to the vaults via sendToNovelVault.sh.

https://discord.com/channels/1486966847810043924/1573617032216191058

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
updated: 2026-12-16
discord_channel: https://discord.com/channels/1486966847810043924/1514919357652926527
---

## Where it stands

- Active maintenance fork of the file-tree-alternative Obsidian plugin (separate folder/file views), focused on bug fixes and iOS mobile behavior.
- Plugin id renamed to `file-tree-alternative-fork` (display name "File Tree Alternative (Fork)") on 2026-12-16, durably fixing the collision that let Obsidian's community update check silently replace the deployed vault copy with official upstream v2.6.5 and wipe fork features like the folder "Recently Modified" sort. All four vaults migrated with data.json carried over. Version convention unchanged: fork stays at 2.6.99, always above upstream's latest release (bump again before merging any upstream release past 2.6.98).
- Mobile performance work landed: chunked startup folder counts, chunked OZFile conversion, vault-scoped localStorage caches, a single tuning gate for list/persist/overscan timers, plus the duplicate-pane fix (broad leaf detection, serialized pane opening, hardened dedup).
- Folder tree keeps its scroll position across folder/file view switches (src/utils/folderScrollMemory.ts), and newly created empty folders sort to the top under `sortFoldersBy: 'last-update'` (applyRecentFolderEvent stamps Date.now() on folder create and propagates the max up the ancestor chain).
- Every code change is built and deployed to all four vault targets (Novel-Writing, ZettelPublish, Journal, TestPlugin) via sendToNovelVault.sh.

## Log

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

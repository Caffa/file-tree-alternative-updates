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
updated: 2026-12-05
discord_channel: https://discord.com/channels/1486966847810043924/1514919357652926527
---

## Where it stands

- Active maintenance fork of the file-tree-alternative Obsidian plugin (separate folder/file views), focused on bug fixes and iOS mobile behavior.
- Mobile performance work landed: chunked startup folder counts, chunked OZFile conversion, vault-scoped localStorage caches, and a single tuning gate for list/persist/overscan timers.
- Mobile duplicate-pane bug fixed via broad leaf detection, serialized pane opening, and hardened dedup.
- Recent UX fixes: the folder tree keeps its scroll position across folder/file view switches (src/utils/folderScrollMemory.ts, WeakMap keyed per pane), and newly created empty folders now sort to the top under `sortFoldersBy: 'last-update'` (applyRecentFolderEvent stamps Date.now() on folder create and propagates the max up the ancestor chain).
- Every code change is built and deployed to the Novel-Writing and ZettelPublish vaults via sendToNovelVault.sh.

## Log

### 2026-12-05 — New folders sort to top by last-update

Fixed sorting so that newly created empty folders no longer sink to the bottom when folders are sorted by last update. Commit a301677 (pushed to origin main) added a TFolder branch in `applyRecentFolderEvent` in src/main.ts that stamps `Date.now()` on folder create and propagates the max up the ancestor chain. Verified by production build plus a sendToNovelVault.sh deploy to 4 vault targets, with an analytic review pass.

https://discord.com/channels/1486966847810043924/1578663544654921829

### 2026-11-21 — Folder tree scroll position remembered

Fixed a UX bug where clicking a folder remounted the folder tree (MainFolder) and reset its scroll to the top. New src/utils/folderScrollMemory.ts keeps a WeakMap keyed by each pane root (`.file-tree-plugin-view`), captures scroll on the fly, and restores it in a useLayoutEffect when MainFolder mounts. Commits 34e9953 and 042552b pushed to main; deployed to the vaults via sendToNovelVault.sh.

https://discord.com/channels/1486966847810043924/1573617032216191058

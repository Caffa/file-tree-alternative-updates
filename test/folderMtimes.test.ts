import { describe, expect, it } from 'vitest';
import {
    seedFolderMtimesFromFiles,
    propagateMtimeUp,
    recomputeFolderChainForDelete,
    remapFolderMtimesForRename,
    deleteFolderMtimeSubtree,
} from '../src/utils/folderMtimes';

describe('seedFolderMtimesFromFiles', () => {
    it('builds parent-chain max from file stats', () => {
        const map = seedFolderMtimesFromFiles([
            { path: 'sub/a/b.md', mtime: 100 },
            { path: 'sub/a/c.md', mtime: 300 },
            { path: 'sub/d.md', mtime: 200 },
            { path: 'root.md', mtime: 50 },
        ]);
        expect(map.get('sub/a')).toBe(300);
        expect(map.get('sub')).toBe(300);
        expect(map.get('/')).toBe(300);
        expect(map.has('sub/a/b.md')).toBe(false);
    });

    it('handles a root-level file only', () => {
        const map = seedFolderMtimesFromFiles([{ path: 'root.md', mtime: 50 }]);
        expect(Array.from(map.entries())).toEqual([['/', 50]]);
    });
});

describe('propagateMtimeUp', () => {
    it('keeps max on competing events', () => {
        const map = new Map<string, number>();
        propagateMtimeUp(map, 'sub/a', 500);
        propagateMtimeUp(map, 'sub/a', 200);
        expect(map.get('sub/a')).toBe(500);
        expect(map.get('sub')).toBe(500);
        expect(map.get('/')).toBe(500);
        // Newer event on a sibling raises the shared ancestors
        propagateMtimeUp(map, 'other', 900);
        expect(map.get('sub/a')).toBe(500);
        expect(map.get('sub')).toBe(500);
        expect(map.get('other')).toBe(900);
        expect(map.get('/')).toBe(900);
    });
});

describe('recomputeFolderChainForDelete', () => {
    const vault: Record<string, number> = { 'sub/a': 120, 'sub': 200, '/': 200 };
    const resolver = (p: string) => vault[p] ?? 0;

    it('lowers a stale-high ancestor after deleting the newest file', () => {
        const map = new Map<string, number>([
            ['sub/a', 500],
            ['sub', 500],
            ['/', 500],
        ]);
        recomputeFolderChainForDelete(map, 'sub/a', resolver);
        expect(map.get('sub/a')).toBe(120);
        expect(map.get('sub')).toBe(200);
        expect(map.get('/')).toBe(200);
    });

    it('deletes the entry when the subtree is emptied and lowers ancestors', () => {
        const emptied: Record<string, number> = { 'sub/a': 0, 'sub': 200, '/': 200 };
        const map = new Map<string, number>([
            ['sub/a', 500],
            ['sub', 500],
            ['/', 500],
        ]);
        recomputeFolderChainForDelete(map, 'sub/a', (p) => emptied[p] ?? 0);
        expect(map.has('sub/a')).toBe(false);
        expect(map.get('sub')).toBe(200);
        expect(map.get('/')).toBe(200);
    });
});

describe('remapFolderMtimesForRename', () => {
    it('moves root and nested keys to the new path', () => {
        const map = new Map<string, number>([
            ['a', 100],
            ['a/x', 90],
            ['a/x/y', 80],
            ['ab', 70],
            ['/', 100],
        ]);
        remapFolderMtimesForRename(map, 'a', 'b');
        expect(map.has('a')).toBe(false);
        expect(map.has('a/x')).toBe(false);
        expect(map.has('a/x/y')).toBe(false);
        expect(map.get('b')).toBe(100);
        expect(map.get('b/x')).toBe(90);
        expect(map.get('b/x/y')).toBe(80);
        expect(map.get('ab')).toBe(70);
        expect(map.get('/')).toBe(100);
    });

    it('overwrites a stale newPath key with the moved value', () => {
        const map = new Map<string, number>([
            ['a', 100],
            ['a/x', 90],
            ['b', 999],
            ['b/x', 999],
        ]);
        remapFolderMtimesForRename(map, 'a', 'b');
        expect(map.has('a')).toBe(false);
        expect(map.has('a/x')).toBe(false);
        expect(map.get('b')).toBe(100);
        expect(map.get('b/x')).toBe(90);
    });

    it('purges stale newPath descendants not produced by the move', () => {
        const map = new Map<string, number>([
            ['a', 100],
            ['a/x', 90],
            ['b', 50],
            ['b/stale', 40],
            ['b/x/remnant', 30],
            ['b/x', 20],
        ]);
        remapFolderMtimesForRename(map, 'a', 'b');
        expect(map.has('b/stale')).toBe(false);
        expect(map.has('b/x/remnant')).toBe(false);
        expect(map.get('b')).toBe(100);
        expect(map.get('b/x')).toBe(90);
    });

    it('chains a→b→c rename events without leaving keys at the intermediate path', () => {
        const map = new Map<string, number>([
            ['a', 100],
            ['a/x', 90],
            ['a/x/y', 80],
        ]);
        remapFolderMtimesForRename(map, 'a', 'b');
        remapFolderMtimesForRename(map, 'b', 'c');
        expect(map.has('a')).toBe(false);
        expect(map.has('b')).toBe(false);
        expect(map.has('b/x')).toBe(false);
        expect(map.get('c')).toBe(100);
        expect(map.get('c/x')).toBe(90);
        expect(map.get('c/x/y')).toBe(80);
    });
});

describe('deleteFolderMtimeSubtree', () => {
    it('removes the folder entry and all nested descendants', () => {
        const map = new Map<string, number>([
            ['gone', 600],
            ['gone/deep', 600],
            ['gone/deep/deeper', 500],
            ['gone-elsewhere', 400],
            ['keep', 300],
            ['/', 600],
        ]);
        deleteFolderMtimeSubtree(map, 'gone');
        expect(map.has('gone')).toBe(false);
        expect(map.has('gone/deep')).toBe(false);
        expect(map.has('gone/deep/deeper')).toBe(false);
        expect(map.get('gone-elsewhere')).toBe(400);
        expect(map.get('keep')).toBe(300);
        expect(map.get('/')).toBe(600);
    });

    it('never deletes the root entry', () => {
        const map = new Map<string, number>([['/', 600], ['sub', 300]]);
        deleteFolderMtimeSubtree(map, '/');
        expect(map.get('/')).toBe(600);
        expect(map.get('sub')).toBe(300);
    });
});

describe('folder-delete recompute with resolver', () => {
    it('updates parents from remaining children after a folder delete', () => {
        const map = new Map<string, number>([
            ['gone', 600],
            ['gone/deep', 600],
            ['keep', 300],
            ['/', 600],
        ]);
        // Mirror the TFolder delete branch: drop own entry + nested keys, then recompute the parent chain
        deleteFolderMtimeSubtree(map, 'gone');
        const remaining: Record<string, number> = { keep: 300, '/': 300 };
        recomputeFolderChainForDelete(map, '/', (p) => remaining[p] ?? 0);
        expect(map.has('gone')).toBe(false);
        expect(map.has('gone/deep')).toBe(false);
        expect(map.get('keep')).toBe(300);
        expect(map.get('/')).toBe(300);
    });
});

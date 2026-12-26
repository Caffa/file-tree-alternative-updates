import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type FileTreeAlternativePlugin from '../src/main';

const mocks = vi.hoisted(() => ({ platform: { isMobile: true } }));
vi.mock('obsidian', () => {
    class TAbstractFile { path = ''; name = ''; parent: any = null; vault: any = null; }
    class TFile extends TAbstractFile { basename = ''; extension = 'md'; stat = { mtime: 0, ctime: 0, size: 0 }; }
    class TFolder extends TAbstractFile { children: any[] = []; isRoot() { return this.path === '/' || this.path === ''; } }
    return { TAbstractFile, TFile, TFolder, Platform: mocks.platform, Keymap: {}, normalizePath: (p: string) => p };
});
vi.mock('modals', () => ({ VaultChangeModal: class {}, MoveSuggestionModal: class {}, ConfirmationModal: class {} }));

/** Fresh module graph per test so Utils' module-level build state and the
 *  zustand store reset; `isMobile` must be set BEFORE importing Utils because
 *  MOBILE_TUNING captures Platform.isMobile at module load. */
async function setup(mobile: boolean, fileCount: number) {
    vi.resetModules();
    mocks.platform.isMobile = mobile;
    const Utils = await import('../src/utils/Utils');
    const { usePluginStore } = await import('../src/recoil/pluginStore');
    const { TFile, TFolder } = await import('obsidian');

    const makeFile = (i: number) => {
        const f = new TFile();
        f.path = `note-${i}.md`;
        f.name = `note-${i}.md`;
        f.basename = `note-${i}`;
        return f;
    };
    const root = new TFolder();
    root.path = '/';
    root.name = '';
    root.children = Array.from({ length: fileCount }, (_, i) => makeFile(i));

    const leaves: any[] = [{ getViewState: () => ({ type: 'file-tree-view' }) }];
    const plugin = {
        VIEW_TYPE: 'file-tree-view',
        settings: { showFilesFromSubFolders: true, hideAttachments: false, attachmentsFolderName: '' },
        app: {
            vault: { getRoot: (): any => root, getFolderByPath: (): any => null, getFileByPath: (): any => null },
            workspace: { getLeavesOfType: (): any[] => leaves, iterateAllLeaves: (cb: any): void => leaves.forEach(cb) },
        },
    } as unknown as FileTreeAlternativePlugin;

    const setOzFileListSpy = vi.fn();
    usePluginStore.setState({ view: 'file', activeFolderPath: '/', setOzFileList: setOzFileListSpy as any });

    const runAll = async () => {
        for (let i = 0; i < 50 && vi.getTimerCount() > 0; i++) {
            await vi.advanceTimersToNextTimerAsync();
        }
    };
    const writes = () => setOzFileListSpy.mock.calls.map((c) => c[0].length as number);
    return { Utils, usePluginStore, plugin, leaves, setOzFileListSpy, runAll, writes };
}

describe('chunked file-list build', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('small mobile list is written synchronously', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 10);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        expect(writes()).toEqual([10]);
        expect(Utils.isChunkedFileListBuildActive()).toBe(false);
        await runAll();
        expect(writes()).toEqual([10]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('large mobile list completes in slices', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        // First slice lands synchronously
        expect(writes()).toEqual([2000]);
        expect(Utils.isChunkedFileListBuildActive()).toBe(true);
        await runAll();
        expect(writes()).toEqual([2000, 4000, 4500]);
        expect(Utils.isChunkedFileListBuildActive()).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('desktop stays synchronous and cancel schedules nothing', async () => {
        const { Utils, plugin, runAll, writes } = await setup(false, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        expect(writes()).toEqual([4500]);
        Utils.cancelChunkedFileListBuild();
        Utils.reconcileFileList(plugin);
        await runAll();
        expect(writes()).toEqual([4500]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('unmount cancel restarts the build — partial list heals', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        expect(writes()).toEqual([2000]);
        Utils.cancelChunkedFileListBuild();
        await runAll();
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
        expect(writes()[writes().length - 1]).toBe(4500);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('two cancels in one tick coalesce into one restart', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        Utils.cancelChunkedFileListBuild();
        Utils.cancelChunkedFileListBuild();
        await runAll();
        // 1 partial write + 1 healed build (3 slices) — not 1 + 2 × 3
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
    });

    it('heal skips in folder view, keeps the flag; same-folder tap heals', async () => {
        const { Utils, plugin, usePluginStore, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        Utils.cancelChunkedFileListBuild();
        usePluginStore.setState({ view: 'folder' });
        await runAll();
        expect(writes()).toEqual([2000]);
        // Same-folder tap heals the still-pending interruption
        usePluginStore.setState({ view: 'file' });
        Utils.reconcileFileList(plugin, '/');
        await runAll();
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
    });

    it('heal skips when no file-tree leaf is mounted', async () => {
        const { Utils, plugin, leaves, runAll, writes } = await setup(true, 4500);
        leaves.length = 0;
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        Utils.cancelChunkedFileListBuild();
        await runAll();
        expect(writes()).toEqual([2000]);
        // Next mount rebuilds: add the leaf and reconcile
        leaves.push({ getViewState: () => ({ type: 'file-tree-view' }) });
        Utils.reconcileFileList(plugin);
        await runAll();
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
    });

    it('a newer build supersedes a pending heal', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        Utils.cancelChunkedFileListBuild();
        // A fresh complete build is its own successor — heal must not fire after it
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        await runAll();
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("'own-write' cancel never heals — search results are not clobbered", async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        // Search-style cancel: the caller writes a complete list in the same turn
        Utils.cancelChunkedFileListBuild('own-write');
        await runAll();
        expect(writes()).toEqual([2000]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("a different-folder tap leaves the rebuild to the folder switch", async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        Utils.cancelChunkedFileListBuild();
        Utils.reconcileFileList(plugin, 'other');
        expect(writes()).toEqual([2000]);
        Utils.reconcileFileList(plugin, '/');
        await runAll();
        expect(writes()).toEqual([2000, 2000, 4000, 4500]);
    });

    it('reconcile is a no-op without an interruption', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.reconcileFileList(plugin);
        Utils.reconcileFileList(plugin, '/');
        await runAll();
        expect(writes()).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("a cancelled build's pending slice never lands", async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        expect(writes()).toEqual([2000]);
        Utils.cancelChunkedFileListBuild('own-write');
        await runAll();
        expect(writes()).toEqual([2000]);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('dispose on plugin unload kills a pending heal for good', async () => {
        const { Utils, plugin, runAll, writes } = await setup(true, 4500);
        Utils.setFileListUnderPath({ path: '/', plugin, excludedExtensions: [], excludedFolders: [] });
        expect(writes()).toEqual([2000]);
        // Cancel mid-build leaves a heal timer pending
        Utils.cancelChunkedFileListBuild();
        // Plugin unload: the heal must never start against the dead plugin
        Utils.disposeFileListBuild();
        expect(Utils.isChunkedFileListBuildActive()).toBe(false);
        await runAll();
        expect(writes()).toEqual([2000]);
        expect(vi.getTimerCount()).toBe(0);
    });
});

import React, { useState, useEffect, useMemo, useRef, useCallback, useLayoutEffect } from 'react';
import * as Icons from 'utils/icons';
import FileTreeAlternativePlugin from 'main';
import { OZFile } from 'utils/types';
import * as Util from 'utils/Utils';
import { usePluginStore } from '../../recoil/pluginStore';
import useForceUpdate from 'hooks/ForceUpdate';
import useLongPress from 'hooks/useLongPress';
import * as FileViewHandlers from 'components/FileView/handlers';
import { TFolder, TFile, Platform } from 'obsidian';
import { useVirtualizer } from '@tanstack/react-virtual';
import { registerVirtualFileScroller, unregisterVirtualFileScroller } from 'utils/virtualListBridge';
import usePreview from 'hooks/usePreview';
import * as PreviewCache from 'utils/previewCache';

type PreviewOptions = { lines: number; showThumbnail: boolean; showTags: boolean; showAliases: boolean; propertyKey: string; dateField: 'mtime' | 'ctime' };

// Row height before a row is measured (styles.css: 19px line-height + title
// padding/borders + 1px row border-bottom). Rows are measured dynamically, so
// this only shapes the first paint and the estimate for not-yet-measured rows.
// Both constants come from the single mobile-tuning gate — desktop values
// unchanged (23 / 5); mobile rows measure ~25px and get a smaller overscan.
const ROW_HEIGHT_ESTIMATE = Util.MOBILE_TUNING.rowHeightEstimate;
const ROW_OVERSCAN = Util.MOBILE_TUNING.rowOverscan;

// Insert into a descending-mtime array, keeping equal-mtime items in their original (stable) order.
// The mtime is passed in (already normalized with `?? 0`) so missing stats behave exactly
// like the full-sort implementation this replaces.
function insertIntoTopK(arr: OZFile[], file: OZFile, mtime: number) {
    let i = arr.length;
    while (i > 0 && (arr[i - 1].stat?.mtime ?? 0) < mtime) {
        i--;
    }
    arr.splice(i, 0, file);
}

interface FilesProps {
    plugin: FileTreeAlternativePlugin;
}

interface SubfolderIndicatorInfo {
    visible: boolean;
    colorIndexByPath?: Map<string, number>;
}

export function FileComponent(props: FilesProps) {
    let searchInput = React.useRef<HTMLInputElement>(null);
    const plugin = props.plugin;

    // States Coming From Main Component (Zustand)
    const setView = usePluginStore((s) => s.setView);
    const ozFileList = usePluginStore((s) => s.ozFileList);
    const setOzFileList = usePluginStore((s) => s.setOzFileList);
    const ozPinnedFiles = usePluginStore((s) => s.ozPinnedFileList);
    const activeFolderPath = usePluginStore((s) => s.activeFolderPath);
    const setActiveFolderPath = usePluginStore((s) => s.setActiveFolderPath);
    const excludedExtensions = usePluginStore((s) => s.excludedExtensions);
    const excludedFolders = usePluginStore((s) => s.excludedFolders);
    const showSubFolders = usePluginStore((s) => s.showSubFolders);
    const setShowSubFolders = usePluginStore((s) => s.setShowSubFolders);
    const focusedFolder = usePluginStore((s) => s.focusedFolder);
    const treeVisible = usePluginStore((s) => s.treeVisible);

    // Multiselect state (path-keyed, survives virtual row recycling; selectionMode in store for pane coherence)
    const selectionMode = usePluginStore((s) => s.selectionMode);
    const setSelectionMode = usePluginStore((s) => s.setSelectionMode);
    const selectedFiles = usePluginStore((s) => s.selectedFiles);
    const setSelectedFiles = usePluginStore((s) => s.setSelectedFiles);
    const selectedPaths = useMemo(() => new Set(selectedFiles), [selectedFiles]);
    const lastSelectedFileRef = useRef<string | null>(null);

    // Local States
    const [highlight, setHighlight] = useState<boolean>(false);
    const [searchPhrase, setSearchPhrase] = useState<string>('');
    const [searchBoxVisible, setSearchBoxVisible] = useState<boolean>(false);
    const [treeHeader, setTreeHeader] = useState<string>(Util.getFolderName(activeFolderPath, plugin.app));
    // Force Update
    const forceUpdate = useForceUpdate();

    // Update tree header when active folder changes; clear selection on folder switch
    useEffect(() => {
        setTreeHeader(Util.getFolderName(activeFolderPath, plugin.app));
        setSelectedFiles([]);
        setSelectionMode(false);
        lastSelectedFileRef.current = null;
    }, [activeFolderPath, setSelectedFiles, setSelectionMode]);

    // Clear selection on Escape
    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && (selectedFiles.length > 0 || selectionMode)) {
                setSelectedFiles([]);
                setSelectionMode(false);
                lastSelectedFileRef.current = null;
            }
        };
        document.addEventListener('keydown', handleGlobalKeyDown);
        return () => document.removeEventListener('keydown', handleGlobalKeyDown);
    }, [selectedFiles, selectionMode, setSelectedFiles, setSelectionMode]);

    // Jump Panel: clickable breadcrumb path for navigating folders
    const breadcrumbSegments = useMemo(
        () => (plugin.settings.overrideFolderClick ? Util.getBreadcrumbSegments(activeFolderPath, plugin.app) : null),
        [activeFolderPath, plugin.settings.overrideFolderClick]
    );

    // To focus on Search box if visible set
    useEffect(() => {
        if (searchBoxVisible) searchInput.current.focus();
    }, [searchBoxVisible]);

    // --- Debounced Search ---
    // Mutable ref holding latest search params (avoids stale closures in debounced callback)
    const searchParamsRef = useRef({
        activeFolderPath,
        setSearchPhrase,
        setTreeHeader,
        setOzFileList,
        excludedExtensions,
        excludedFolders,
        plugin,
        focusedFolder: focusedFolder as TFolder | null,
    });
    searchParamsRef.current = {
        activeFolderPath,
        setSearchPhrase,
        setTreeHeader,
        setOzFileList,
        excludedExtensions,
        excludedFolders,
        plugin,
        focusedFolder,
    };

    // Stable debounced search — fires 300ms after the user stops typing
    const debouncedSearch = useMemo(
        () =>
            Util.debounce((value: string) => {
                const p = searchParamsRef.current;
                // Only call handleSearch if there's a focusedFolder — guard against null
                if (!p.focusedFolder) return;
                FileViewHandlers.handleSearch({
                    e: { target: { value } } as React.ChangeEvent<HTMLInputElement>,
                    activeFolderPath: p.activeFolderPath,
                    setSearchPhrase: p.setSearchPhrase,
                    setTreeHeader: p.setTreeHeader,
                    setOzFileList: p.setOzFileList,
                    excludedExtensions: p.excludedExtensions,
                    excludedFolders: p.excludedFolders,
                    plugin: p.plugin,
                    focusedFolder: p.focusedFolder,
                });
            }, 300),
        []
    );

    // Cancel pending debounce on unmount
    useEffect(() => () => debouncedSearch.cancel(), [debouncedSearch]);

    // One Set per list render instead of a store subscription per row: NavFile receives
    // `isPinned` as a plain prop, so only the rows whose pin state changed re-render.
    const ozPinnedPaths = useMemo(() => new Set(ozPinnedFiles.map((f) => f.path)), [ozPinnedFiles]);

    const filesToList: OZFile[] = useMemo(
        () =>
            FileViewHandlers.sortedFiles({
                fileList: ozFileList,
                plugin: plugin,
                ozPinnedFiles: ozPinnedFiles,
            }),
        [excludedFolders, excludedExtensions, ozPinnedFiles, ozFileList, plugin.settings.sortFilesBy, plugin.settings.sortReverse]
    );

    // Compute recency ranks: map file path → rank (0 = most recent, undefined = not highlighted)
    const recentFileRanks = useMemo(() => {
        const ranks = new Map<string, number>();
        if (!plugin.settings.highlightRecentFiles) return ranks;
        const count = plugin.settings.recentFilesCount;
        if (!count || count <= 0) return ranks;
        // O(n) top-K pass, preserving the same tie ordering as the previous stable full sort
        const topK: OZFile[] = [];
        for (const file of ozFileList) {
            const mtime = file.stat?.mtime ?? 0;
            if (topK.length < count) {
                insertIntoTopK(topK, file, mtime);
            } else if (mtime > (topK[count - 1].stat?.mtime ?? 0)) {
                insertIntoTopK(topK, file, mtime);
                topK.pop();
            }
        }
        for (let i = 0; i < topK.length; i++) {
            ranks.set(topK[i].path, i);
        }
        return ranks;
    }, [ozFileList, plugin.settings.highlightRecentFiles, plugin.settings.recentFilesCount]);

    const setOzPinnedFiles = usePluginStore((s) => s.setOzPinnedFileList);
    const enterSelectionMode = useCallback((filePath: string) => {
        setSelectedFiles([filePath]);
        setSelectionMode(true);
        lastSelectedFileRef.current = filePath;
    }, [setSelectedFiles, setSelectionMode]);
    const exitSelectionMode = useCallback(() => {
        setSelectionMode(false);
        setSelectedFiles([]);
        lastSelectedFileRef.current = null;
    }, [setSelectedFiles, setSelectionMode]);

    const listStateRef = useRef({
        filesToList,
        selectedFiles,
        ozPinnedFiles,
        enterSelectionMode,
    });
    listStateRef.current = { filesToList, selectedFiles, ozPinnedFiles, enterSelectionMode };

    // Compute subfolder indicator map for files shown from subfolders.
    // Only visible when style is not 'off' and files from ≥2 distinct subfolders are displayed.
    const subfolderIndicatorInfo = useMemo(() => {
        if (plugin.settings.subfolderIndicatorStyle === 'off') return { visible: false } as SubfolderIndicatorInfo;
        const subfolders = new Set<string>();
        for (const file of filesToList) {
            if (file.parent.path !== activeFolderPath) {
                subfolders.add(file.parent.path);
            }
        }
        if (subfolders.size < 2) return { visible: false } as SubfolderIndicatorInfo;
        const sorted = Array.from(subfolders).sort();
        const colorIndexByPath = new Map<string, number>();
        sorted.forEach((path, index) => {
            colorIndexByPath.set(path, index % 6);
        });
        return { visible: true, colorIndexByPath } as SubfolderIndicatorInfo;
    }, [filesToList, activeFolderPath, plugin.settings.subfolderIndicatorStyle]);

    // --- Virtualization ---
    // The scroll container is the pane around this component (Vertical/Horizontal
    // single view wrap FileComponent in .oz-file-list-pane*); the classic (Disabled)
    // view falls back to Obsidian's view content.
    const fileListRef = useRef<HTMLDivElement>(null);
    const fileListInnerRef = useRef<HTMLDivElement>(null);
    const [scrollElement, setScrollElement] = useState<HTMLElement | null>(null);
    const [scrollMargin, setScrollMargin] = useState(0);

    useLayoutEffect(() => {
        setScrollElement(
            fileListRef.current?.closest<HTMLElement>('.oz-file-list-pane, .oz-file-list-pane-horizontal') ??
                fileListRef.current?.closest<HTMLElement>('.view-content') ??
                null
        );
    }, []);

    // Distance between the scroll container's content start and the first row (the
    // header + padding above the list). Keeps the virtual window aligned with what is
    // actually on screen — including with the sticky fixed header or the search box.
    // TanStack includes scrollMargin in virtualRow.start but excludes it from
    // getTotalSize(), so row transforms must subtract it (scrollMargin contract).
    const measureScrollMargin = useCallback(() => {
        const inner = fileListInnerRef.current;
        if (!inner || !scrollElement) return;
        setScrollMargin(
            Math.round(inner.getBoundingClientRect().top - scrollElement.getBoundingClientRect().top + scrollElement.scrollTop)
        );
    }, [scrollElement]);

    useLayoutEffect(() => {
        measureScrollMargin();
    }, [scrollElement, searchBoxVisible, measureScrollMargin]);

    // Re-sync after the pane becomes visible again (e.g. keyboard close / drawer reopen).
    useEffect(() => {
        if (treeVisible) measureScrollMargin();
    }, [treeVisible, measureScrollMargin]);

    // The margin is defined by the header wrapper's height — re-measure when that
    // height changes after mount (font/theme changes, width re-wrap on divider drag),
    // otherwise the scrollMargin goes stale and the virtual window drifts.
    useEffect(() => {
        const header = fileListRef.current?.previousElementSibling;
        if (!header || typeof ResizeObserver === 'undefined') return;
        const remeasure = Util.debounce(() => {
            if (Util.isTreeHidden()) return;
            measureScrollMargin();
        }, Util.MOBILE_TUNING.scrollMarginRemeasureMs);
        const observer = new ResizeObserver(remeasure);
        observer.observe(header);
        return () => {
            observer.disconnect();
            remeasure.cancel();
        };
    }, [measureScrollMargin]);

    const virtualizer = useVirtualizer({
        count: filesToList.length,
        getScrollElement: () => scrollElement,
        estimateSize: () => ROW_HEIGHT_ESTIMATE,
        overscan: ROW_OVERSCAN,
        getItemKey: (index) => filesToList[index].path,
        scrollMargin,
    });

    // O(1) path → row index for the reveal/scroll wiring (rebuilt with the list, cheap O(n))
    const listIndexByPath = useMemo(() => {
        const map = new Map<string, number>();
        for (let i = 0; i < filesToList.length; i++) map.set(filesToList[i].path, i);
        return map;
    }, [filesToList]);

    // Reveal bridge: MainComponent asks this list to scroll to a path. Rows outside the
    // virtual window don't exist in the DOM, so the old querySelector scroll can miss
    // them — the virtualizer scrolls to unmounted rows by index instead. Reads go
    // through a ref so the registered callback never closes over stale list state.
    const revealStateRef = useRef({ listIndexByPath, virtualizer, measureScrollMargin });
    revealStateRef.current = { listIndexByPath, virtualizer, measureScrollMargin };
    useEffect(() => {
        const scrollerId = registerVirtualFileScroller((path) => {
            const { listIndexByPath: indexByPath, virtualizer: v, measureScrollMargin: measure } = revealStateRef.current;
            const index = indexByPath.get(path);
            if (index === undefined) return false;
            measure();
            v.scrollToIndex(index, { align: 'center' });
            return true;
        });
        // Reference-counted: a second file-tree leaf's unmount must not kill the
        // bridge for this leaf (see virtualListBridge)
        return () => unregisterVirtualFileScroller(scrollerId);
    }, []);

    // Go Back Button - Sets Main Component View to Folder
    const handleGoBack = (e: React.MouseEvent) => {
        setView('folder');
        setActiveFolderPath('');
    };

    // Toggle Search Box Visibility State
    const toggleSearchBox = () => {
        setSearchPhrase('');
        setSearchBoxVisible(!searchBoxVisible);
        // C2: this list write must not be clobbered by an in-flight chunked build;
        // the full list is written synchronously right after, so the cancel has an
        // own-write successor and no heal is needed
        Util.cancelChunkedFileListBuild('own-write');
        setOzFileList(
            Util.getFilesUnderPath({
                path: activeFolderPath,
                plugin: plugin,
                excludedExtensions: excludedExtensions,
                excludedFolders: excludedFolders,
            })
        );
    };

    const toggleShowSubFolders = () => {
        plugin.settings.showFilesFromSubFolders = !showSubFolders;
        plugin.debouncedSaveSettings();
        setShowSubFolders(!showSubFolders);
    };

    const topIconSize = 19;

    const previewMode = plugin.settings.fileListStyle === 'preview';
    const previewOptions: PreviewOptions | null = useMemo(
        () =>
            previewMode
                ? {
                      lines: plugin.settings.previewLines,
                      showThumbnail: plugin.settings.previewShowThumbnail,
                      showTags: plugin.settings.previewShowTags,
                      showAliases: plugin.settings.previewShowAliases,
                      propertyKey: plugin.settings.previewPropertyKey,
                      dateField: plugin.settings.sortFilesBy === 'created' ? 'ctime' : 'mtime',
                  }
                : null,
        [
            previewMode,
            plugin.settings.previewLines,
            plugin.settings.previewShowThumbnail,
            plugin.settings.previewShowTags,
            plugin.settings.previewShowAliases,
            plugin.settings.previewPropertyKey,
            plugin.settings.sortFilesBy,
        ]
    );

    // Drag counter for native dragEnter/dragLeave coordination (avoids flicker from child elements)
    const dragCounter = useRef(0);

    const handleDragEnter = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current++;
        setHighlight(true);
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current--;
        if (dragCounter.current === 0) {
            setHighlight(false);
        }
    }, []);

    const handleDragOver = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    }, []);

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            dragCounter.current = 0;
            setHighlight(false);
            const files = Array.from(e.dataTransfer?.files || []);
            if (files.length > 0) {
                FileViewHandlers.handleOnDropFiles({
                    files,
                    activeFolderPath,
                    plugin,
                });
            }
        },
        [activeFolderPath, plugin]
    );

    return (
        <React.Fragment>
            <div
                className={highlight ? 'drag-entered' : ''}
                style={{ width: '100%', height: '100%', position: 'relative' }}
                onDragEnter={handleDragEnter}
                onDragLeave={handleDragLeave}
                onDragOver={handleDragOver}
                onDrop={handleDrop}>
                <div className="oz-explorer-container">
                    {/* Header */}
                    <div className={`oz-file-tree-header-wrapper${plugin.settings.fixedHeaderInFileList ? ' file-tree-header-fixed' : ''}`}>
                        {selectionMode ? (
                            <SelectionHeader
                                selectedCount={selectedFiles.length}
                                allSelected={filesToList.length > 0 && selectedFiles.length === filesToList.length}
                                onSelectAll={() => setSelectedFiles(filesToList.map((f) => f.path))}
                                onDeselectAll={() => setSelectedFiles([])}
                                onDone={exitSelectionMode}
                            />
                        ) : (
                            <div className="oz-flex-container">
                            <div className="oz-nav-action-button" style={{ marginLeft: '0px' }}>
                                {['Horizontal', 'Vertical'].includes(plugin.settings.evernoteView) ? (
                                    <Icons.IoIosCloseCircleOutline
                                        onClick={(e) => handleGoBack(e)}
                                        size={topIconSize}
                                        aria-label="Close File Pane"
                                    />
                                ) : (
                                    <Icons.IoIosArrowBack
                                        onClick={(e) => handleGoBack(e)}
                                        size={topIconSize}
                                        aria-label="Go Back to Folder View"
                                    />
                                )}
                            </div>
                            <div className="oz-nav-buttons-right-block">
                                {plugin.settings.revealActiveFileButton && (
                                    <div className="oz-nav-action-button">
                                        <Icons.BiCurrentLocation
                                            onClick={() => FileViewHandlers.handleRevealActiveFileButton({ plugin })}
                                            size={topIconSize}
                                            aria-label="Reveal Active File"
                                        />
                                    </div>
                                )}
                                {plugin.settings.showFilesFromSubFoldersButton && (
                                    <div className="oz-nav-action-button">
                                        {showSubFolders ? (
                                            <Icons.IoIosEyeOff
                                                onClick={toggleShowSubFolders}
                                                size={topIconSize}
                                                aria-label="Hide Files from Sub-Folders"
                                            />
                                        ) : (
                                            <Icons.IoIosEye
                                                onClick={toggleShowSubFolders}
                                                size={topIconSize}
                                                aria-label="Show Files from Sub-Folders"
                                            />
                                        )}
                                    </div>
                                )}
                                {plugin.settings.searchFunction && (
                                    <div className="oz-nav-action-button">
                                        <Icons.IoIosSearch onClick={toggleSearchBox} size={topIconSize} aria-label="Search File by Name or Tag" />
                                    </div>
                                )}
                                <div className="oz-nav-action-button">
                                    <Icons.CgSortAz
                                        size={topIconSize + 2}
                                        onClick={(e) => {
                                            FileViewHandlers.sortFileListClickHandle({ e, plugin, forceUpdate });
                                        }}
                                        aria-label="Sorting Options for Files"
                                    />
                                </div>
                                <div className="oz-nav-action-button">
                                    <Icons.IoIosAddCircle
                                        onClick={(e) => Util.createNewFile(e, activeFolderPath, plugin)}
                                        size={topIconSize}
                                        aria-label="Create a Note"
                                    />
                                </div>
                            </div>
                        </div>
                        )}

                        {searchBoxVisible && (
                            <div className="oz-input-container">
                                <input
                                    type="search"
                                    placeholder="Search..."
                                    ref={searchInput}
                                    value={searchPhrase}
                                    onChange={(e) => {
                                        debouncedSearch(e.target.value);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            e.preventDefault();
                                            toggleSearchBox();
                                        }
                                    }}
                                />
                            </div>
                        )}

                        <div className="oz-file-tree-header">
                            {breadcrumbSegments ? (
                                <span className="oz-file-tree-breadcrumb">
                                    {breadcrumbSegments.map((seg, index) => (
                                        <React.Fragment key={seg.path}>
                                            {index > 0 && (
                                                <span className="oz-file-tree-breadcrumb-sep"> › </span>
                                            )}
                                            <span
                                                className={`oz-file-tree-breadcrumb-segment${
                                                    seg.path === activeFolderPath ? ' is-active' : ''
                                                }`}
                                                onClick={() => {
                                                    if (seg.path !== activeFolderPath) {
                                                        setActiveFolderPath(seg.path);
                                                    }
                                                }}>
                                                {seg.label}
                                            </span>
                                        </React.Fragment>
                                    ))}
                                </span>
                            ) : (
                                treeHeader
                            )}
                        </div>
                    </div>
                    {/* End: Header */}

                    {/* File List — virtualized: only the visible window (+ overscan) is mounted.
                        The scroll container is the parent pane (.oz-file-list-pane*), rows are
                        absolutely positioned inside a sized spacer, and the virtual window
                        replaces the old per-row IntersectionObserver lazy loading. */}
                    <div
                        className={`oz-file-tree-files${
                            plugin.settings.fixedHeaderInFileList
                                ? searchBoxVisible
                                    ? ' file-tree-files-fixed-with-search'
                                    : ' file-tree-files-fixed'
                                : ''
                        }`}
                        ref={fileListRef}>
                        <div ref={fileListInnerRef} style={{ height: virtualizer.getTotalSize(), position: 'relative', width: '100%' }}>
                            {virtualizer.getVirtualItems().map((virtualRow) => {
                                const file = filesToList[virtualRow.index];
                                return (
                                    <div
                                        key={String(virtualRow.key)}
                                        data-index={virtualRow.index}
                                        ref={virtualizer.measureElement}
                                        style={{
                                            position: 'absolute',
                                            top: 0,
                                            left: 0,
                                            width: '100%',
                                            // virtualRow.start includes scrollMargin, but rows are
                                            // positioned inside the (margin-less) sized spacer —
                                            // subtract it or every row renders ~header-height too low.
                                            transform: `translateY(${virtualRow.start - scrollMargin}px)`,
                                        }}>
                                        <NavFile
                                            file={file}
                                            plugin={plugin}
                                            recentRank={recentFileRanks.get(file.path)}
                                            isPinned={ozPinnedPaths.has(file.path)}
                                            subfolderIndex={
                                                subfolderIndicatorInfo.visible && file.parent.path !== activeFolderPath
                                                    ? subfolderIndicatorInfo.colorIndexByPath?.get(file.parent.path)
                                                    : undefined
                                            }
                                            previewOptions={previewOptions}
                                            isSelected={selectedPaths.has(file.path)}
                                            selectionMode={selectionMode}
                                            setSelectionMode={setSelectionMode}
                                            listStateRef={listStateRef}
                                            setSelectedFiles={setSelectedFiles}
                                            lastSelectedFileRef={lastSelectedFileRef}
                                        />
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    {/* End: File List */}
                    {selectionMode && (
                        <SelectionActionBar
                            plugin={plugin}
                            selectedFiles={selectedFiles}
                            ozPinnedFiles={ozPinnedFiles}
                            setOzPinnedFiles={setOzPinnedFiles}
                            onDone={exitSelectionMode}
                        />
                    )}
                </div>
            </div>
        </React.Fragment>
    );
}

/* ----------- SINGLE NAVFILE ELEMENT ----------- */

interface NavFileProps {
    file: OZFile;
    plugin: FileTreeAlternativePlugin;
    recentRank?: number;
    isPinned: boolean;
    /** Pre-resolved subfolder colour index for this row (undefined = no indicator).
     *  Passed as a primitive so React.memo stays effective across debounced list
     *  flushes — a Map prop would be a fresh object and re-render every row. */
    subfolderIndex?: number;
    previewOptions: PreviewOptions | null;
    isSelected: boolean;
    selectionMode: boolean;
    setSelectionMode: (value: boolean) => void;
    listStateRef: React.MutableRefObject<{
        filesToList: OZFile[];
        selectedFiles: string[];
        ozPinnedFiles: OZFile[];
        enterSelectionMode: (filePath: string) => void;
    }>;
    setSelectedFiles: (files: string[] | ((prev: string[]) => string[])) => void;
    lastSelectedFileRef: React.MutableRefObject<string | null>;
}

const NavFile = React.memo((props: NavFileProps) => {
    const { file, plugin, recentRank, isPinned, subfolderIndex, previewOptions, isSelected, selectionMode, setSelectionMode, listStateRef, setSelectedFiles, lastSelectedFileRef } = props;

    // Pin state arrives via the `isPinned` prop (parent re-renders on pin changes for the
    // re-sort anyway). Context-menu handlers read the pin list at event time instead.
    const setOzPinnedFiles = usePluginStore((s) => s.setOzPinnedFileList);
    const isActive = usePluginStore((s) => s.activeOZFile?.path === file.path);
    const setActiveOzFile = usePluginStore((s) => s.setActiveOZFile);

    const [hoverActive, setHoverActive] = useState<boolean>(false);

    const triggerContextMenu = useCallback(
        (e: React.MouseEvent | React.TouchEvent) => {
            const { ozPinnedFiles, selectedFiles: sf, enterSelectionMode } = listStateRef.current;
            FileViewHandlers.triggerContextMenu({
                file,
                e,
                plugin,
                ozPinnedFiles,
                setOzPinnedFiles,
                selectedFiles: sf,
                setSelectedFiles,
                onEnterSelectionMode: selectionMode ? undefined : () => enterSelectionMode(file.path),
            });
        },
        [file, plugin, setOzPinnedFiles, setSelectedFiles, selectionMode, listStateRef]
    );

    const longPressEvents = useLongPress(triggerContextMenu as any, 500);

    useEffect(() => {
        const handleKeyDownEvent = (e: KeyboardEvent) => {
            if (e.key === 'Control' || e.key === 'Meta') {
                let el = document.querySelector(`.oz-nav-file-title[data-path="${file.path}"]`);
                if (el) plugin.app.workspace.trigger('link-hover', {}, el, file.path, file.path);
            }
        };

        if (hoverActive && plugin.settings.filePreviewOnHover) {
            document.addEventListener('keydown', handleKeyDownEvent);
            return () => {
                document.removeEventListener('keydown', handleKeyDownEvent);
            };
        }
    }, [hoverActive]);

    const FileIcon = useMemo(
        () =>
            FileViewHandlers.getFileIcon({
                file,
            }),
        [plugin.settings.iconBeforeFileName, file]
    );

    const fileDisplayName = useMemo(() => {
        return plugin.settings.showFileNameAsFullPath ? Util.getFileNameAndExtension(file.path).fileName : file.basename;
    }, [plugin.settings.showFileNameAsFullPath, file.path]);

    const handleFileClick = (e: React.MouseEvent) => {
        // Same modifiers as Obsidian's file explorer:
        // Ctrl/Cmd click opens in a new tab (with Shift/Alt to the right), Alt/Option click toggles selection, Shift click selects a range
        if (e.metaKey || e.ctrlKey) {
            // Outside selection mode the opened note gets highlighted like a plain click; a running selection is kept
            if (!selectionMode) {
                setSelectedFiles([file.path]);
                lastSelectedFileRef.current = file.path;
            }
            FileViewHandlers.openFile({
                e,
                file,
                plugin,
                setActiveOzFile,
            });
        } else if ((selectionMode && !e.shiftKey) || e.altKey) {
            // Toggle selection (plain tap in selection mode, Alt/Option click otherwise).
            // Any multi-select switches on selection mode, so its header and action bar show up
            setSelectedFiles((prev) => (prev.includes(file.path) ? prev.filter((p) => p !== file.path) : [...prev, file.path]));
            lastSelectedFileRef.current = file.path;
            setSelectionMode(true);
        } else if (e.shiftKey) {
            setSelectionMode(true);
            const { filesToList } = listStateRef.current;
            const anchor = lastSelectedFileRef.current || file.path;
            const anchorIndex = filesToList.findIndex((f) => f.path === anchor);
            const currentIndex = filesToList.findIndex((f) => f.path === file.path);

            if (anchorIndex !== -1 && currentIndex !== -1) {
                const start = Math.min(anchorIndex, currentIndex);
                const end = Math.max(anchorIndex, currentIndex);
                const rangePaths = filesToList.slice(start, end + 1).map((f) => f.path);
                setSelectedFiles(rangePaths);
            } else {
                setSelectedFiles([file.path]);
                lastSelectedFileRef.current = file.path;
            }
        } else {
            // Single selection & open
            setSelectedFiles([file.path]);
            lastSelectedFileRef.current = file.path;
            FileViewHandlers.openFile({
                e,
                file,
                plugin,
                setActiveOzFile,
            });
        }
    };

    const useStarForRecent = useMemo(() => {
        return plugin.settings.subfolderIndicatorStyle === 'with-indicators' && recentRank !== undefined && recentRank < plugin.settings.recentFilesCount;
    }, [recentRank, plugin.settings.recentFilesCount, plugin.settings.subfolderIndicatorStyle]);

    const recentFileClass = useMemo(() => {
        if (recentRank === undefined || recentRank >= plugin.settings.recentFilesCount) return '';
        // When subfolder background tint is active, show a star instead of a row background.
        if (useStarForRecent) return ` oz-recent-file-star oz-recent-file-star-${recentRank}`;
        return ` oz-recent-file-${recentRank}`;
    }, [recentRank, plugin.settings.recentFilesCount, useStarForRecent]);

    const tintStyle = useMemo(() => {
        if (subfolderIndex === undefined || plugin.settings.subfolderIndicatorStyle !== 'with-indicators') return undefined;
        return { '--oz-fta-subfolder-tint': `var(--oz-fta-subfolder-color-${subfolderIndex})` } as React.CSSProperties;
    }, [subfolderIndex, plugin.settings.subfolderIndicatorStyle]);

    const titleElement = (
        <div className="oz-nav-file-title" data-path={file.path}>
            <div className="oz-nav-file-title-content">
                {selectionMode && (
                    <span className={'oz-nav-file-checkbox' + (isSelected ? ' is-checked' : '')} role="checkbox" aria-checked={isSelected}>
                        {isSelected && <Icons.BiCheck size={14} />}
                    </span>
                )}
                {plugin.settings.iconBeforeFileName && <FileIcon className="oz-nav-file-icon" size={15} />}
                {fileDisplayName}
                {useStarForRecent && <Icons.FaStar className="oz-recent-file-star-icon" size={12} />}
            </div>
            {isPinned && <Icons.FaThumbtack className="oz-nav-file-tag" size={14} />}
            {file.extension !== 'md' && <span className="oz-nav-file-tag">{file.extension}</span>}
            {subfolderIndex !== undefined && plugin.settings.subfolderIndicatorStyle === 'minimal' && (
                <span
                    className="oz-nav-file-subfolder-chip"
                    style={{ backgroundColor: `var(--oz-fta-subfolder-color-${subfolderIndex})` }}
                />
            )}
        </div>
    );

    return (
        <div
            className={
                'oz-nav-file' +
                (previewOptions ? ' oz-nav-file-preview-mode' : '') +
                (selectionMode ? ' oz-nav-file-selection-mode' : '') +
                (isActive ? ' is-active' : '') +
                (isSelected ? ' is-selected' : '') +
                recentFileClass +
                (subfolderIndex !== undefined && plugin.settings.subfolderIndicatorStyle === 'with-indicators'
                    ? ' oz-nav-file-subfolder-tint'
                    : '')
            }
            style={tintStyle}
            key={file.path}
            // On phones a held finger would start a drag instead of opening the context menu
            draggable={!Platform.isPhone}
            onDragStart={(e) =>
                FileViewHandlers.dragStarted({
                    e,
                    file,
                    plugin,
                    selectedFiles: listStateRef.current.selectedFiles,
                })
            }
            onClick={handleFileClick}
            onAuxClick={(e) => FileViewHandlers.onAuxClick({ e, plugin, file })}
            onContextMenu={triggerContextMenu}
            onMouseEnter={(e) =>
                FileViewHandlers.mouseEnteredOnFile({
                    e,
                    file,
                    plugin,
                    setHoverActive,
                })
            }
            onMouseLeave={(e) => FileViewHandlers.mouseLeftFile({ e, file, setHoverActive })}
            {...longPressEvents}>
            {previewOptions ? (
                <NavFilePreview file={file} plugin={plugin} options={previewOptions} title={titleElement} />
            ) : (
                titleElement
            )}
        </div>
    );
});

/* ----------- NAVFILE PREVIEW (excerpt, date, tags, thumbnail) ----------- */

const NavFilePreview = (props: { file: OZFile; plugin: FileTreeAlternativePlugin; options: PreviewOptions; title: React.ReactNode }) => {
    const { file, plugin, options, title } = props;
    const preview = usePreview(file.path, plugin.app);

    const thumbnailSrc = React.useMemo(() => {
        if (!options.showThumbnail || !preview?.imagePath) return null;
        const imageFile = plugin.app.vault.getAbstractFileByPath(preview.imagePath);
        return imageFile instanceof TFile ? plugin.app.vault.getResourcePath(imageFile) : null;
    }, [options.showThumbnail, preview?.imagePath, plugin.app]);

    const timestamp = preview ? preview[options.dateField] : file.stat[options.dateField];
    const tags = options.showTags && preview ? preview.tags.slice(0, 3) : [];
    const aliases = options.showAliases && preview ? preview.aliases.slice(0, 2) : [];
    const propertyValue = preview ? PreviewCache.getPropertyValue(preview.frontmatter, options.propertyKey) : '';

    return (
        <div className="oz-nav-file-preview">
            <div className="oz-nav-file-preview-body">
                {title}
                {preview?.excerpt && (
                    <div className="oz-nav-file-preview-excerpt" style={{ WebkitLineClamp: options.lines }}>
                        {preview.excerpt}
                    </div>
                )}
                <div className="oz-nav-file-preview-meta">
                    <span className="oz-nav-file-preview-date">{PreviewCache.formatPreviewDate(timestamp)}</span>
                    {propertyValue && (
                        <span className="oz-nav-file-preview-property" aria-label={options.propertyKey}>
                            {propertyValue}
                        </span>
                    )}
                    {aliases.map((alias) => (
                        <span className="oz-nav-file-preview-alias" key={'alias-' + alias} aria-label="Alias">
                            {alias}
                        </span>
                    ))}
                    {tags.map((tag) => (
                        <span className="oz-nav-file-preview-tag" key={tag}>
                            {tag}
                        </span>
                    ))}
                </div>
            </div>
            {thumbnailSrc && <img className="oz-nav-file-preview-thumbnail" src={thumbnailSrc} loading="lazy" draggable={false} alt="" />}
        </div>
    );
};

/* ----------- SELECTION MODE HEADER & ACTION BAR ----------- */

const SelectionHeader = (props: {
    selectedCount: number;
    allSelected: boolean;
    onSelectAll: () => void;
    onDeselectAll: () => void;
    onDone: () => void;
}) => {
    const { selectedCount, allSelected, onSelectAll, onDeselectAll, onDone } = props;
    return (
        <div className="oz-flex-container oz-selection-header">
            <button className="oz-selection-header-button" onClick={allSelected ? onDeselectAll : onSelectAll}>
                {allSelected ? 'Deselect all' : 'Select all'}
            </button>
            <div className="oz-selection-count">{selectedCount} selected</div>
            <button className="oz-selection-header-button mod-cta" onClick={onDone}>
                Done
            </button>
        </div>
    );
};

const SelectionActionBar = (props: {
    plugin: FileTreeAlternativePlugin;
    selectedFiles: string[];
    ozPinnedFiles: OZFile[];
    setOzPinnedFiles: (list: OZFile[]) => void;
    onDone: () => void;
}) => {
    const { plugin, selectedFiles, ozPinnedFiles, setOzPinnedFiles, onDone } = props;
    const nothingSelected = selectedFiles.length === 0;
    const allPinned = FileViewHandlers.allFilesPinned(selectedFiles, ozPinnedFiles);

    return (
        <div className="oz-selection-action-bar">
            <button
                className="oz-selection-action"
                disabled={nothingSelected}
                onClick={() => {
                    FileViewHandlers.moveFiles({ plugin, filePaths: selectedFiles });
                    onDone();
                }}>
                <Icons.MdDriveFileMove size={20} />
                <span>Move</span>
            </button>
            <button
                className="oz-selection-action"
                disabled={nothingSelected}
                onClick={() => {
                    FileViewHandlers.togglePinFiles({ plugin, filePaths: selectedFiles, ozPinnedFiles, setOzPinnedFiles });
                    onDone();
                }}>
                <Icons.FaThumbtack size={17} />
                <span>{allPinned ? 'Unpin' : 'Pin'}</span>
            </button>
            <button
                className="oz-selection-action mod-warning"
                disabled={nothingSelected}
                onClick={() => FileViewHandlers.deleteFiles({ plugin, filePaths: selectedFiles, onDeleted: onDone })}>
                <Icons.BiTrash size={20} />
                <span>Delete</span>
            </button>
        </div>
    );
};

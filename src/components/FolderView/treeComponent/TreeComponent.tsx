import { TFolder, Notice, normalizePath, Platform } from 'obsidian';
import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';

import FileTreeAlternativePlugin from 'main';
import { getFolderIcon, IoMdArrowDropright } from 'utils/icons';
import { usePluginStore } from '../../../recoil/pluginStore';
import useLongPress from 'hooks/useLongPress';

type TreeProps = {
    open?: boolean;
    content?: string;
    onClick?: Function;
    onDoubleClick: Function;
    onContextMenu?: Function;
    type?: any;
    style?: any;
    children?: any;
    isRootFolder?: boolean;
    folder: TFolder;
    plugin: FileTreeAlternativePlugin;
};

export default function Tree(props: TreeProps) {
    // Global States (Zustand)
    const openFolders = usePluginStore((s) => s.openFolders);
    const setOpenFolders = usePluginStore((s) => s.setOpenFolders);
    const folderFileCountMap = usePluginStore((s) => s.folderFileCountMap);
    const activeFolderPath = usePluginStore((s) => s.activeFolderPath);
    const recentModifiedFolders = usePluginStore((s) => s.recentModifiedFolders);
    const recentFolderDepth = usePluginStore((s) => s.recentFolderDepth);
    const recentFolderTrailIndex = usePluginStore((s) => s.recentFolderTrailIndex);

    const longPressEvents = useLongPress((e: React.TouchEvent) => {
        props.onContextMenu(e);
    }, 500);

    // Local States
    const [open, setOpen] = useState<boolean>(props.open);
    const [highlight, setHightlight] = useState<boolean>(false);

    const isFolderActive = props.folder.path === activeFolderPath;

    // Compute recent-folder CSS class based on store state
    const recentClassName = useMemo(() => {
        if (!props.plugin.settings.highlightRecentFolders) return '';
        // Active/focused folder should never get recent highlight (it already has active styling)
        if (isFolderActive) return '';
        // Root folder should never get primary highlight, only trail
        if (props.isRootFolder) {
            return recentFolderDepth.has(props.folder.path) ? 'oz-recent-folder-trail' : '';
        }
        if (recentModifiedFolders.has(props.folder.path)) return 'oz-recent-folder-primary';
        if (recentFolderDepth.has(props.folder.path)) return 'oz-recent-folder-trail';
        return '';
    }, [props.plugin.settings.highlightRecentFolders, props.folder.path, props.isRootFolder, isFolderActive, recentModifiedFolders, recentFolderDepth]);

    // Compute depth-based inline style for trail gradient
    const recentStyle = useMemo((): React.CSSProperties => {
        if (!props.plugin.settings.highlightRecentFolders) return {};
        // Active folder: no recent highlight styling
        if (isFolderActive) return {};

        const trailIndex = recentFolderTrailIndex.get(props.folder.path);
        if (trailIndex === undefined) return {};

        // Root folder: only show trail, never primary
        if (props.isRootFolder) {
            const depth = recentFolderDepth.get(props.folder.path);
            if (depth !== undefined) {
                return {
                    '--oz-recent-trail-depth': depth,
                    '--oz-recent-trail-index': trailIndex,
                } as React.CSSProperties;
            }
            return {};
        }
        // Primary folder: bright highlight
        if (recentModifiedFolders.has(props.folder.path)) {
            return {
                '--oz-recent-is-primary': 1,
                '--oz-recent-trail-index': trailIndex,
            } as React.CSSProperties;
        }
        // Trail folder: gradient based on depth
        const depth = recentFolderDepth.get(props.folder.path);
        if (depth !== undefined) {
            return {
                '--oz-recent-trail-depth': depth,
                '--oz-recent-trail-index': trailIndex,
            } as React.CSSProperties;
        }
        return {};
    }, [props.plugin.settings.highlightRecentFolders, props.folder.path, props.isRootFolder, isFolderActive, recentModifiedFolders, recentFolderDepth, recentFolderTrailIndex]);

    // --> For state update from outside of the component
    useEffect(() => setOpen(props.open), [props.open]);

    // --> Icon to be toggled between min(-) and plus(+) Each click sets openFolders Main Component state to save in settings
    const toggle = () => {
        if (props.children) {
            // Set State in Main Component for Keeping Folders Open
            if (!open) {
                setOpenFolders([...openFolders, props.folder.path]);
            } else {
                const newOpenFolders = openFolders.filter((openFolder) => props.folder.path !== openFolder);
                setOpenFolders(newOpenFolders);
            }
            // Set State Open for the Folder
            setOpen(!open);
        }
    };

    // --> Click Events
    const folderNameClickEvent = (ev: React.MouseEvent) => {
        if (props.plugin.settings.folderNote && ev.shiftKey) {
            const fileFullPath = `${props.folder.path}/${props.folder.name}.md`;
            const folderNoteFile = props.plugin.app.vault.getAbstractFileByPath(fileFullPath);
            props.plugin.app.workspace.openLinkText(fileFullPath, '/', false);
        } else {
            props.onClick();
        }
    };
    const folderContextMenuEvent = () => props.onContextMenu();

    const folderNameDoubleClickEvent = (ev: React.MouseEvent) => {
        setOpen(true);
        props.onDoubleClick();
    };

    // --> Icon
    const Icon = useMemo(() => getFolderIcon(props.plugin, props.children, open), [open, props.children, props.plugin.settings.folderIcon]);

    // --> Folder Count Map
    const folderCount = folderFileCountMap[props.folder.path];

    const onFolderDragStart = (e: React.DragEvent<HTMLDivElement>, folder: TFolder) => {
        e.stopPropagation();
        e.dataTransfer.setData('application/json', JSON.stringify({ folderPath: folder.path }));

        let dragManager = (props.plugin.app as any).dragManager;
        if (dragManager) {
            try {
                if (typeof dragManager.dragFolder === 'function') {
                    const dragData = dragManager.dragFolder(e.nativeEvent, folder);
                    dragManager.onDragStart(e.nativeEvent, dragData);
                }
            } catch (err) {
                console.warn('Obsidian dragManager error:', err);
            }
        }
    };

    // Drag counter for native dragEnter/dragLeave coordination
    const dragCounter = useRef(0);

    const handleNativeDrop = useCallback(
        async (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            e.stopPropagation();
            dragCounter.current = 0;
            setHightlight(false);

            // 1) Handle internal Obsidian drag (JSON data — file/folder moves)
            const jsonData = e.dataTransfer.getData('application/json');
            if (jsonData !== '') {
                try {
                    const dataJson = JSON.parse(jsonData);
                    const filePaths: string[] = dataJson['filePaths']
                        ? dataJson['filePaths']
                        : dataJson['filePath']
                            ? [dataJson['filePath']]
                            : [];

                    // File Drop (supports single or multi)
                    if (filePaths.length > 0) {
                        let successCount = 0;
                        for (const filePath of filePaths) {
                            const file = props.plugin.app.vault.getAbstractFileByPath(filePath);
                            if (file) {
                                const targetPath = normalizePath(
                                    props.folder.isRoot() ? file.name : `${props.folder.path}/${file.name}`
                                );
                                if (file.path === targetPath) {
                                    continue;
                                }
                                if (props.plugin.app.vault.getAbstractFileByPath(targetPath)) {
                                    new Notice(`File "${file.name}" already exists in the destination folder`);
                                    continue;
                                }
                                try {
                                    await props.plugin.app.fileManager.renameFile(file, targetPath);
                                    successCount++;
                                } catch (err: any) {
                                    console.error('Failed to move file', err);
                                    new Notice(`Failed to move file "${file.name}": ${err?.message || err}`);
                                }
                            } else {
                                new Notice(`Could not find file: ${filePath}`);
                            }
                        }
                        if (successCount > 1) {
                            new Notice(
                                `Moved ${successCount} files to ${props.folder.isRoot() ? 'root' : props.folder.name}`
                            );
                        }
                    }
                    // Folder Drop
                    else if (dataJson['folderPath']) {
                        const folderPath = dataJson.folderPath;
                        const folder = props.plugin.app.vault.getAbstractFileByPath(folderPath);
                        if (folder && folder instanceof TFolder) {
                            const isSelfOrChild =
                                props.folder.path === folder.path ||
                                props.folder.path.startsWith(folder.path + '/');
                            if (isSelfOrChild) {
                                new Notice("You can't move a folder under itself or its child");
                            } else {
                                const targetPath = normalizePath(
                                    props.folder.isRoot() ? folder.name : `${props.folder.path}/${folder.name}`
                                );
                                if (folder.path === targetPath) {
                                    // Dropped into parent where it already is
                                } else if (props.plugin.app.vault.getAbstractFileByPath(targetPath)) {
                                    new Notice(`Folder "${folder.name}" already exists in the destination folder`);
                                } else {
                                    try {
                                        await props.plugin.app.fileManager.renameFile(folder, targetPath);
                                    } catch (err: any) {
                                        console.error('Failed to move folder', err);
                                        new Notice(`Failed to move folder "${folder.name}": ${err?.message || err}`);
                                    }
                                }
                            }
                        } else {
                            new Notice('Could not find the folder');
                        }
                    }
                } catch (err) {
                    console.error('Error parsing drag and drop data', err);
                }
                e.dataTransfer.clearData();
                return;
            }

            // 2) Handle external file drops (File objects from OS)
            const files = Array.from(e.dataTransfer?.files || []);
            if (files.length > 0) {
                await Promise.all(
                    files.map(async (file) => {
                        try {
                            const arrayBuffer = await file.arrayBuffer();
                            const targetPath = normalizePath(
                                props.folder.isRoot() ? file.name : `${props.folder.path}/${file.name}`
                            );
                            await props.plugin.app.vault.adapter.writeBinary(targetPath, arrayBuffer);
                        } catch (err: any) {
                            console.error('Failed to write dropped file', err);
                            new Notice(`Failed to write file "${file.name}": ${err?.message || err}`);
                        }
                    })
                );
            }
        },
        [props.folder.path, props.folder.name, props.folder.isRoot, props.plugin]
    );


    // Consolidated dragEnter for the oz-folder-element
    const handleFolderDragEnter = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current++;
        setHightlight(true);
    }, []);

    const handleFolderDragLeave = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        dragCounter.current--;
        if (dragCounter.current <= 0) {
            dragCounter.current = 0;
            setHightlight(false);
        }
    }, []);

    return (
        <React.Fragment>
            <div
                style={{ ...props.style }}
                className="treeview"
                draggable={!Platform.isPhone}
                onDragStart={(e) => onFolderDragStart(e, props.folder)}>
                <div
                    className={'oz-folder-element' + (highlight ? ' drag-entered' : '') + (recentClassName ? ' ' + recentClassName : '')}
                    style={{ ...props.style, ...recentStyle }}
                    data-path={props.folder.path}
                    onDragEnter={handleFolderDragEnter}
                    onDragLeave={handleFolderDragLeave}
                    onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                    onDrop={handleNativeDrop}>

                    <div className="oz-folder-line">
                        <div className="oz-icon-div">
                            <Icon className="oz-folder-toggle" style={{ opacity: props.children ? 1 : 0.3 }} onClick={toggle} />
                        </div>

                        <div
                            className="oz-folder-block"
                            onClick={folderNameClickEvent}
                            onDoubleClick={folderNameDoubleClickEvent}
                            onContextMenu={folderContextMenuEvent}
                            {...longPressEvents}>
                            <div className="oz-folder-type" style={{ marginRight: props.type ? 10 : 0 }}>
                                {props.type}

                            </div>
                            <div
                                className={`oz-folder-name ${isFolderActive ? 'is-folder-active' : ''}${
                                    props.isRootFolder ? ' is-root-folder' : ''
                                }`}>
                                {props.content}{' '}
                                {props.plugin.settings.folderNote && props.folder.children.some((f) => f.name === `${props.folder.name}.md`) ? (
                                    <IoMdArrowDropright size={10} className="oz-folder-note-icon" />
                                ) : (
                                    ''
                                )}
                            </div>
                            {props.plugin.settings.folderCount && (
                                <div className="oz-folder-count">
                                    <span className="oz-nav-file-tag">{folderCount ? (open ? folderCount.open : folderCount.closed) : 0}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
            {/* Subfolders mount only while open (perf) — but as a SIBLING of oz-folder-element so recency
                backgrounds on the row element never bleed over nested children (restores fork markup) */}
            {props.children && open && <div className="oz-folder-contents">{props.children}</div>}
        </React.Fragment>
    );
}

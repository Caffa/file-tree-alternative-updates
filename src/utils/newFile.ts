import FileTreeAlternativePlugin from 'main';
import { TFile, TFolder, App, normalizePath, Notice, getFrontMatterInfo, Platform } from 'obsidian';
import { eventTypes, OZFile } from 'utils/types';
import { eventBus } from 'utils/eventBus';

export const openFile = (props: { file: { path: string }; app: App; newLeaf: boolean; leafBySplit?: boolean }) => {
    const { file, app, newLeaf, leafBySplit } = props;
    const fileToOpen = app.vault.getFileByPath(file.path);
    if (!fileToOpen) return;
    try {
        const leaf = app.workspace.getLeaf(newLeaf);
        const targetLeaf = leafBySplit ? app.workspace.createLeafBySplit(leaf, 'vertical') : leaf;
        app.workspace.setActiveLeaf(targetLeaf, {
            focus: true,
        });
        targetLeaf.openFile(fileToOpen, { eState: { focus: true } }).catch((e: any) => {
            console.warn('File Tree Alternative: openFile failed', e);
        });
        closeSidebarOnPhone(app);
    } catch (e) {
        console.warn('File Tree Alternative: openFile failed', e);
    }
};

// On phones the sidebar is a drawer covering the note, close it like the core file explorer does
export const closeSidebarOnPhone = (app: App) => {
    if (!Platform.isPhone) return;
    const { leftSplit, rightSplit } = app.workspace;
    for (const treeLeaf of app.workspace.getLeavesOfType('file-tree-view')) {
        const root = treeLeaf.getRoot();
        if (root === leftSplit) leftSplit.collapse();
        else if (root === rightSplit) rightSplit.collapse();
    }
};

/** Format a Date to 'YYYY-MM-DD hh:mm:ss' without external dependencies. */
function formatDateTime(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const h = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    return `${y}-${m}-${d} ${h}:${min}:${s}`;
}

export const getFileCreateString = (params: { plugin: FileTreeAlternativePlugin; fileName: string }): string => {
    const { plugin, fileName } = params;
    const parts: string[] = [];

    if (plugin.settings.createdYaml) {
        parts.push('---', `created: ${formatDateTime(new Date())}`, '---');
    }

    if (plugin.settings.fileNameIsHeader) {
        parts.push(`# ${fileName}`);
    }

    return parts.join('\n');
};

const hasTemplaterFolderTemplate = (app: App, folder: TFolder): boolean => {
    const templater = (app as any).plugins?.getPlugin?.('templater-obsidian');
    if (!templater?.settings?.folder_templates) return false;
    const folderPath = folder.path;
    return templater.settings.folder_templates.some((entry: any) => {
        const entryPath = typeof entry === 'string' ? entry : entry?.folder;
        return entryPath === folderPath;
    });
};

export const createNewMarkdownFile = async (plugin: FileTreeAlternativePlugin, folder: TFolder, newFileName: string, content?: string) => {
    try {
        const baseName = newFileName.replace(/\.md$/i, '');
        const dir = folder.isRoot() ? '' : folder.path + '/';
        const initialPath = normalizePath(`${dir}${baseName}.md`);

        let createContent = content ?? '';
        if (hasTemplaterFolderTemplate(plugin.app, folder) && createContent) {
            const fmInfo = getFrontMatterInfo(createContent);
            if (createContent.length > fmInfo.contentStart) {
                createContent = createContent.slice(0, fmInfo.contentStart);
            }
        }

        let newFile: TFile | null = null;
        for (let i = 0; i < 1000; i++) {
            const candidate = i === 0 ? initialPath : normalizePath(`${dir}${baseName} ${i}.md`);
            const existing = plugin.app.vault.getAbstractFileByPath(candidate);
            if (existing) continue;
            try {
                newFile = await plugin.app.vault.create(candidate, createContent);
                break;
            } catch (err: any) {
                // Race: something created the file between check and create; try next name.
                if (!/exists/i.test(String(err?.message ?? ''))) throw err;
            }
        }

        if (!newFile) {
            new Notice(`Failed to create file: could not find an available name for "${baseName}.md"`);
            return;
        }

        // Re-resolve by path before fallback/open; guard missing
        const resolvedFile = plugin.app.vault.getFileByPath(newFile.path);
        if (!resolvedFile) {
            new Notice(`Failed to create file: could not resolve "${newFile.path}"`);
            return;
        }
        newFile = resolvedFile;

        try {
            await plugin.app.workspace.openLinkText(newFile.path, '/', false);
        } catch {
            try {
                openFile({ file: newFile, app: plugin.app, newLeaf: false });
            } catch {}
        }
        eventBus.emit(eventTypes.activeFileChange, { filePath: newFile.path });
    } catch (error: any) {
        new Notice('Failed to create file: ' + (error?.message ?? String(error)));
    }
};

export const openFileInNewTab = (app: App, file: OZFile) => {
    openFile({ file: file, app: app, newLeaf: true });
};

export const openFileInNewTabGroup = (app: App, file: OZFile) => {
    openFile({ file: file, app: app, newLeaf: false, leafBySplit: true });
};

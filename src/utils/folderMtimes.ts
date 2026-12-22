/**
 * Pure helpers for the fork-local recent-folder mtime map (folder tree "Recently Modified" sort).
 * No Obsidian imports so the logic is unit-testable in plain Node.
 */

/** Folder path plus every ancestor up to and including the vault root '/'. */
function ancestorChain(folderPath: string): string[] {
    const chain: string[] = [];
    let p = folderPath;
    while (p && p !== '/') {
        chain.push(p);
        const slash = p.lastIndexOf('/');
        p = slash === -1 ? '' : p.substring(0, slash);
    }
    chain.push('/');
    return chain;
}

/**
 * Build a folder mtime map from file stats on cold start (seed scan).
 * Each file contributes its mtime to its parent folder and every ancestor (max wins).
 */
export function seedFolderMtimesFromFiles(files: Array<{ path: string; mtime: number }>): Map<string, number> {
    const map = new Map<string, number>();
    for (const file of files) {
        const slash = file.path.lastIndexOf('/');
        const parentPath = slash === -1 ? '' : file.path.substring(0, slash);
        for (const p of ancestorChain(parentPath)) {
            const current = map.get(p);
            if (current === undefined || file.mtime > current) {
                map.set(p, file.mtime);
            }
        }
    }
    return map;
}

/** Raise folderPath and every ancestor to mtime (never lowers an existing higher value). */
export function propagateMtimeUp(map: Map<string, number>, folderPath: string, mtime: number): void {
    for (const p of ancestorChain(folderPath)) {
        const current = map.get(p);
        if (current === undefined || mtime > current) {
            map.set(p, mtime);
        }
    }
}

/**
 * Recompute startFolderPath and every ancestor from live subtree maxima after a delete.
 * Sets the entry when the subtree still has files; deletes it when emptied.
 */
export function recomputeFolderChainForDelete(
    map: Map<string, number>,
    startFolderPath: string,
    subtreeMax: (folderPath: string) => number
): void {
    for (const p of ancestorChain(startFolderPath)) {
        const m = subtreeMax(p);
        if (m > 0) {
            map.set(p, m);
        } else {
            map.delete(p);
        }
    }
}

/** Delete a folder's entry and every nested descendant key ('folderPath/' prefix) from the map. */
export function deleteFolderMtimeSubtree(map: Map<string, number>, folderPath: string): void {
    if (!folderPath || folderPath === '/') return;
    map.delete(folderPath);
    const prefix = folderPath + '/';
    for (const [key] of map) {
        if (key.startsWith(prefix)) {
            map.delete(key);
        }
    }
}

/**
 * Move oldPath and all nested keys under it to newPath, preserving stored values.
 * Deletes old keys first so a stale newPath key cannot collide with a moved entry,
 * then purges stale newPath descendants that the move did not carry over.
 */
export function remapFolderMtimesForRename(map: Map<string, number>, oldPath: string, newPath: string): void {
    if (!oldPath || !newPath || oldPath === '/' || newPath === '/' || oldPath === newPath) return;
    const prefix = oldPath + '/';
    const moved: Array<[string, number]> = [];
    for (const [key, value] of map) {
        if (key === oldPath) {
            moved.push([newPath, value]);
        } else if (key.startsWith(prefix)) {
            moved.push([newPath + key.substring(oldPath.length), value]);
        }
    }
    if (moved.length === 0) return;
    for (const [key] of map) {
        if (key === oldPath || key.startsWith(prefix)) {
            map.delete(key);
        }
    }
    const movedKeys = new Set<string>();
    for (const [key, value] of moved) {
        map.set(key, value);
        movedKeys.add(key);
    }
    // Drop crash-origin remnants under the new path that the move did not produce
    const newPrefix = newPath + '/';
    for (const [key] of map) {
        if (key.startsWith(newPrefix) && !movedKeys.has(key)) {
            map.delete(key);
        }
    }
}

import type { DiffFileSummary } from './types';

export interface TreeDirNode {
  /** Full directory path from repo root, e.g. "internal/database/sql" */
  path: string;
  /** Display name (may be compacted like "a/b" when a has only one child dir and no files) */
  name: string;
  dirs: TreeDirNode[];
  files: DiffFileSummary[];
  totalFiles: number;
}

export interface FileTreeRoot {
  dirs: TreeDirNode[];
  files: DiffFileSummary[];
}

interface MutableNode {
  path: string;
  name: string;
  dirMap: Map<string, MutableNode>;
  files: DiffFileSummary[];
}

function finalizeAndCompact(node: MutableNode): TreeDirNode {
  const dirs = Array.from(node.dirMap.values())
    .map(finalizeAndCompact)
    .sort((a, b) => a.name.localeCompare(b.name));

  const files = [...node.files].sort((a, b) => {
    const baseA = a.path.slice(a.path.lastIndexOf('/') + 1);
    const baseB = b.path.slice(b.path.lastIndexOf('/') + 1);
    return baseA.localeCompare(baseB);
  });

  // Compact single-child directory chains (VS Code / GitHub Explorer style)
  if (files.length === 0 && dirs.length === 1) {
    const only = dirs[0];
    return {
      path: only.path,
      name: `${node.name}/${only.name}`,
      dirs: only.dirs,
      files: only.files,
      totalFiles: only.totalFiles,
    };
  }

  const totalFiles =
    files.length + dirs.reduce((acc, child) => acc + child.totalFiles, 0);

  return {
    path: node.path,
    name: node.name,
    dirs,
    files,
    totalFiles,
  };
}

/**
 * Build a hierarchical nested file tree with single-child directory compaction.
 */
export function buildFileTree(files: DiffFileSummary[]): FileTreeRoot {
  const root: MutableNode = {
    path: '',
    name: '',
    dirMap: new Map(),
    files: [],
  };

  for (const file of files) {
    const parts = file.path.split('/').filter(Boolean);
    if (parts.length <= 1) {
      root.files.push(file);
      continue;
    }

    let cursor = root;
    let curPath = '';
    for (let i = 0; i < parts.length - 1; i++) {
      const seg = parts[i];
      curPath = curPath ? `${curPath}/${seg}` : seg;
      let child = cursor.dirMap.get(seg);
      if (!child) {
        child = {
          path: curPath,
          name: seg,
          dirMap: new Map(),
          files: [],
        };
        cursor.dirMap.set(seg, child);
      }
      cursor = child;
    }
    cursor.files.push(file);
  }

  const dirs = Array.from(root.dirMap.values())
    .map(finalizeAndCompact)
    .sort((a, b) => a.name.localeCompare(b.name));

  const rootFiles = [...root.files].sort((a, b) => a.path.localeCompare(b.path));

  return { dirs, files: rootFiles };
}

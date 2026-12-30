import React, { useMemo, useState } from 'react';
import { buildFileTree, type TreeDirNode } from '../../../src/fileTree';
import type { DiffFileSummary, FileStatus } from '../../../src/types';
import type { Messages } from '../utils/i18n';
import { ChevronIcon, FilterIcon, FolderIcon } from './Icons';

interface FileSidebarProps {
  files: DiffFileSummary[];
  selectedPath: string | null;
  grouped: boolean;
  filterText: string;
  statusFilter: Set<FileStatus>;
  t: Messages;
  onSelectFile: (file: DiffFileSummary) => void;
  onFilterTextChange: (text: string) => void;
  onToggleStatusFilter: (status: FileStatus) => void;
}

function baseName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx < 0 ? filePath : filePath.slice(idx + 1);
}

export const FileSidebar: React.FC<FileSidebarProps> = ({
  files,
  selectedPath,
  grouped,
  filterText,
  statusFilter,
  t,
  onSelectFile,
  onFilterTextChange,
  onToggleStatusFilter,
}) => {
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(new Set());

  const tree = useMemo(() => buildFileTree(files), [files]);

  const toggleDir = (dirPath: string) => {
    setCollapsedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(dirPath)) next.delete(dirPath);
      else next.add(dirPath);
      return next;
    });
  };

  const renderFileRow = (file: DiffFileSummary, depth: number, showFullPath: boolean) => {
    const active = file.path === selectedPath;
    const indentPx = showFullPath ? 8 : depth * 14 + 10;
    return (
      <button
        key={file.path}
        type="button"
        className={`file-row ${active ? 'is-active' : ''}`}
        style={{ paddingLeft: indentPx }}
        onClick={() => onSelectFile(file)}
        data-tip={file.oldPath ? `${file.oldPath} → ${file.path}` : file.path}
      >
        <span className={`status-badge status-${file.status.toLowerCase()}`}>{file.status}</span>
        <span className="file-row-body">
          <span className="file-row-name">{showFullPath ? file.path : baseName(file.path)}</span>
          {file.oldPath && (
            <span className="file-row-rename">{t.renamedFrom(file.oldPath)}</span>
          )}
        </span>
        <span className="file-row-stats">
          {file.binary ? (
            <span className="stat-bin">BIN</span>
          ) : (
            <>
              {file.additions > 0 && <span className="stat-add">+{file.additions}</span>}
              {file.deletions > 0 && <span className="stat-del">-{file.deletions}</span>}
            </>
          )}
        </span>
      </button>
    );
  };

  const renderDirNode = (node: TreeDirNode, depth: number): React.ReactNode => {
    const collapsed = collapsedDirs.has(node.path);
    const indentPx = depth * 14 + 6;
    return (
      <div key={node.path} className="tree-node">
        <button
          type="button"
          className="dir-header"
          style={{ paddingLeft: indentPx }}
          onClick={() => toggleDir(node.path)}
          data-tip={t.dirTip(node.path, node.totalFiles)}
        >
          <ChevronIcon direction={collapsed ? 'right' : 'down'} size={11} />
          <FolderIcon size={13} />
          <span className="dir-name">{node.name}</span>
          <span className="dir-count">{node.totalFiles}</span>
        </button>

        {!collapsed && (
          <div className="tree-children" style={{ ['--tree-guide-x' as string]: `${indentPx + 5}px` }}>
            {node.dirs.map((sub) => renderDirNode(sub, depth + 1))}
            {node.files.map((file) => renderFileRow(file, depth + 1, false))}
          </div>
        )}
      </div>
    );
  };

  const statusChips: FileStatus[] = ['A', 'M', 'D', 'R'];

  return (
    <aside className="sidebar">
      <div className="sidebar-list">
        {files.length === 0 ? (
          <div className="sidebar-empty">{t.noFilesMatchFilter}</div>
        ) : grouped ? (
          <div className="tree-root">
            {tree.dirs.map((d) => renderDirNode(d, 0))}
            {tree.files.length > 0 && (
              <div className={tree.dirs.length > 0 ? 'tree-root-files' : ''}>
                {tree.files.map((f) => renderFileRow(f, 0, false))}
              </div>
            )}
          </div>
        ) : (
          <div className="dir-group">
            {files.map((f) => renderFileRow(f, 0, true))}
          </div>
        )}
      </div>

      <div className="sidebar-footer">
        <div className="filter-input-wrap">
          <FilterIcon size={13} />
          <input
            type="text"
            className="filter-input"
            placeholder={t.filterFileName}
            value={filterText}
            onChange={(e) => onFilterTextChange(e.target.value)}
          />
          {filterText && (
            <button
              type="button"
              className="filter-clear"
              onClick={() => onFilterTextChange('')}
              data-tip={t.clearFilter}
              data-tip-pos="top"
            >
              ×
            </button>
          )}
        </div>
        <div className="status-filter-pills">
          {statusChips.map((st) => {
            const on = statusFilter.has(st);
            return (
              <button
                key={st}
                type="button"
                className={`status-filter-pill status-${st.toLowerCase()} ${on ? 'is-on' : ''}`}
                onClick={() => onToggleStatusFilter(st)}
                data-tip={t.statusFilterTip[st]}
                data-tip-pos="top"
              >
                {st}
              </button>
            );
          })}
        </div>
      </div>
    </aside>
  );
};

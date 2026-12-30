import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  buildCompactHunks,
  describeLineRange,
  formatAgentFileDiff,
  formatAgentHunk,
  formatAgentLines,
  type AgentFormatMeta,
  type CompactHunk,
  type CompactLine,
} from '../../../src/compactDiff';
import type { DiffFileSummary, FileDiffPayload } from '../../../src/types';
import { formatVisibleWhitespace, tokenizeLine } from '../utils/highlight';
import type { Messages } from '../utils/i18n';
import { ChevronIcon, CopyIcon, OpenExternalIcon } from './Icons';

export type CompactScope = 'all' | 'single';

interface CompactSelection {
  filePath: string;
  oldPath?: string;
  anchorIdx: number;
  focusIdx: number;
}

interface CompactDiffViewProps {
  files: DiffFileSummary[];
  selectedPath: string | null;
  singleDiff: FileDiffPayload | null;
  singleLoading: boolean;
  batchDiffs: Map<string, FileDiffPayload>;
  batchLoading: boolean;
  totalFilteredCount: number;
  loadedBatchCount: number;
  scope: CompactScope;
  contextLines: number;
  wordWrap: boolean;
  showWhitespace: boolean;
  scrollSignal: number;
  formatMeta: AgentFormatMeta;
  t: Messages;
  onScopeChange: (scope: CompactScope) => void;
  onContextLinesChange: (n: number) => void;
  onLoadMore: () => void;
  onOpenFile: (path: string) => void;
  onSelectFile: (file: DiffFileSummary) => void;
}

function baseName(filePath: string): string {
  const idx = filePath.lastIndexOf('/');
  return idx < 0 ? filePath : filePath.slice(idx + 1);
}

const CompactCodeText: React.FC<{
  text: string;
  language: string;
  kind: 'context' | 'add' | 'delete';
  spans?: Array<{ text: string; changed: boolean }>;
  showWhitespace: boolean;
}> = React.memo(({ text, language, kind, spans, showWhitespace }) => {
  const tokens = useMemo(() => tokenizeLine(text, language, spans), [text, language, spans]);
  if (text.length === 0) {
    return <span className="code-empty">{'\u200B'}</span>;
  }
  return (
    <>
      {tokens.map((tok, i) => {
        const display = showWhitespace ? formatVisibleWhitespace(tok.text) : tok.text;
        const wordClass = tok.changed
          ? kind === 'delete'
            ? 'word-hit-del'
            : kind === 'add'
              ? 'word-hit-add'
              : ''
          : '';
        const cls = [tok.synClass, wordClass].filter(Boolean).join(' ');
        return cls ? (
          <span key={i} className={cls}>
            {display}
          </span>
        ) : (
          <React.Fragment key={i}>{display}</React.Fragment>
        );
      })}
    </>
  );
});

const CompactFileCard: React.FC<{
  summary: DiffFileSummary;
  diff: FileDiffPayload | undefined;
  contextLines: number;
  showWhitespace: boolean;
  collapsed: boolean;
  highlighted: boolean;
  formatMeta: AgentFormatMeta;
  selectionRange: [number, number] | null;
  t: Messages;
  onToggleCollapse: () => void;
  onOpenFile: (path: string) => void;
  onClickHeader?: () => void;
  onLineMouseDown: (filePath: string, oldPath: string | undefined, flatIdx: number, shiftKey: boolean) => void;
  onLineMouseEnter: (filePath: string, flatIdx: number) => void;
}> = React.memo(
  ({
    summary,
    diff,
    contextLines,
    showWhitespace,
    collapsed,
    highlighted,
    formatMeta,
    selectionRange,
    t,
    onToggleCollapse,
    onOpenFile,
    onClickHeader,
    onLineMouseDown,
    onLineMouseEnter,
  }) => {
    const [copiedFile, setCopiedFile] = useState(false);
    const [copiedHunkId, setCopiedHunkId] = useState<string | null>(null);

    const hunks = useMemo(() => {
      if (!diff || diff.binary || diff.tooLarge) return [];
      return buildCompactHunks(diff, contextLines);
    }, [diff, contextLines]);

    const handleCopyFile = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!diff) return;
      const text = formatAgentFileDiff(diff, contextLines, formatMeta);
      void navigator.clipboard?.writeText(text);
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1400);
    };

    const handleCopyHunk = (e: React.MouseEvent, hunk: CompactHunk) => {
      e.stopPropagation();
      if (!diff) return;
      const text = formatAgentHunk(diff, hunk, formatMeta);
      void navigator.clipboard?.writeText(text);
      setCopiedHunkId(hunk.id);
      window.setTimeout(() => {
        setCopiedHunkId((cur) => (cur === hunk.id ? null : cur));
      }, 1400);
    };

    let runningFlatIdx = 0;

    return (
      <article
        className={`compact-card ${highlighted ? 'is-selected' : ''}`}
        data-compact-file={summary.path}
      >
        <header
          className="compact-card-header"
          onClick={() => {
            onToggleCollapse();
            onClickHeader?.();
          }}
        >
          <div className="compact-card-title">
            <ChevronIcon direction={collapsed ? 'right' : 'down'} size={12} />
            <span className={`status-badge status-${summary.status.toLowerCase()}`}>
              {summary.status}
            </span>
            <span className="compact-card-path" title={summary.path}>
              {summary.oldPath ? `${summary.oldPath} → ${summary.path}` : summary.path}
            </span>
          </div>

          <div className="compact-card-actions">
            <span className="file-row-stats">
              {summary.binary ? (
                <span className="stat-bin">BIN</span>
              ) : (
                <>
                  {summary.additions > 0 && (
                    <span className="stat-add">+{summary.additions}</span>
                  )}
                  {summary.deletions > 0 && (
                    <span className="stat-del">-{summary.deletions}</span>
                  )}
                </>
              )}
            </span>
            {diff && !diff.binary && !diff.tooLarge && (
              <button
                type="button"
                className="compact-action-btn"
                onClick={handleCopyFile}
                data-tip={t.tipCopyFilePatch}
              >
                <CopyIcon size={12} />
                <span>{copiedFile ? t.copied : t.copy}</span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn-subtle"
              onClick={(e) => {
                e.stopPropagation();
                onOpenFile(summary.path);
              }}
              data-tip={t.tipOpenInEditor}
            >
              <OpenExternalIcon size={12} />
            </button>
          </div>
        </header>

        {!collapsed && (
          <div className="compact-card-body">
            {!diff ? (
              <div className="compact-note">{t.loadingDiff}</div>
            ) : diff.binary ? (
              <div className="compact-note">{t.binaryFileChanged}</div>
            ) : diff.tooLarge ? (
              <div className="compact-note">{t.fileTooLarge}</div>
            ) : hunks.length === 0 ? (
              <div className="compact-note">
                {diff.status === 'R' && diff.oldPath
                  ? t.renamedNoChangesShort(diff.oldPath)
                  : t.noTextChanges}
              </div>
            ) : (
              <div className="compact-hunks">
                {hunks.map((h) => {
                  const isHunkCopied = copiedHunkId === h.id;
                  return (
                    <div key={h.id} className="compact-hunk">
                      <div className="compact-hunk-header">
                        <span className="compact-hunk-range">{h.header}</span>
                        <button
                          type="button"
                          className="hunk-copy-btn"
                          onClick={(e) => handleCopyHunk(e, h)}
                          data-tip={t.tipCopyHunk}
                        >
                          <CopyIcon size={11} />
                          <span>{isHunkCopied ? t.copied : t.copyHunk}</span>
                        </button>
                      </div>
                      {h.lines.map((line, li) => {
                        const myIdx = runningFlatIdx++;
                        const isSelected =
                          selectionRange !== null &&
                          myIdx >= selectionRange[0] &&
                          myIdx <= selectionRange[1];
                        return (
                          <div
                            key={`${h.id}-${li}`}
                            data-sel-file={summary.path}
                            data-sel-old-path={summary.oldPath ?? ''}
                            data-sel-idx={myIdx}
                            className={`compact-row compact-row-${line.kind} ${isSelected ? 'is-line-selected' : ''}`}
                          >
                            <button
                              type="button"
                              className="compact-lnum compact-lnum-btn"
                              onMouseDown={(e) => {
                                if (e.button !== 0) return;
                                e.preventDefault();
                                e.stopPropagation();
                                onLineMouseDown(summary.path, summary.oldPath, myIdx, e.shiftKey);
                              }}
                              onMouseEnter={() => onLineMouseEnter(summary.path, myIdx)}
                              data-tip={t.tipSelectLine}
                            >
                              {line.kind === 'delete'
                                ? (line.leftLine ?? '')
                                : (line.rightLine ?? line.leftLine ?? '')}
                            </button>
                            <span className={`compact-sign compact-sign-${line.kind}`}>
                              {line.kind === 'add' ? '+' : line.kind === 'delete' ? '-' : ' '}
                            </span>
                            <span className="code-cell">
                              <CompactCodeText
                                text={line.text}
                                language={diff.language}
                                kind={line.kind}
                                spans={line.spans}
                                showWhitespace={showWhitespace}
                              />
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </article>
    );
  },
);

export const CompactDiffView: React.FC<CompactDiffViewProps> = ({
  files,
  selectedPath,
  singleDiff,
  singleLoading,
  batchDiffs,
  batchLoading,
  totalFilteredCount,
  loadedBatchCount,
  scope,
  contextLines,
  wordWrap,
  showWhitespace,
  scrollSignal,
  formatMeta,
  t,
  onScopeChange,
  onContextLinesChange,
  onLoadMore,
  onOpenFile,
  onSelectFile,
}) => {
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(new Set());
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedSelection, setCopiedSelection] = useState(false);
  const [selection, setSelection] = useState<CompactSelection | null>(null);
  const [textSelection, setTextSelection] = useState<CompactSelection | null>(null);
  const isDraggingLinesRef = useRef(false);
  const feedRef = useRef<HTMLDivElement>(null);

  // Clear selections if context lines or scope change (flat indices shift)
  useEffect(() => {
    setSelection(null);
    setTextSelection(null);
  }, [contextLines, scope, formatMeta.baseBranch, formatMeta.headBranch, formatMeta.mode]);

  // Stop line-number drag sweep on mouseup anywhere
  useEffect(() => {
    const stopDrag = () => {
      isDraggingLinesRef.current = false;
    };
    window.addEventListener('mouseup', stopDrag);
    return () => window.removeEventListener('mouseup', stopDrag);
  }, []);

  // Detect native mouse text-drag selection over code blocks in Compact feed
  useEffect(() => {
    const resolveRowEl = (node: Node | null): HTMLElement | null => {
      if (!node) return null;
      const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement);
      return el?.closest<HTMLElement>('[data-sel-file][data-sel-idx]') ?? null;
    };

    const syncFromDomSelection = (ev?: Event) => {
      if (isDraggingLinesRef.current) return;
      const evTarget = ev?.target as HTMLElement | null;
      if (evTarget?.closest?.('.selection-float-bar')) return;
      const root = feedRef.current;
      const sel = window.getSelection();
      if (!root || !sel || sel.isCollapsed || !sel.toString().trim()) {
        setTextSelection(null);
        return;
      }
      const startRow = resolveRowEl(sel.anchorNode);
      const endRow = resolveRowEl(sel.focusNode);
      if (!startRow || !endRow || !root.contains(startRow) || !root.contains(endRow)) {
        setTextSelection(null);
        return;
      }
      const fileA = startRow.getAttribute('data-sel-file');
      const fileB = endRow.getAttribute('data-sel-file');
      if (!fileA || fileA !== fileB) {
        setTextSelection(null);
        return;
      }
      const idxA = Number.parseInt(startRow.getAttribute('data-sel-idx') ?? '', 10);
      const idxB = Number.parseInt(endRow.getAttribute('data-sel-idx') ?? '', 10);
      if (Number.isNaN(idxA) || Number.isNaN(idxB)) {
        setTextSelection(null);
        return;
      }
      const oldPath = startRow.getAttribute('data-sel-old-path') || undefined;
      setCopiedSelection(false);
      setTextSelection({ filePath: fileA, oldPath, anchorIdx: idxA, focusIdx: idxB });
    };

    document.addEventListener('mouseup', syncFromDomSelection);
    document.addEventListener('keyup', syncFromDomSelection);
    return () => {
      document.removeEventListener('mouseup', syncFromDomSelection);
      document.removeEventListener('keyup', syncFromDomSelection);
    };
  }, []);

  // Scroll to selected file card in 'all' mode when sidebar item is clicked
  useEffect(() => {
    if (scope !== 'all' || !selectedPath || !feedRef.current) return;
    setCollapsedPaths((prev) => {
      if (!prev.has(selectedPath)) return prev;
      const next = new Set(prev);
      next.delete(selectedPath);
      return next;
    });
    const el = feedRef.current.querySelector<HTMLElement>(
      `[data-compact-file="${CSS.escape(selectedPath)}"]`,
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [selectedPath, scrollSignal, scope]);

  const toggleCollapse = (filePath: string) => {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(filePath)) next.delete(filePath);
      else next.add(filePath);
      return next;
    });
  };

  const visibleFiles = useMemo(() => {
    if (scope === 'single') {
      const found = files.find((f) => f.path === selectedPath) ?? files[0];
      return found ? [found] : [];
    }
    return files.slice(0, loadedBatchCount);
  }, [scope, files, selectedPath, loadedBatchCount]);

  const getDiffForFile = useCallback(
    (filePath: string): FileDiffPayload | undefined => {
      if (scope === 'single') {
        return singleDiff && singleDiff.path === filePath ? singleDiff : batchDiffs.get(filePath);
      }
      return (
        batchDiffs.get(filePath) ??
        (singleDiff && singleDiff.path === filePath ? singleDiff : undefined)
      );
    },
    [scope, singleDiff, batchDiffs],
  );

  const activeSelection = textSelection ?? selection;

  const selectedLinesInfo = useMemo<{
    lines: CompactLine[];
    rangeLabel: string;
    filePath: string;
    oldPath?: string;
  } | null>(() => {
    if (!activeSelection) return null;
    const diff = getDiffForFile(activeSelection.filePath);
    if (!diff || diff.binary || diff.tooLarge) return null;
    const flatLines = buildCompactHunks(diff, contextLines).flatMap((h) => h.lines);
    const start = Math.max(0, Math.min(activeSelection.anchorIdx, activeSelection.focusIdx));
    const end = Math.min(
      flatLines.length - 1,
      Math.max(activeSelection.anchorIdx, activeSelection.focusIdx),
    );
    if (start > end || flatLines.length === 0) return null;
    const slice = flatLines.slice(start, end + 1);
    const range = describeLineRange(slice);
    return {
      lines: slice,
      rangeLabel: range
        ? `${baseName(activeSelection.filePath)}:${range}`
        : baseName(activeSelection.filePath),
      filePath: activeSelection.filePath,
      oldPath: activeSelection.oldPath,
    };
  }, [activeSelection, getDiffForFile, contextLines]);

  const handleLineMouseDown = useCallback(
    (filePath: string, oldPath: string | undefined, flatIdx: number, shiftKey: boolean) => {
      window.getSelection()?.removeAllRanges();
      setTextSelection(null);
      setCopiedSelection(false);
      isDraggingLinesRef.current = true;
      setSelection((prev) => {
        if (shiftKey && prev && prev.filePath === filePath) {
          return { ...prev, focusIdx: flatIdx };
        }
        if (
          !shiftKey &&
          prev &&
          prev.filePath === filePath &&
          prev.anchorIdx === flatIdx &&
          prev.focusIdx === flatIdx
        ) {
          isDraggingLinesRef.current = false;
          return null;
        }
        return { filePath, oldPath, anchorIdx: flatIdx, focusIdx: flatIdx };
      });
    },
    [],
  );

  const handleLineMouseEnter = useCallback((filePath: string, flatIdx: number) => {
    if (!isDraggingLinesRef.current) return;
    setSelection((prev) => {
      if (!prev || prev.filePath !== filePath) return prev;
      return prev.focusIdx === flatIdx ? prev : { ...prev, focusIdx: flatIdx };
    });
  }, []);

  const clearAllSelections = useCallback(() => {
    setSelection(null);
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const handleCopySelection = useCallback(() => {
    if (!selectedLinesInfo) return;
    const text = formatAgentLines({
      path: selectedLinesInfo.filePath,
      oldPath: selectedLinesInfo.oldPath,
      lines: selectedLinesInfo.lines,
      meta: formatMeta,
    });
    void navigator.clipboard?.writeText(text);
    setCopiedSelection(true);
    window.setTimeout(() => setCopiedSelection(false), 1500);
  }, [selectedLinesInfo, formatMeta]);

  // Escape clears selection; Cmd/Ctrl+C copies selected lines if no browser text selection
  useEffect(() => {
    if (!selectedLinesInfo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearAllSelections();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c') {
        const nativeSel = window.getSelection()?.toString() ?? '';
        if (!nativeSel) {
          e.preventDefault();
          handleCopySelection();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedLinesInfo, handleCopySelection, clearAllSelections]);

  const allCollapsed =
    visibleFiles.length > 0 && visibleFiles.every((f) => collapsedPaths.has(f.path));

  const toggleCollapseAll = () => {
    if (allCollapsed) {
      setCollapsedPaths(new Set());
    } else {
      setCollapsedPaths(new Set(visibleFiles.map((f) => f.path)));
    }
  };

  const handleCopyAll = () => {
    const patches: string[] = [];
    for (const f of visibleFiles) {
      const d = getDiffForFile(f.path);
      if (d && !d.binary && !d.tooLarge) {
        patches.push(formatAgentFileDiff(d, contextLines, formatMeta));
      }
    }
    if (patches.length === 0) return;
    void navigator.clipboard?.writeText(patches.join('\n\n'));
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1500);
  };

  const remaining = Math.max(0, totalFilteredCount - loadedBatchCount);

  return (
    <div className={`diff-shell compact-shell ${wordWrap ? 'is-wrapped' : ''}`}>
      <div className="compact-toolbar">
        <div className="compact-toolbar-left">
          <div className="pill-segmented" role="group" aria-label="Compact diff scope">
            <button
              type="button"
              className={`pill-seg-btn ${scope === 'all' ? 'is-active' : ''}`}
              onClick={() => onScopeChange('all')}
            >
              {t.allFiles(totalFilteredCount)}
            </button>
            <button
              type="button"
              className={`pill-seg-btn ${scope === 'single' ? 'is-active' : ''}`}
              onClick={() => onScopeChange('single')}
            >
              {t.currentFile}
            </button>
          </div>

          <div className="context-control">
            <span className="context-label">{t.contextLabel}</span>
            {[0, 3, 8].map((n) => (
              <button
                key={n}
                type="button"
                className={`context-chip ${contextLines === n ? 'is-active' : ''}`}
                onClick={() => onContextLinesChange(n)}
                data-tip={n === 0 ? t.tipContextZero : t.tipContextN(n)}
                data-tip-pos="bottom"
              >
                {n === 0 ? '0' : `${n}`}
              </button>
            ))}
          </div>
        </div>

        <div className="compact-toolbar-right">
          {scope === 'all' && visibleFiles.length > 1 && (
            <button
              type="button"
              className="compact-action-btn"
              onClick={toggleCollapseAll}
              data-tip={allCollapsed ? t.tipExpandAll : t.tipCollapseAll}
              data-tip-pos="bottom"
            >
              {allCollapsed ? t.expandAll : t.collapseAll}
            </button>
          )}
          <button
            type="button"
            className="compact-action-btn"
            onClick={handleCopyAll}
            data-tip={t.tipCopyAllPatch}
            data-tip-pos="bottom"
          >
            <CopyIcon size={12} />
            <span>{copiedAll ? t.copiedPatch : t.copyPatch}</span>
          </button>
        </div>
      </div>

      <div className="compact-feed" ref={feedRef}>
        {scope === 'single' && singleLoading ? (
          <div className="empty-pane">{t.loadingDiff}</div>
        ) : visibleFiles.length === 0 ? (
          <div className="empty-pane">{t.noChangedFiles}</div>
        ) : (
          <>
            {visibleFiles.map((f) => {
              const d = getDiffForFile(f.path);
              const selRange: [number, number] | null =
                selection && selection.filePath === f.path
                  ? [
                      Math.min(selection.anchorIdx, selection.focusIdx),
                      Math.max(selection.anchorIdx, selection.focusIdx),
                    ]
                  : null;
              return (
                <CompactFileCard
                  key={f.path}
                  summary={f}
                  diff={d}
                  contextLines={contextLines}
                  showWhitespace={showWhitespace}
                  collapsed={collapsedPaths.has(f.path)}
                  highlighted={scope === 'all' && f.path === selectedPath}
                  formatMeta={formatMeta}
                  selectionRange={selRange}
                  t={t}
                  onToggleCollapse={() => toggleCollapse(f.path)}
                  onOpenFile={onOpenFile}
                  onClickHeader={() => onSelectFile(f)}
                  onLineMouseDown={handleLineMouseDown}
                  onLineMouseEnter={handleLineMouseEnter}
                />
              );
            })}

            {scope === 'all' && batchLoading && (
              <div className="compact-load-more">{t.loadingDiffs}</div>
            )}

            {scope === 'all' && !batchLoading && remaining > 0 && (
              <div className="compact-load-more">
                <button type="button" className="load-more-btn" onClick={onLoadMore}>
                  {t.loadMoreFiles(remaining)}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {selectedLinesInfo && (
        <div
          className="selection-float-bar"
          onMouseDown={(e) => e.preventDefault()}
        >
          <span className="selection-float-label">
            {t.selectionSummary(selectedLinesInfo.lines.length, selectedLinesInfo.rangeLabel)}
          </span>
          <button
            type="button"
            className="selection-float-primary"
            onClick={handleCopySelection}
          >
            <CopyIcon size={12} />
            <span>{copiedSelection ? t.copied : t.copyForAgent}</span>
          </button>
          <button
            type="button"
            className="selection-float-clear"
            onClick={clearAllSelections}
          >
            {t.clearSelection}
          </button>
        </div>
      )}
    </div>
  );
};

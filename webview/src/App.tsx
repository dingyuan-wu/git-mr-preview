import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CompareMode,
  CompareSummary,
  DiffFileSummary,
  FileDiffPayload,
  FileStatus,
  InitPayload,
  Locale,
} from '../../src/types';
import { BranchPicker } from './components/BranchPicker';
import { CommitsView } from './components/CommitsView';
import { CompactDiffView, type CompactScope } from './components/CompactDiffView';
import { DiffView, type DiffViewMode } from './components/DiffView';
import { FileSidebar } from './components/FileSidebar';
import { TooltipLayer } from './components/TooltipLayer';
import {
  ChevronIcon,
  CommitsIcon,
  CompactDiffIcon,
  FileIcon,
  FoldIcon,
  RefreshIcon,
  SidebarIcon,
  SplitViewIcon,
  SwapIcon,
  TreeToggleIcon,
  UnifiedViewIcon,
  WhitespaceIcon,
  WrapIcon,
} from './components/Icons';
import { getMessages } from './utils/i18n';
import { getVsCodeApi, onExtensionMessage } from './utils/vscodeApi';

type TopSection = 'files' | 'commits';
type LayoutMode = DiffViewMode | 'compact';

const BATCH_PAGE_SIZE = 35;

export const App: React.FC = () => {
  const api = useMemo(() => getVsCodeApi(), []);

  const [init, setInit] = useState<InitPayload | null>(null);
  const [locale, setLocale] = useState<Locale>('zh');
  const [baseBranch, setBaseBranch] = useState('');
  const [headBranch, setHeadBranch] = useState('');
  const [mode, setMode] = useState<CompareMode>('three-dot');
  const t = useMemo(() => getMessages(locale), [locale]);

  const [summary, setSummary] = useState<CompareSummary | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileDiff, setFileDiff] = useState<FileDiffPayload | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(true);
  const [loadingFile, setLoadingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [topSection, setTopSection] = useState<TopSection>('files');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [compactScope, setCompactScope] = useState<CompactScope>('all');
  const [compactContext, setCompactContext] = useState<number>(3);
  const [batchDiffs, setBatchDiffs] = useState<Map<string, FileDiffPayload>>(new Map());
  const [batchLoading, setBatchLoading] = useState(false);
  const [loadedBatchCount, setLoadedBatchCount] = useState(BATCH_PAGE_SIZE);
  const [scrollSignal, setScrollSignal] = useState(0);
  const batchReqIdRef = useRef(0);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(276);
  const [grouped, setGrouped] = useState(true);
  const [filterText, setFilterText] = useState('');
  const [statusFilter, setStatusFilter] = useState<Set<FileStatus>>(new Set());

  const [foldUnchanged, setFoldUnchanged] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [showWhitespace, setShowWhitespace] = useState(false);
  const [activeHunkIndex, setActiveHunkIndex] = useState(0);

  const summaryRef = useRef<CompareSummary | null>(null);
  summaryRef.current = summary;

  const requestFileDiff = useCallback(
    (file: DiffFileSummary, currentSummary: CompareSummary) => {
      setSelectedPath(file.path);
      setLoadingFile(true);
      setActiveHunkIndex(0);
      api.postMessage({
        type: 'loadFileDiff',
        path: file.path,
        oldPath: file.oldPath,
        status: file.status,
        leftRef: currentSummary.effectiveLeftRef,
        rightRef: currentSummary.effectiveRightRef,
      });
    },
    [api],
  );

  const requestBatchDiffs = useCallback(
    (filesToLoad: DiffFileSummary[], currentSummary: CompareSummary) => {
      if (filesToLoad.length === 0) return;
      const reqId = ++batchReqIdRef.current;
      setBatchLoading(true);
      api.postMessage({
        type: 'loadBatchDiffs',
        requestId: reqId,
        files: filesToLoad.map((f) => ({ path: f.path, oldPath: f.oldPath, status: f.status })),
        leftRef: currentSummary.effectiveLeftRef,
        rightRef: currentSummary.effectiveRightRef,
      });
    },
    [api],
  );

  const runCompare = useCallback(
    (nextBase: string, nextHead: string, nextMode: CompareMode) => {
      if (!nextBase || !nextHead) return;
      setBaseBranch(nextBase);
      setHeadBranch(nextHead);
      setMode(nextMode);
      setLoadingCompare(true);
      setErrorMsg(null);
      setBatchDiffs(new Map());
      setLoadedBatchCount(BATCH_PAGE_SIZE);
      api.postMessage({
        type: 'compare',
        baseBranch: nextBase,
        headBranch: nextHead,
        mode: nextMode,
      });
    },
    [api],
  );

  useEffect(() => {
    const off = onExtensionMessage((msg) => {
      switch (msg.type) {
        case 'init':
          setInit(msg.payload);
          setLocale(msg.payload.locale);
          setBaseBranch(msg.payload.defaultBase);
          setHeadBranch(msg.payload.defaultHead);
          setMode(msg.payload.defaultMode);
          setErrorMsg(null);
          break;

        case 'compareResult': {
          const next = msg.payload;
          setSummary(next);
          setLoadingCompare(false);
          setErrorMsg(null);
          setBatchDiffs(new Map());
          setLoadedBatchCount(BATCH_PAGE_SIZE);
          if (next.files.length > 0) {
            const keep = next.files.find((f) => f.path === selectedPath) ?? next.files[0];
            requestFileDiff(keep, next);
          } else {
            setSelectedPath(null);
            setFileDiff(null);
            setLoadingFile(false);
          }
          break;
        }

        case 'fileDiffResult':
          setFileDiff(msg.payload);
          setBatchDiffs((prev) => {
            const next = new Map(prev);
            next.set(msg.payload.path, msg.payload);
            return next;
          });
          setLoadingFile(false);
          setActiveHunkIndex(0);
          break;

        case 'batchDiffsResult':
          if (msg.requestId !== batchReqIdRef.current) break;
          setBatchDiffs((prev) => {
            const next = new Map(prev);
            for (const p of msg.payloads) {
              next.set(p.path, p);
            }
            return next;
          });
          setBatchLoading(false);
          break;

        case 'error':
          setErrorMsg(msg.message);
          setLoadingCompare(false);
          setLoadingFile(false);
          setBatchLoading(false);
          break;
      }
    });

    api.postMessage({ type: 'ready' });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  const filteredFiles = useMemo(() => {
    if (!summary) return [];
    const q = filterText.trim().toLowerCase();
    return summary.files.filter((f) => {
      if (statusFilter.size > 0 && !statusFilter.has(f.status)) return false;
      if (q && !f.path.toLowerCase().includes(q) && !(f.oldPath?.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [summary, filterText, statusFilter]);

  // Lazily batch-load visible files when in Compact All-Files mode
  useEffect(() => {
    if (layoutMode !== 'compact' || compactScope !== 'all' || !summary) return;
    const slice = filteredFiles.slice(0, loadedBatchCount);
    const missing = slice.filter((f) => !batchDiffs.has(f.path));
    if (missing.length > 0) {
      requestBatchDiffs(missing, summary);
    }
  }, [layoutMode, compactScope, summary, filteredFiles, loadedBatchCount, batchDiffs, requestBatchDiffs]);

  const summaryStatsText = useMemo(() => {
    if (!summary) return '';
    const counts = { total: summary.files.length, A: 0, M: 0, D: 0, R: 0 };
    for (const f of summary.files) {
      if (f.status === 'A') counts.A++;
      else if (f.status === 'D') counts.D++;
      else if (f.status === 'R' || f.status === 'C') counts.R++;
      else counts.M++;
    }
    return t.summaryStats(counts);
  }, [summary, t]);

  const currentFileIndex = useMemo(() => {
    if (!selectedPath) return -1;
    return filteredFiles.findIndex((f) => f.path === selectedPath);
  }, [filteredFiles, selectedPath]);

  const hunksCount = fileDiff?.hunksCount ?? 0;

  const stepChange = useCallback(
    (delta: 1 | -1) => {
      if (!summary || filteredFiles.length === 0) return;

      if (hunksCount > 0) {
        const nextIdx = activeHunkIndex + delta;
        if (nextIdx >= 0 && nextIdx < hunksCount) {
          setActiveHunkIndex(nextIdx);
          return;
        }
      }

      // Step across files when reaching first/last hunk
      if (currentFileIndex >= 0) {
        const nextFileIdx = currentFileIndex + delta;
        if (nextFileIdx >= 0 && nextFileIdx < filteredFiles.length) {
          requestFileDiff(filteredFiles[nextFileIdx], summary);
        }
      }
    },
    [summary, filteredFiles, hunksCount, activeHunkIndex, currentFileIndex, requestFileDiff],
  );

  // Keyboard shortcuts: Alt+Down / Alt+Up or ] / [ for next/prev hunk
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if ((e.altKey || e.metaKey) && e.key === 'ArrowDown') {
        e.preventDefault();
        stepChange(1);
      } else if ((e.altKey || e.metaKey) && e.key === 'ArrowUp') {
        e.preventDefault();
        stepChange(-1);
      } else if (e.key === ']') {
        e.preventDefault();
        stepChange(1);
      } else if (e.key === '[') {
        e.preventDefault();
        stepChange(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepChange]);

  const toggleStatusFilter = (st: FileStatus) => {
    setStatusFilter((prev) => {
      const next = new Set(prev);
      if (next.has(st)) next.delete(st);
      else next.add(st);
      return next;
    });
  };

  const handleSwap = () => {
    if (!baseBranch || !headBranch) return;
    runCompare(headBranch, baseBranch, mode);
  };

  const handleRefresh = () => {
    if (!baseBranch || !headBranch) return;
    setLoadingCompare(true);
    api.postMessage({ type: 'refresh', baseBranch, headBranch, mode });
  };

  const handleToggleLocale = () => {
    const next: Locale = locale === 'zh' ? 'en' : 'zh';
    setLocale(next);
    api.postMessage({ type: 'setLocale', locale: next });
  };

  const handleOpenFileFromCommits = (filePath: string) => {
    if (!summary) return;
    setTopSection('files');
    const found = summary.files.find((f) => f.path === filePath);
    if (found) {
      requestFileDiff(found, summary);
    }
  };

  // Drag resize for sidebar
  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      const next = Math.max(190, Math.min(520, startW + (ev.clientX - startX)));
      setSidebarWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const effectiveBaseLabel =
    mode === 'three-dot' && summary?.mergeBase
      ? `${baseBranch} (${t.baseSuffix})`
      : baseBranch;

  const formatMeta = useMemo(
    () => ({ baseBranch, headBranch, mode }),
    [baseBranch, headBranch, mode],
  );

  return (
    <div className="app-root">
      {/* Top Toolbar — Riffle style */}
      <header className="topbar">
        <div className="topbar-left">
          <span className="repo-title" title={init?.repoRoot}>
            {init?.repoName ?? 'Git MR Preview'}
          </span>

          <div className="branch-bar">
            <BranchPicker
              label="A"
              roleText={t.baseRole}
              value={baseBranch}
              branches={init?.branches ?? []}
              t={t}
              onChange={(b) => runCompare(b, headBranch, mode)}
            />

            <button
              type="button"
              className="mode-pill"
              onClick={() =>
                runCompare(
                  baseBranch,
                  headBranch,
                  mode === 'three-dot' ? 'two-dot' : 'three-dot',
                )
              }
              data-tip={mode === 'three-dot' ? t.tipThreeDot : t.tipTwoDot}
              data-tip-pos="bottom"
            >
              {mode === 'three-dot' ? '···' : '··'}
            </button>

            <button
              type="button"
              className="icon-btn"
              onClick={handleSwap}
              data-tip={t.tipSwapBranches}
              data-tip-pos="bottom"
            >
              <SwapIcon size={13} />
            </button>

            <BranchPicker
              label="B"
              roleText={t.compareRole}
              value={headBranch}
              branches={init?.branches ?? []}
              t={t}
              onChange={(b) => runCompare(baseBranch, b, mode)}
            />
          </div>
        </div>

        <div className="topbar-right">
          {summary && <span className="summary-stats">{summaryStatsText}</span>}

          <div className="segmented" role="group" aria-label="Diff layout">
            <button
              type="button"
              className={`seg-btn ${sidebarOpen && topSection === 'files' ? 'is-on' : ''}`}
              onClick={() => setSidebarOpen((v) => !v)}
              data-tip={t.tipToggleSidebar}
              data-tip-pos="bottom"
            >
              <SidebarIcon size={13} />
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'split' && topSection === 'files' ? 'is-active' : ''}`}
              onClick={() => {
                setTopSection('files');
                setLayoutMode('split');
              }}
              data-tip={t.tipSplitView}
              data-tip-pos="bottom"
            >
              <SplitViewIcon size={13} />
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'unified' && topSection === 'files' ? 'is-active' : ''}`}
              onClick={() => {
                setTopSection('files');
                setLayoutMode('unified');
              }}
              data-tip={t.tipUnifiedView}
              data-tip-pos="bottom"
            >
              <UnifiedViewIcon size={13} />
            </button>
            <button
              type="button"
              className={`seg-btn ${layoutMode === 'compact' && topSection === 'files' ? 'is-active' : ''}`}
              onClick={() => {
                setTopSection('files');
                setLayoutMode('compact');
              }}
              data-tip={t.tipCompactView}
              data-tip-pos="bottom"
            >
              <CompactDiffIcon size={13} />
            </button>
          </div>

          <div className="segmented" role="group" aria-label="Section">
            <button
              type="button"
              className={`seg-btn ${topSection === 'files' ? 'is-active' : ''}`}
              onClick={() => setTopSection('files')}
              data-tip={t.tipFilesSection}
              data-tip-pos="bottom"
            >
              <FileIcon size={13} />
            </button>
            <button
              type="button"
              className={`seg-btn ${topSection === 'commits' ? 'is-active' : ''}`}
              onClick={() => setTopSection('commits')}
              data-tip={t.tipCommitsSection(summary?.commits.length ?? 0)}
              data-tip-pos="bottom"
            >
              <CommitsIcon size={13} />
            </button>
          </div>

          <button
            type="button"
            className="locale-btn"
            onClick={handleToggleLocale}
            data-tip={t.tipSwitchLocale}
            data-tip-pos="bottom"
          >
            {t.localeButtonLabel}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={handleRefresh}
            data-tip={t.tipRefresh}
            data-tip-pos="bottom"
          >
            <RefreshIcon size={13} />
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="error-banner">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            {t.dismiss}
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <main className="workspace">
        {loadingCompare && !summary ? (
          <div className="empty-pane">{t.comparingBranches}</div>
        ) : topSection === 'commits' ? (
          <CommitsView
            commits={summary?.commits ?? []}
            t={t}
            onOpenFileDiff={handleOpenFileFromCommits}
          />
        ) : summary && summary.files.length === 0 ? (
          <div className="empty-pane">
            <div className="empty-pane-title">{t.noDifferences}</div>
            <div className="empty-pane-sub">
              {baseBranch} {mode === 'three-dot' ? '...' : '..'} {headBranch}
            </div>
          </div>
        ) : (
          <>
            {sidebarOpen && (
              <>
                <div className="sidebar-container" style={{ width: sidebarWidth }}>
                  <FileSidebar
                    files={filteredFiles}
                    selectedPath={selectedPath}
                    grouped={grouped}
                    filterText={filterText}
                    statusFilter={statusFilter}
                    t={t}
                    onSelectFile={(f) => {
                      if (!summary) return;
                      if (layoutMode === 'compact' && compactScope === 'all') {
                        setSelectedPath(f.path);
                        const idx = filteredFiles.findIndex((item) => item.path === f.path);
                        if (idx >= loadedBatchCount) {
                          setLoadedBatchCount(idx + 10);
                        }
                        if (!batchDiffs.has(f.path)) {
                          requestFileDiff(f, summary);
                        }
                        setScrollSignal((n) => n + 1);
                      } else {
                        requestFileDiff(f, summary);
                      }
                    }}
                    onFilterTextChange={setFilterText}
                    onToggleStatusFilter={toggleStatusFilter}
                  />
                </div>
                <div className="sidebar-resizer" onMouseDown={startResize} />
              </>
            )}

            <section className="diff-container">
              {layoutMode === 'compact' ? (
                <CompactDiffView
                  files={filteredFiles}
                  selectedPath={selectedPath}
                  singleDiff={fileDiff}
                  singleLoading={loadingFile}
                  batchDiffs={batchDiffs}
                  batchLoading={batchLoading}
                  totalFilteredCount={filteredFiles.length}
                  loadedBatchCount={Math.min(loadedBatchCount, filteredFiles.length)}
                  scope={compactScope}
                  contextLines={compactContext}
                  wordWrap={wordWrap}
                  showWhitespace={showWhitespace}
                  scrollSignal={scrollSignal}
                  formatMeta={formatMeta}
                  t={t}
                  onScopeChange={setCompactScope}
                  onContextLinesChange={setCompactContext}
                  onLoadMore={() => setLoadedBatchCount((n) => n + BATCH_PAGE_SIZE)}
                  onOpenFile={(p) => api.postMessage({ type: 'openFile', path: p })}
                  onSelectFile={(f) => setSelectedPath(f.path)}
                />
              ) : (
                <DiffView
                  diff={fileDiff}
                  loading={loadingFile}
                  baseLabel={effectiveBaseLabel}
                  headLabel={headBranch}
                  viewMode={layoutMode}
                  activeHunkIndex={activeHunkIndex}
                  foldUnchanged={foldUnchanged}
                  wordWrap={wordWrap}
                  showWhitespace={showWhitespace}
                  formatMeta={formatMeta}
                  t={t}
                  onSelectHunk={setActiveHunkIndex}
                  onSwapBranches={handleSwap}
                  onOpenFile={(p) => api.postMessage({ type: 'openFile', path: p })}
                />
              )}
            </section>
          </>
        )}
      </main>

      {/* Bottom Status & Navigation Bar — Riffle style */}
      <footer className="statusbar">
        <div className="statusbar-left">
          <button
            type="button"
            className={`status-tool-btn ${grouped ? 'is-on' : ''}`}
            onClick={() => setGrouped((v) => !v)}
            data-tip={grouped ? t.tipTreeMode : t.tipFlatMode}
            data-tip-pos="top"
          >
            <TreeToggleIcon size={13} />
          </button>
          <button
            type="button"
            className={`status-tool-btn ${showWhitespace ? 'is-on' : ''}`}
            onClick={() => setShowWhitespace((v) => !v)}
            data-tip={t.tipWhitespace}
            data-tip-pos="top"
          >
            <WhitespaceIcon size={13} />
          </button>
          <button
            type="button"
            className={`status-tool-btn ${wordWrap ? 'is-on' : ''}`}
            onClick={() => setWordWrap((v) => !v)}
            data-tip={t.tipWordWrap}
            data-tip-pos="top"
          >
            <WrapIcon size={13} />
          </button>
          <button
            type="button"
            className={`status-tool-btn ${foldUnchanged ? 'is-on' : ''}`}
            onClick={() => setFoldUnchanged((v) => !v)}
            data-tip={t.tipFoldUnchanged}
            data-tip-pos="top"
          >
            <FoldIcon size={13} />
          </button>
          {summary && (
            <span className="status-mode-note">
              {mode === 'three-dot'
                ? t.statusModeMr(summary.mergeBase?.slice(0, 7) ?? baseBranch)
                : t.statusModeDirect(baseBranch, headBranch)}
            </span>
          )}
        </div>

        <div className="statusbar-right">
          {filteredFiles.length > 0 && currentFileIndex >= 0 && (
            <span className="status-counter">
              {t.statusCounter(
                currentFileIndex + 1,
                filteredFiles.length,
                Math.min(activeHunkIndex + 1, hunksCount),
                hunksCount,
              )}
            </span>
          )}
          <div className="nav-stepper">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => stepChange(-1)}
              data-tip={t.tipPrevChange}
              data-tip-pos="top"
            >
              <ChevronIcon direction="up" size={12} />
            </button>
            <button
              type="button"
              className="stepper-btn"
              onClick={() => stepChange(1)}
              data-tip={t.tipNextChange}
              data-tip-pos="top"
            >
              <ChevronIcon direction="down" size={12} />
            </button>
          </div>
        </div>
      </footer>
      <TooltipLayer />
    </div>
  );
};

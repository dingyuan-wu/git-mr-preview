import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildCompactHunks,
  describeLineRange,
  formatAgentFileDiff,
  formatAgentHunk,
  formatAgentLines,
  type AgentFormatMeta,
  type CompactLine,
} from '../../../src/compactDiff';
import type { DiffHunk, DiffLine, FileDiffPayload } from '../../../src/types';
import { formatVisibleWhitespace, tokenizeLine } from '../utils/highlight';
import type { Messages } from '../utils/i18n';
import { ChevronIcon, CopyIcon, FileIcon, OpenExternalIcon, SwapIcon } from './Icons';

export type DiffViewMode = 'split' | 'unified';

interface LineSelection {
  pane: 'left' | 'right' | 'unified';
  anchorIdx: number;
  focusIdx: number;
}

interface DiffViewProps {
  diff: FileDiffPayload | null;
  loading: boolean;
  baseLabel: string;
  headLabel: string;
  viewMode: DiffViewMode;
  activeHunkIndex: number; // 0-based index into hunks
  foldUnchanged: boolean;
  wordWrap: boolean;
  showWhitespace: boolean;
  formatMeta: AgentFormatMeta;
  t: Messages;
  onSelectHunk: (index: number) => void;
  onSwapBranches: () => void;
  onOpenFile: (path: string) => void;
}

interface EqualSlice {
  kind: 'lines' | 'fold';
  foldKey?: string;
  leftStart: number;
  rightStart: number;
  texts: string[];
  position?: 'top' | 'middle' | 'bottom';
}

interface ConnectorPath {
  hunkId: number;
  hunkIndex: number;
  type: DiffHunk['type'];
  active: boolean;
  yL1: number;
  yL2: number;
  yR1: number;
  yR2: number;
}

const FOLD_CONTEXT = 3;
const MIN_FOLD_LINES = 6;
const BRIDGE_WIDTH = 46;

function sliceEqualSegment(
  segId: string,
  leftStart: number,
  rightStart: number,
  texts: string[],
  isFirst: boolean,
  isLast: boolean,
  foldEnabled: boolean,
  unfoldedKeys: Set<string>,
): EqualSlice[] {
  if (!foldEnabled || unfoldedKeys.has(segId)) {
    return [{ kind: 'lines', leftStart, rightStart, texts }];
  }

  const len = texts.length;
  if (isFirst && isLast) {
    return [{ kind: 'lines', leftStart, rightStart, texts }];
  }

  if (isFirst) {
    // Only need trailing context before first hunk
    if (len >= FOLD_CONTEXT + MIN_FOLD_LINES) {
      const hiddenCount = len - FOLD_CONTEXT;
      return [
        {
          kind: 'fold',
          foldKey: segId,
          leftStart,
          rightStart,
          texts: texts.slice(0, hiddenCount),
          position: 'top',
        },
        {
          kind: 'lines',
          leftStart: leftStart + hiddenCount,
          rightStart: rightStart + hiddenCount,
          texts: texts.slice(hiddenCount),
        },
      ];
    }
    return [{ kind: 'lines', leftStart, rightStart, texts }];
  }

  if (isLast) {
    // Only need leading context after last hunk
    if (len >= FOLD_CONTEXT + MIN_FOLD_LINES) {
      return [
        {
          kind: 'lines',
          leftStart,
          rightStart,
          texts: texts.slice(0, FOLD_CONTEXT),
        },
        {
          kind: 'fold',
          foldKey: segId,
          leftStart: leftStart + FOLD_CONTEXT,
          rightStart: rightStart + FOLD_CONTEXT,
          texts: texts.slice(FOLD_CONTEXT),
          position: 'bottom',
        },
      ];
    }
    return [{ kind: 'lines', leftStart, rightStart, texts }];
  }

  // Middle equal segment between two hunks
  if (len >= FOLD_CONTEXT * 2 + MIN_FOLD_LINES) {
    const midEnd = len - FOLD_CONTEXT;
    return [
      {
        kind: 'lines',
        leftStart,
        rightStart,
        texts: texts.slice(0, FOLD_CONTEXT),
      },
      {
        kind: 'fold',
        foldKey: segId,
        leftStart: leftStart + FOLD_CONTEXT,
        rightStart: rightStart + FOLD_CONTEXT,
        texts: texts.slice(FOLD_CONTEXT, midEnd),
        position: 'middle',
      },
      {
        kind: 'lines',
        leftStart: leftStart + midEnd,
        rightStart: rightStart + midEnd,
        texts: texts.slice(midEnd),
      },
    ];
  }

  return [{ kind: 'lines', leftStart, rightStart, texts }];
}

const CodeText: React.FC<{
  text: string;
  language: string;
  spans?: DiffLine['spans'];
  changeKind?: DiffLine['kind'];
  showWhitespace: boolean;
}> = React.memo(({ text, language, spans, changeKind, showWhitespace }) => {
  const tokens = useMemo(() => tokenizeLine(text, language, spans), [text, language, spans]);

  if (text.length === 0) {
    return <span className="code-empty">{'\u200B'}</span>;
  }

  return (
    <>
      {tokens.map((tok, i) => {
        const display = showWhitespace ? formatVisibleWhitespace(tok.text) : tok.text;
        const wordClass = tok.changed
          ? changeKind === 'delete'
            ? 'word-hit-del'
            : changeKind === 'add'
              ? 'word-hit-add'
              : 'word-hit-mod'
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

const BreadcrumbPath: React.FC<{
  side: 'A' | 'B';
  refName: string;
  filePath: string;
  openTip: string;
  extraActions?: React.ReactNode;
  onOpen: () => void;
}> = ({ side, refName, filePath, openTip, extraActions, onOpen }) => {
  const parts = filePath.split('/');
  return (
    <div className="pane-header-side">
      <span className={`side-pill side-pill-${side.toLowerCase()}`}>{side}</span>
      <FileIcon size={13} />
      <div className="breadcrumb" title={`${refName} / ${filePath}`}>
        <span className="breadcrumb-ref">{refName}</span>
        {parts.map((part, i) => (
          <React.Fragment key={`${part}-${i}`}>
            <span className="breadcrumb-sep">›</span>
            <span className={i === parts.length - 1 ? 'breadcrumb-file' : 'breadcrumb-dir'}>
              {part}
            </span>
          </React.Fragment>
        ))}
      </div>
      {extraActions}
      <button
        type="button"
        className="icon-btn-subtle"
        onClick={onOpen}
        data-tip={openTip}
        data-tip-pos="bottom"
      >
        <OpenExternalIcon size={13} />
      </button>
    </div>
  );
};

export const DiffView: React.FC<DiffViewProps> = ({
  diff,
  loading,
  baseLabel,
  headLabel,
  viewMode,
  activeHunkIndex,
  foldUnchanged,
  wordWrap,
  showWhitespace,
  formatMeta,
  t,
  onSelectHunk,
  onSwapBranches,
  onOpenFile,
}) => {
  const [unfoldedKeys, setUnfoldedKeys] = useState<Set<string>>(new Set());
  const [connectors, setConnectors] = useState<ConnectorPath[]>([]);
  const [bridgeHeight, setBridgeHeight] = useState<number>(600);
  const [copiedMode, setCopiedMode] = useState<'file' | 'hunk' | 'selection' | null>(null);
  const [lineSelection, setLineSelection] = useState<LineSelection | null>(null);
  const [textSelection, setTextSelection] = useState<LineSelection | null>(null);
  const isDraggingLinesRef = useRef(false);

  const shellRef = useRef<HTMLDivElement>(null);
  const splitBodyRef = useRef<HTMLDivElement>(null);
  const leftPaneRef = useRef<HTMLDivElement>(null);
  const rightPaneRef = useRef<HTMLDivElement>(null);
  const unifiedPaneRef = useRef<HTMLDivElement>(null);
  const isSyncingRef = useRef(false);
  const rafRef = useRef<number | null>(null);

  // Reset per-file unfolded sections & line selection when file or view mode changes
  useEffect(() => {
    setUnfoldedKeys(new Set());
    setLineSelection(null);
    setTextSelection(null);
  }, [diff?.path, foldUnchanged, viewMode]);

  useEffect(() => {
    const stopDrag = () => {
      isDraggingLinesRef.current = false;
    };
    window.addEventListener('mouseup', stopDrag);
    return () => window.removeEventListener('mouseup', stopDrag);
  }, []);

  // Detect native mouse text-drag selection across lines in Split / Unified views
  useEffect(() => {
    const resolveRowEl = (node: Node | null): HTMLElement | null => {
      if (!node) return null;
      const el = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement);
      return el?.closest<HTMLElement>('[data-sel-pane][data-sel-idx]') ?? null;
    };

    const syncFromDomSelection = (ev?: Event) => {
      if (isDraggingLinesRef.current) return;
      const evTarget = ev?.target as HTMLElement | null;
      if (evTarget?.closest?.('.selection-float-bar')) return;
      const root = shellRef.current;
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
      const paneA = startRow.getAttribute('data-sel-pane') as LineSelection['pane'] | null;
      const paneB = endRow.getAttribute('data-sel-pane') as LineSelection['pane'] | null;
      if (!paneA || paneA !== paneB) {
        setTextSelection(null);
        return;
      }
      const idxA = Number.parseInt(startRow.getAttribute('data-sel-idx') ?? '', 10);
      const idxB = Number.parseInt(endRow.getAttribute('data-sel-idx') ?? '', 10);
      if (Number.isNaN(idxA) || Number.isNaN(idxB)) {
        setTextSelection(null);
        return;
      }
      setCopiedMode(null);
      setTextSelection({ pane: paneA, anchorIdx: idxA, focusIdx: idxB });
    };

    document.addEventListener('mouseup', syncFromDomSelection);
    document.addEventListener('keyup', syncFromDomSelection);
    return () => {
      document.removeEventListener('mouseup', syncFromDomSelection);
      document.removeEventListener('keyup', syncFromDomSelection);
    };
  }, []);

  const hunks = useMemo<DiffHunk[]>(() => {
    if (!diff) return [];
    const list: DiffHunk[] = [];
    for (const seg of diff.segments) {
      if (seg.kind === 'hunk') list.push(seg.hunk);
    }
    return list;
  }, [diff]);

  const activeHunkId = hunks[activeHunkIndex]?.id ?? -1;

  // Flattened full line arrays per pane for stable Click / Shift+Click line selection
  const paneFlatLines = useMemo(() => {
    const left: CompactLine[] = [];
    const right: CompactLine[] = [];
    const unified: CompactLine[] = [];
    if (!diff) return { left, right, unified };

    for (const seg of diff.segments) {
      if (seg.kind === 'equal') {
        for (let i = 0; i < seg.texts.length; i++) {
          const item: CompactLine = {
            kind: 'context',
            leftLine: seg.leftStart + i,
            rightLine: seg.rightStart + i,
            text: seg.texts[i],
          };
          left.push(item);
          right.push(item);
          unified.push(item);
        }
      } else {
        for (const l of seg.hunk.leftLines) {
          const item: CompactLine = {
            kind: 'delete',
            leftLine: l.lineNumber,
            rightLine: null,
            text: l.text,
            spans: l.spans,
          };
          left.push(item);
          unified.push(item);
        }
        for (const r of seg.hunk.rightLines) {
          const item: CompactLine = {
            kind: 'add',
            leftLine: null,
            rightLine: r.lineNumber,
            text: r.text,
            spans: r.spans,
          };
          right.push(item);
          unified.push(item);
        }
      }
    }
    return { left, right, unified };
  }, [diff]);

  const handleLineMouseDown = useCallback(
    (pane: LineSelection['pane'], flatIdx: number, shiftKey: boolean) => {
      window.getSelection()?.removeAllRanges();
      setTextSelection(null);
      setCopiedMode(null);
      isDraggingLinesRef.current = true;
      setLineSelection((prev) => {
        if (shiftKey && prev && prev.pane === pane) {
          return { ...prev, focusIdx: flatIdx };
        }
        if (
          !shiftKey &&
          prev &&
          prev.pane === pane &&
          prev.anchorIdx === flatIdx &&
          prev.focusIdx === flatIdx
        ) {
          isDraggingLinesRef.current = false;
          return null;
        }
        return { pane, anchorIdx: flatIdx, focusIdx: flatIdx };
      });
    },
    [],
  );

  const handleLineMouseEnter = useCallback((pane: LineSelection['pane'], flatIdx: number) => {
    if (!isDraggingLinesRef.current) return;
    setLineSelection((prev) => {
      if (!prev || prev.pane !== pane) return prev;
      return prev.focusIdx === flatIdx ? prev : { ...prev, focusIdx: flatIdx };
    });
  }, []);

  const clearAllSelections = useCallback(() => {
    setLineSelection(null);
    setTextSelection(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const activeSelection = textSelection ?? lineSelection;

  const selectedLinesInfo = useMemo(() => {
    if (!activeSelection || !diff) return null;
    const arr = paneFlatLines[activeSelection.pane];
    const start = Math.max(0, Math.min(activeSelection.anchorIdx, activeSelection.focusIdx));
    const end = Math.min(
      arr.length - 1,
      Math.max(activeSelection.anchorIdx, activeSelection.focusIdx),
    );
    if (start > end || arr.length === 0) return null;
    const slice = arr.slice(start, end + 1);
    const range = describeLineRange(slice);
    const shortFile = diff.path.includes('/') ? diff.path.slice(diff.path.lastIndexOf('/') + 1) : diff.path;
    return {
      lines: slice,
      rangeLabel: range ? `${shortFile}:${range}` : shortFile,
    };
  }, [activeSelection, diff, paneFlatLines]);

  const flashCopied = useCallback((kind: 'file' | 'hunk' | 'selection') => {
    setCopiedMode(kind);
    window.setTimeout(() => {
      setCopiedMode((cur) => (cur === kind ? null : cur));
    }, 1500);
  }, []);

  const handleCopyFile = useCallback(() => {
    if (!diff) return;
    const text = formatAgentFileDiff(diff, 3, formatMeta);
    void navigator.clipboard?.writeText(text);
    flashCopied('file');
  }, [diff, formatMeta, flashCopied]);

  const handleCopyActiveHunk = useCallback(() => {
    if (!diff || activeHunkId < 0) return;
    const compactHunks = buildCompactHunks(diff, 3);
    const matched =
      compactHunks.find((ch) => ch.hunkIds.includes(activeHunkId)) ?? compactHunks[0];
    if (!matched) return;
    const text = formatAgentHunk(diff, matched, formatMeta);
    void navigator.clipboard?.writeText(text);
    flashCopied('hunk');
  }, [diff, activeHunkId, formatMeta, flashCopied]);

  const handleCopySelection = useCallback(() => {
    if (!diff || !selectedLinesInfo) return;
    const text = formatAgentLines({
      path: diff.path,
      oldPath: diff.oldPath,
      lines: selectedLinesInfo.lines,
      meta: formatMeta,
    });
    void navigator.clipboard?.writeText(text);
    flashCopied('selection');
  }, [diff, selectedLinesInfo, formatMeta, flashCopied]);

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

  const unfoldSection = useCallback((key: string) => {
    setUnfoldedKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const recomputeConnectors = useCallback(() => {
    if (viewMode !== 'split') return;
    const container = splitBodyRef.current;
    const leftPane = leftPaneRef.current;
    const rightPane = rightPaneRef.current;
    if (!container || !leftPane || !rightPane || hunks.length === 0) {
      setConnectors([]);
      return;
    }

    const cRect = container.getBoundingClientRect();
    setBridgeHeight(cRect.height);

    const next: ConnectorPath[] = [];
    for (let idx = 0; idx < hunks.length; idx++) {
      const hunk = hunks[idx];
      const leftEl = leftPane.querySelector<HTMLElement>(`[data-hunk-left="${hunk.id}"]`);
      const rightEl = rightPane.querySelector<HTMLElement>(`[data-hunk-right="${hunk.id}"]`);
      if (!leftEl || !rightEl) continue;

      const lRect = leftEl.getBoundingClientRect();
      const rRect = rightEl.getBoundingClientRect();

      const yL1 = lRect.top - cRect.top;
      const yL2 = lRect.bottom - cRect.top;
      const yR1 = rRect.top - cRect.top;
      const yR2 = rRect.bottom - cRect.top;

      // Skip connectors completely outside viewport for performance
      if (Math.max(yL2, yR2) < -40 || Math.min(yL1, yR1) > cRect.height + 40) {
        continue;
      }

      next.push({
        hunkId: hunk.id,
        hunkIndex: idx,
        type: hunk.type,
        active: hunk.id === activeHunkId,
        yL1,
        yL2: Math.max(yL2, yL1),
        yR1,
        yR2: Math.max(yR2, yR1),
      });
    }
    setConnectors(next);
  }, [hunks, activeHunkId, viewMode]);

  const scheduleConnectors = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      recomputeConnectors();
    });
  }, [recomputeConnectors]);

  useLayoutEffect(() => {
    recomputeConnectors();
  }, [recomputeConnectors, diff, foldUnchanged, unfoldedKeys, wordWrap, showWhitespace]);

  useEffect(() => {
    const container = splitBodyRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => scheduleConnectors());
    ro.observe(container);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [scheduleConnectors]);

  // Piecewise-linear anchor sync between left & right scroll panes
  const syncOppositeScroll = useCallback(
    (source: 'left' | 'right') => {
      if (isSyncingRef.current) return;
      const leftPane = leftPaneRef.current;
      const rightPane = rightPaneRef.current;
      if (!leftPane || !rightPane) return;

      const srcPane = source === 'left' ? leftPane : rightPane;
      const dstPane = source === 'left' ? rightPane : leftPane;
      const srcAttr = source === 'left' ? 'data-sync-left' : 'data-sync-right';
      const dstAttr = source === 'left' ? 'data-sync-right' : 'data-sync-left';

      const srcMax = Math.max(1, srcPane.scrollHeight - srcPane.clientHeight);
      const dstMax = Math.max(1, dstPane.scrollHeight - dstPane.clientHeight);

      const anchors: Array<[number, number]> = [[0, 0]];
      const srcNodes = srcPane.querySelectorAll<HTMLElement>(`[${srcAttr}]`);
      for (const sNode of srcNodes) {
        const key = sNode.getAttribute(srcAttr);
        if (!key) continue;
        const dNode = dstPane.querySelector<HTMLElement>(`[${dstAttr}="${key}"]`);
        if (!dNode) continue;
        anchors.push([sNode.offsetTop, dNode.offsetTop]);
      }
      anchors.push([srcMax, dstMax]);

      const cur = srcPane.scrollTop;
      let target = (cur / srcMax) * dstMax;
      for (let i = 0; i < anchors.length - 1; i++) {
        const [s0, d0] = anchors[i];
        const [s1, d1] = anchors[i + 1];
        if (cur >= s0 && cur <= s1) {
          const span = s1 - s0;
          const t = span > 0 ? (cur - s0) / span : 0;
          target = d0 + t * (d1 - d0);
          break;
        }
      }

      isSyncingRef.current = true;
      dstPane.scrollTop = Math.max(0, Math.min(dstMax, target));
      window.requestAnimationFrame(() => {
        isSyncingRef.current = false;
      });
    },
    [],
  );

  // Scroll smoothly to active hunk when user navigates
  useEffect(() => {
    if (activeHunkId < 0) return;

    if (viewMode === 'split') {
      const leftPane = leftPaneRef.current;
      const rightPane = rightPaneRef.current;
      if (!leftPane || !rightPane) return;

      const lEl = leftPane.querySelector<HTMLElement>(`[data-hunk-left="${activeHunkId}"]`);
      const rEl = rightPane.querySelector<HTMLElement>(`[data-hunk-right="${activeHunkId}"]`);
      if (!lEl || !rEl) return;

      isSyncingRef.current = true;
      const margin = Math.max(80, leftPane.clientHeight * 0.25);
      const lTarget = Math.max(0, lEl.offsetTop - margin);
      const rTarget = Math.max(0, rEl.offsetTop - margin);
      leftPane.scrollTop = lTarget;
      rightPane.scrollTop = rTarget;
      window.requestAnimationFrame(() => {
        isSyncingRef.current = false;
        recomputeConnectors();
      });
    } else {
      const uPane = unifiedPaneRef.current;
      if (!uPane) return;
      const el = uPane.querySelector<HTMLElement>(`[data-hunk-unified="${activeHunkId}"]`);
      if (el) {
        const margin = Math.max(80, uPane.clientHeight * 0.25);
        uPane.scrollTop = Math.max(0, el.offsetTop - margin);
      }
    }
  }, [activeHunkId, viewMode, diff?.path, recomputeConnectors]);

  const renderGutterBadge = (kind: DiffLine['kind']) => {
    if (kind === 'add') return <span className="gutter-badge gutter-badge-add">+</span>;
    if (kind === 'delete') return <span className="gutter-badge gutter-badge-del">−</span>;
    return <span className="gutter-badge gutter-badge-mod">~</span>;
  };

  if (loading) {
    return (
      <div className="diff-shell">
        <div className="empty-pane">{t.loadingDiff}</div>
      </div>
    );
  }

  if (!diff) {
    return (
      <div className="diff-shell">
        <div className="empty-pane">{t.selectFilePrompt}</div>
      </div>
    );
  }

  if (diff.binary) {
    return (
      <div className="diff-shell">
        <div className="pane-header">
          <BreadcrumbPath
            side="A"
            refName={baseLabel}
            filePath={diff.oldPath ?? diff.path}
            openTip={t.tipOpenInEditor}
            onOpen={() => onOpenFile(diff.path)}
          />
          <button
            type="button"
            className="swap-inline-btn"
            onClick={onSwapBranches}
            data-tip={t.tipSwapInline}
            data-tip-pos="bottom"
          >
            <SwapIcon size={13} />
          </button>
          <BreadcrumbPath
            side="B"
            refName={headLabel}
            filePath={diff.path}
            openTip={t.tipOpenInEditor}
            onOpen={() => onOpenFile(diff.path)}
          />
        </div>
        <div className="empty-pane">
          <div className="empty-pane-title">{t.binaryFileChanged}</div>
          <div className="empty-pane-sub">{diff.path}</div>
        </div>
      </div>
    );
  }

  if (diff.tooLarge) {
    return (
      <div className="diff-shell">
        <div className="empty-pane">
          <div className="empty-pane-title">{t.fileTooLarge}</div>
          <div className="empty-pane-sub">{diff.path}</div>
        </div>
      </div>
    );
  }

  if (diff.hunksCount === 0 && diff.status === 'R') {
    return (
      <div className="diff-shell">
        <div className="pane-header">
          <BreadcrumbPath
            side="A"
            refName={baseLabel}
            filePath={diff.oldPath ?? diff.path}
            openTip={t.tipOpenInEditor}
            onOpen={() => onOpenFile(diff.path)}
          />
          <button
            type="button"
            className="swap-inline-btn"
            onClick={onSwapBranches}
            data-tip={t.tipSwapInline}
            data-tip-pos="bottom"
          >
            <SwapIcon size={13} />
          </button>
          <BreadcrumbPath
            side="B"
            refName={headLabel}
            filePath={diff.path}
            openTip={t.tipOpenInEditor}
            onOpen={() => onOpenFile(diff.path)}
          />
        </div>
        <div className="empty-pane">
          <div className="empty-pane-title">{t.renamedNoChanges}</div>
          <div className="empty-pane-sub">
            {diff.oldPath} → {diff.path}
          </div>
        </div>
      </div>
    );
  }

  const totalRightLines = Math.max(1, diff.rightTotalLines, diff.leftTotalLines);

  const renderSideRows = (side: 'left' | 'right') => {
    const nodes: React.ReactNode[] = [];
    const segCount = diff.segments.length;
    let hunkCounter = 0;
    let flatIdx = 0;
    const selRange: [number, number] | null =
      lineSelection && lineSelection.pane === side
        ? [
            Math.min(lineSelection.anchorIdx, lineSelection.focusIdx),
            Math.max(lineSelection.anchorIdx, lineSelection.focusIdx),
          ]
        : null;

    for (let sIdx = 0; sIdx < segCount; sIdx++) {
      const seg = diff.segments[sIdx];
      if (seg.kind === 'equal') {
        const slices = sliceEqualSegment(
          seg.id,
          seg.leftStart,
          seg.rightStart,
          seg.texts,
          sIdx === 0,
          sIdx === segCount - 1,
          foldUnchanged && hunks.length > 0,
          unfoldedKeys,
        );
        for (let k = 0; k < slices.length; k++) {
          const sl = slices[k];
          const syncKey = `${seg.id}-${k}`;
          const syncAttr =
            side === 'left' ? { 'data-sync-left': syncKey } : { 'data-sync-right': syncKey };

          if (sl.kind === 'fold' && sl.foldKey) {
            flatIdx += sl.texts.length;
            const label =
              sl.position === 'middle'
                ? t.unchangedLines(sl.texts.length)
                : t.showLines(sl.texts.length);
            nodes.push(
              <div
                key={`${side}-fold-${syncKey}`}
                className="fold-row"
                {...syncAttr}
              >
                <span className="fold-line-rule" />
                <button
                  type="button"
                  className="fold-pill"
                  onClick={() => unfoldSection(sl.foldKey!)}
                >
                  {sl.position !== 'middle' && (
                    <ChevronIcon direction={sl.position === 'bottom' ? 'up' : 'down'} size={11} />
                  )}
                  <span>{label}</span>
                </button>
                <span className="fold-line-rule" />
              </div>,
            );
          } else {
            nodes.push(
              <div key={`${side}-eq-${syncKey}`} className="equal-block" {...syncAttr}>
                {sl.texts.map((text, li) => {
                  const num = (side === 'left' ? sl.leftStart : sl.rightStart) + li;
                  const myIdx = flatIdx++;
                  const isSel = selRange !== null && myIdx >= selRange[0] && myIdx <= selRange[1];
                  return (
                    <div
                      key={num}
                      data-sel-pane={side}
                      data-sel-idx={myIdx}
                      className={`code-row code-row-equal ${isSel ? 'is-line-selected' : ''}`}
                    >
                      <button
                        type="button"
                        className="line-num line-num-btn"
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          e.stopPropagation();
                          handleLineMouseDown(side, myIdx, e.shiftKey);
                        }}
                        onMouseEnter={() => handleLineMouseEnter(side, myIdx)}
                        data-tip={t.tipSelectLine}
                      >
                        {num}
                      </button>
                      <span className="gutter-slot" />
                      <span className="code-cell">
                        <CodeText
                          text={text}
                          language={diff.language}
                          showWhitespace={showWhitespace}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>,
            );
          }
        }
        continue;
      }

      // Hunk segment
      const hunk = seg.hunk;
      const myHunkIndex = hunkCounter++;
      const isActive = hunk.id === activeHunkId;
      const lines = side === 'left' ? hunk.leftLines : hunk.rightLines;
      const hunkAttr =
        side === 'left' ? { 'data-hunk-left': hunk.id } : { 'data-hunk-right': hunk.id };
      const syncAttr =
        side === 'left'
          ? { 'data-sync-left': `h-${hunk.id}` }
          : { 'data-sync-right': `h-${hunk.id}` };

      if (lines.length === 0) {
        // Zero-height insertion/deletion hairline anchor (signature Riffle look!)
        nodes.push(
          <div
            key={`${side}-anchor-${hunk.id}`}
            className={`hunk-anchor hunk-anchor-${hunk.type} ${isActive ? 'is-active' : ''}`}
            onClick={() => onSelectHunk(myHunkIndex)}
            {...hunkAttr}
            {...syncAttr}
          />,
        );
      } else {
        nodes.push(
          <div
            key={`${side}-hunk-${hunk.id}`}
            className={`hunk-block hunk-block-${hunk.type} ${isActive ? 'is-active' : ''}`}
            onClick={() => {
              if (window.getSelection()?.toString()) return;
              onSelectHunk(myHunkIndex);
            }}
            {...hunkAttr}
            {...syncAttr}
          >
            {lines.map((line) => {
              const myIdx = flatIdx++;
              const isSel = selRange !== null && myIdx >= selRange[0] && myIdx <= selRange[1];
              return (
                <div
                  key={`${side}-${line.lineNumber}`}
                  data-sel-pane={side}
                  data-sel-idx={myIdx}
                  className={`code-row code-row-${line.kind} ${isActive ? 'is-active' : ''} ${isSel ? 'is-line-selected' : ''}`}
                >
                  <button
                    type="button"
                    className={`line-num line-num-btn ${isActive ? 'line-num-active' : ''}`}
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      handleLineMouseDown(side, myIdx, e.shiftKey);
                    }}
                    onMouseEnter={() => handleLineMouseEnter(side, myIdx)}
                    data-tip={t.tipSelectLine}
                  >
                    {line.lineNumber}
                  </button>
                  <span className="gutter-slot">{renderGutterBadge(line.kind)}</span>
                  <span className="code-cell">
                    <CodeText
                      text={line.text}
                      language={diff.language}
                      spans={line.spans}
                      changeKind={line.kind}
                      showWhitespace={showWhitespace}
                    />
                  </span>
                </div>
              );
            })}
          </div>,
        );
      }
    }
    return nodes;
  };

  const renderUnifiedRows = () => {
    const nodes: React.ReactNode[] = [];
    const segCount = diff.segments.length;
    let hunkCounter = 0;
    let flatIdx = 0;
    const selRange: [number, number] | null =
      lineSelection && lineSelection.pane === 'unified'
        ? [
            Math.min(lineSelection.anchorIdx, lineSelection.focusIdx),
            Math.max(lineSelection.anchorIdx, lineSelection.focusIdx),
          ]
        : null;

    for (let sIdx = 0; sIdx < segCount; sIdx++) {
      const seg = diff.segments[sIdx];
      if (seg.kind === 'equal') {
        const slices = sliceEqualSegment(
          seg.id,
          seg.leftStart,
          seg.rightStart,
          seg.texts,
          sIdx === 0,
          sIdx === segCount - 1,
          foldUnchanged && hunks.length > 0,
          unfoldedKeys,
        );
        for (let k = 0; k < slices.length; k++) {
          const sl = slices[k];
          if (sl.kind === 'fold' && sl.foldKey) {
            flatIdx += sl.texts.length;
            const label =
              sl.position === 'middle'
                ? t.unchangedLines(sl.texts.length)
                : t.showLines(sl.texts.length);
            nodes.push(
              <div key={`u-fold-${seg.id}-${k}`} className="fold-row">
                <span className="fold-line-rule" />
                <button
                  type="button"
                  className="fold-pill"
                  onClick={() => unfoldSection(sl.foldKey!)}
                >
                  {sl.position !== 'middle' && (
                    <ChevronIcon direction={sl.position === 'bottom' ? 'up' : 'down'} size={11} />
                  )}
                  <span>{label}</span>
                </button>
                <span className="fold-line-rule" />
              </div>,
            );
          } else {
            nodes.push(
              <div key={`u-eq-${seg.id}-${k}`} className="equal-block">
                {sl.texts.map((text, li) => {
                  const myIdx = flatIdx++;
                  const isSel = selRange !== null && myIdx >= selRange[0] && myIdx <= selRange[1];
                  return (
                    <div
                      key={li}
                      data-sel-pane="unified"
                      data-sel-idx={myIdx}
                      className={`code-row code-row-equal ${isSel ? 'is-line-selected' : ''}`}
                    >
                      <button
                        type="button"
                        className="line-num line-num-btn"
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          e.stopPropagation();
                          handleLineMouseDown('unified', myIdx, e.shiftKey);
                        }}
                        onMouseEnter={() => handleLineMouseEnter('unified', myIdx)}
                        data-tip={t.tipSelectLine}
                      >
                        {sl.rightStart + li}
                      </button>
                      <span className="gutter-slot" />
                      <span className="code-cell">
                        <CodeText
                          text={text}
                          language={diff.language}
                          showWhitespace={showWhitespace}
                        />
                      </span>
                    </div>
                  );
                })}
              </div>,
            );
          }
        }
        continue;
      }

      const hunk = seg.hunk;
      const myHunkIndex = hunkCounter++;
      const isActive = hunk.id === activeHunkId;
      nodes.push(
        <div
          key={`u-hunk-${hunk.id}`}
          data-hunk-unified={hunk.id}
          className={`hunk-block hunk-block-${hunk.type} ${isActive ? 'is-active' : ''}`}
          onClick={() => {
            if (window.getSelection()?.toString()) return;
            onSelectHunk(myHunkIndex);
          }}
        >
          {hunk.leftLines.map((line) => {
            const myIdx = flatIdx++;
            const isSel = selRange !== null && myIdx >= selRange[0] && myIdx <= selRange[1];
            return (
              <div
                key={`ul-${line.lineNumber}`}
                data-sel-pane="unified"
                data-sel-idx={myIdx}
                className={`code-row code-row-delete ${isActive ? 'is-active' : ''} ${isSel ? 'is-line-selected' : ''}`}
              >
                <button
                  type="button"
                  className={`line-num line-num-btn ${isActive ? 'line-num-active' : ''}`}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleLineMouseDown('unified', myIdx, e.shiftKey);
                  }}
                  onMouseEnter={() => handleLineMouseEnter('unified', myIdx)}
                  data-tip={t.tipSelectLine}
                >
                  {line.lineNumber}
                </button>
                <span className="gutter-slot">
                  <span className="gutter-badge gutter-badge-del">−</span>
                </span>
                <span className="code-cell">
                  <CodeText
                    text={line.text}
                    language={diff.language}
                    spans={line.spans}
                    changeKind="delete"
                    showWhitespace={showWhitespace}
                  />
                </span>
              </div>
            );
          })}
          {hunk.rightLines.map((line) => {
            const myIdx = flatIdx++;
            const isSel = selRange !== null && myIdx >= selRange[0] && myIdx <= selRange[1];
            return (
              <div
                key={`ur-${line.lineNumber}`}
                data-sel-pane="unified"
                data-sel-idx={myIdx}
                className={`code-row code-row-add ${isActive ? 'is-active' : ''} ${isSel ? 'is-line-selected' : ''}`}
              >
                <button
                  type="button"
                  className={`line-num line-num-btn ${isActive ? 'line-num-active' : ''}`}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleLineMouseDown('unified', myIdx, e.shiftKey);
                  }}
                  onMouseEnter={() => handleLineMouseEnter('unified', myIdx)}
                  data-tip={t.tipSelectLine}
                >
                  {line.lineNumber}
                </button>
                <span className="gutter-slot">
                  <span className="gutter-badge gutter-badge-add">+</span>
                </span>
                <span className="code-cell">
                  <CodeText
                    text={line.text}
                    language={diff.language}
                    spans={line.spans}
                    changeKind="add"
                    showWhitespace={showWhitespace}
                  />
                </span>
              </div>
            );
          })}
        </div>,
      );
    }

    return nodes;
  };

  const rightHeaderActions = (
    <div className="pane-copy-actions">
      {hunks.length > 0 && (
        <button
          type="button"
          className="compact-action-btn"
          onClick={handleCopyActiveHunk}
          data-tip={t.tipCopyActiveHunk}
          data-tip-pos="bottom"
        >
          <CopyIcon size={11} />
          <span>{copiedMode === 'hunk' ? t.copied : t.copyChange}</span>
        </button>
      )}
      <button
        type="button"
        className="compact-action-btn"
        onClick={handleCopyFile}
        data-tip={t.tipCopyFilePatch}
        data-tip-pos="bottom"
      >
        <CopyIcon size={11} />
        <span>{copiedMode === 'file' ? t.copied : t.copy}</span>
      </button>
    </div>
  );

  return (
    <div className={`diff-shell ${wordWrap ? 'is-wrapped' : ''}`} ref={shellRef}>
      <div className="pane-header">
        <BreadcrumbPath
          side="A"
          refName={baseLabel}
          filePath={diff.oldPath ?? diff.path}
          openTip={t.tipOpenInEditor}
          onOpen={() => onOpenFile(diff.path)}
        />
        <button
          type="button"
          className="swap-inline-btn"
          onClick={onSwapBranches}
          data-tip={t.tipSwapInline}
          data-tip-pos="bottom"
        >
          <SwapIcon size={13} />
        </button>
        <BreadcrumbPath
          side="B"
          refName={headLabel}
          filePath={diff.path}
          openTip={t.tipOpenInEditor}
          extraActions={rightHeaderActions}
          onOpen={() => onOpenFile(diff.path)}
        />
      </div>

      {viewMode === 'split' ? (
        <div className="split-body" ref={splitBodyRef}>
          <div
            className="diff-pane diff-pane-left"
            ref={leftPaneRef}
            onScroll={() => {
              syncOppositeScroll('left');
              scheduleConnectors();
            }}
          >
            <div className="diff-pane-content">{renderSideRows('left')}</div>
          </div>

          <svg
            className="connector-bridge"
            width={BRIDGE_WIDTH}
            height={bridgeHeight}
            viewBox={`0 0 ${BRIDGE_WIDTH} ${Math.max(1, bridgeHeight)}`}
            preserveAspectRatio="none"
          >
            {connectors.map((c) => {
              const cp = BRIDGE_WIDTH * 0.5;
              const dFill = [
                `M 0 ${c.yL1}`,
                `C ${cp} ${c.yL1}, ${cp} ${c.yR1}, ${BRIDGE_WIDTH} ${c.yR1}`,
                `L ${BRIDGE_WIDTH} ${c.yR2}`,
                `C ${cp} ${c.yR2}, ${cp} ${c.yL2}, 0 ${c.yL2}`,
                'Z',
              ].join(' ');
              const dTop = `M 0 ${c.yL1} C ${cp} ${c.yL1}, ${cp} ${c.yR1}, ${BRIDGE_WIDTH} ${c.yR1}`;
              const dBot = `M 0 ${c.yL2} C ${cp} ${c.yL2}, ${cp} ${c.yR2}, ${BRIDGE_WIDTH} ${c.yR2}`;
              const cls = `conn conn-${c.type} ${c.active ? 'is-active' : ''}`;
              return (
                <g
                  key={c.hunkId}
                  className={cls}
                  onClick={() => onSelectHunk(c.hunkIndex)}
                >
                  <path className="conn-fill" d={dFill} />
                  <path className="conn-stroke" d={dTop} fill="none" />
                  <path className="conn-stroke" d={dBot} fill="none" />
                </g>
              );
            })}
          </svg>

          <div
            className="diff-pane diff-pane-right"
            ref={rightPaneRef}
            onScroll={() => {
              syncOppositeScroll('right');
              scheduleConnectors();
            }}
          >
            <div className="diff-pane-content">{renderSideRows('right')}</div>
          </div>

          <div className="overview-ruler" data-tip={t.changeOverview}>
            {hunks.map((h, idx) => {
              const anchorLine = h.rightCount > 0 ? h.rightStart : h.leftStart;
              const spanLines = Math.max(1, h.rightCount, h.leftCount);
              const topPct = Math.min(98, (Math.max(0, anchorLine - 1) / totalRightLines) * 100);
              const heightPct = Math.max(1.2, (spanLines / totalRightLines) * 100);
              return (
                <button
                  key={h.id}
                  type="button"
                  className={`ruler-tick ruler-${h.type} ${idx === activeHunkIndex ? 'is-active' : ''}`}
                  style={{ top: `${topPct}%`, height: `${Math.min(100 - topPct, heightPct)}%` }}
                  onClick={() => onSelectHunk(idx)}
                  data-tip={t.changeOfTotal(idx + 1, hunks.length)}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <div className="unified-body" ref={unifiedPaneRef}>
          <div className="diff-pane-content">{renderUnifiedRows()}</div>
        </div>
      )}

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
            <span>{copiedMode === 'selection' ? t.copied : t.copyForAgent}</span>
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

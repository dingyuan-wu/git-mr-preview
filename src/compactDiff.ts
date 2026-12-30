import type { CompareMode, DiffSegment, FileDiffPayload, WordSpan } from './types';

export interface CompactLine {
  kind: 'context' | 'add' | 'delete';
  leftLine: number | null;
  rightLine: number | null;
  text: string;
  spans?: WordSpan[];
}

export interface CompactHunk {
  id: string;
  hunkIds: number[];
  header: string;
  leftStart: number;
  leftCount: number;
  rightStart: number;
  rightCount: number;
  lines: CompactLine[];
}

export interface AgentFormatMeta {
  baseBranch?: string;
  headBranch?: string;
  mode?: CompareMode;
}

interface RawChunk {
  kind: 'equal' | 'hunk';
  hunkId?: number;
  leftStart: number;
  rightStart: number;
  leftCount: number;
  rightCount: number;
  lines: CompactLine[];
}

function toRawChunks(segments: DiffSegment[]): RawChunk[] {
  const chunks: RawChunk[] = [];
  for (const seg of segments) {
    if (seg.kind === 'equal') {
      chunks.push({
        kind: 'equal',
        leftStart: seg.leftStart,
        rightStart: seg.rightStart,
        leftCount: seg.texts.length,
        rightCount: seg.texts.length,
        lines: seg.texts.map((text, i) => ({
          kind: 'context',
          leftLine: seg.leftStart + i,
          rightLine: seg.rightStart + i,
          text,
        })),
      });
    } else {
      const h = seg.hunk;
      const lines: CompactLine[] = [
        ...h.leftLines.map((l) => ({
          kind: 'delete' as const,
          leftLine: l.lineNumber,
          rightLine: null,
          text: l.text,
          spans: l.spans,
        })),
        ...h.rightLines.map((l) => ({
          kind: 'add' as const,
          leftLine: null,
          rightLine: l.lineNumber,
          text: l.text,
          spans: l.spans,
        })),
      ];
      chunks.push({
        kind: 'hunk',
        hunkId: h.id,
        leftStart: h.leftStart,
        rightStart: h.rightStart,
        leftCount: h.leftCount,
        rightCount: h.rightCount,
        lines,
      });
    }
  }
  return chunks;
}

/**
 * Convert a FileDiffPayload into standard git-diff-style compact hunks with
 * configurable context lines (e.g. 0, 3, 8), automatically merging adjacent
 * hunks whose context windows overlap.
 */
export function buildCompactHunks(
  diff: FileDiffPayload,
  contextLines = 3,
): CompactHunk[] {
  const ctx = Math.max(0, Math.floor(contextLines));
  const chunks = toRawChunks(diff.segments);
  const hunkIndices: number[] = [];
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].kind === 'hunk') hunkIndices.push(i);
  }
  if (hunkIndices.length === 0) return [];

  // Group hunk chunk indices whenever the equal gap between them is <= 2 * ctx
  const groups: number[][] = [];
  let currentGroup: number[] = [hunkIndices[0]];
  for (let i = 1; i < hunkIndices.length; i++) {
    const prevIdx = hunkIndices[i - 1];
    const nextIdx = hunkIndices[i];
    let gapLines = 0;
    for (let k = prevIdx + 1; k < nextIdx; k++) {
      if (chunks[k].kind === 'equal') {
        gapLines += chunks[k].lines.length;
      }
    }
    if (gapLines <= ctx * 2) {
      currentGroup.push(nextIdx);
    } else {
      groups.push(currentGroup);
      currentGroup = [nextIdx];
    }
  }
  groups.push(currentGroup);

  const result: CompactHunk[] = [];

  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const group = groups[gIdx];
    const firstIdx = group[0];
    const lastIdx = group[group.length - 1];
    const lines: CompactLine[] = [];
    const hunkIds: number[] = [];

    // Leading context from preceding equal chunk
    if (ctx > 0 && firstIdx > 0 && chunks[firstIdx - 1].kind === 'equal') {
      const prevEq = chunks[firstIdx - 1].lines;
      lines.push(...prevEq.slice(Math.max(0, prevEq.length - ctx)));
    }

    // All chunks from firstIdx through lastIdx
    for (let k = firstIdx; k <= lastIdx; k++) {
      const c = chunks[k];
      if (c.kind === 'hunk' && c.hunkId !== undefined) {
        hunkIds.push(c.hunkId);
      }
      lines.push(...c.lines);
    }

    // Trailing context from following equal chunk
    if (ctx > 0 && lastIdx + 1 < chunks.length && chunks[lastIdx + 1].kind === 'equal') {
      const nextEq = chunks[lastIdx + 1].lines;
      lines.push(...nextEq.slice(0, ctx));
    }

    let leftStart = 0;
    let leftCount = 0;
    let rightStart = 0;
    let rightCount = 0;

    for (const l of lines) {
      if (l.leftLine !== null) {
        if (leftStart === 0) leftStart = l.leftLine;
        leftCount++;
      }
      if (l.rightLine !== null) {
        if (rightStart === 0) rightStart = l.rightLine;
        rightCount++;
      }
    }

    // Standard git unified header convention for pure add/delete with 0 context
    if (leftCount === 0) {
      leftStart = chunks[firstIdx].leftStart;
    }
    if (rightCount === 0) {
      rightStart = chunks[firstIdx].rightStart;
    }

    const header = `@@ -${leftStart},${leftCount} +${rightStart},${rightCount} @@`;
    result.push({
      id: `ch-${gIdx + 1}`,
      hunkIds,
      header,
      leftStart,
      leftCount,
      rightStart,
      rightCount,
      lines,
    });
  }

  return result;
}

export function formatUnifiedPatch(diff: FileDiffPayload, contextLines = 3): string {
  const oldHeader = diff.status === 'A' ? '/dev/null' : `a/${diff.oldPath ?? diff.path}`;
  const newHeader = diff.status === 'D' ? '/dev/null' : `b/${diff.path}`;
  const hunks = buildCompactHunks(diff, contextLines);
  const out: string[] = [`--- ${oldHeader}`, `+++ ${newHeader}`];
  for (const h of hunks) {
    out.push(h.header);
    for (const l of h.lines) {
      const prefix = l.kind === 'add' ? '+' : l.kind === 'delete' ? '-' : ' ';
      out.push(`${prefix}${l.text}`);
    }
  }
  return out.join('\n');
}

function formatBranchMeta(meta?: AgentFormatMeta): string {
  if (!meta?.baseBranch || !meta?.headBranch) return '';
  const sep = meta.mode === 'two-dot' ? '..' : '...';
  return ` | \`${meta.baseBranch}${sep}${meta.headBranch}\``;
}

export function describeLineRange(lines: CompactLine[]): string {
  const rightNums = lines
    .map((l) => l.rightLine)
    .filter((n): n is number => n !== null);
  if (rightNums.length > 0) {
    const min = Math.min(...rightNums);
    const max = Math.max(...rightNums);
    return min === max ? `L${min}` : `L${min}-L${max}`;
  }

  const leftNums = lines
    .map((l) => l.leftLine)
    .filter((n): n is number => n !== null);
  if (leftNums.length > 0) {
    const min = Math.min(...leftNums);
    const max = Math.max(...leftNums);
    return min === max ? `old L${min}` : `old L${min}-L${max}`;
  }
  return '';
}

function formatNumberedDiffLines(lines: CompactLine[]): string[] {
  let maxNum = 1;
  for (const l of lines) {
    const n = l.rightLine ?? l.leftLine ?? 0;
    if (n > maxNum) maxNum = n;
  }
  const width = Math.max(3, String(maxNum).length);

  return lines.map((l) => {
    const prefix = l.kind === 'add' ? '+' : l.kind === 'delete' ? '-' : ' ';
    const num = l.kind === 'delete' ? l.leftLine : (l.rightLine ?? l.leftLine);
    const numStr = num !== null ? String(num).padStart(width, ' ') : ' '.repeat(width);
    return `${prefix}${numStr} | ${l.text}`;
  });
}

/**
 * Format an explicit selection of lines with exact per-line numbers for AI agents.
 */
export function formatAgentLines(params: {
  path: string;
  oldPath?: string;
  lines: CompactLine[];
  meta?: AgentFormatMeta;
}): string {
  const { path, oldPath, lines, meta } = params;
  const range = describeLineRange(lines);
  const pathPart = oldPath ? `\`${oldPath}\` → \`${path}\`` : `\`${path}\``;
  const infoParts = [range, formatBranchMeta(meta).replace(/^ \| /, '')].filter(Boolean);
  const header = `File: ${pathPart}${infoParts.length > 0 ? ` (${infoParts.join(' | ')})` : ''}`;

  return [header, '```diff', ...formatNumberedDiffLines(lines), '```'].join('\n');
}

/**
 * Format a single compact hunk with exact per-line numbers for AI agents.
 */
export function formatAgentHunk(
  diff: FileDiffPayload,
  hunk: CompactHunk,
  meta?: AgentFormatMeta,
): string {
  const range = describeLineRange(hunk.lines);
  const pathPart = diff.oldPath ? `\`${diff.oldPath}\` → \`${diff.path}\`` : `\`${diff.path}\``;
  const infoParts = [range, formatBranchMeta(meta).replace(/^ \| /, '')].filter(Boolean);
  const header = `File: ${pathPart}${infoParts.length > 0 ? ` (${infoParts.join(' | ')})` : ''}`;

  return [header, '```diff', hunk.header, ...formatNumberedDiffLines(hunk.lines), '```'].join('\n');
}

/**
 * Format a whole file's diff hunks with exact per-line numbers for AI agents.
 */
export function formatAgentFileDiff(
  diff: FileDiffPayload,
  contextLines = 3,
  meta?: AgentFormatMeta,
): string {
  const pathPart = diff.oldPath ? `\`${diff.oldPath}\` → \`${diff.path}\`` : `\`${diff.path}\``;
  const stats = `+${diff.additions}/-${diff.deletions}`;
  const totalLines = diff.status === 'D' ? diff.leftTotalLines : diff.rightTotalLines;
  const lineInfo = totalLines > 0 ? `${totalLines} lines` : '';
  const metaTail = formatBranchMeta(meta);
  const summaryMeta = [diff.status, stats, lineInfo].filter(Boolean).join(', ');
  const header = `File: ${pathPart} (${summaryMeta}${metaTail})`;

  const hunks = buildCompactHunks(diff, contextLines);
  if (hunks.length === 0) {
    return `${header}\n_(no text hunks)_`;
  }

  const body: string[] = [];
  for (const h of hunks) {
    body.push(h.header);
    body.push(...formatNumberedDiffLines(h.lines));
  }
  return [header, '```diff', ...body, '```'].join('\n');
}

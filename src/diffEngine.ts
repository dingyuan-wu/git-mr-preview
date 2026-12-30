import { diffLines, diffWordsWithSpace } from 'diff';
import type {
  DiffHunk,
  DiffLine,
  DiffSegment,
  FileDiffPayload,
  FileStatus,
  WordSpan,
} from './types';

function splitLines(content: string): string[] {
  if (content.length === 0) {
    return [];
  }
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function lineSimilarity(a: string, b: string): number {
  const ta = a.trim();
  const tb = b.trim();
  if (!ta && !tb) return 1;
  if (!ta || !tb) return 0;
  if (ta === tb) return 1;

  const tokensA = ta.split(/(\s+|[^\w]+)/).filter(Boolean);
  const tokensB = tb.split(/(\s+|[^\w]+)/).filter(Boolean);
  const counts = new Map<string, number>();
  for (const tok of tokensA) {
    counts.set(tok, (counts.get(tok) ?? 0) + 1);
  }
  let shared = 0;
  for (const tok of tokensB) {
    const n = counts.get(tok) ?? 0;
    if (n > 0) {
      shared++;
      counts.set(tok, n - 1);
    }
  }
  return (2 * shared) / (tokensA.length + tokensB.length);
}

function computeInlineSpans(leftText: string, rightText: string): {
  leftSpans: WordSpan[];
  rightSpans: WordSpan[];
} {
  // Guard very long minified lines from slow word diffing
  if (leftText.length + rightText.length > 4000) {
    return {
      leftSpans: [{ text: leftText, changed: true }],
      rightSpans: [{ text: rightText, changed: true }],
    };
  }
  const parts = diffWordsWithSpace(leftText, rightText);
  const leftSpans: WordSpan[] = [];
  const rightSpans: WordSpan[] = [];

  for (const part of parts) {
    if (part.removed) {
      leftSpans.push({ text: part.value, changed: true });
    } else if (part.added) {
      rightSpans.push({ text: part.value, changed: true });
    } else {
      leftSpans.push({ text: part.value, changed: false });
      rightSpans.push({ text: part.value, changed: false });
    }
  }

  return { leftSpans, rightSpans };
}

/**
 * Match lines between removed[] and added[] inside a modify hunk so that
 * modified lines get word-level highlights (`kind: 'modify'`), while purely
 * inserted or deleted extra lines keep `kind: 'add'` / `kind: 'delete'`.
 */
function buildModifyLines(
  removedTexts: string[],
  addedTexts: string[],
  leftStart: number,
  rightStart: number,
): { leftLines: DiffLine[]; rightLines: DiffLine[] } {
  const leftLines: DiffLine[] = removedTexts.map((text, i) => ({
    lineNumber: leftStart + i,
    text,
    kind: 'delete',
  }));
  const rightLines: DiffLine[] = addedTexts.map((text, i) => ({
    lineNumber: rightStart + i,
    text,
    kind: 'add',
  }));

  // For huge replace blocks, pair linearly up to min length to keep O(n)
  if (removedTexts.length * addedTexts.length > 2500) {
    const count = Math.min(removedTexts.length, addedTexts.length);
    for (let i = 0; i < count; i++) {
      const { leftSpans, rightSpans } = computeInlineSpans(removedTexts[i], addedTexts[i]);
      leftLines[i].kind = 'modify';
      leftLines[i].spans = leftSpans;
      rightLines[i].kind = 'modify';
      rightLines[i].spans = rightSpans;
    }
    return { leftLines, rightLines };
  }

  // DP LCS-style maximum-weight monotonic matching for natural line pairing
  const m = removedTexts.length;
  const n = addedTexts.length;
  const THRESHOLD = 0.32;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  const sim: number[][] = Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (__, j) => lineSimilarity(removedTexts[i], addedTexts[j])),
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      let best = Math.max(dp[i + 1][j], dp[i][j + 1]);
      if (sim[i][j] >= THRESHOLD) {
        const score = sim[i][j] + dp[i + 1][j + 1];
        if (score > best) {
          best = score;
        }
      }
      dp[i][j] = best;
    }
  }

  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (sim[i][j] >= THRESHOLD && Math.abs(dp[i][j] - (sim[i][j] + dp[i + 1][j + 1])) < 1e-9) {
      const { leftSpans, rightSpans } = computeInlineSpans(removedTexts[i], addedTexts[j]);
      leftLines[i].kind = 'modify';
      leftLines[i].spans = leftSpans;
      rightLines[j].kind = 'modify';
      rightLines[j].spans = rightSpans;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      i++;
    } else {
      j++;
    }
  }

  // If counts are equal and a 1-to-1 unmatched single line exists (e.g. completely rewritten line),
  // still mark it as modify so it displays with Riffle's ~ change highlight.
  if (m === 1 && n === 1 && leftLines[0].kind !== 'modify') {
    const { leftSpans, rightSpans } = computeInlineSpans(removedTexts[0], addedTexts[0]);
    leftLines[0].kind = 'modify';
    leftLines[0].spans = leftSpans;
    rightLines[0].kind = 'modify';
    rightLines[0].spans = rightSpans;
  }

  return { leftLines, rightLines };
}

export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  const base = lower.split('/').pop() ?? lower;
  if (base === 'dockerfile' || base.startsWith('dockerfile.')) return 'dockerfile';
  if (base === 'makefile' || base === 'gnumakefile') return 'makefile';

  const ext = base.includes('.') ? base.split('.').pop() ?? '' : '';
  const map: Record<string, string> = {
    ts: 'typescript',
    tsx: 'typescript',
    mts: 'typescript',
    cts: 'typescript',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    json: 'json',
    jsonc: 'json',
    go: 'go',
    rs: 'rust',
    py: 'python',
    rb: 'ruby',
    java: 'java',
    kt: 'kotlin',
    kts: 'kotlin',
    swift: 'swift',
    c: 'c',
    h: 'c',
    cc: 'cpp',
    cpp: 'cpp',
    cxx: 'cpp',
    hpp: 'cpp',
    cs: 'csharp',
    php: 'php',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    yaml: 'yaml',
    yml: 'yaml',
    toml: 'ini',
    ini: 'ini',
    xml: 'xml',
    html: 'xml',
    htm: 'xml',
    svg: 'xml',
    vue: 'xml',
    css: 'css',
    scss: 'scss',
    less: 'less',
    sql: 'sql',
    md: 'markdown',
    mdx: 'markdown',
    proto: 'protobuf',
    graphql: 'graphql',
    gql: 'graphql',
    lua: 'lua',
    dart: 'dart',
    scala: 'scala',
    r: 'r',
  };
  return map[ext] ?? 'plaintext';
}

export function computeFileDiff(params: {
  path: string;
  oldPath?: string;
  status: FileStatus;
  leftContent: string;
  rightContent: string;
  binary?: boolean;
  tooLarge?: boolean;
}): FileDiffPayload {
  const { path, oldPath, status, leftContent, rightContent, binary = false, tooLarge = false } = params;
  const language = detectLanguage(path);

  if (binary || tooLarge) {
    return {
      path,
      oldPath,
      status,
      binary,
      tooLarge,
      language,
      additions: 0,
      deletions: 0,
      leftTotalLines: 0,
      rightTotalLines: 0,
      segments: [],
      hunksCount: 0,
    };
  }

  const leftArr = splitLines(leftContent);
  const rightArr = splitLines(rightContent);

  const normalizedLeft = leftArr.length > 0 ? `${leftArr.join('\n')}\n` : '';
  const normalizedRight = rightArr.length > 0 ? `${rightArr.join('\n')}\n` : '';

  const rawParts = diffLines(normalizedLeft, normalizedRight);

  const segments: DiffSegment[] = [];
  let leftLine = 1;
  let rightLine = 1;
  let hunkId = 1;
  let equalSeq = 1;
  let additions = 0;
  let deletions = 0;

  let idx = 0;
  while (idx < rawParts.length) {
    const part = rawParts[idx];

    if (!part.added && !part.removed) {
      const texts = splitLines(part.value);
      if (texts.length > 0) {
        segments.push({
          kind: 'equal',
          id: `eq-${equalSeq++}`,
          leftStart: leftLine,
          rightStart: rightLine,
          texts,
        });
        leftLine += texts.length;
        rightLine += texts.length;
      }
      idx++;
      continue;
    }

    // Collect consecutive removed/added parts into a single logical hunk
    const removedTexts: string[] = [];
    const addedTexts: string[] = [];
    while (idx < rawParts.length && (rawParts[idx].added || rawParts[idx].removed)) {
      const p = rawParts[idx];
      const lines = splitLines(p.value);
      if (p.removed) {
        removedTexts.push(...lines);
      } else if (p.added) {
        addedTexts.push(...lines);
      }
      idx++;
    }

    if (removedTexts.length === 0 && addedTexts.length === 0) {
      continue;
    }

    deletions += removedTexts.length;
    additions += addedTexts.length;

    let hunk: DiffHunk;
    if (removedTexts.length > 0 && addedTexts.length > 0) {
      const { leftLines, rightLines } = buildModifyLines(
        removedTexts,
        addedTexts,
        leftLine,
        rightLine,
      );
      hunk = {
        id: hunkId++,
        type: 'modify',
        leftStart: leftLine,
        leftCount: removedTexts.length,
        rightStart: rightLine,
        rightCount: addedTexts.length,
        leftLines,
        rightLines,
      };
    } else if (addedTexts.length > 0) {
      const rightLines: DiffLine[] = addedTexts.map((text, k) => ({
        lineNumber: rightLine + k,
        text,
        kind: 'add',
      }));
      hunk = {
        id: hunkId++,
        type: 'add',
        leftStart: leftLine - 1,
        leftCount: 0,
        rightStart: rightLine,
        rightCount: addedTexts.length,
        leftLines: [],
        rightLines,
      };
    } else {
      const leftLines: DiffLine[] = removedTexts.map((text, k) => ({
        lineNumber: leftLine + k,
        text,
        kind: 'delete',
      }));
      hunk = {
        id: hunkId++,
        type: 'delete',
        leftStart: leftLine,
        leftCount: removedTexts.length,
        rightStart: rightLine - 1,
        rightCount: 0,
        leftLines,
        rightLines: [],
      };
    }

    segments.push({ kind: 'hunk', hunk });
    leftLine += removedTexts.length;
    rightLine += addedTexts.length;
  }

  return {
    path,
    oldPath,
    status,
    binary: false,
    tooLarge: false,
    language,
    additions,
    deletions,
    leftTotalLines: leftArr.length,
    rightTotalLines: rightArr.length,
    segments,
    hunksCount: hunkId - 1,
  };
}

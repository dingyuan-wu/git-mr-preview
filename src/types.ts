export type CompareMode = 'three-dot' | 'two-dot';

export type Locale = 'zh' | 'en';

export type FileStatus = 'A' | 'M' | 'D' | 'R' | 'C';

export interface BranchInfo {
  name: string;
  kind: 'local' | 'remote';
  isCurrent: boolean;
  commit: string;
  subject: string;
  date: string;
}

export interface DiffFileSummary {
  path: string;
  oldPath?: string;
  status: FileStatus;
  additions: number;
  deletions: number;
  binary: boolean;
}

export interface WordSpan {
  text: string;
  changed: boolean;
}

export type LineChangeKind = 'add' | 'delete' | 'modify';

export interface DiffLine {
  lineNumber: number;
  text: string;
  kind: LineChangeKind;
  spans?: WordSpan[];
}

export type HunkType = 'add' | 'delete' | 'modify';

export interface DiffHunk {
  id: number;
  type: HunkType;
  /** 1-based line number on left where this hunk starts (or insertion point line after which it appears; 0 means before line 1). */
  leftStart: number;
  leftCount: number;
  /** 1-based line number on right where this hunk starts (or deletion point line after which it appears; 0 means before line 1). */
  rightStart: number;
  rightCount: number;
  leftLines: DiffLine[];
  rightLines: DiffLine[];
}

export type DiffSegment =
  | {
      kind: 'equal';
      id: string;
      leftStart: number;
      rightStart: number;
      texts: string[];
    }
  | {
      kind: 'hunk';
      hunk: DiffHunk;
    };

export interface FileDiffPayload {
  path: string;
  oldPath?: string;
  status: FileStatus;
  binary: boolean;
  tooLarge?: boolean;
  language: string;
  additions: number;
  deletions: number;
  leftTotalLines: number;
  rightTotalLines: number;
  segments: DiffSegment[];
  hunksCount: number;
}

export interface CommitFileChange {
  status: FileStatus;
  path: string;
  oldPath?: string;
}

export interface CommitSummary {
  hash: string;
  shortHash: string;
  author: string;
  initials: string;
  date: string;
  shortDate: string;
  subject: string;
  body: string;
  files: CommitFileChange[];
}

export interface CompareSummary {
  repoName: string;
  repoRoot: string;
  baseBranch: string;
  headBranch: string;
  mode: CompareMode;
  effectiveLeftRef: string;
  effectiveRightRef: string;
  mergeBase?: string;
  files: DiffFileSummary[];
  commits: CommitSummary[];
}

export interface InitPayload {
  repoName: string;
  repoRoot: string;
  branches: BranchInfo[];
  currentBranch: string;
  defaultBase: string;
  defaultHead: string;
  defaultMode: CompareMode;
  locale: Locale;
}

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'compare'; baseBranch: string; headBranch: string; mode: CompareMode }
  | {
      type: 'loadFileDiff';
      path: string;
      oldPath?: string;
      status: FileStatus;
      leftRef: string;
      rightRef: string;
    }
  | {
      type: 'loadBatchDiffs';
      requestId: number;
      files: Array<{ path: string; oldPath?: string; status: FileStatus }>;
      leftRef: string;
      rightRef: string;
    }
  | { type: 'openFile'; path: string }
  | { type: 'setLocale'; locale: Locale }
  | { type: 'refresh'; baseBranch: string; headBranch: string; mode: CompareMode };

export type ExtensionToWebviewMessage =
  | { type: 'init'; payload: InitPayload }
  | { type: 'compareResult'; payload: CompareSummary }
  | { type: 'fileDiffResult'; payload: FileDiffPayload }
  | { type: 'batchDiffsResult'; requestId: number; payloads: FileDiffPayload[] }
  | { type: 'error'; message: string };

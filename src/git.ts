import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  BranchInfo,
  CommitFileChange,
  CommitSummary,
  CompareMode,
  CompareSummary,
  DiffFileSummary,
  FileStatus,
} from './types';

const execFileAsync = promisify(execFile);

const MAX_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB guard per file
const MAX_EXEC_BUFFER = 20 * 1024 * 1024; // 20 MB

async function runGitText(repoRoot: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: repoRoot,
    maxBuffer: MAX_EXEC_BUFFER,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
    },
  });
  return stdout;
}

async function runGitBuffer(repoRoot: string, args: string[]): Promise<Buffer> {
  const { stdout } = await execFileAsync('git', args, {
    cwd: repoRoot,
    maxBuffer: MAX_EXEC_BUFFER,
    encoding: 'buffer',
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
    },
  });
  return stdout;
}

export async function findGitRoot(cwd: string): Promise<string> {
  const out = await runGitText(cwd, ['rev-parse', '--show-toplevel']);
  return out.trim();
}

export async function getCurrentBranch(repoRoot: string): Promise<string> {
  const name = (await runGitText(repoRoot, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim();
  if (name && name !== 'HEAD') {
    return name;
  }
  return (await runGitText(repoRoot, ['rev-parse', '--short', 'HEAD'])).trim();
}

export async function listBranches(repoRoot: string): Promise<{
  branches: BranchInfo[];
  currentBranch: string;
}> {
  const currentBranch = await getCurrentBranch(repoRoot);
  const sep = '\x1f';
  const format = [
    '%(refname)',
    '%(refname:short)',
    '%(objectname:short)',
    '%(committerdate:short)',
    '%(contents:subject)',
  ].join(sep);

  const out = await runGitText(repoRoot, [
    'for-each-ref',
    '--sort=-committerdate',
    `--format=${format}`,
    'refs/heads',
    'refs/remotes',
  ]);

  const branches: BranchInfo[] = [];
  for (const line of out.split('\n')) {
    if (!line.trim()) continue;
    const [fullRef, shortName, commit, date, ...subjectParts] = line.split(sep);
    if (!fullRef || !shortName) continue;
    // Skip symbolic remote HEAD pointers (e.g. refs/remotes/origin/HEAD)
    if (fullRef.endsWith('/HEAD') || shortName.endsWith('/HEAD')) continue;

    const kind: 'local' | 'remote' = fullRef.startsWith('refs/heads/') ? 'local' : 'remote';
    branches.push({
      name: shortName,
      kind,
      isCurrent: kind === 'local' && shortName === currentBranch,
      commit: commit ?? '',
      date: date ?? '',
      subject: subjectParts.join(sep).trim(),
    });
  }

  return { branches, currentBranch };
}

export function pickDefaultBranches(
  branches: BranchInfo[],
  currentBranch: string,
): { defaultBase: string; defaultHead: string } {
  const names = new Set(branches.map((b) => b.name));
  const preferredBases = ['main', 'master', 'develop', 'dev', 'origin/main', 'origin/master', 'origin/develop'];

  let defaultHead = currentBranch;
  let defaultBase = preferredBases.find((b) => names.has(b) && b !== defaultHead);

  if (!defaultBase) {
    // If current branch IS main/master, compare current as base against the most recently updated other local branch
    if (preferredBases.includes(currentBranch)) {
      const otherLocal = branches.find((b) => b.kind === 'local' && b.name !== currentBranch);
      if (otherLocal) {
        defaultBase = currentBranch;
        defaultHead = otherLocal.name;
      } else {
        const remoteSame = branches.find(
          (b) => b.kind === 'remote' && b.name.endsWith(`/${currentBranch}`),
        );
        defaultBase = remoteSame?.name ?? currentBranch;
      }
    } else {
      const fallback = branches.find((b) => b.name !== defaultHead);
      defaultBase = fallback?.name ?? defaultHead;
    }
  }

  return { defaultBase, defaultHead };
}

function normalizeStatus(raw: string): FileStatus {
  const ch = raw.charAt(0).toUpperCase();
  if (ch === 'A' || ch === 'M' || ch === 'D' || ch === 'R' || ch === 'C') {
    return ch;
  }
  return 'M';
}

function parseNameStatusZ(raw: string): Array<{ status: FileStatus; path: string; oldPath?: string }> {
  const tokens = raw.split('\0');
  const results: Array<{ status: FileStatus; path: string; oldPath?: string }> = [];
  let i = 0;
  while (i < tokens.length) {
    const statusToken = tokens[i];
    if (!statusToken) {
      i++;
      continue;
    }
    const status = normalizeStatus(statusToken);
    if (status === 'R' || status === 'C') {
      const oldPath = tokens[i + 1];
      const newPath = tokens[i + 2];
      if (oldPath && newPath) {
        results.push({ status, oldPath, path: newPath });
      }
      i += 3;
    } else {
      const filePath = tokens[i + 1];
      if (filePath) {
        results.push({ status, path: filePath });
      }
      i += 2;
    }
  }
  return results;
}

function parseNumstatZ(raw: string): Map<string, { additions: number; deletions: number; binary: boolean }> {
  const map = new Map<string, { additions: number; deletions: number; binary: boolean }>();
  const tokens = raw.split('\0');
  let i = 0;
  while (i < tokens.length) {
    const entry = tokens[i];
    if (!entry) {
      i++;
      continue;
    }
    const tab1 = entry.indexOf('\t');
    const tab2 = tab1 >= 0 ? entry.indexOf('\t', tab1 + 1) : -1;
    if (tab1 < 0 || tab2 < 0) {
      i++;
      continue;
    }
    const addStr = entry.slice(0, tab1);
    const delStr = entry.slice(tab1 + 1, tab2);
    const rest = entry.slice(tab2 + 1);
    const binary = addStr === '-' || delStr === '-';
    const additions = binary ? 0 : Number.parseInt(addStr, 10) || 0;
    const deletions = binary ? 0 : Number.parseInt(delStr, 10) || 0;

    if (rest === '') {
      // Rename/copy format in --numstat -z: "<add>\t<del>\t\0<oldPath>\0<newPath>\0"
      const newPath = tokens[i + 2];
      if (newPath) {
        map.set(newPath, { additions, deletions, binary });
      }
      i += 3;
    } else {
      map.set(rest, { additions, deletions, binary });
      i += 1;
    }
  }
  return map;
}

function makeInitials(author: string): string {
  const parts = author.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function listRangeCommits(
  repoRoot: string,
  baseRef: string,
  headRef: string,
): Promise<CommitSummary[]> {
  const recordSep = '\x1e';
  const fieldSep = '\x1f';
  const format = [
    `${recordSep}%H`,
    '%h',
    '%an',
    '%ad',
    '%cs',
    '%s',
    '%b',
  ].join(fieldSep);

  let raw = '';
  try {
    raw = await runGitText(repoRoot, [
      'log',
      '-n',
      '100',
      '--date=format:%Y-%m-%d %H:%M',
      `--format=${format}${fieldSep}`,
      '--name-status',
      '-M',
      `${baseRef}..${headRef}`,
      '--',
    ]);
  } catch {
    return [];
  }

  const records = raw.split(recordSep).filter((r) => r.trim().length > 0);
  const commits: CommitSummary[] = [];

  for (const rec of records) {
    const fields = rec.split(fieldSep);
    if (fields.length < 7) continue;
    const [hash, shortHash, author, date, shortDate, subject, body, filesBlock = ''] = fields;
    const files: CommitFileChange[] = [];
    for (const line of filesBlock.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const cols = trimmed.split('\t');
      if (cols.length < 2) continue;
      const status = normalizeStatus(cols[0]);
      if ((status === 'R' || status === 'C') && cols.length >= 3) {
        files.push({ status, oldPath: cols[1], path: cols[2] });
      } else {
        files.push({ status, path: cols[1] });
      }
    }
    commits.push({
      hash: hash.trim(),
      shortHash: shortHash.trim(),
      author: author.trim(),
      initials: makeInitials(author),
      date: date.trim(),
      shortDate: shortDate.trim(),
      subject: subject.trim(),
      body: body.trim(),
      files,
    });
  }

  return commits;
}

async function verifyCommitRef(repoRoot: string, ref: string): Promise<string> {
  const out = await runGitText(repoRoot, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`]);
  return out.trim();
}

export async function compareBranches(
  repoRoot: string,
  baseBranch: string,
  headBranch: string,
  mode: CompareMode,
): Promise<CompareSummary> {
  const baseCommit = await verifyCommitRef(repoRoot, baseBranch);
  const headCommit = await verifyCommitRef(repoRoot, headBranch);

  let effectiveLeftRef = baseCommit;
  const effectiveRightRef = headCommit;
  let mergeBase: string | undefined;

  if (mode === 'three-dot') {
    try {
      mergeBase = (await runGitText(repoRoot, ['merge-base', '--', baseCommit, headCommit])).trim();
      if (mergeBase) {
        effectiveLeftRef = mergeBase;
      }
    } catch {
      // Unrelated histories fallback to direct baseCommit comparison
      mergeBase = undefined;
    }
  }

  const [nameStatusRaw, numstatRaw, commits] = await Promise.all([
    runGitText(repoRoot, ['diff', '--name-status', '-M', '-z', effectiveLeftRef, effectiveRightRef, '--']),
    runGitText(repoRoot, ['diff', '--numstat', '-M', '-z', effectiveLeftRef, effectiveRightRef, '--']),
    listRangeCommits(repoRoot, baseCommit, headCommit),
  ]);

  const parsedStatuses = parseNameStatusZ(nameStatusRaw);
  const statsMap = parseNumstatZ(numstatRaw);

  const files: DiffFileSummary[] = parsedStatuses.map((item) => {
    const stat = statsMap.get(item.path) ?? { additions: 0, deletions: 0, binary: false };
    return {
      path: item.path,
      oldPath: item.oldPath,
      status: item.status,
      additions: stat.additions,
      deletions: stat.deletions,
      binary: stat.binary,
    };
  });

  files.sort((a, b) => a.path.localeCompare(b.path));

  return {
    repoName: path.basename(repoRoot),
    repoRoot,
    baseBranch,
    headBranch,
    mode,
    effectiveLeftRef,
    effectiveRightRef,
    mergeBase,
    files,
    commits,
  };
}

function isBinaryBuffer(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 8000);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

export async function readFileAtRef(
  repoRoot: string,
  ref: string,
  filePath: string,
): Promise<{ content: string; binary: boolean; tooLarge: boolean }> {
  try {
    const buf = await runGitBuffer(repoRoot, ['show', `${ref}:${filePath}`]);
    if (isBinaryBuffer(buf)) {
      return { content: '', binary: true, tooLarge: false };
    }
    if (buf.length > MAX_TEXT_BYTES) {
      return { content: '', binary: false, tooLarge: true };
    }
    return { content: buf.toString('utf8'), binary: false, tooLarge: false };
  } catch {
    return { content: '', binary: false, tooLarge: false };
  }
}

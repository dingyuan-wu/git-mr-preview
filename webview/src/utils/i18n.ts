import type { FileStatus, Locale } from '../../../src/types';

export interface Messages {
  // Branch picker
  baseRole: string;
  compareRole: string;
  selectBranch: string;
  searchBranch: (role: string) => string;
  localBranches: (count: number) => string;
  remoteBranches: (count: number) => string;
  currentHead: string;
  noMatchingBranches: string;

  // Topbar tooltips & labels
  tipThreeDot: string;
  tipTwoDot: string;
  tipSwapBranches: string;
  tipToggleSidebar: string;
  tipSplitView: string;
  tipUnifiedView: string;
  tipCompactView: string;
  tipFilesSection: string;
  tipCommitsSection: (count: number) => string;
  tipRefresh: string;
  tipSwitchLocale: string;
  localeButtonLabel: string;
  dismiss: string;

  // Summary stats
  summaryStats: (counts: {
    total: number;
    M: number;
    A: number;
    D: number;
    R: number;
  }) => string;

  // Sidebar
  filterFileName: string;
  clearFilter: string;
  noFilesMatchFilter: string;
  renamedFrom: (oldPath: string) => string;
  dirTip: (dirPath: string, total: number) => string;
  statusFilterTip: Record<FileStatus, string>;

  // Diff view
  comparingBranches: string;
  noDifferences: string;
  loadingDiff: string;
  selectFilePrompt: string;
  binaryFileChanged: string;
  fileTooLarge: string;
  renamedNoChanges: string;
  renamedNoChangesShort: (oldPath: string) => string;
  noTextChanges: string;
  showLines: (count: number) => string;
  unchangedLines: (count: number) => string;
  tipOpenInEditor: string;
  tipSwapInline: string;
  changeOverview: string;
  changeOfTotal: (idx: number, total: number) => string;
  baseSuffix: string;

  // Compact diff view
  allFiles: (count: number) => string;
  currentFile: string;
  contextLabel: string;
  tipContextZero: string;
  tipContextN: (n: number) => string;
  expandAll: string;
  collapseAll: string;
  tipExpandAll: string;
  tipCollapseAll: string;
  copy: string;
  copied: string;
  copyHunk: string;
  copyChange: string;
  copyPatch: string;
  copiedPatch: string;
  tipCopyFilePatch: string;
  tipCopyHunk: string;
  tipCopyActiveHunk: string;
  tipCopyAllPatch: string;
  tipSelectLine: string;
  selectionSummary: (count: number, ref: string) => string;
  copyForAgent: string;
  clearSelection: string;
  noChangedFiles: string;
  loadingDiffs: string;
  loadMoreFiles: (remaining: number) => string;

  // Commits view
  filterCommits: string;
  noCommitsInRange: string;
  selectCommitPrompt: string;
  commitFilesCount: (count: number) => string;

  // Status bar
  tipTreeMode: string;
  tipFlatMode: string;
  tipWhitespace: string;
  tipWordWrap: string;
  tipFoldUnchanged: string;
  statusModeMr: (ref: string) => string;
  statusModeDirect: (base: string, head: string) => string;
  statusCounter: (fileIdx: number, totalFiles: number, hunkIdx: number, totalHunks: number) => string;
  tipPrevChange: string;
  tipNextChange: string;
}

const zh: Messages = {
  baseRole: '基准',
  compareRole: '对比',
  selectBranch: '选择分支',
  searchBranch: (role) => `搜索${role}分支…`,
  localBranches: (n) => `本地分支 (${n})`,
  remoteBranches: (n) => `远程分支 (${n})`,
  currentHead: '当前分支 (HEAD)',
  noMatchingBranches: '未找到匹配的分支',

  tipThreeDot: 'MR 三点对比 (merge-base) · 点击切为两点直接对比',
  tipTwoDot: '两点直接对比 (base..head) · 点击切为 MR 三点对比',
  tipSwapBranches: '交换对比分支 (A ⇄ B)',
  tipToggleSidebar: '显示 / 隐藏左侧文件树',
  tipSplitView: '左右分栏 Diff（曲线连接）',
  tipUnifiedView: '单栏全文 Diff',
  tipCompactView: '简洁 Diff（仅显示变更块 @@）',
  tipFilesSection: '变更文件视图',
  tipCommitsSection: (n) => `提交记录视图 (${n} 条提交)`,
  tipRefresh: '刷新分支与差异',
  tipSwitchLocale: '切换界面语言为 English',
  localeButtonLabel: '中',
  dismiss: '关闭',

  summaryStats: ({ total, M, A, D, R }) => {
    const parts = [`${total} 个文件`];
    if (M) parts.push(`${M} 修改`);
    if (A) parts.push(`${A} 新增`);
    if (D) parts.push(`${D} 删除`);
    if (R) parts.push(`${R} 重命名`);
    return parts.join(' · ');
  },

  filterFileName: '筛选文件名',
  clearFilter: '清空筛选',
  noFilesMatchFilter: '没有匹配的变更文件',
  renamedFrom: (oldPath) => `重命名自 ${oldPath}`,
  dirTip: (dirPath, total) => `${dirPath}（${total} 个变更文件）`,
  statusFilterTip: {
    A: '仅显示新增文件 (Added)',
    M: '仅显示修改文件 (Modified)',
    D: '仅显示删除文件 (Deleted)',
    R: '仅显示重命名文件 (Renamed)',
    C: '仅显示复制文件 (Copied)',
  },

  comparingBranches: '正在对比分支差异…',
  noDifferences: '两个分支之间没有差异',
  loadingDiff: '正在加载文件差异…',
  selectFilePrompt: '请从左侧选择一个文件查看差异',
  binaryFileChanged: '二进制文件已变更',
  fileTooLarge: '文件过大（超过 2 MB），暂不支持内联预览',
  renamedNoChanges: '文件已重命名，内容无变更',
  renamedNoChangesShort: (oldPath) => `重命名自 ${oldPath}，内容无变更`,
  noTextChanges: '无文本内容变更',
  showLines: (n) => `展开 ${n} 行`,
  unchangedLines: (n) => `${n} 行未变更`,
  tipOpenInEditor: '在编辑器中打开文件',
  tipSwapInline: '交换左右分支 (A ⇄ B)',
  changeOverview: '变更概览',
  changeOfTotal: (idx, total) => `第 ${idx} / ${total} 处变更`,
  baseSuffix: '基准',

  allFiles: (n) => `全部文件 (${n})`,
  currentFile: '当前文件',
  contextLabel: '上下文',
  tipContextZero: '仅显示变更行（0 行上下文）',
  tipContextN: (n) => `变更块前后保留 ${n} 行上下文`,
  expandAll: '全部展开',
  collapseAll: '全部折叠',
  tipExpandAll: '展开所有文件卡片',
  tipCollapseAll: '折叠所有文件卡片',
  copy: '复制',
  copied: '已复制',
  copyHunk: '复制块',
  copyChange: '复制当前块',
  copyPatch: '复制全部',
  copiedPatch: '已复制全部',
  tipCopyFilePatch: '复制该文件 Diff 给 Agent（含精确行号）',
  tipCopyHunk: '复制该变更块给 Agent（含文件路径与行号）',
  tipCopyActiveHunk: '复制当前选中变更块给 Agent（含文件路径与行号）',
  tipCopyAllPatch: '复制当前可见全部文件 Diff 给 Agent（含精确行号）',
  tipSelectLine: '点击或按住拖动行号框选多行（也可直接拖选代码区块后复制给 Agent）',
  selectionSummary: (count, ref) => `已选 ${count} 行 · ${ref}`,
  copyForAgent: '复制给 Agent',
  clearSelection: '取消',
  noChangedFiles: '无变更文件',
  loadingDiffs: '正在加载差异…',
  loadMoreFiles: (remaining) => `加载更多文件（剩余 ${remaining} 个）`,

  filterCommits: '筛选提交记录',
  noCommitsInRange: '当前分支区间没有提交记录',
  selectCommitPrompt: '选择一条提交记录查看详情',
  commitFilesCount: (n) => `${n} 个文件`,

  tipTreeMode: '当前：文件树模式 · 点击切为平铺列表',
  tipFlatMode: '当前：平铺列表 · 点击切为文件树',
  tipWhitespace: '显示 / 隐藏空白字符',
  tipWordWrap: '开启 / 关闭自动换行',
  tipFoldUnchanged: '折叠 / 展开未变更代码行',
  statusModeMr: (ref) => `MR 模式 (merge-base ${ref})`,
  statusModeDirect: (base, head) => `直接对比 (${base}..${head})`,
  statusCounter: (fileIdx, totalFiles, hunkIdx, totalHunks) =>
    totalHunks > 0
      ? `第 ${fileIdx}/${totalFiles} 个文件 · 第 ${hunkIdx}/${totalHunks} 处变更`
      : `第 ${fileIdx}/${totalFiles} 个文件`,
  tipPrevChange: '上一处变更 ([ 或 ⌥↑)',
  tipNextChange: '下一处变更 (] 或 ⌥↓)',
};

const en: Messages = {
  baseRole: 'base',
  compareRole: 'compare',
  selectBranch: 'Select branch',
  searchBranch: (role) => `Search ${role} branch…`,
  localBranches: (n) => `Local (${n})`,
  remoteBranches: (n) => `Remote (${n})`,
  currentHead: 'Current HEAD',
  noMatchingBranches: 'No matching branches',

  tipThreeDot: 'MR Merge-Base diff (base...head) · Click for Direct diff (base..head)',
  tipTwoDot: 'Direct diff (base..head) · Click for MR Merge-Base diff (base...head)',
  tipSwapBranches: 'Swap base and compare branches (A ⇄ B)',
  tipToggleSidebar: 'Show / hide file tree sidebar',
  tipSplitView: 'Side-by-Side Diff (curved connectors)',
  tipUnifiedView: 'Full-File Unified Diff',
  tipCompactView: 'Compact Diff (classic @@ hunks only)',
  tipFilesSection: 'Changed files view',
  tipCommitsSection: (n) => `Commits view (${n} commits)`,
  tipRefresh: 'Refresh branches and diff',
  tipSwitchLocale: 'Switch UI language to 中文',
  localeButtonLabel: 'EN',
  dismiss: 'Dismiss',

  summaryStats: ({ total, M, A, D, R }) => {
    const parts = [`${total} ${total === 1 ? 'file' : 'files'}`];
    if (M) parts.push(`${M} modified`);
    if (A) parts.push(`${A} added`);
    if (D) parts.push(`${D} deleted`);
    if (R) parts.push(`${R} renamed`);
    return parts.join(' · ');
  },

  filterFileName: 'Filter File Name',
  clearFilter: 'Clear filter',
  noFilesMatchFilter: 'No changed files match the filter',
  renamedFrom: (oldPath) => `renamed from ${oldPath}`,
  dirTip: (dirPath, total) => `${dirPath} (${total} ${total === 1 ? 'file' : 'files'})`,
  statusFilterTip: {
    A: 'Filter Added files',
    M: 'Filter Modified files',
    D: 'Filter Deleted files',
    R: 'Filter Renamed files',
    C: 'Filter Copied files',
  },

  comparingBranches: 'Comparing branches…',
  noDifferences: 'No differences between branches',
  loadingDiff: 'Loading diff…',
  selectFilePrompt: 'Select a file from the tree to inspect differences',
  binaryFileChanged: 'Binary file changed',
  fileTooLarge: 'File too large to render inline (> 2 MB)',
  renamedNoChanges: 'File renamed without content changes',
  renamedNoChangesShort: (oldPath) => `Renamed from ${oldPath} without content changes`,
  noTextChanges: 'No text changes',
  showLines: (n) => `Show ${n} lines`,
  unchangedLines: (n) => `${n} unchanged lines`,
  tipOpenInEditor: 'Open file in editor',
  tipSwapInline: 'Swap left and right branches (A ⇄ B)',
  changeOverview: 'Change overview',
  changeOfTotal: (idx, total) => `Change ${idx} of ${total}`,
  baseSuffix: 'base',

  allFiles: (n) => `All Files (${n})`,
  currentFile: 'Current File',
  contextLabel: 'Context',
  tipContextZero: 'Changed lines only (0 context lines)',
  tipContextN: (n) => `${n} context lines around each hunk`,
  expandAll: 'Expand All',
  collapseAll: 'Collapse All',
  tipExpandAll: 'Expand all file cards',
  tipCollapseAll: 'Collapse all file cards',
  copy: 'Copy',
  copied: 'Copied',
  copyHunk: 'Copy Hunk',
  copyChange: 'Copy Change',
  copyPatch: 'Copy All',
  copiedPatch: 'Copied All',
  tipCopyFilePatch: 'Copy file diff for Agent (with exact line numbers)',
  tipCopyHunk: 'Copy this hunk for Agent (with file path & line numbers)',
  tipCopyActiveHunk: 'Copy active hunk for Agent (with file path & line numbers)',
  tipCopyAllPatch: 'Copy all visible file diffs for Agent (with exact line numbers)',
  tipSelectLine: 'Click or drag line numbers to select range (or drag-select code directly)',
  selectionSummary: (count, ref) => `${count} ${count === 1 ? 'line' : 'lines'} selected · ${ref}`,
  copyForAgent: 'Copy for Agent',
  clearSelection: 'Clear',
  noChangedFiles: 'No changed files',
  loadingDiffs: 'Loading diffs…',
  loadMoreFiles: (remaining) => `Load more files (${remaining} remaining)`,

  filterCommits: 'Filter Commits',
  noCommitsInRange: 'No commits in this branch range',
  selectCommitPrompt: 'Select a commit to view details',
  commitFilesCount: (n) => `${n} ${n === 1 ? 'file' : 'files'}`,

  tipTreeMode: 'Tree view · Click for flat list',
  tipFlatMode: 'Flat list · Click for file tree',
  tipWhitespace: 'Show / hide whitespace characters',
  tipWordWrap: 'Toggle word wrap',
  tipFoldUnchanged: 'Fold / unfold unchanged lines',
  statusModeMr: (ref) => `MR (merge-base ${ref})`,
  statusModeDirect: (base, head) => `Direct (${base}..${head})`,
  statusCounter: (fileIdx, totalFiles, hunkIdx, totalHunks) =>
    totalHunks > 0
      ? `File ${fileIdx} of ${totalFiles} · Change ${hunkIdx} of ${totalHunks}`
      : `File ${fileIdx} of ${totalFiles}`,
  tipPrevChange: 'Previous change ([ or ⌥↑)',
  tipNextChange: 'Next change (] or ⌥↓)',
};

export const MESSAGES: Record<Locale, Messages> = { zh, en };

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? en;
}

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  compareBranches,
  findGitRoot,
  listBranches,
  pickDefaultBranches,
  readFileAtRef,
} from '../src/git';

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Test User',
      GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'Test User',
      GIT_COMMITTER_EMAIL: 'test@example.com',
    },
  });
}

describe('git branch comparison', () => {
  let tmpDir: string;

  before(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'git-mr-preview-test-'));
    git(tmpDir, ['init', '-b', 'main']);
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'src/router.ts'), 'export const v = 1;\nexport const keep = true;\n');
    fs.writeFileSync(path.join(tmpDir, 'old.txt'), 'will be deleted\n');
    fs.writeFileSync(path.join(tmpDir, 'move-me.ts'), 'export function cache() { return 42; }\n');
    git(tmpDir, ['add', '.']);
    git(tmpDir, ['commit', '-m', 'Initial commit']);

    // Feature branch diverges from main
    git(tmpDir, ['checkout', '-b', 'feature/mr-demo']);
    fs.writeFileSync(
      path.join(tmpDir, 'src/router.ts'),
      'export const v = 2;\nexport const extra = "new";\nexport const keep = true;\n',
    );
    fs.rmSync(path.join(tmpDir, 'old.txt'));
    fs.renameSync(path.join(tmpDir, 'move-me.ts'), path.join(tmpDir, 'src/cache.ts'));
    fs.writeFileSync(path.join(tmpDir, 'src/added.ts'), 'export const added = 1;\n');
    git(tmpDir, ['add', '.']);
    git(tmpDir, ['commit', '-m', 'Feature changes']);

    // Advance main independently after branching so three-dot vs two-dot differ!
    git(tmpDir, ['checkout', 'main']);
    fs.writeFileSync(path.join(tmpDir, 'main-only.txt'), 'committed on main later\n');
    git(tmpDir, ['add', '.']);
    git(tmpDir, ['commit', '-m', 'Main advances']);

    git(tmpDir, ['checkout', 'feature/mr-demo']);
  });

  after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('finds git root and lists local branches with smart defaults', async () => {
    const root = await findGitRoot(path.join(tmpDir, 'src'));
    assert.equal(fs.realpathSync(root), fs.realpathSync(tmpDir));

    const { branches, currentBranch } = await listBranches(root);
    assert.equal(currentBranch, 'feature/mr-demo');
    assert.ok(branches.some((b) => b.name === 'main'));
    assert.ok(branches.some((b) => b.name === 'feature/mr-demo' && b.isCurrent));

    const defaults = pickDefaultBranches(branches, currentBranch);
    assert.equal(defaults.defaultBase, 'main');
    assert.equal(defaults.defaultHead, 'feature/mr-demo');
  });

  it('compares three-dot MR merge-base cleanly excluding unrelated main commits', async () => {
    const summary = await compareBranches(tmpDir, 'main', 'feature/mr-demo', 'three-dot');
    assert.ok(summary.mergeBase);

    const byPath = new Map(summary.files.map((f) => [f.path, f]));
    assert.equal(byPath.has('main-only.txt'), false, 'three-dot should NOT include main-only commits');
    assert.equal(byPath.get('src/router.ts')?.status, 'M');
    assert.equal(byPath.get('src/added.ts')?.status, 'A');
    assert.equal(byPath.get('old.txt')?.status, 'D');
    assert.equal(byPath.get('src/cache.ts')?.status, 'R');
    assert.equal(byPath.get('src/cache.ts')?.oldPath, 'move-me.ts');

    assert.equal(summary.commits.length, 1);
    assert.equal(summary.commits[0].subject, 'Feature changes');

    const leftRouter = await readFileAtRef(tmpDir, summary.effectiveLeftRef, 'src/router.ts');
    const rightRouter = await readFileAtRef(tmpDir, summary.effectiveRightRef, 'src/router.ts');
    assert.match(leftRouter.content, /v = 1/);
    assert.match(rightRouter.content, /v = 2/);
  });

  it('compares two-dot direct diff including main-only divergence', async () => {
    const summary = await compareBranches(tmpDir, 'main', 'feature/mr-demo', 'two-dot');
    const paths = summary.files.map((f) => f.path);
    assert.ok(paths.includes('main-only.txt'), 'two-dot should show main-only.txt as deleted relative to main');
  });
});

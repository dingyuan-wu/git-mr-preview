import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFileTree } from '../src/fileTree';
import type { DiffFileSummary } from '../src/types';

function f(path: string): DiffFileSummary {
  return { path, status: 'M', additions: 1, deletions: 0, binary: false };
}

describe('fileTree', () => {
  it('builds real nested directory hierarchy and counts recursively', () => {
    const tree = buildFileTree([
      f('internal/cluster/a.go'),
      f('internal/database/db.go'),
      f('internal/database/entities/user.go'),
      f('internal/database/sql/query.go'),
      f('internal/database/sql/migrations/001.sql'),
      f('internal/handler/root.go'),
      f('internal/handler/application/deploy.go'),
      f('README.md'),
    ]);

    assert.equal(tree.files.length, 1);
    assert.equal(tree.files[0].path, 'README.md');
    assert.equal(tree.dirs.length, 1);

    const internal = tree.dirs[0];
    assert.equal(internal.name, 'internal');
    assert.equal(internal.totalFiles, 7);
    assert.deepEqual(
      internal.dirs.map((d) => d.name),
      ['cluster', 'database', 'handler'],
    );

    const db = internal.dirs[1];
    assert.equal(db.totalFiles, 4);
    assert.equal(db.files.length, 1);
    assert.deepEqual(
      db.dirs.map((d) => d.name),
      ['entities', 'sql'],
    );
    assert.equal(db.dirs[1].dirs[0].name, 'migrations');
  });

  it('compacts single-child intermediate folders without direct files', () => {
    const tree = buildFileTree([
      f('src/components/diff/View.tsx'),
      f('src/components/diff/Row.tsx'),
    ]);

    assert.equal(tree.dirs.length, 1);
    assert.equal(tree.dirs[0].name, 'src/components/diff');
    assert.equal(tree.dirs[0].totalFiles, 2);
    assert.equal(tree.dirs[0].files.length, 2);
  });
});

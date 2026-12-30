import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCompactHunks,
  describeLineRange,
  formatAgentFileDiff,
  formatAgentHunk,
  formatAgentLines,
  formatUnifiedPatch,
} from '../src/compactDiff';
import { computeFileDiff } from '../src/diffEngine';

describe('compactDiff', () => {
  it('merges close hunks and splits distant hunks with exact @@ headers', () => {
    const left = Array.from({ length: 30 }, (_, i) => `line ${i + 1}`);
    const right = [...left];
    right[1] = 'line 2 edited'; // line 2
    right[4] = 'line 5 edited'; // line 5 (gap = 2 lines <= 6 -> merges with context=3)
    right[25] = 'line 26 edited'; // line 26 (far away -> separate hunk)

    const diff = computeFileDiff({
      path: 'sample.ts',
      status: 'M',
      leftContent: left.join('\n'),
      rightContent: right.join('\n'),
    });

    const hunks3 = buildCompactHunks(diff, 3);
    assert.equal(hunks3.length, 2);
    assert.equal(hunks3[0].header, '@@ -1,8 +1,8 @@');
    assert.equal(hunks3[1].header, '@@ -23,7 +23,7 @@');

    // With 0 context lines, all 3 edits become 3 ultra-compact pure-change hunks
    const hunks0 = buildCompactHunks(diff, 0);
    assert.equal(hunks0.length, 3);
    assert.equal(hunks0[0].lines.every((l) => l.kind !== 'context'), true);
    assert.equal(hunks0[0].header, '@@ -2,1 +2,1 @@');
  });

  it('formats standard unified git patch text', () => {
    const diff = computeFileDiff({
      path: 'src/a.ts',
      status: 'M',
      leftContent: 'const a = 1;\nconst b = 2;\n',
      rightContent: 'const a = 1;\nconst b = 3;\nconst c = 4;\n',
    });

    const patch = formatUnifiedPatch(diff, 3);
    assert.match(patch, /^--- a\/src\/a\.ts\n\+\+\+ b\/src\/a\.ts\n@@ -1,2 \+1,3 @@/);
    assert.match(patch, /-const b = 2;/);
    assert.match(patch, /\+const b = 3;/);
    assert.match(patch, /\+const c = 4;/);
  });

  it('formats file, single hunk, and selected lines with exact per-line numbers for AI agents', () => {
    const diff = computeFileDiff({
      path: 'cmd/cmdb-cli/api.go',
      status: 'M',
      leftContent: 'line1\noldLine2\nline3\n',
      rightContent: 'line1\nnewLine2\naddedLine3\nline3\n',
    });
    const meta = { baseBranch: 'main', headBranch: 'feat/demo', mode: 'three-dot' as const };

    const fileText = formatAgentFileDiff(diff, 3, meta);
    assert.match(
      fileText,
      /^File: `cmd\/cmdb-cli\/api\.go` \(M, \+2\/-1, 4 lines \| `main\.\.\.feat\/demo`\)/,
    );
    assert.match(fileText, /\n   1 \| line1/);
    assert.match(fileText, /\n-  2 \| oldLine2/);
    assert.match(fileText, /\n\+  2 \| newLine2/);
    assert.match(fileText, /\n\+  3 \| addedLine3/);
    assert.match(fileText, /\n   4 \| line3/);

    const hunks = buildCompactHunks(diff, 3);
    const hunkText = formatAgentHunk(diff, hunks[0], meta);
    assert.match(hunkText, /^File: `cmd\/cmdb-cli\/api\.go` \(L1-L4 \| `main\.\.\.feat\/demo`\)/);
    assert.match(hunkText, /\+  3 \| addedLine3/);

    const selText = formatAgentLines({
      path: 'cmd/cmdb-cli/api.go',
      lines: [
        { kind: 'delete', leftLine: 2, rightLine: null, text: 'oldLine2' },
        { kind: 'add', leftLine: null, rightLine: 2, text: 'newLine2' },
      ],
      meta,
    });
    assert.match(selText, /^File: `cmd\/cmdb-cli\/api\.go` \(L2 \| `main\.\.\.feat\/demo`\)/);
    assert.equal(
      describeLineRange([{ kind: 'delete', leftLine: 92, rightLine: null, text: 'deleted' }]),
      'old L92',
    );
  });
});

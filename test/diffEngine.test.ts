import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeFileDiff, detectLanguage } from '../src/diffEngine';

describe('diffEngine', () => {
  it('detects common languages including special filenames', () => {
    assert.equal(detectLanguage('Sources/Kestrel/Router.swift'), 'swift');
    assert.equal(detectLanguage('src/components/App.tsx'), 'typescript');
    assert.equal(detectLanguage('crates/core/src/main.rs'), 'rust');
    assert.equal(detectLanguage('deploy/Dockerfile'), 'dockerfile');
    assert.equal(detectLanguage('Makefile'), 'makefile');
    assert.equal(detectLanguage('unknown.xyz'), 'plaintext');
  });

  it('produces pure insertion hunk with left anchor and right lines', () => {
    const left = ['line 1', 'line 2', 'line 3'].join('\n');
    const right = ['line 1', 'line 2', 'added A', 'added B', 'line 3'].join('\n');
    const res = computeFileDiff({
      path: 'demo.ts',
      status: 'M',
      leftContent: left,
      rightContent: right,
    });

    assert.equal(res.hunksCount, 1);
    assert.equal(res.additions, 2);
    assert.equal(res.deletions, 0);
    assert.equal(res.segments.length, 3);

    const hunkSeg = res.segments[1];
    assert.equal(hunkSeg.kind, 'hunk');
    if (hunkSeg.kind === 'hunk') {
      assert.equal(hunkSeg.hunk.type, 'add');
      assert.equal(hunkSeg.hunk.leftLines.length, 0);
      assert.equal(hunkSeg.hunk.leftStart, 2);
      assert.deepEqual(
        hunkSeg.hunk.rightLines.map((l) => [l.lineNumber, l.text, l.kind]),
        [
          [3, 'added A', 'add'],
          [4, 'added B', 'add'],
        ],
      );
    }
  });

  it('pairs modified line with word-level spans and marks extra lines as add', () => {
    const left = [
      'func path() {',
      '  /// Fills the pattern in.',
      '  return filled',
      '}',
    ].join('\n');
    const right = [
      'func path() {',
      '  /// Fills the pattern in, percent-encoding each value.',
      '  /// Extra doc line 1',
      '  /// Extra doc line 2',
      '  return filled',
      '}',
    ].join('\n');

    const res = computeFileDiff({
      path: 'Router.swift',
      status: 'M',
      leftContent: left,
      rightContent: right,
    });

    assert.equal(res.hunksCount, 1);
    const hunkSeg = res.segments.find((s) => s.kind === 'hunk');
    assert.ok(hunkSeg && hunkSeg.kind === 'hunk');
    assert.equal(hunkSeg.hunk.type, 'modify');
    assert.equal(hunkSeg.hunk.leftLines.length, 1);
    assert.equal(hunkSeg.hunk.rightLines.length, 3);

    assert.equal(hunkSeg.hunk.leftLines[0].kind, 'modify');
    assert.equal(hunkSeg.hunk.rightLines[0].kind, 'modify');
    assert.ok(hunkSeg.hunk.rightLines[0].spans?.some((sp) => sp.changed));
    assert.equal(hunkSeg.hunk.rightLines[1].kind, 'add');
    assert.equal(hunkSeg.hunk.rightLines[2].kind, 'add');
  });

  it('handles pure deletion hunk', () => {
    const left = ['a', 'b', 'c', 'd'].join('\n');
    const right = ['a', 'd'].join('\n');
    const res = computeFileDiff({
      path: 'a.txt',
      status: 'M',
      leftContent: left,
      rightContent: right,
    });
    assert.equal(res.deletions, 2);
    assert.equal(res.additions, 0);
    const hunkSeg = res.segments.find((s) => s.kind === 'hunk');
    assert.ok(hunkSeg && hunkSeg.kind === 'hunk');
    assert.equal(hunkSeg.hunk.type, 'delete');
    assert.equal(hunkSeg.hunk.rightLines.length, 0);
    assert.equal(hunkSeg.hunk.leftLines.length, 2);
  });

  it('short-circuits binary files', () => {
    const res = computeFileDiff({
      path: 'logo.png',
      status: 'M',
      leftContent: '',
      rightContent: '',
      binary: true,
    });
    assert.equal(res.binary, true);
    assert.equal(res.segments.length, 0);
  });
});

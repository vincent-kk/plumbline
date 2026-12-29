// filid:contract AC-blame-commit-place
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answerOf, WORKTREE } from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { resetHost, showEditors } from '#vscode/__tests__/helpers/fakeVscode';
import { resolveCommit } from '../lib/commands/resolveCommit';
import type { DocumentRecord } from '../types/documentRecord';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const uri = 'file:///repo/now.txt';

describe('the place at which a commit opens', () => {
  afterEach(resetHost);

  /** Lines 1 and 2 of `OLD`, in which they were the lines 8 and 9 of another file. */
  const read = (args?: unknown) => {
    showEditors([new FakeEditor(new FakeDocument('/repo/now.txt', '1\n2\n'))]);
    const group = { commit: OLD, origLine: 8, finalLine: 1, count: 2 };
    const answer = {
      ...answerOf(HEAD, 2),
      blame: {
        lineCount: 2,
        groups: [{ ...group, origPath: Buffer.from('old/ü.txt') }],
      },
    };
    const file = { worktree: WORKTREE, path: Buffer.from('now.txt') };
    const records = new Map<string, DocumentRecord>([
      [uri, { generation: 1, shownAt: 0, file, answer }],
    ]);
    return resolveCommit(records, args);
  };

  it('is the line where the commit has it', () => {
    const place = { path: 'old/ü.txt', line: 9 };
    expect(read({ uri, line: 1, commit: OLD })).toEqual({
      ...{ worktree: WORKTREE, commit: OLD, place },
    });
    expect(read()?.place).toEqual({ path: 'old/ü.txt', line: 8 });
  });

  it('is the file by its present path in a commit that is not that of the line', () => {
    expect(read({ uri, commit: HEAD })?.place).toEqual({ path: 'now.txt' });
  });
});

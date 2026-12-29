// filid:contract AC-blame-view-file-blame
import { describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { ageBand } from '../lib/fileBlame/ageBand';
import { createFileBlameLens } from '../lib/fileBlame/createFileBlameLens';
import { fileBlameBands } from '../lib/fileBlame/fileBlameBands';
import type { DocumentRecord } from '../types/documentRecord';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const ZERO = '0'.repeat(40);
const NOW = 1_800_000_000;
const DAY = 86_400;
const info = (summary: string, daysAgo: number): CommitInfo => ({
  authorName: 'Ann',
  authorMail: 'ann@example.invalid',
  authorTime: NOW - daysAgo * DAY,
  summary,
});
/** Lines 1-6: A on 1-2, B on 3-4, A on 5, uncommitted 6. */
const BLAME = {
  lineCount: 6,
  groups: [
    { commit: A, origLine: 1, finalLine: 1, count: 2 },
    { commit: B, origLine: 1, finalLine: 3, count: 2 },
    { commit: A, origLine: 3, finalLine: 5, count: 1 },
    { commit: ZERO, origLine: 6, finalLine: 6, count: 1 },
  ],
};
const INFOS = new Map([
  [A, info('Seed the file', 400)],
  [B, info('Change three and four', 2)],
]);

describe('whole-file blame', () => {
  it.each([
    [7, 0],
    [8, 1],
    [30, 1],
    [31, 2],
    [90, 2],
    [91, 3],
    [365, 3],
    [366, 4],
  ])('puts a change %i days old in age band %i', (days, band) => {
    expect(ageBand(NOW, NOW - days * DAY)).toBe(band);
  });

  it('merges the lines of each age band over the whole file, uncommitted apart', () => {
    expect(fileBlameBands(BLAME, INFOS, NOW)).toEqual({
      ages: [
        [{ start: 2, end: 3 }],
        [],
        [],
        [],
        [
          { start: 0, end: 1 },
          { start: 4, end: 4 },
        ],
      ],
      uncommitted: [{ start: 5, end: 5 }],
    });
    expect(fileBlameBands(BLAME, new Map(), NOW).ages.flat()).toEqual([]);
  });

  it('passes the bands again when the table changed, not on scrolling', async () => {
    const { deps } = fakeDependencies(A);
    const read = vi.fn(deps.commits.read);
    const editor = new FakeEditor(
      new FakeDocument('/repo/a.txt', 'x\n'.repeat(1000)),
    );
    const uri = editor.document.uri.toString();
    const record: DocumentRecord = {
      generation: 1,
      shownAt: 0,
      file: { worktree: WORKTREE, path: new Uint8Array() },
      answer: answerOf(A, 1000),
    };
    const lens = createFileBlameLens(
      { ...deps, commits: { read } },
      new Map([[uri, record]]),
    );
    lens.toggle();
    /** Draws and counts the calls for the bands, one for each of their types. */
    const drawn = async () => {
      editor.drawn.length = 0;
      await lens.render(editor);
      return editor.drawn.length;
    };
    read.mockResolvedValueOnce({
      ...{ ok: false, error: { kind: 'killed', signal: 'SIGKILL' } },
    });
    expect(await drawn()).toBe(6);
    expect(record.fileBlame).toEqual({ bands: [0, 0, 0, 0, 0, 0] });
    // The names are read again, as they could not be before.
    expect(await drawn()).toBe(6);
    expect(record.fileBlame).toEqual({ bands: [1, 0, 0, 0, 0, 0] });
    const asked = read.mock.calls.length;
    editor.visibleRanges = [new vscode.Range(500, 0, 520, 0)];
    expect(await drawn()).toBe(0);
    expect(read).toHaveBeenCalledTimes(asked);
    record.answer = answerOf(B, 1000);
    expect(await drawn()).toBe(6);
    lens.toggle();
    await lens.render(editor);
    lens.toggle();
    expect(await drawn()).toBe(6);
  });
});

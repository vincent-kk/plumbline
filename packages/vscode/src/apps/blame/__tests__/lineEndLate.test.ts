// filid:contract AC-blame-view-line-end-late
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CommitInfo } from '@plumbline/core/tools/blame-engine';
import { createLineEndLens } from '../lib/lineEnd/createLineEndLens';
import type { DocumentRecord } from '../types/documentRecord';
import {
  answerOf,
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';
import { FakeEditor } from '#vscode/__tests__/helpers/fakeEditor';
import { FakeDocument } from '#vscode/__tests__/helpers/fakeDocument';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const INFO: CommitInfo = {
  authorName: 'Ann',
  authorMail: 'ann@example.invalid',
  authorTime: 1_800_000_000,
  summary: 's',
};

describe('the names of a line that come late', () => {
  afterEach(() => resetHost());

  /** Starts to draw line 1, does something, then lets the names come. */
  const drawnAfter = async (
    record: DocumentRecord,
    act: (at: {
      document: FakeDocument;
      editor: FakeEditor;
      records: Map<string, DocumentRecord>;
      uri: string;
      column: { isShown: boolean };
    }) => unknown,
  ) => {
    const { deps } = fakeDependencies(A);
    const document = new FakeDocument('/repo/a.txt', '1\n2\n');
    const editor = new FakeEditor(document);
    const uri = document.uri.toString();
    const records = new Map([[uri, record]]);
    const column = { isShown: false };
    let come: () => void = () => undefined;
    const wait = new Promise<void>((done) => (come = done));
    const lens = createLineEndLens(
      {
        ...deps,
        commits: {
          read: async (_, commits) => {
            await wait;
            return {
              ok: true,
              value: new Map(commits.map((commit) => [commit, INFO])),
            };
          },
        },
      },
      records,
      () => column.isShown,
    );
    const drawing = lens.render(editor);
    await act({ column, document, editor, records, uri });
    come();
    await drawing;
    lens.dispose();
    return record.lineEnd?.text;
  };
  const file = { worktree: WORKTREE, path: new Uint8Array() };
  const answered = (): DocumentRecord => ({
    generation: 1,
    shownAt: 0,
    file,
    answer: answerOf(A, 2),
  });
  const TEXT = 'Ann, just now · s';

  it('are drawn when nothing changed, or the line kept its commit', async () => {
    expect(await drawnAfter(answered(), () => undefined)).toBe(TEXT);
    const record = answered();
    expect(
      await drawnAfter(record, () => (record.answer = answerOf(A, 2))),
    ).toBe(TEXT);
  });

  it('are not drawn once the line has another commit, or the cursor another line', async () => {
    const record = answered();
    expect(
      await drawnAfter(record, () => (record.answer = answerOf(B, 2))),
    ).toBeUndefined();
    expect(
      await drawnAfter(answered(), ({ editor }) => {
        editor.selection = new FakeEditor(editor.document, 1).selection;
      }),
    ).toBeUndefined();
  });

  it('are not drawn beside text typed while a blame streams', async () => {
    const streaming: DocumentRecord = {
      generation: 1,
      shownAt: 0,
      file,
      arrived: [{ commit: A, origLine: 1, finalLine: 1, count: 1 }],
      arrivedLineCount: 2,
    };
    expect(
      await drawnAfter(streaming, ({ document }) => document.type('x', [0, 0])),
    ).toBeUndefined();
  });

  it('leave the end of a line empty that a slow blame has not reached', async () => {
    const waiting: DocumentRecord = {
      generation: 1,
      shownAt: 0,
      file,
      requestedAt: performance.now() - 1000,
      arrived: [{ commit: A, origLine: 2, finalLine: 2, count: 1 }],
      arrivedLineCount: 2,
    };
    expect(await drawnAfter(waiting, () => undefined)).toBeUndefined();
    expect(waiting.decorationRanges).toBe(0);
  });

  it('are not drawn beside the column of commits, which came meanwhile', async () => {
    expect(
      await drawnAfter(answered(), ({ column }) => (column.isShown = true)),
    ).toBeUndefined();
  });

  it('are not drawn for a document that was closed', async () => {
    expect(
      await drawnAfter(answered(), ({ records, uri }) => records.delete(uri)),
    ).toBeUndefined();
  });
});

// filid:contract AC-graph-host-details
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { CommitFile } from '@plumbline/core/tools/blame-engine/history';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { createDetails, type Details } from '../lib/details/createDetails';
import type { HostMessage } from '../types/hostMessage';
import { hostFixture } from './helpers/hostFixture';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const [A, B] = ['a'.repeat(40), 'b'.repeat(40)];
const file = (path: string, more: Partial<CommitFile> = {}): CommitFile => ({
  ...{ status: 'modified', path, oldMode: '100644', newMode: '100644' },
  ...{
    oldId: '1'.repeat(40),
    newId: '2'.repeat(40),
    additions: 1,
    deletions: 2,
  },
  ...more,
});
const SAID = { token: 't', request: 9 };

const UNCOUNTED = {
  additions: undefined,
  deletions: undefined,
  isUncounted: true,
} as const;

describe('what the page has open', () => {
  let repository: TestRepository;
  let host: ReturnType<typeof hostFixture>;
  let details: Details;
  let said: HostMessage[];
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    host = hostFixture();
    said = [];
    details = createDetails(host.deps, repository.worktree(), (message) =>
      said.push(message),
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    repository.dispose();
  });
  const heard = () => said.splice(0);
  const at = (row: number, commit: string) => ({ graph: 5, row, commit });
  const press = (
    number: number,
    place: number,
    act: 'open-change' | 'open-file' | 'copy-path',
    path = ['a', 'gone'][place] ?? '',
  ) =>
    details.file({
      ...{ ...SAID, kind: 'file', details: number, file: place, path, act },
    });
  /** What VS Code was made to do. */
  const spies = () => ({
    command: vi.spyOn(vscode.commands, 'executeCommand'),
    document: vi.spyOn(vscode.workspace, 'openTextDocument'),
    clipboard: vi.spyOn(vscode.env.clipboard, 'writeText'),
  });

  it('is a commit, whose files follow when they take longer', () => {
    details.open(3, at(7, A));
    const { say } = host.commitPieces;
    expect(heard()).toEqual([]);
    say(1);
    expect(heard()).toEqual([
      {
        ...{ kind: 'details', request: 3, details: 1, graph: 5, row: 7 },
        piece: '<p>1</p>',
      },
    ]);
    say(2);
    const module = file('m', { newMode: '160000', oldMode: '160000' });
    const list = {
      files: [file('a', { oldPath: 'b' }), module, file('u', UNCOUNTED)],
      total: 1_500,
      parentIsMissing: true,
    } as const;
    say(2, list);
    const changed = { status: 'modified', additions: 1, deletions: 2 };
    const told = {
      files: [
        { ...changed, path: 'a', oldPath: 'b', canCompare: true },
        { ...changed, path: 'm', canCompare: false },
        { status: 'modified', path: 'u', canCompare: true, isUncounted: true },
      ],
      ...{ total: 1_500, parentIsMissing: true },
    };
    expect(heard()).toEqual([
      { kind: 'piece', details: 1, piece: '<p>2</p>' },
      { kind: 'files', details: 1, files: told },
    ]);
    say(2, { ...list });
    expect(heard()).toEqual([]);
    // The clone is not shallow any more.
    say(2, { files: [file('a')], total: 1 });
    expect(heard()).toMatchObject([{ kind: 'files', files: { total: 1 } }]);
  });

  it('comes with its files when they are there, or says that they cannot be read', () => {
    const { say } = host.commitPieces;
    details.open(3, at(7, A));
    say(1, { files: [], total: 0 });
    expect(heard()).toEqual([
      expect.objectContaining({ files: { files: [], total: 0 } }),
    ]);
    details.open(4, at(8, B));
    say(1, 'failed');
    expect(heard()).toEqual([
      expect.not.objectContaining({ files: expect.anything() }),
      { kind: 'files', details: 2 },
    ]);
  });

  it('has at most so many files, and says how many there are', () => {
    details.open(3, at(7, A));
    const files = Array.from({ length: 1_200 }, (_, n) => file(`${n}`));
    host.commitPieces.say(1, { files, total: 1_200 });
    const [first] = heard();
    const list = first?.kind === 'details' ? first.files : undefined;
    expect([list?.files.length, list?.total]).toEqual([1_000, 1_200]);
  });

  it('opens a file of the commit that is open, and of no other', async () => {
    const { command, document, clipboard } = spies();
    details.open(3, at(7, A));
    host.commitPieces.say(1, {
      ...{ files: [file('a'), file('gone', { status: 'deleted' })], total: 2 },
      parent: B,
    });
    heard();
    const wrong = [press(1, 2, 'copy-path'), press(2, 0, 'open-change')];
    await Promise.all(wrong);
    expect(heard()).toEqual(
      Array(2).fill({ kind: 'refused', request: 9, reason: 'not-shown' }),
    );
    expect([command, document, clipboard].map((spy) => spy.mock.calls)).toEqual(
      Array(3).fill([]),
    );
    await press(1, 0, 'open-change');
    const [name, left, right, title] = command.mock.calls[0] ?? [];
    expect([name, title]).toEqual(['vscode.diff', 'a (bbbbbbb ↔ aaaaaaa)']);
    expect([String(left), String(right)]).toEqual([
      expect.stringContaining(B),
      expect.stringContaining(A),
    ]);
    await press(1, 0, 'open-file');
    await press(1, 1, 'open-file');
    expect(document.mock.calls.map(([uri]) => String(uri))).toEqual([
      ...[expect.stringContaining(A), expect.stringContaining(B)],
    ]);
    await press(1, 1, 'copy-path');
    expect(clipboard.mock.calls).toEqual([['gone']]);
    expect(heard()).toEqual(Array(4).fill({ kind: 'done', request: 9 }));
    // The page had another list when it was pressed.
    await press(1, 0, 'copy-path', 'gone');
    expect(clipboard.mock.calls).toEqual([['gone'], ['gone']]);
    await press(1, 0, 'copy-path', 'elsewhere');
    expect(heard()).toMatchObject([{ kind: 'done' }, { reason: 'not-shown' }]);
    command.mockRejectedValueOnce(new Error('no content'));
    await press(1, 0, 'open-change');
    expect(heard()).toMatchObject([{ reason: 'read-failed' }]);
  });

  it('is two commits, compared from the older one', async () => {
    const older = repository.head();
    repository.write('a.txt', '2');
    repository.write('b.txt', '1');
    const newer = repository.commit('Two');
    details.open(3, at(7, A));
    await details.compare(4, at(6, older), at(2, newer));
    expect(heard()).toEqual([
      {
        ...{ kind: 'compared', request: 4, details: 2, graph: 5, rows: [6, 2] },
        files: {
          files: [
            expect.objectContaining({ path: 'a.txt', status: 'modified' }),
            expect.objectContaining({ path: 'b.txt', status: 'added' }),
          ],
          total: 2,
        },
      },
    ]);
    expect(host.commitPieces.calls).toEqual([
      ['open', A],
      ['dispose', A],
    ]);
    const { command } = spies();
    await press(2, 0, 'open-change', 'a.txt');
    expect(command.mock.calls[0]?.[3]).toBe(
      `a.txt (${older.slice(0, 7)} ↔ ${newer.slice(0, 7)})`,
    );
    heard();
    // It has no piece of Commit Details.
    const act = { ...SAID, kind: 'piece-act', name: 'lookUp' } as const;
    await details.act({ ...act, details: 2 });
    await details.compare(5, at(6, A), at(2, newer));
    expect(heard()).toMatchObject([
      ...[{ reason: 'not-shown' }, { request: 5, reason: 'read-failed' }],
    ]);
  });

  it('is what was asked for last', async () => {
    const head = repository.head();
    const comparing = details.compare(4, at(1, head), at(0, head));
    details.open(5, at(7, A));
    await comparing;
    expect(heard()).toEqual([]);
    host.commitPieces.say(1);
    expect(heard()).toMatchObject([{ kind: 'details', request: 5 }]);
  });

  it('does what a button of the commit names, as long as that is open', async () => {
    details.open(3, at(7, A));
    host.commitPieces.say(1);
    heard();
    const act = { ...SAID, kind: 'piece-act', name: 'reviewPull' } as const;
    await details.act({ ...act, details: 1, at: 2 });
    await details.act({ ...act, details: 4 });
    host.commitPieces.state.fails = true;
    await details.act({ ...act, details: 1 });
    expect(heard()).toEqual([
      { kind: 'done', request: 9 },
      { kind: 'refused', request: 9, reason: 'not-shown' },
      { kind: 'refused', request: 9, reason: 'read-failed' },
    ]);
    details.close();
    await details.act({ ...act, details: 1 });
    expect(heard()).toMatchObject([{ reason: 'not-shown' }]);
    expect(host.commitPieces.calls).toEqual([
      ...[
        ['open', A],
        ['act', 'reviewPull', 2],
        ['act', 'reviewPull', undefined],
      ],
      ['dispose', A],
    ]);
  });

  it('is followed only while the page is seen, and told again only when it is another', () => {
    const { calls, say } = host.commitPieces;
    details.setVisible(true);
    details.open(3, at(7, A));
    say(1, { files: [], total: 0 });
    details.setVisible(true);
    details.setVisible(false);
    details.setVisible(false);
    expect(calls).toEqual([
      ['open', A],
      ['dispose', A],
    ]);
    heard();
    details.setVisible(true);
    say(1);
    say(1, { files: [], total: 0 });
    expect(heard()).toEqual([]);
    say(2);
    expect(heard()).toEqual([{ kind: 'piece', details: 1, piece: '<p>2</p>' }]);
    expect(calls).toHaveLength(3);
  });
});

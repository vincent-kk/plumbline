// filid:contract AC-commit-acts-open
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type {
  CommitFile,
  CommitFiles,
} from '@plumbline/core/tools/blame-engine/history';
import {
  drawComparison,
  showComparison,
} from '#vscode/__tests__/helpers/drawnComparison';
import { resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { openCommit } from '../lib/openCommit';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const COMMIT = 'c'.repeat(40);
const PARENT = 'b'.repeat(40);
const fileOf = (path: string, mode = '100644'): CommitFile => ({
  status: 'modified',
  path,
  oldMode: mode,
  newMode: mode,
  oldId: PARENT,
  newId: COMMIT,
});

describe('the files of a commit', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  /** Opens a commit of these files; without any, git cannot read them. */
  const open = async (
    found: CommitFiles | undefined,
    hasNames = true,
    place?: { path: string; line: number },
    shownTitle = 'ccccccc Fix the parser',
  ) => {
    const run = vi.spyOn(vscode.commands, 'executeCommand');
    const patch = vi.spyOn(vscode.workspace, 'openTextDocument');
    const told = vi.spyOn(vscode.window, 'showInformationMessage');
    const { deps } = fakeDependencies(COMMIT);
    const failed = { ok: false, error: { kind: 'cancelled' } } as const;
    const readFiles = vi.fn(async () =>
      found === undefined ? failed : ({ ok: true, value: found } as const),
    );
    const info = {
      authorName: 'Ann',
      authorMail: 'ann@example.invalid',
      authorTime: 1,
      summary: 'Fix\tthe parser',
    };
    const commits = {
      read: async () =>
        hasNames
          ? ({ ok: true, value: new Map([[COMMIT, info]]) } as const)
          : failed,
    };
    showComparison(shownTitle);
    await openCommit(
      { commits, history: { ...deps.history, readFiles } },
      { worktree: WORKTREE, commit: COMMIT, place },
    );
    await Promise.resolve();
    await drawComparison(run);
    const [command, title, rows] = run.mock.calls[0] ?? [];
    const sides = (rows as vscode.Uri[][] | undefined)?.map(([, left, right]) =>
      [left, right].map((side) => JSON.parse(side?.query ?? '{}').commit?.[0]),
    );
    return {
      command,
      title,
      sides,
      readFiles,
      patches: patch.mock.calls.map(([uri]) => String(uri)),
      told: told.mock.calls.map(([text]) => text),
      buttons: told.mock.calls.map(([, ...buttons]) => buttons as unknown[]),
      calls: run.mock.calls,
    };
  };
  const found = (more: Partial<CommitFiles> = {}): CommitFiles => ({
    parent: PARENT,
    files: [fileOf('a'), fileOf('b')],
    total: 2,
    ...more,
  });

  it('stand beside those of the first parent, under the id and the summary', async () => {
    const { command, title, sides, readFiles, patches, told } =
      await open(found());
    expect([command, title]).toEqual([
      'vscode.changes',
      'ccccccc Fix the parser',
    ]);
    expect(sides).toEqual([
      ['b', 'c'],
      ['b', 'c'],
    ]);
    expect(readFiles).toHaveBeenCalledWith(WORKTREE, COMMIT, Infinity, {
      ...{ mayFetch: true, countsLines: false },
    });
    expect([patches, told]).toEqual([[], []]);
    expect((await open(found(), false)).title).toBe('ccccccc');
  });

  it('stand alone in the first commit', async () => {
    const { sides, told } = await open(found({ parent: undefined }));
    expect(sides).toEqual([
      [undefined, 'c'],
      [undefined, 'c'],
    ]);
    expect(told).toEqual([]);
  });

  /** So many files, named by their place in the order. */
  const many = (count: number) => {
    const files = Array.from({ length: count }, (_, at) => fileOf(`f${at}`));
    return found({ files, total: count });
  };
  /** The paths that a command was given, whichever of the two it is. */
  const pathsOf = (call: readonly unknown[] | undefined) => {
    const [, asked, rows] = call ?? [];
    const at = asked as { resources?: { modifiedUri: vscode.Uri }[] };
    const shown =
      at.resources?.map(({ modifiedUri }) => modifiedUri) ??
      (rows as vscode.Uri[][]).map(([, , right]) => right!);
    return shown.map(({ path }) => path.replace('/repo/', ''));
  };

  it('are all open up to a thousand, and nothing is said', async () => {
    const { buttons, calls } = await open(many(1000));
    expect(pathsOf(calls[0])).toHaveLength(1000);
    expect(buttons).toEqual([]);
  });

  it('are those around the place when they are more, which the title tells and a message', async () => {
    const place = { path: 'f2000', line: 3 };
    const { buttons, calls, told } = await open(
      ...([many(3539), true, place] as const),
      'ccccccc · 1,501–2,500 of 3,539 · Fix the parser',
    );
    const paths = pathsOf(calls[0]);
    expect(calls).toHaveLength(2);
    expect([paths.length, paths[0], paths[500], paths.at(-1)]).toEqual([
      ...[1000, 'f1500', 'f2000', 'f2499'],
    ]);
    expect(calls[1]?.[1]).toMatchObject({
      reveal: { modifiedUri: { path: '/repo/f2000' } },
    });
    expect(told).toEqual([
      'This commit changed 3,539 files; 1,000 of them are open.',
    ]);
    // The buttons for the others stay with the tab.
    expect(buttons).toEqual([[]]);
    expect(calls[0]?.[1]).toMatchObject({
      title: 'ccccccc · 1,501–2,500 of 3,539 · Fix the parser',
    });
  });

  it('look added at the end of a shallow clone, which is told', async () => {
    const { buttons, command, told } = await open(
      found({ parent: undefined, parentIsMissing: true }),
    );
    expect(buttons).toEqual([[]]);
    expect(command).toBe('vscode.changes');
    expect(told).toEqual([
      'This clone has no history before this commit, so every file in it looks added.',
    ]);
  });

  it.each([
    ['nothing changed', found({ files: [], total: 0 })],
    ['only a submodule did', found({ files: [fileOf('lib', '160000')] })],
    ['git cannot read them', undefined],
  ])('are a patch when %s', async (_, files) => {
    const { command, patches, told } = await open(files);
    expect(command).toBeUndefined();
    expect(patches).toHaveLength(1);
    expect(patches[0]).toContain('ccccccc.patch');
    expect(told).toEqual([]);
  });
});

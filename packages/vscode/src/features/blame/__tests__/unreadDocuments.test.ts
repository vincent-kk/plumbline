// filid:contract AC-blame-view-unread
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import type { BlameGroup } from '@plumbline/core/tools/blame-engine';
import { createRevisionProvider } from '#vscode/tools/revisions';
import {
  fire,
  resetHost,
  showEditors,
} from '#vscode/__tests__/helpers/fakeVscode';
import { openFileAtCommit } from '../lib/commands/openFileAtCommit';
import { openPreviousChange } from '../lib/commands/openPreviousChange';
import type { CommittedTarget } from '../lib/commands/resolveCommitted';
import { openHistoryChange } from '#vscode/features/commit-details/lib/history/openHistoryChange';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const LINE = 20;
/** Blames the line under the cursor on a commit, which had it at `LINE`. */
const targetOf = (commit: string) => {
  const group: BlameGroup = {
    ...{ commit, origLine: LINE, finalLine: 3, count: 1 },
    previousCommit: 'c'.repeat(40),
  };
  const file = { path: Buffer.from('a.txt'), worktree: WORKTREE };
  return { group, line: 2, record: { file } } as unknown as CommittedTarget;
};

describe('a document that stands open unread', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetHost();
  });

  it.each([
    [
      'Open File at This Commit',
      '1'.repeat(40),
      (commit: string) => openFileAtCommit(targetOf(commit)),
    ],
    [
      'Compare with Previous Change',
      '2'.repeat(40),
      (commit: string) =>
        openPreviousChange(targetOf(commit), fakeDependencies(commit).deps),
    ],
    [
      'a row of Line History',
      '3'.repeat(40),
      (commit: string) =>
        openHistoryChange(fakeDependencies(commit).deps, WORKTREE, {
          ...{ commit, line: LINE, path: 'a.txt', summary: '' },
          ...{ authorName: '', authorEmail: '', authorTime: 0 },
        }),
    ],
  ])(
    'has the cursor at the line once %s has read it',
    async (_, commit, press) => {
      const register = vi.spyOn(
        vscode.workspace,
        'registerTextDocumentContentProvider',
      );
      const run = vi.spyOn(vscode.commands, 'executeCommand');
      let isOnline = false;
      const missing = {
        ok: false,
        error: { kind: 'fatal', code: 128, stderr: 'from promisor remote' },
      } as const;
      const provided = createRevisionProvider({
        history: {
          readFile: async (_wt, _commit, _path, { mayFetch }) =>
            isOnline && mayFetch
              ? { ok: true, value: Buffer.from('line\n'.repeat(30)) }
              : missing,
          readPatch: async () => missing,
        },
        locator: {
          known: () => ({ ...WORKTREE, partialClone: true }),
          onKnown: () => ({ dispose: () => undefined }),
        },
      });
      const provider = register.mock.calls[0]![1];
      const ask = (uri: vscode.Uri) =>
        provider.provideTextDocumentContent(
          uri,
          {} as vscode.CancellationToken,
        );
      // The first press cannot reach the remote.
      await press(commit);
      const [how, first, second] = run.mock.calls[0] ?? [];
      const uri = (how === 'vscode.open' ? first : second) as vscode.Uri;
      expect(await ask(uri)).toMatch(/could not be fetched/);
      const editor = {
        ...{ document: { uri }, revealRange: vi.fn() },
        selection: undefined as vscode.Selection | undefined,
      };
      showEditors([editor]);
      provider.onDidChange?.(async (changed) => {
        await ask(changed);
        fire('changeDocument', { document: { uri: changed } });
      });
      isOnline = true;
      await press(commit);
      await vi.waitFor(() =>
        expect(editor.selection?.start.line).toBe(LINE - 1),
      );
      provided.dispose();
    },
  );
});

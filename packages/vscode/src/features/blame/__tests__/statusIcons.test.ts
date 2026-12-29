// filid:contract AC-blame-view-status
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { GIT_UNUSABLE } from '@plumbline/core/tools/git/constants/unusableGit';
import { CODE_LENS_TEXT } from '#vscode/features/code-lens/constants/codeLens';
import { COMMIT_ACTS } from '#vscode/tools/commit-facts/constants/commitActs';
import { COMMIT_TEXT } from '#vscode/tools/commit-facts/constants/commitText';
import { PRESENTATION } from '../constants/presentation';
import { PULL_TEXT } from '#vscode/tools/pull-words/constants/pullText';
import { TIME_WORDS } from '#vscode/tools/time-words/constants/timeWords';
import { SIDE_BAR } from '#vscode/features/commit-details/constants/presentation';
import { BLAME_DEFERRED_CONTEXT_KEY } from '../constants/contextKeys';
import { showFileHistory } from '../lib/commands/showFileHistory';
import { createFileBlameLens } from '../lib/fileBlame/createFileBlameLens';
import { escapeIcons } from '@plumbline/core/src/tools/safe-text/lib/icons/escapeIcons';
import { statusLine } from '@plumbline/core/src/tools/safe-text/lib/icons/statusLine';
import { lineCommit } from '../lib/rules/lineCommit';
import { lineGroup } from '@plumbline/core/src/tools/blame-engine/lib/lineGroup';
import {
  fakeDependencies,
  WORKTREE,
} from '#vscode/__tests__/helpers/fakeDependencies';

const A = 'a'.repeat(40);
const ZERO = '0'.repeat(40);

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

describe('status icons', () => {
  it('gives every status its built-in icon', () => {
    const icons = Object.fromEntries(
      Object.entries(PRESENTATION.status).map(([name, s]) => [name, s.icon]),
    );
    expect(icons).toEqual({
      ownership: 'shield',
      deferred: 'cloud-download',
      gitMissing: 'error',
      gitOld: 'error',
      failed: 'warning',
      fetching: 'sync~spin',
      fetchFailed: 'warning',
      ignoreRevs: 'eye-closed',
      loading: 'loading~spin',
      ignoreFileInvalid: 'warning',
    });
    expect(COMMIT_TEXT.notCommittedIcon).toBe('edit');
  });

  it('writes a status line as its icon and text', () => {
    expect(statusLine(PRESENTATION.status.ignoreRevs)).toBe(
      '$(eye-closed) Ignoring revisions',
    );
  });

  it('shows no emoji in any screen text', () => {
    // The arrow of the diff title is drawn as text; no other text may use it.
    const { diffSeparator, ...others } = COMMIT_ACTS;
    expect(diffSeparator).toBe(' ↔ ');
    const texts = JSON.stringify([
      ...[others, CODE_LENS_TEXT, COMMIT_TEXT, GIT_UNUSABLE, PRESENTATION],
      ...[PULL_TEXT, SIDE_BAR, TIME_WORDS],
    ]);
    expect(/\p{Extended_Pictographic}/u.test(texts)).toBe(false);
  });

  it('keeps an icon written in a name or summary as text', () => {
    expect(escapeIcons('$(verified) a $(sync~spin) $5 $(a b)')).toBe(
      '\\$(verified) a \\$(sync~spin) $5 $(a b)',
    );
  });

  it('keeps an icon as text in the list of a file history', async () => {
    const { deps } = fakeDependencies(A);
    const picks = vi.spyOn(vscode.window, 'showQuickPick');
    const entry = {
      commit: A,
      authorName: '$(verified) Ann',
      authorEmail: 'ann@example.invalid',
      authorTime: deps.nowSeconds(),
      summary: '$(flame) hot',
    };
    await showFileHistory(
      {
        ...deps,
        history: {
          ...deps.history,
          list: async () => ({
            ok: true,
            value: { entries: [entry], truncated: false },
          }),
        },
      },
      { worktree: WORKTREE, path: new Uint8Array() },
      A,
    );
    expect(picks.mock.calls[0]?.[0]).toMatchObject([
      { label: '\\$(flame) hot', description: '\\$(verified) Ann, just now' },
    ]);
    picks.mockRestore();
  });

  it('finds the group of a line, as the line commit does', () => {
    const blame = {
      lineCount: 3,
      groups: [
        { commit: A, origLine: 1, finalLine: 1, count: 2 },
        { commit: ZERO, origLine: 3, finalLine: 3, count: 1 },
      ],
    };
    expect(lineGroup(blame, 2)?.finalLine).toBe(1);
    expect(lineGroup(blame, 3)?.commit).toBe(ZERO);
    expect(lineGroup(blame, 4)).toBeUndefined();
    expect([1, 2, 3].map((line) => lineCommit(blame, line))).toEqual([
      A,
      A,
      ZERO,
    ]);
  });

  it('draws the band of uncommitted lines in another shape than the age bands', () => {
    const made = vi.spyOn(vscode.window, 'createTextEditorDecorationType');
    createFileBlameLens(fakeDependencies('a'.repeat(40)).deps, new Map());
    const pieces = made.mock.calls.flatMap(([{ gutterIconPath }]) =>
      gutterIconPath === undefined
        ? []
        : [
            decodeURIComponent(String(gutterIconPath)).split('<rect').length -
              1,
          ],
    );
    made.mockRestore();
    expect(pieces).toEqual([1, 1, 1, 1, 1, 2]);
  });

  it('offers the fetch command under the context key the status bar sets', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../../../package.json'), 'utf8'),
    );
    expect(manifest.contributes.menus.commandPalette).toContainEqual({
      command: 'plumbline.blame.fetchMissingObjects',
      when: BLAME_DEFERRED_CONTEXT_KEY,
    });
  });
});

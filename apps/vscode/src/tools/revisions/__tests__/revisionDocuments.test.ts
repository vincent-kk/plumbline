// filid:contract AC-revisions-documents
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { fire } from '#vscode/__tests__/helpers/fakeVscode';
import type { GitError, Result } from '@plumbline/core/tools/git';
import { REVISION_KIND } from '../constants/revisionKinds';
import { createRevisionProvider } from '../lib/documents/createRevisionProvider';
import { revisionUri } from '../lib/documents/revisionUri';
import { shownFile } from '../lib/documents/shownFile';
import type { RevisionSource } from '../types/revisionSource';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const HEAD = 'a'.repeat(40);
const gitDir = '/repo/.git';
const WORKTREE = {
  root: '/repo',
  gitDir,
  commonDir: gitDir,
  partialClone: false,
};
const NOTHING: Pick<RevisionSource, 'history'>['history'] = {
  readFile: async () => ({ ok: true, value: new Uint8Array() }),
  readPatch: async () => ({ ok: true, value: { text: '', truncated: false } }),
};
const FILE = { kind: REVISION_KIND.file, gitDir, commit: HEAD, path: '61' };
const COMMIT = { kind: REVISION_KIND.commit, gitDir, commit: HEAD };

describe('a read-only document', () => {
  afterEach(() => vi.restoreAllMocks());

  /** The text of a document while git answers `answer` and no file is open. */
  const textOf = async (
    query: Parameters<typeof revisionUri>[0],
    answer: Result<Uint8Array, GitError>,
  ) => {
    const register = vi.spyOn(
      vscode.workspace,
      'registerTextDocumentContentProvider',
    );
    createRevisionProvider({
      history: {
        readFile: async () => answer,
        readPatch: async () =>
          answer.ok
            ? { ok: true, value: { text: 'patch', truncated: true } }
            : answer,
      },
      locator: {
        known: (dir) => (dir === gitDir ? WORKTREE : undefined),
        onKnown: () => ({ dispose: () => undefined }),
      },
    });
    const provider = register.mock.calls[0]?.[1];
    return provider?.provideTextDocumentContent(
      revisionUri(query, 'a.txt'),
      {} as vscode.CancellationToken,
    );
  };
  const holds = (...bytes: number[]) =>
    ({ ok: true, value: Uint8Array.from(bytes) }) as const;
  const fails = (error: GitError) => ({ ok: false, error }) as const;

  it('shows the file, or the commit with a last line when it was cut', async () => {
    expect(await textOf(FILE, holds(0x68, 0x69))).toBe('hi');
    expect(await textOf(FILE, holds())).toBe('');
    expect(await textOf(COMMIT, holds())).toBe(
      'patch\n… The rest of this commit is not shown: it is larger than 2 MiB.\n',
    );
  });

  it('says that a binary file is one, its size and which content it has', async () => {
    const large = new Uint8Array(12_345);
    expect(await textOf(FILE, holds(...large))).toBe(
      'This is a binary file of 12,345 bytes (e2ef683).',
    );
    const content = 'c0ffee1'.padEnd(40, '0');
    expect(await textOf({ ...FILE, content }, holds(0, 0))).toBe(
      'This is a binary file of 2 bytes (c0ffee1).',
    );
    // Two versions of one size are told apart, also where the address names no content.
    expect(await textOf(FILE, holds(0, 1))).not.toBe(
      await textOf(FILE, holds(1, 0)),
    );
    // The address can be forged, and only an id is shown.
    expect(await textOf({ ...FILE, content: 'Click <b>' }, holds(0, 0))).toBe(
      'This is a binary file of 2 bytes (09f370e).',
    );
  });

  it('says why it cannot be read, without the text of git', async () => {
    const stderr = 'fatal: https://user:word@host/ of /home/me';
    const gone =
      'This version is not in the repository any more. Open it again from where it was listed.';
    const fatal: GitError = { kind: 'fatal', code: 128, stderr };
    expect(await textOf(FILE, fails(fatal))).toBe(gone);
    expect(await textOf(COMMIT, fails(fatal))).toBe(gone);
    // This one is no partial clone, whatever git says.
    const remote = { ...fatal, stderr: 'from promisor remote' };
    expect(await textOf(FILE, fails(remote))).toBe(gone);
    // Bytes that are not UTF-8 became the sign U+FFFD, by which git finds nothing.
    expect(await textOf({ ...FILE, path: 'efbfbd' }, fails(fatal))).toBe(
      'The name of this file is not UTF-8, so git cannot be asked for this version.',
    );
    expect(
      await textOf(FILE, fails({ kind: 'data-not-fetched', stderr })),
    ).toBe(gone);
    expect(await textOf(FILE, fails({ kind: 'git-missing' }))).toBe(
      'git could not read this version (git-missing).',
    );
  });

  it('says that its repository is not known, or that its address names nothing', async () => {
    expect(await textOf({ ...FILE, gitDir: '/other/.git' }, holds(0x68))).toBe(
      'Open a file of the repository, then open this version again.',
    );
    const none = 'This address names no version of a file.';
    expect(await textOf({ ...FILE, commit: 'main' }, holds(0x68))).toBe(none);
    expect(await textOf({ ...FILE, path: '610062' }, holds(0x68))).toBe(none);
    expect(await textOf({ ...FILE, path: '1003' }, holds(0x68))).toBe('h');
  });

  it('is read again once its repository is found, when it was restored before', async () => {
    const register = vi.spyOn(
      vscode.workspace,
      'registerTextDocumentContentProvider',
    );
    const listeners: ((wt: typeof WORKTREE) => void)[] = [];
    let isKnown = false;
    const provider = createRevisionProvider({
      history: NOTHING,
      locator: {
        known: () => (isKnown ? WORKTREE : undefined),
        onKnown: (listener) => {
          listeners.push(listener);
          return { dispose: () => listeners.pop() };
        },
      },
    });
    const given = register.mock.calls[0]?.[1];
    const again: string[] = [];
    given?.onDidChange?.((uri) => again.push(uri.toString()));
    const uri = revisionUri(FILE, 'a.txt');
    await given?.provideTextDocumentContent(
      uri,
      {} as vscode.CancellationToken,
    );
    // Another one was closed before.
    const closed = revisionUri(FILE, 'closed.txt');
    await given?.provideTextDocumentContent(
      closed,
      {} as vscode.CancellationToken,
    );
    fire('closeDocument', {
      ...{ isClosed: true, uri: vscode.Uri.parse(String(closed), true) },
    });
    listeners.forEach((tell) => tell({ ...WORKTREE, gitDir: '/other/.git' }));
    expect(again).toEqual([]);
    isKnown = true;
    listeners.forEach((tell) => tell(WORKTREE));
    listeners.forEach((tell) => tell(WORKTREE));
    expect(again).toEqual([uri.toString()]);
    provider.dispose();
    expect(listeners).toEqual([]);
  });

  it('names its file once that was read, and not while it only says why it was not', async () => {
    const uri = revisionUri(FILE, 'a.txt');
    await textOf(FILE, holds(0x68));
    expect(shownFile(uri)).toEqual({
      ...{ commit: HEAD, gitDir, path: new Uint8Array([0x61]) },
    });
    await textOf(FILE, { ok: false, error: { kind: 'git-missing' } });
    expect(shownFile(uri)).toBeUndefined();
    await textOf(FILE, holds(0x68));
    expect(shownFile(uri)).toBeDefined();
    expect(shownFile(revisionUri(COMMIT, 'patch'))).toBeUndefined();
  });

  it('is empty for the side of a diff that has no file', async () => {
    expect(await textOf({ kind: REVISION_KIND.empty }, holds(0x68))).toBe('');
  });
});

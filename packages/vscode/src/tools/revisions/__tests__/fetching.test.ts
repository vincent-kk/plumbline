// filid:contract AC-revisions-fetching
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  createRevisionFileReader,
  readCommitPatch,
} from '@plumbline/core/tools/blame-engine/history';
import { testRunner } from '@plumbline/core/src/__tests__/helpers/countingRunner';
import { fire, resetHost } from '#vscode/__tests__/helpers/fakeVscode';
import { gitPath } from '@plumbline/core/src/__tests__/helpers/gitPath';
import { TestRepository } from '@plumbline/core/src/__tests__/helpers/testRepository';
import { REVISION_KIND } from '../constants/revisionKinds';
import { createRevisionProvider } from '../lib/documents/createRevisionProvider';
import { permitFetch } from '../lib/documents/permitFetch';
import { revisionUri } from '../lib/documents/revisionUri';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const NOT_REACHED =
  'This version could not be fetched. Open it again from where it was listed to try once more.';
const NOT_HERE =
  'This version has not been fetched yet. Open it again from where it was listed to fetch it.';

describe('a read-only document in a clone that lacks contents', () => {
  let server: TestRepository;
  let clone: TestRepository;
  let provider: vscode.TextDocumentContentProvider;
  let registered: vscode.Disposable;
  beforeEach(() => {
    server = TestRepository.create();
    server.write('a.txt', 'old');
    server.commit('Old');
    server.write('a.txt', 'new');
    server.commit('New');
    server.run(['config', 'uploadpack.allowFilter', 'true']);
    server.run(['config', 'uploadpack.allowAnySHA1InWant', 'true']);
    cloneWith('--filter=blob:none');
    const wt = { ...clone.worktree(), partialClone: true };
    const register = vi.spyOn(
      vscode.workspace,
      'registerTextDocumentContentProvider',
    );
    const runner = testRunner();
    registered = createRevisionProvider({
      history: {
        readFile: createRevisionFileReader(runner),
        readPatch: (...all) => readCommitPatch(runner, ...all),
      },
      locator: {
        known: () => wt,
        onKnown: () => ({ dispose: () => undefined }),
      },
    });
    provider = register.mock.calls[0]![1];
  });
  afterEach(() => {
    registered.dispose();
    resetHost();
    vi.restoreAllMocks();
    server.dispose();
  });

  const cloneWith = (filter: string) => {
    fs.rmSync(server.sibling('clone'), { recursive: true, force: true });
    const words = ['--no-local', filter, `file://${server.root}`];
    server.run(['clone', '-q', ...words, server.sibling('clone')]);
    clone = server.adopt('clone');
  };
  /** The contents and folders that the clone lacks. One that is fetched can bring others that are missing then. */
  const missing = () =>
    clone
      .text(['rev-list', '--objects', '--all', '--missing=print'])
      .split('\n')
      .filter((line) => line.startsWith('?'));
  /** Names the older version of the file, or the patch of the newer commit. */
  const uriOf = (kind: 'file' | 'commit') => {
    const gitDir = path.join(clone.root, '.git');
    const [commit = '', parent = ''] = clone
      .text(['rev-list', 'HEAD'])
      .split('\n');
    return kind === 'commit'
      ? revisionUri({ kind: REVISION_KIND.commit, gitDir, commit }, 'a.patch')
      : revisionUri(
          {
            kind: REVISION_KIND.file,
            gitDir,
            commit: parent,
            path: '612e747874',
          },
          'a.txt',
        );
  };
  const show = (uri: vscode.Uri) =>
    provider.provideTextDocumentContent(uri, {} as vscode.CancellationToken);

  it.each([
    ['file', 'old'],
    ['commit', '-old'],
  ] as const)(
    'fetches nothing when nobody opened it, and says so: %s',
    async (kind, text) => {
      const uri = uriOf(kind);
      expect(missing()).toHaveLength(1);
      expect(await show(uri)).toBe(NOT_HERE);
      expect(missing()).toHaveLength(1);
      permitFetch(uri);
      expect(await show(uri)).toContain(text);
      expect(missing()).toEqual([]);
    },
  );

  it.each([
    ['file', '--filter=blob:none', 'old'],
    ['commit', '--filter=blob:none', '-old'],
    ['file', '--filter=tree:0', 'old'],
    ['commit', '--filter=tree:0', '-old'],
  ] as const)(
    'has its content once it was closed, though no remote is there: %s, %s',
    async (kind, filter, text) => {
      cloneWith(filter);
      const uri = uriOf(kind);
      permitFetch(uri);
      expect(await show(uri)).toContain(text);
      fs.renameSync(server.root, `${server.root}-away`);
      fire('closeDocument', { isClosed: true, uri });
      expect(await show(uri)).toContain(text);
      // The user opens it again while it is just closing.
      permitFetch(uri);
      fire('closeDocument', { isClosed: true, uri });
      expect(await show(uri)).toContain(text);
      fs.renameSync(`${server.root}-away`, server.root);
    },
  );

  it('fetches no folder either, and does not take one for a file that is gone', async () => {
    cloneWith('--filter=tree:0');
    const uri = uriOf('file');
    const before = missing();
    expect(before).not.toEqual([]);
    expect(await show(uri)).toBe(NOT_HERE);
    expect(missing()).toEqual(before);
    permitFetch(uri);
    expect(await show(uri)).toBe('old');
  });

  it('says of a file that the commit never had that it is not there', async () => {
    const { gitDir, commit } = JSON.parse(uriOf('file').query);
    const none = { kind: REVISION_KIND.file, gitDir, commit, path: '62' };
    const uri = revisionUri(none, 'b');
    permitFetch(uri);
    expect(await show(uri)).toMatch(/not in the repository any more/);
  });

  it('says that the remote was not reached, and tries once for each press', async () => {
    const uri = uriOf('file');
    const away = `${server.root}-away`;
    fs.renameSync(server.root, away);
    permitFetch(uri);
    expect(await show(uri)).toBe(NOT_REACHED);
    fs.renameSync(away, server.root);
    // VS Code asks again by itself, and the remote is there by then.
    expect(await show(uri)).toBe(NOT_HERE);
    expect(missing()).toHaveLength(1);
    permitFetch(uri);
    expect(await show(uri)).toBe('old');
  });

  it('is opened by nothing in the product that gives it no permit', () => {
    const root = path.resolve(__dirname, '../../../../src');
    const texts = fs
      .readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((name) => name.endsWith('.ts') && !name.includes('__tests__'))
      .map((name) => ({
        name: gitPath(name),
        text: fs.readFileSync(path.join(root, name), 'utf8'),
      }));
    const namesOf = (found: readonly { readonly name: string }[]) =>
      found.map(({ name }) => name);
    // One place compares two documents, and gives the permit for both.
    expect(
      namesOf(texts.filter(({ text }) => /['"`]vscode\.diff\b/.test(text))),
    ).toEqual(['tools/revisions/lib/changes/compare.ts']);
    const makesOne = /\b(revisionUri|comparedUri|changeSides)\(/;
    const openers = texts
      .filter(({ text }) => makesOne.test(text.replace(/function \w+\(/g, '')))
      .filter(({ text }) => /executeCommand|openTextDocument/.test(text));
    expect(openers.length).toBeGreaterThanOrEqual(4);
    const without = openers.filter(
      ({ text }) => !text.includes('permitFetch('),
    );
    expect(namesOf(without)).toEqual([]);
  });
});

// filid:contract AC-extension-graph
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import {
  fire,
  resetHost,
  showEditors,
  window,
  workspace,
} from '#vscode/__tests__/helpers/fakeVscode';
import { gitPath } from '@plumbline/core/src/__tests__/helpers/gitPath';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { createRepositories } from '../lib/graph/createRepositories';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** The folder that the tests take for the root of the disk. */
let disk: string;
const worktree = (name: string): RepoWorktree => {
  const root = `${disk}${name}`;
  return {
    ...{ root, gitDir: `${root}/.git`, commonDir: `${root}/.git` },
    partialClone: false,
  };
};
/** Why git gives no answer about a file in one of these folders. */
const FAILURES: Readonly<Record<string, 'git-missing' | 'cancelled'>> = {
  ...{ broken: 'git-missing', slow: 'cancelled' },
};
const editorOf = (path: string, scheme = 'file') => ({
  document: { uri: { ...vscode.Uri.file(`${disk}${path}`), scheme } },
});

describe('the repositories of the graph', () => {
  beforeEach(() => {
    disk = gitPath(fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-disk-')));
    for (const name of [
      'active',
      'first',
      'folder',
      'other',
      'second',
      'seen',
    ]) {
      fs.mkdirSync(`${disk}/${name}/.git`, { recursive: true });
    }
  });
  afterEach(() => {
    resetHost();
    fs.rmSync(disk, { recursive: true, force: true });
  });
  /** Files under `/none` belong to no repository. */
  const setUp = () => {
    let tell: (wt: RepoWorktree) => void = () => undefined;
    const ended = vi.fn();
    const repositories = createRepositories({
      locate: async (file) => {
        const [, name = ''] = gitPath(file).slice(disk.length).split('/');
        const value =
          name === 'none'
            ? undefined
            : { worktree: worktree(`/${name}`), path: new Uint8Array() };
        const kind = FAILURES[name];
        return kind ? { ok: false, error: { kind } } : { ok: true, value };
      },
      onKnown: (listener) => {
        tell = listener;
        return { dispose: ended };
      },
    });
    const roots = async () =>
      (await repositories.list()).map(({ root }) => root.slice(disk.length));
    return {
      repositories,
      roots,
      error: async () => (await repositories.search()).error,
      ended,
      know: (root: string) => tell(worktree(root)),
    };
  };

  it('are that of the active file, those of the folders, then the others, each once', async () => {
    showEditors([editorOf('/active/a.txt')]);
    const { know, roots } = setUp();
    ['/seen', '/folder', '/active'].forEach(know);
    const folders = ['/folder', '/none', '/other'].map((path) => ({
      uri: vscode.Uri.file(`${disk}${path}`),
    }));
    workspace.workspaceFolders = folders;
    expect(await roots()).toEqual(['/active', '/folder', '/other', '/seen']);
    // One can be deleted while the window is open.
    fs.rmSync(`${disk}/folder`, { recursive: true });
    fs.rmSync(`${disk}/seen`, { recursive: true });
    expect(await roots()).toEqual(['/active', '/other']);
  });

  it('begin with that of the file before, when what is in front is no file', async () => {
    showEditors([editorOf('/first/a.txt')]);
    const { know, ended, repositories, roots } = setUp();
    ['/seen', '/first', '/second'].forEach(know);
    const front = (editor: unknown) => {
      window.activeTextEditor = editor;
      fire('activeEditor', editor);
    };
    // The tab of the graph is no text editor.
    front(undefined);
    expect(await roots()).toEqual(['/first', '/seen', '/second']);
    front(editorOf('/second/b.txt'));
    front(editorOf('/seen/c.txt', 'git'));
    front(undefined);
    expect(await roots()).toEqual(['/second', '/seen', '/first']);
    repositories.dispose();
    expect(ended).toHaveBeenCalledOnce();
    front(editorOf('/seen/d.txt'));
    front(undefined);
    expect((await roots())[0]).toBe('/second');
  });

  it('come with the first reason why one could not be looked for', async () => {
    const { error, know, roots } = setUp();
    know('/seen');
    const openFolders = (...names: readonly string[]) => {
      workspace.workspaceFolders = names.map((name) => ({
        uri: vscode.Uri.file(`${disk}/${name}`),
      }));
    };
    openFolders('none', 'folder');
    expect(await error()).toBeUndefined();
    openFolders('folder', 'broken', 'slow');
    expect(await roots()).toEqual(['/folder', '/seen']);
    expect(await error()).toBe('git-missing');
  });
});

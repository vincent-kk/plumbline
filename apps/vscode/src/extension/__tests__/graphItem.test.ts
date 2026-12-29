// filid:contract AC-extension-graph-item
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';
import { fire } from '#vscode/__tests__/helpers/fakeVscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { createGraphItem } from '../lib/graph/createGraphItem';
import { hasRepository } from '../lib/graph/hasRepository';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

/** Opens these folders in the window. */
const open = (...folders: readonly string[]) =>
  Object.assign(vscode.workspace, {
    workspaceFolders: folders.map((one) => ({ uri: vscode.Uri.file(one) })),
  });

afterEach(() => {
  Object.assign(vscode.workspace, { workspaceFolders: undefined });
  vi.restoreAllMocks();
});

describe('the button of the graph', () => {
  const setup = (answers: readonly Promise<boolean>[]) => {
    const seen = { isShown: false };
    const item = {
      show: () => void (seen.isShown = true),
      hide: () => void (seen.isShown = false),
      dispose: () => undefined,
    };
    const make = vi
      .spyOn(vscode.window, 'createStatusBarItem')
      .mockReturnValue(item as unknown as vscode.StatusBarItem);
    let tell = (): void => undefined;
    const left = [...answers];
    const made = createGraphItem({
      hasRepository: () => left.shift() ?? Promise.resolve(false),
      onKnown: (hear) => {
        tell = hear;
        return { dispose: () => undefined };
      },
    });
    const rest = () => new Promise((done) => setTimeout(done, 0));
    return { item, made, make, rest, seen, tell: () => tell() };
  };

  it('is the last one on the left, and opens the graph', async () => {
    const { item, make, made } = setup([Promise.resolve(true)]);
    const { Left } = vscode.StatusBarAlignment;
    expect(make.mock.calls).toEqual([
      ['plumbline.graph', Left, Number.MIN_SAFE_INTEGER],
    ]);
    expect(item).toMatchObject({
      ...{ command: 'plumbline.graph.open', text: '$(git-commit) Graph' },
    });
    made.dispose();
  });

  it('is there as long as the window has a repository', async () => {
    const [yes, no] = [Promise.resolve(true), Promise.resolve(false)];
    const { made, rest, seen, tell } = setup([no, yes, no]);
    await rest();
    expect(seen.isShown).toBe(false);
    fire('workspaceFolders', undefined);
    await rest();
    expect(seen.isShown).toBe(true);
    fire('workspaceFolders', undefined);
    await rest();
    expect(seen.isShown).toBe(false);
    // A file of one can be opened without its folder.
    tell();
    fire('workspaceFolders', undefined);
    await rest();
    expect(seen.isShown).toBe(true);
    made.dispose();
  });

  it('shows what the last look found, whichever ends first', async () => {
    let late = (_: boolean): void => undefined;
    const first = new Promise<boolean>((done) => (late = done));
    const { made, rest, seen } = setup([first, Promise.resolve(false)]);
    fire('workspaceFolders', undefined);
    await rest();
    late(true);
    await rest();
    expect(seen.isShown).toBe(false);
    made.dispose();
  });
});

describe('a window with a repository', () => {
  it('has a folder that is one, or is in one', async () => {
    const repository = TestRepository.create();
    const below = path.join(repository.root, 'a/b');
    fs.mkdirSync(below, { recursive: true });
    const outside = repository.sibling('outside');
    fs.mkdirSync(outside);
    expect(await hasRepository()).toBe(false);
    open(outside);
    expect(await hasRepository()).toBe(false);
    open(outside, below);
    expect(await hasRepository()).toBe(true);
    open(repository.root);
    expect(await hasRepository()).toBe(true);
    repository.dispose();
  });
});

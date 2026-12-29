// filid:contract AC-repo-watched-files
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { needs } from '#tools/__tests__/helpers/needs';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { GIT_BOUNDARY_FILE, GIT_STATE_NAME } from '../constants/gitFileNames';
import { classifyChange } from '../lib/watch/classifyChange';
import { readWatchedStates } from '../lib/watch/readWatchedState';
import { untilNextStep } from './helpers/untilNextStep';

const KINDS = ['head', 'refs', 'shallow', 'grafts'] as const;
const LINKED = 'worktrees/w';

/** Files of each name by which a change is noticed. A name without one does not compile. */
const CASES: Readonly<
  Record<
    keyof typeof GIT_STATE_NAME | keyof typeof GIT_BOUNDARY_FILE,
    readonly string[]
  >
> = {
  head: ['HEAD', `${LINKED}/HEAD`, 'worktrees/x/HEAD'],
  config: ['config'],
  worktrees: ['worktrees/new/HEAD'],
  refs: ['refs/heads/main', 'refs/heads/a/b/c', 'refs/stash'],
  packedRefs: ['packed-refs'],
  reftable: ['reftable/tables.list', `${LINKED}/reftable/x.ref`],
  shallow: ['shallow'],
  grafts: ['info/grafts'],
};

describe('the files by which a change is noticed', () => {
  let repository: TestRepository;
  let commonDir: string;
  beforeEach(() => {
    repository = TestRepository.create();
    commonDir = path.join(repository.root, '.git');
    [LINKED, 'worktrees/x'].forEach((name) => put(`${name}/HEAD`, 'one'));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    repository.dispose();
  });
  const put = (name: string, text: string) => {
    const file = path.join(commonDir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  const places = () =>
    ['', LINKED].map((name) => ({
      gitDir: path.join(commonDir, name),
      commonDir,
    }));
  /** The kinds that differ in the main worktree and in the linked one. */
  const differing = async (change: () => void) => {
    const before = await readWatchedStates(places());
    change();
    const after = await readWatchedStates(places());
    return before.map((state, at) =>
      KINDS.filter((kind) => state[kind] !== after[at]?.[kind]),
    );
  };
  const classified = (name: string) =>
    places().map((place) => {
      const kinds = classifyChange(place, path.join(commonDir, name));
      return KINDS.filter((kind) => kinds[kind]);
    });

  it.each(Object.values(CASES).flat())(
    'show the same as an event of %s, when it comes, is written and goes',
    async (name) => {
      const file = path.join(commonDir, name);
      const expected = classified(name);
      expect(expected.flat()).not.toEqual([]);
      if (!fs.existsSync(file)) {
        expect(await differing(() => put(name, 'one'))).toEqual(expected);
      }
      expect(await differing(() => put(name, 'two, longer'))).toEqual(expected);
      expect(await differing(() => fs.rmSync(file))).toEqual(expected);
    },
  );

  it('are others also after a write that keeps the length and sets the time back', async () => {
    const name = 'refs/heads/main';
    put(name, 'one');
    const file = path.join(commonDir, name);
    fs.utimesSync(file, 1, 1);
    await untilNextStep(file, repository.sibling('scratch'));
    const changed = await differing(() => {
      put(name, 'two');
      fs.utimesSync(file, 1, 1);
    });
    expect(changed).toEqual([['refs'], ['refs']]);
  });

  it('are its own for a linked worktree also where git writes its folder otherwise than Node', async () => {
    const [, linked] = places();
    const asGitDoes = linked!.gitDir.replace('worktrees', 'worktrees/');
    const read = () =>
      readWatchedStates([{ commonDir, gitDir: asGitDoes }], 'windows');
    const [before] = await read();
    put(`${LINKED}/HEAD`, 'two, longer');
    const [after] = await read();
    expect(KINDS.filter((kind) => before?.[kind] !== after?.[kind])).toEqual([
      'head',
    ]);
  });

  it('are the same while git only holds a lock or writes objects', async () => {
    put('refs/heads/main', 'one');
    const changed = await differing(() => {
      put('refs/heads/main.lock', 'two');
      put('HEAD.lock', 'two');
      put('objects/aa/bb', 'two');
    });
    expect(changed).toEqual([[], []]);
  });

  it('tell when the newest change was, also of what was deleted', async () => {
    put('refs/heads/gone', 'one');
    const newest = async () => (await readWatchedStates(places()))[0]?.newest;
    const before = await newest();
    await new Promise((done) => setTimeout(done, 20));
    expect(await newest()).toBe(before);
    const at = Date.now();
    fs.rmSync(path.join(commonDir, 'refs/heads/gone'));
    expect(await newest()).toBeGreaterThanOrEqual(at - 10);
  });

  needs('modesThatRefuse').it.each([
    ['refs/heads/a', 'refs'],
    ['worktrees/x', 'refs'],
    ['info', 'grafts'],
  ] as const)(
    'are not known where %s cannot be read, which is no change',
    async (name, kind) => {
      put('refs/heads/a/b', 'one');
      put('info/grafts', 'one');
      const folder = path.join(commonDir, name);
      fs.chmodSync(folder, 0o000);
      try {
        const [state] = await readWatchedStates(places());
        expect(state?.[kind]).toBeUndefined();
        expect(state?.head).toBeTypeOf('string');
      } finally {
        fs.chmodSync(folder, 0o700);
      }
    },
  );
});

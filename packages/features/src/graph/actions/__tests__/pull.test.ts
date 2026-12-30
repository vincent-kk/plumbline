// filid:contract AC-graph-actions-pull
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

/** Commits made by git itself get the same time in both copies, and so the same ids. */
const CLOCK = {
  GIT_AUTHOR_DATE: '1800000000 +0000',
  GIT_COMMITTER_DATE: '1800000000 +0000',
};
/** What each side has that the other has not. */
const SHAPES = ['behind', 'ahead', 'diverged', 'edited', 'rewritten'] as const;

describe('a pull', () => {
  let first: TestRepository;
  beforeEach(() => {
    first = TestRepository.create();
    const address = first.sibling('server.git');
    first.run(['init', '-q', '--bare', '-b', 'main', address]);
    first.run(['remote', 'add', 'origin', address]);
    first.write('a.txt', '1\n');
    first.commit('One');
    first.write('b.txt', '1\n');
    first.commit('Two');
    first.run(['push', '-q', '-u', 'origin', 'main']);
  });
  afterEach(() => first.dispose());
  /** Makes a clone whose history differs from that of the server in the given shape. */
  const clone = (name: string, shape: (typeof SHAPES)[number]) => {
    first.run([
      'clone',
      '-q',
      first.sibling('server.git'),
      first.sibling(name),
    ]);
    const mine = first.adopt(name);
    if (shape !== 'behind') {
      mine.write('mine.txt', '1\n');
      mine.commit('Mine');
    }
    if (shape === 'edited') {
      mine.write('a.txt', '1\nedited\n');
    }
    if (shape === 'rewritten') {
      first.run(['reset', '-q', '--hard', 'HEAD~1']);
    }
    if (shape !== 'ahead') {
      first.write('theirs.txt', shape);
      first.commit(`Theirs, ${shape}`);
      first.run(['push', '-q', '-f']);
    }
    return mine;
  };
  /** Copies a clone with everything in it. */
  const twin = (mine: TestRepository, name: string) => {
    fs.cpSync(mine.root, mine.sibling(name), { recursive: true });
    return mine.adopt(name);
  };
  const stateOf = (repository: TestRepository) => ({
    log: repository.text(['log', '--format=%H %P %T%n%B']),
    status: repository.text(['status', '--porcelain=v2']),
    stash: repository.text(['stash', 'list']),
    diff: repository.text(['diff', 'HEAD']),
  });

  it.each([
    [['pull.rebase=true']],
    [['pull.rebase=merges', 'rebase.autoStash=true']],
    [['pull.rebase=false']],
    [['branch.main.rebase=true', 'pull.rebase=false']],
    [['branch.main.rebase=false', 'pull.rebase=true']],
    [['pull.ff=false']],
    [['pull.ff=true', 'merge.ff=false']],
    [['pull.ff=only', 'pull.rebase=true']],
    [['merge.ff=only', 'pull.rebase=false']],
    [['branch.main.mergeOptions=--no-ff', 'pull.rebase=false']],
    [['merge.autoStash=true', 'merge.log=true', 'pull.rebase=false']],
    [['commit.cleanup=verbatim', 'pull.rebase=false']],
    [['branch.main.mergeOptions=--squash', 'pull.rebase=false']],
  ])(
    'ends as git pull does with %j',
    async (settings) => {
      for (const shape of SHAPES) {
        const mine = clone(`mine-${shape}`, shape);
        settings.forEach((setting) => {
          const [key = '', value = ''] = setting.split('=');
          mine.run(['config', key, value]);
        });
        const other = twin(mine, `twin-${shape}`);
        const theirs = other.run(['pull', '--no-edit'], {
          ...{ allowFail: true, env: CLOCK },
        });
        const { run } = actionsFixture(mine, {}, CLOCK);
        const answer = await run('pull', {});
        expect(stateOf(mine), shape).toEqual(stateOf(other));
        expect(answer.kind === 'done', shape).toBe(theirs.code === 0);
      }
    },
    180_000,
  );

  it('tells whether it can end by a merge', async () => {
    const mine = clone('mine', 'diverged');
    const mayMerge = async (...settings: [string, string][]) => {
      settings.forEach(([key, value]) => mine.run(['config', key, value]));
      const { facts } = await actionsFixture(mine).preview('pull', {});
      settings.forEach(([key]) => mine.run(['config', '--unset', key]));
      return facts.mayMerge;
    };
    // Without a setting the user chooses.
    expect(await mayMerge()).toBe(true);
    expect(await mayMerge(['pull.rebase', 'false'])).toBe(true);
    expect(await mayMerge(['pull.ff', 'only'])).toBe(true);
    expect(await mayMerge(['pull.rebase', 'true'])).toBe(false);
    expect(await mayMerge(['pull.rebase', 'merges'])).toBe(false);
  });

  it('tells which setting decides about a rebase', async () => {
    const mine = clone('mine', 'diverged');
    const { preview } = actionsFixture(mine);
    const settings = async () => (await preview('pull', {})).facts.settings;
    mine.run(['config', 'pull.rebase', 'true']);
    expect(await settings()).toEqual({ rebase: 'true', rebaseFrom: 'pull' });
    mine.run(['config', 'branch.main.rebase', 'false']);
    expect(await settings()).toEqual({ rebase: 'false', rebaseFrom: 'branch' });
  });

  it('asks for a way when both have new commits and no setting decides', async () => {
    const mine = clone('mine', 'diverged');
    const before = mine.head();
    const { run, preview } = actionsFixture(mine);
    expect(await run('pull', {})).toEqual({
      ...{ kind: 'refused', reason: 'way-not-chosen' },
    });
    expect(mine.head()).toBe(before);
    // The fetch has told by now what a confirmation has to know.
    const { facts } = await preview('pull', {});
    expect(facts).toMatchObject({
      ...{ ahead: 1, behind: 1, settings: {} },
      from: { remote: 'origin', name: 'main' },
    });
    const other = twin(mine, 'other');
    await run('pull', {}, { way: 'merge' });
    expect(mine.text(['rev-parse', 'HEAD^1'])).toBe(before);
    await actionsFixture(other).run('pull', {}, { way: 'rebase' });
    expect(other.text(['rev-parse', 'HEAD~1'])).toBe(first.head());
  });

  it.each([
    [['pull.rebase=interactive']],
    [['pull.rebase=preserve']],
    [['pull.ff=maybe']],
    [['branch.main.merge=refs/heads/other']],
  ])('is left to a terminal with %j', async ([setting = '']) => {
    const mine = clone('mine', 'diverged');
    const [key = '', value = ''] = setting.split(/=(.*)/);
    mine.run([
      'config',
      key.endsWith('merge') ? '--add' : '--replace-all',
      key,
      value,
    ]);
    const before = stateOf(mine);
    const { run } = actionsFixture(mine);
    expect(await run('pull', {}, {})).toMatchObject({
      ...{ kind: 'needs-input', why: 'setting' },
      command: { posix: 'git pull' },
    });
    expect(stateOf(mine)).toEqual(before);
  });
});

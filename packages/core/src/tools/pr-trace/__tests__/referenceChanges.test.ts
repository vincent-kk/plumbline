// filid:contract AC-pr-trace-references
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import type { GitRunner } from '#core/tools/git';
import { createReferenceMemory } from '../lib/reach/createReferenceMemory';
import { historyFixture } from './helpers/historyFixture';
import { open, tracerFixture } from './helpers/tracerFixture';

describe('a change of the references', () => {
  let history: ReturnType<typeof historyFixture>;
  /** Runs git in the repository. */
  const git = (...args: string[]) => history.repository.run(args);
  beforeEach(() => {
    history = historyFixture();
    const server = history.repository.sibling('server');
    git('init', '-q', '--bare', server);
    git('remote', 'add', 'origin', server);
    git('push', '-q', 'origin', 'HEAD:main', 'HEAD:other');
  });
  afterEach(() => history.dispose());

  it.each<[string, boolean, () => void]>([
    ['a commit', false, () => history.commit('Local')],
    ['a setting', false, () => git('config', 'branch.main.remote', 'origin')],
    ['a new branch', false, () => history.on('topic', 'HEAD')],
    [
      'a checkout',
      false,
      () => {
        history.on('topic', 'HEAD');
        history.on('main');
      },
    ],
    [
      'a push',
      true,
      () => {
        history.commit('Pushed');
        git('push', '-q', 'origin', 'HEAD:main');
      },
    ],
    [
      'a fetch',
      true,
      () => {
        const server = history.repository.sibling('server');
        git('--git-dir', server, 'branch', '-q', 'new', 'main');
        git('fetch', '-q', 'origin');
      },
    ],
    [
      'a remote branch that got another name',
      true,
      () => {
        git('update-ref', 'refs/remotes/origin/renamed', 'HEAD');
        git('update-ref', '-d', 'refs/remotes/origin/other');
      },
    ],
  ])('counts for %s: %s', async (_, counts, change) => {
    const { runner, calls } = countingRunner();
    const memory = createReferenceMemory(runner);
    await memory.note(history.wt);
    change();
    await memory.note(history.wt);
    expect(calls).toHaveLength(1);
    expect(await memory.hasChanged(history.wt)).toBe(counts);
    expect(await memory.hasChanged(history.wt)).toBe(false);
  });

  it('counts when the list cannot be read, or was not read before', async () => {
    let isBroken = true;
    const background: unknown[] = [];
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        background.push(options?.background);
        return isBroken
          ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
          : inner.run(wt, args, options);
      },
    };
    const memory = createReferenceMemory(runner);
    await memory.note(history.wt);
    isBroken = false;
    expect(await memory.hasChanged(history.wt)).toBe(true);
    expect(await memory.hasChanged(history.wt)).toBe(false);
    isBroken = true;
    expect(await memory.hasChanged(history.wt)).toBe(true);
    expect(await memory.hasChanged(history.wt)).toBe(true);
    isBroken = false;
    expect(await memory.hasChanged(history.wt)).toBe(true);
    expect(await memory.hasChanged(history.wt)).toBe(false);
    expect(new Set(background)).toEqual(new Set([true]));
  });

  it('is told to each worktree, and to one of two calls at once', async () => {
    const memory = createReferenceMemory(testRunner());
    const linked = { ...history.wt, gitDir: `${history.wt.gitDir}/linked` };
    await Promise.all([memory.note(history.wt), memory.note(linked)]);
    git('update-ref', '-d', 'refs/remotes/origin/other');
    expect(
      await Promise.all([
        memory.hasChanged(history.wt),
        memory.hasChanged(history.wt),
        memory.hasChanged(linked),
      ]),
    ).toEqual([true, false, true]);
  });

  it('makes no request after a commit on the branch of an open pull request', async () => {
    git('config', 'remote.origin.url', 'https://github.com/o/r.git');
    const pushed = history.repository.head();
    const fixture = tracerFixture({ say: () => ({ pulls: [open(5)] }) });
    fixture.tracer.watch('a', history.wt, [pushed]);
    const trace = () => fixture.tracer.get(history.wt, pushed);
    await expect.poll(trace).toMatchObject({ grade: 'open', number: 5 });
    history.commit('More work');
    await fixture.tracer.refsChanged(history.wt);
    await fixture.quiet();
    expect(trace()?.circumstance).toBeUndefined();
    git('update-ref', '-d', 'refs/remotes/origin/other');
    const change = fixture.tracer.refsChanged(history.wt);
    fixture.tracer.dispose();
    await change;
    expect(trace()?.circumstance).toBeUndefined();
    expect(fixture.asked).toHaveLength(1);
  });
});

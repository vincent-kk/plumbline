// filid:contract AC-pr-trace-references
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#tools/__tests__/helpers/countingRunner';
import type { GitRunner } from '#tools/git';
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

  it.each<[string, 'references' | 'history' | undefined, () => void]>([
    ['a commit', undefined, () => history.commit('Local')],
    [
      'a setting',
      undefined,
      () => git('config', 'branch.main.remote', 'origin'),
    ],
    ['a new branch', undefined, () => history.on('topic', 'HEAD')],
    [
      'a checkout',
      undefined,
      () => {
        history.on('topic', 'HEAD');
        history.on('main');
      },
    ],
    [
      'a push',
      'references',
      () => {
        history.commit('Pushed');
        git('push', '-q', 'origin', 'HEAD:main');
      },
    ],
    [
      'a fetch',
      'references',
      () => {
        const server = history.repository.sibling('server');
        git('--git-dir', server, 'branch', '-q', 'new', 'main');
        git('fetch', '-q', 'origin');
      },
    ],
    [
      'a remote branch that got another name',
      'references',
      () => {
        git('update-ref', 'refs/remotes/origin/renamed', 'HEAD');
        git('update-ref', '-d', 'refs/remotes/origin/other');
      },
    ],
    [
      'another end of a shallow clone',
      'history',
      () => {
        const id = history.repository.head();
        fs.writeFileSync(`${history.wt.commonDir}/shallow`, `${id}\n`);
      },
    ],
    [
      'another file of grafts, whatever moved with it',
      'history',
      () => {
        fs.mkdirSync(`${history.wt.commonDir}/info`, { recursive: true });
        fs.writeFileSync(`${history.wt.commonDir}/info/grafts`, '# None\n');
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
    expect(await memory.findChange(history.wt)).toBe(counts);
    expect(await memory.findChange(history.wt)).toBeUndefined();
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
    expect(await memory.findChange(history.wt)).toBe('references');
    expect(await memory.findChange(history.wt)).toBeUndefined();
    isBroken = true;
    expect(await memory.findChange(history.wt)).toBe('references');
    expect(await memory.findChange(history.wt)).toBe('references');
    isBroken = false;
    expect(await memory.findChange(history.wt)).toBe('references');
    expect(await memory.findChange(history.wt)).toBeUndefined();
    expect(new Set(background)).toEqual(new Set([true]));
  });

  it('is told to each worktree, and to one of two calls at once', async () => {
    const memory = createReferenceMemory(testRunner());
    const linked = { ...history.wt, gitDir: `${history.wt.gitDir}/linked` };
    await Promise.all([memory.note(history.wt), memory.note(linked)]);
    git('update-ref', '-d', 'refs/remotes/origin/other');
    expect(
      await Promise.all([
        memory.findChange(history.wt),
        memory.findChange(history.wt),
        memory.findChange(linked),
      ]),
    ).toEqual(['references', undefined, 'references']);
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

// filid:contract AC-pr-trace-local-calls
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import type { GitRunner, Sha } from '#core/tools/git';
import { createLocalRules } from '../lib/rules/createLocalRules';
import { historyFixture, UPSTREAM } from './helpers/historyFixture';

const isSearch = (args: readonly string[]) => args.includes('--ancestry-path');

describe('the git calls of the local rules', () => {
  let history: ReturnType<typeof historyFixture>;
  let topics: Sha[];
  let base: Sha;
  beforeEach(() => {
    history = historyFixture();
    const { commit, merge, on } = history;
    topics = [1, 2, 3, 4].map((n) => {
      on(`topic-${n}`, 'main');
      const topic = commit(`Topic ${n}`);
      on('main');
      base = merge(`topic-${n}`, `Merge pull request #${n} from o/topic-${n}`);
      return topic;
    });
  });
  afterEach(() => history.dispose());
  const target = () => ({ base, repository: UPSTREAM });

  it('reads titles in one call and the chain once per base', async () => {
    const { commit, wt } = history;
    const { runner, calls } = countingRunner();
    const rules = createLocalRules(runner);
    const numbered = commit('Squashed (#9)');
    await rules.apply(wt, [numbered], target(), () => undefined);
    expect(calls.map(([, name]) => name)).toEqual(['log']);
    await rules.apply(wt, topics, target(), () => undefined);
    await rules.apply(wt, topics.slice(0, 1), target(), () => undefined);
    const names = calls.map(([, name]) => name);
    expect(names.filter((name) => name === 'rev-list')).toHaveLength(1);
    expect(calls.filter(isSearch)).toHaveLength(5);
    expect(names).toHaveLength(3 + 1 + 5);
    const chainsAfter = async (at: Sha) => {
      const other = { ...target(), base: at };
      await rules.apply(wt, topics.slice(0, 1), other, () => undefined);
      return calls.filter(([, name]) => name === 'rev-list').length;
    };
    const third = commit('Another base');
    expect(await chainsAfter(numbered)).toBe(2);
    expect(await chainsAfter(base)).toBe(2);
    expect(await chainsAfter(third)).toBe(3);
    expect(await chainsAfter(base)).toBe(3);
    expect(await chainsAfter(numbered)).toBe(4);
  });

  it('searches for no merge of a commit whose own merge title counts', async () => {
    const { commit, merge, on, wt } = history;
    on('epic', 'main');
    commit('Epic');
    on('inner', 'epic');
    commit('Inner');
    on('epic');
    const own = merge('inner', 'Merge pull request #7 from o/inner');
    on('main');
    base = merge('epic', 'Merge pull request #8 from o/epic');
    const { runner, calls } = countingRunner();
    const numbers: (number | undefined)[] = [];
    await createLocalRules(runner).apply(wt, [own], target(), (_, answer) =>
      numbers.push(answer?.number),
    );
    expect(numbers).toEqual([7]);
    expect(calls.filter(isSearch)).toEqual([]);
  });

  it('runs at most two searches at once, also for two requests', async () => {
    const inner = testRunner();
    let running = 0;
    let most = 0;
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        expect(options?.background).toBe(true);
        running += isSearch(args) ? 1 : 0;
        most = Math.max(most, running);
        const result = await inner.run(wt, args, options);
        running -= isSearch(args) ? 1 : 0;
        return result;
      },
    };
    const rules = createLocalRules(runner);
    const seen: Sha[] = [];
    const one = (commits: Sha[]) =>
      rules.apply(history.wt, commits, target(), (commit) => seen.push(commit));
    await Promise.all([one(topics.slice(0, 2)), one(topics.slice(2))]);
    expect(most).toBe(2);
    expect(seen.sort()).toEqual([...topics].sort());
  });

  it('starts no further search once it is cancelled', async () => {
    const { runner, calls } = countingRunner();
    const abort = new AbortController();
    const seen: Sha[] = [];
    const result = await createLocalRules(runner).apply(
      history.wt,
      topics,
      target(),
      (commit) => {
        seen.push(commit);
        abort.abort();
      },
      abort.signal,
    );
    expect(result).toEqual({ ok: false, error: { kind: 'cancelled' } });
    expect(seen.length).toBeLessThan(topics.length);
    expect(calls.filter(isSearch).length).toBeLessThan(topics.length);
  });

  it('announces nothing for a failed call, and reads a failed chain again', async () => {
    const inner = testRunner();
    let failing: string | undefined = '--first-parent';
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) =>
        failing !== undefined && args.includes(failing)
          ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
          : inner.run(wt, args, options),
    };
    const rules = createLocalRules(runner);
    const seen: Sha[] = [];
    const apply = () =>
      rules.apply(history.wt, topics.slice(0, 1), target(), (commit) =>
        seen.push(commit),
      );
    for (const option of ['--first-parent', '--stdin', '--ancestry-path']) {
      failing = option;
      expect(await apply()).toMatchObject({ error: { kind: 'killed' } });
    }
    expect(seen).toEqual([]);
    failing = undefined;
    expect((await apply()).ok).toBe(true);
    expect(seen).toEqual(topics.slice(0, 1));
  });
});

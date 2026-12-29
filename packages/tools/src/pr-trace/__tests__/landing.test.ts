// filid:contract AC-pr-trace-landing
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { countingRunner } from '#tools/__tests__/helpers/countingRunner';
import { createLandingSearch } from '../lib/rules/createLandingSearch';
import { historyFixture } from './helpers/historyFixture';

describe('the way of a commit into a branch', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => {
    history = historyFixture();
  });
  afterEach(() => history.dispose());

  it('has every merge on it, the one on the branch itself first', async () => {
    history.on('topic', 'main');
    history.on('part', 'topic');
    const deep = history.commit('Deep');
    history.on('topic');
    history.commit('Beside');
    const inner = history.merge('part', 'Merge part');
    history.on('main');
    history.commit('On main');
    const outer = history.merge('topic', 'Merge topic (#7)');
    const base = history.commit('After');
    const { runner } = countingRunner();
    const search = createLandingSearch(runner);
    expect(await search(history.wt, { commit: deep, base })).toEqual({
      ok: true,
      value: {
        way: 'merged',
        merges: [
          { id: outer, title: 'Merge topic (#7)' },
          { id: inner, title: 'Merge part' },
        ],
      },
    });
  });

  it('is direct for what is on the line of the branch, the merge itself included, which is read once', async () => {
    const first = history.repository.head();
    history.on('topic', 'main');
    history.commit('Aside');
    history.on('main');
    const merge = history.merge('topic', 'Merge topic');
    const base = history.commit('Last');
    const { runner, calls } = countingRunner();
    const search = createLandingSearch(runner);
    for (const commit of [first, merge, base]) {
      expect(await search(history.wt, { commit, base })).toEqual({
        ok: true,
        value: { way: 'direct', merges: [] },
      });
    }
    expect(calls).toHaveLength(1);
  });

  it('is none for a commit that the branch does not contain', async () => {
    const base = history.commit('On main');
    history.on('topic', 'main');
    const commit = history.commit('Not merged');
    const { runner } = countingRunner();
    const answer = await createLandingSearch(runner)(history.wt, {
      ...{ commit, base },
    });
    expect(answer).toEqual({ ok: true, value: { way: 'absent', merges: [] } });
  });
});

// filid:contract AC-pr-trace-local-rules
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answersOf, historyFixture, UPSTREAM } from './helpers/historyFixture';

const found = (number: number, note?: string) => ({
  number,
  ...(note === undefined ? {} : { note }),
});

describe('the local rules', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  it('takes the number at the end of a title, whoever committed it', async () => {
    const { commit, repository, wt } = history;
    const github = commit('Squashed (#5)', {
      GIT_COMMITTER_NAME: 'GitHub',
      GIT_COMMITTER_EMAIL: 'noreply@github.com',
    });
    const human = commit('By hand (#6)');
    const { answers } = await answersOf(wt, [github, human], repository.head());
    expect(answers).toEqual([found(5), found(6)]);
  });

  it('gives a commit on the chain its own merge title or nothing', async () => {
    const { commit, merge, on, wt } = history;
    const plain = commit('Pushed to main');
    on('topic', 'main');
    commit('Topic');
    on('main');
    const merged = merge('topic', 'Merge pull request #8 from ann/topic');
    const { answers, calls } = await answersOf(wt, [plain, merged], merged);
    expect(answers).toEqual([undefined, found(8)]);
    expect(calls.flat()).not.toContain('--ancestry-path');
  });

  it('takes the innermost merge whose owner is the asked repository', async () => {
    const { commit, merge, on, wt } = history;
    on('epic', 'main');
    commit('Epic');
    on('topic', 'epic');
    const topic = commit('Topic');
    on('epic');
    merge('topic', 'Merge pull request #11 from O/topic');
    on('main');
    const base = merge('epic', 'Merge pull request #20 from o/epic');
    for (const owner of ['o', 'O']) {
      const asked = { ...UPSTREAM, owner };
      expect((await answersOf(wt, [topic], base, asked)).answers).toEqual([
        found(11),
      ]);
    }
  });

  it('takes no number from a later commit of the same branch', async () => {
    const { commit, merge, on, wt } = history;
    on('topic', 'main');
    const first = commit('Topic');
    commit('Follow up (#99)');
    on('main');
    const base = merge('topic', 'Merge pull request #12 from o/topic');
    expect((await answersOf(wt, [first], base)).answers).toEqual([found(12)]);
  });

  it('refuses inner merges of other owners and falls back to the outer one', async () => {
    const { commit, merge, on, wt } = history;
    on('fork', 'main');
    commit('Fork');
    on('topic', 'fork');
    const topic = commit('Topic');
    on('fork');
    const own = merge('topic', 'Merge pull request #2 from ann/topic');
    on('main');
    const base = merge('fork', 'Merge pull request #30 from ann/fork');
    expect((await answersOf(wt, [topic, own], base)).answers).toEqual([
      found(30, 'outer'),
      found(30),
    ]);
    const undecided = await answersOf(wt, [topic, own], base, null);
    expect(undecided.answers).toEqual([found(2), found(2)]);
  });

  it('gives the innermost refused number when every merge is refused', async () => {
    const { commit, merge, on, wt } = history;
    on('fork', 'main');
    commit('Fork');
    on('middle', 'fork');
    commit('Middle');
    on('topic', 'middle');
    const topic = commit('Topic');
    on('middle');
    const own = merge('topic', 'Merge pull request #2 from ann/topic');
    on('fork');
    merge('middle', 'Merge pull request #3 from ann/middle');
    on('main');
    const base = merge('fork', 'Merge the fork by hand');
    expect((await answersOf(wt, [topic, own], base)).answers).toEqual([
      found(2, 'guard-refused'),
      found(2, 'guard-refused'),
    ]);
  });

  it('finds no merge for a commit the base does not contain', async () => {
    const { commit, merge, on, repository, wt } = history;
    const base = repository.head();
    on('topic', 'main');
    const topic = commit('Topic');
    on('other', 'main');
    commit('Other');
    const foreign = merge('topic', 'Merge pull request #2 from ann/topic');
    expect((await answersOf(wt, [topic, foreign], base)).answers).toEqual([
      undefined,
      found(2, 'guard-refused'),
    ]);
  });

  it('gives 11, not the release 20, whatever is checked out', async () => {
    const { commit, merge, on, repository, wt } = history;
    on('develop', 'main');
    on('feat', 'develop');
    const feature = commit('feat: add line');
    on('develop');
    merge('feat', 'Merge pull request #11 from o/feat');
    on('main');
    const base = merge('develop', 'Merge pull request #20 from o/develop');
    for (const checkout of ['main', 'develop', base]) {
      repository.run(['checkout', '-q', checkout]);
      expect((await answersOf(wt, [feature], base)).answers).toEqual([
        found(11),
      ]);
    }
  });

  it('gives each of two commits its own number', async () => {
    const { commit, merge, on, wt } = history;
    on('f1', 'main');
    const one = commit('one');
    on('main');
    merge('f1', 'Merge pull request #1 from o/f1');
    on('f2', 'main');
    const two = commit('two');
    on('main');
    const base = merge('f2', 'Merge pull request #2 from o/f2');
    const { answers } = await answersOf(wt, [one, two], base);
    expect(answers.map((answer) => answer?.number)).toEqual([1, 2]);
  });
});

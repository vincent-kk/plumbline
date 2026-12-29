// filid:contract AC-pr-trace-kept
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Sha } from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';
import { historyFixture } from './helpers/historyFixture';
import { merged, tracerFixture } from './helpers/tracerFixture';

const KEPT = 4;
const PICTURE = 'https://avatars.githubusercontent.com/u/12';

describe('a tracer that has seen more commits than it keeps', () => {
  let history: ReturnType<typeof historyFixture>;
  let commits: readonly Sha[];
  beforeEach(() => {
    history = historyFixture();
    const { repository } = history;
    commits = Array.from({ length: 12 }, (_, at) => history.commit(`C${at}`));
    const url = 'https://github.com/o/r';
    repository.run(['config', 'remote.origin.url', url]);
    repository.run([
      'update-ref',
      'refs/remotes/origin/main',
      repository.head(),
    ]);
  });
  afterEach(() => history.dispose());

  const linkedWorktree = (): RepoWorktree => {
    const { repository, wt } = history;
    const root = repository.sibling('linked');
    repository.run(['worktree', 'add', '-q', '--detach', root]);
    const gitDir = repository
      .adopt('linked')
      .text(['rev-parse', '--absolute-git-dir']);
    return { ...wt, root, gitDir };
  };
  const numberOf = (commit: Sha) => commits.indexOf(commit) + 1;
  const setUp = () => {
    const fixture = tracerFixture({
      commitsKept: KEPT,
      say: (commit) => ({
        ...{ pulls: [merged(numberOf(commit))], authorPicture: PICTURE },
      }),
    });
    const { state, tracer } = fixture;
    state.mails = new Map(commits.map((one) => [one, 'a@x.invalid']));
    const traces = (of: readonly Sha[], wt: RepoWorktree = history.wt) =>
      of.map((one) => tracer.get(wt, one)?.number);
    const show = async (
      view: string,
      of: readonly Sha[],
      wt: RepoWorktree = history.wt,
    ) => {
      tracer.watch(view, wt, of);
      await expect.poll(() => traces(of, wt)).toEqual(of.map(numberOf));
      await fixture.quiet();
    };
    /** Shows each of some commits alone, in one view. */
    const pass = async (
      view: string,
      of: readonly Sha[],
      wt?: RepoWorktree,
    ) => {
      for (const one of of) {
        await show(view, [one], wt);
      }
    };
    return { ...fixture, traces, show, pass };
  };
  /** How many of some commits have a trace. */
  const known = ({ traces }: ReturnType<typeof setUp>, of = commits) =>
    traces(of).filter((number) => number !== undefined).length;

  it('gives one that it lost its number and its picture back, without a request', async () => {
    const window = setUp();
    const { asked, pass, show, state, traces, tracer } = window;
    await pass('a', commits);
    const [first = ''] = commits;
    expect(traces([first])).toEqual([undefined]);
    expect(tracer.picture(history.wt, first)).toBeUndefined();
    expect(known(window)).toBeLessThanOrEqual(KEPT + 1);
    const [requests, reads] = [asked.length, state.mailReads.length];
    await show('a', [first]);
    await expect.poll(() => tracer.picture(history.wt, first)).toBe(PICTURE);
    expect(asked).toHaveLength(requests);
    // Its mail address went too.
    expect(state.mailReads.slice(reads)).toEqual([[first]]);
  });

  it('loses none that a view shows or lists, however many they are', async () => {
    const window = setUp();
    const { pass, quiet, show, state, traces, tracer } = window;
    const [shown, listed, others] = [
      ...[commits.slice(0, 5), commits.slice(5, 8), commits.slice(8)],
    ] as const;
    await show('b', listed);
    tracer.watch('a', history.wt, shown, { knownOnly: listed });
    tracer.unwatch('b');
    await quiet();
    const reads = state.mailReads.length;
    // Whatever is shown in the same worktree would have a lost one read again at once.
    await pass('c', others, linkedWorktree());
    expect(traces([...shown, ...listed])).toEqual(
      [...shown, ...listed].map(numberOf),
    );
    expect(tracer.picture(history.wt, shown[0] ?? '')).toBe(PICTURE);
    tracer.watch('d', history.wt, shown);
    await quiet();
    expect(state.mailReads.slice(reads).flat()).toEqual(others);
    tracer.unwatch('a');
    tracer.unwatch('d');
    await pass('c', [...others, ...listed, ...others]);
    expect(known(window)).toBeLessThan(commits.length);
  });

  it('ends the work for a commit right that no view shows, while others are lost', async () => {
    const { hold, pass, state, store, traces, tracer } = setUp();
    const [asked = '', ...others] = commits;
    // The others are stored, so that they need no request, which would wait too.
    const before = tracerFixture({
      store,
      say: (commit) => ({ pulls: [merged(numberOf(commit))] }),
    });
    before.tracer.watch('a', history.wt, others);
    await expect
      .poll(() =>
        others.map((one) => before.tracer.get(history.wt, one)?.grade),
      )
      .toEqual(others.map(() => 'confirmed'));
    await before.quiet();
    const release = hold();
    tracer.ask(history.wt, asked);
    await expect
      .poll(() => tracer.get(history.wt, asked)?.host)
      .toBe('github.com');
    await pass('a', others);
    expect(tracer.get(history.wt, asked)?.circumstance).toBe('looking-up');
    release();
    await expect.poll(() => traces([asked])).toEqual([1]);
    await expect
      .poll(() => tracer.get(history.wt, asked)?.circumstance)
      .toBeUndefined();
    expect(state.changes).toBeGreaterThan(0);
  });

  it('counts the commits of all worktrees together', async () => {
    const linked = linkedWorktree();
    const { show, traces } = setUp();
    const [mine, others] = [commits.slice(0, 3), commits.slice(3, 6)];
    await show('a', mine);
    await show('a', others, linked);
    expect(traces(others, linked)).toEqual(others.map(numberOf));
    const left = traces(mine).filter((number) => number !== undefined);
    expect(left.length).toBeLessThan(mine.length);
  });
});

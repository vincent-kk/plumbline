// filid:contract AC-pr-trace-scope
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RepoWorktree } from '#core/tools/repo';
import { writeEntry } from '../lib/entry/writeEntry';
import { UPSTREAM } from './helpers/historyFixture';
import { NOW, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

const DAY = 86_400;

describe('what a tracer remembers', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit();
    on.setUrl('origin', 'o');
  });
  afterEach(() => on.history.dispose());

  it('is judged afresh by git once everything is forgotten', async () => {
    on.setRef('origin/main', on.main);
    const fixture = tracerFixture();
    await on.show(fixture);
    expect(on.trace(fixture)?.circumstance).toBe('not-on-remote');
    on.setRef('origin/main', on.commit);
    fixture.tracer.forget();
    await expect.poll(() => on.trace(fixture)?.grade).toBe('none');
    expect(fixture.asked).toHaveLength(1);
  });

  it('is of one worktree: the commits of another are not looked up there', async () => {
    on.setRef('origin/main', on.commit);
    const { repository } = on.history;
    const root = repository.sibling('linked');
    repository.run(['worktree', 'add', '-q', '--detach', root]);
    const linked: RepoWorktree = {
      ...on.wt,
      root,
      gitDir: path.join(on.wt.gitDir, 'worktrees', 'linked'),
    };
    const { tracer, quiet, asked } = tracerFixture();
    tracer.watch('a', on.wt, [on.main]);
    tracer.watch('b', linked, [on.commit]);
    await expect.poll(() => asked.length).toBe(2);
    await quiet();
    tracer.watch('a', on.wt, [on.main]);
    await quiet();
    expect([...asked].sort()).toEqual(
      [`o ${on.main}`, `o ${on.commit}`].sort(),
    );
    expect(tracer.get(on.wt, on.commit)).toBeUndefined();
  });

  it('is a stored "no pull request" only until a day after it was asked', async () => {
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture();
    await writeEntry(fixture.store, UPSTREAM, on.commit, {
      kind: 'github',
      choice: { kind: 'none', certain: true },
      pulls: [],
      askedAt: NOW - DAY + 10,
    });
    await on.show(fixture);
    expect(on.trace(fixture)).toMatchObject({ grade: 'none', isStored: true });
    expect(fixture.asked).toEqual([]);
    fixture.state.now += 10;
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(1);
  });

  it("sends the user's request to the remote that has the commit", async () => {
    on.setRef('origin/main', on.commit);
    on.setUrl('upstream', 'up');
    on.setRef('upstream/main', on.main);
    const fixture = tracerFixture();
    await on.ask(fixture);
    expect(fixture.asked).toEqual([`o ${on.commit}`]);
    // That answer, and that the local rules have ended.
    expect((await fixture.store.stats()).entries).toBe(2);
  });

  it('shows a settled commit at once, not with the last one of its job', async () => {
    const late = on.history.commit('Not pushed');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture();
    await writeEntry(fixture.store, UPSTREAM, on.main, {
      kind: 'github',
      choice: { kind: 'none', certain: true },
      pulls: [],
      askedAt: NOW,
    });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.main, on.commit, late]);
    const shown = () =>
      [on.main, on.commit, late].map(
        (commit) => fixture.tracer.get(on.wt, commit)?.circumstance,
      );
    await expect
      .poll(shown)
      .toEqual([undefined, 'looking-up', 'not-on-remote']);
    fixture.release();
  });
});

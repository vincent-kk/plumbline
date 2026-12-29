import { expect } from 'vitest';
import type { Sha } from '#core/tools/git';
import { historyFixture } from './historyFixture';
import type { tracerFixture } from './tracerFixture';

type Fixture = ReturnType<typeof tracerFixture>;

/**
 * A commit after the first one of a repository, on no remote yet, and what a user does.
 * @param title - Its title; a number in it is what the local rules find.
 */
export function watchedCommit(title = 'Work') {
  const history = historyFixture();
  const { repository, wt } = history;
  const main = repository.head();
  const commit = history.commit(title);
  const trace = ({ tracer }: Fixture) => tracer.get(wt, commit);
  const settled = async (fixture: Fixture) => {
    await expect
      .poll(() => trace(fixture)?.circumstance)
      .not.toBe('looking-up');
    await fixture.quiet();
  };
  return {
    history,
    wt,
    main,
    commit,
    trace,
    /** Points a remote at `<owner>/r` on github.com. */
    setUrl: (remote: string, owner: string) =>
      repository.run([
        'config',
        `remote.${remote}.url`,
        `https://github.com/${owner}/r`,
      ]),
    /** Puts a remote-tracking branch, such as `origin/main`, at a commit. */
    setRef: (name: string, id: Sha) =>
      repository.run(['update-ref', `refs/remotes/${name}`, id]),
    /** Deletes a remote-tracking branch, as a pruning fetch does. */
    prune: (name: string) =>
      repository.run(['update-ref', '-d', `refs/remotes/${name}`]),
    /** Shows the commit and waits until nothing is looked up. */
    show: async (fixture: Fixture) => {
      fixture.tracer.watch('a', wt, [commit]);
      await settled(fixture);
    },
    /** Asks as the user does, and waits likewise. */
    ask: async (fixture: Fixture) => {
      fixture.tracer.ask(wt, commit);
      await settled(fixture);
    },
    /** Tells of changed references while the commit is shown, and waits likewise. */
    refsChanged: async (fixture: Fixture) => {
      await fixture.tracer.refsChanged(wt);
      await settled(fixture);
    },
  };
}

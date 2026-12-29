// filid:contract AC-graph-host-shared
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PullRequests } from '#vscode/tools/pull-words/types/pullRequests';
import {
  merged,
  tracerFixture,
} from '@plumbline/core/src/tools/pr-trace/__tests__/helpers/tracerFixture';
import { watchedCommit } from '@plumbline/core/src/tools/pr-trace/__tests__/helpers/watchedCommit';
import { createMenuPull } from '../lib/pulls/createMenuPull';
import type { HostMessage } from '../types/hostMessage';

/** The view of a hover, or of any other place that the lenses show a commit in. */
const LENS = 'lens';

describe('one tracer for the lenses and the graph', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit('Fix the wall');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());

  const setUp = () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    const listeners: (() => void)[] = [];
    const pullRequests: PullRequests = {
      ...fixture.tracer,
      picture: () => 'data:the-figure',
      mayLookUp: () => true,
      authSource: () => 'gh',
      onChange: (listener) => {
        listeners.push(() => listener(on.wt));
        return { dispose: () => undefined };
      },
    };
    const said: HostMessage[] = [];
    const pull = createMenuPull(
      ...([pullRequests, on.wt, 'graph'] as const),
      (message) => said.push(message),
    );
    return {
      ...{ fixture, pull },
      open: () => pull.follow(1, on.commit),
      hover: () => fixture.tracer.watch(LENS, on.wt, [on.commit]),
      number: () => fixture.tracer.get(on.wt, on.commit)?.number,
      told: () => {
        listeners.forEach((tell) => tell());
        return said.at(-1);
      },
    };
  };
  const SEEN = { kind: 'pull-request', pull: { kind: 'number', number: 12 } };

  it('has a menu show what a hover asked for, and ask nothing', async () => {
    const { fixture, hover, number, open, pull, told } = setUp();
    hover();
    await expect.poll(number).toBe(12);
    open();
    expect(told()).toMatchObject(SEEN);
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
    pull.dispose();
  });

  it('has a hover show what a menu asked for, also one that is closed by then', async () => {
    const { fixture, hover, number, open, pull } = setUp();
    open();
    await expect.poll(number).toBe(12);
    pull.leave();
    hover();
    await fixture.quiet();
    expect([number(), fixture.asked.length]).toEqual([12, 1]);
    // The menu of the same commit asks nothing the next time.
    open();
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
    pull.dispose();
  });
});

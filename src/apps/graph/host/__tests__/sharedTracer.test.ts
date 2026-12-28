// filid:contract AC-graph-host-shared
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPieceBuilder } from '@apps/graph/data/lib/rows/createPieceBuilder';
import type { PullRequests } from '@tools/pull-words/types/pullRequests';
import {
  merged,
  tracerFixture,
} from '@tools/pr-trace/__tests__/helpers/tracerFixture';
import { watchedCommit } from '@tools/pr-trace/__tests__/helpers/watchedCommit';
import { POLICY } from '../constants/policy';
import { createHeldGraph } from '../lib/graph/createHeldGraph';
import { createRowPulls } from '../lib/rows/createRowPulls';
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
    const pulls = createRowPulls(
      ...([pullRequests, on.wt, 'graph'] as const),
      (message) => said.push(message),
      () => true,
    );
    const builder = createPieceBuilder();
    builder.add({ commit: on.commit, parents: [], flags: 0 });
    const graph = createHeldGraph(1);
    graph.add(builder.take());
    return {
      ...{ fixture, pulls },
      show: () => pulls.show({ graph, first: 0, last: 0 }),
      hover: () => fixture.tracer.watch(LENS, on.wt, [on.commit]),
      number: () => fixture.tracer.get(on.wt, on.commit)?.number,
      told: () => {
        listeners.forEach((tell) => tell());
        return said.flatMap((one) =>
          one.kind === 'pulls' ? one.pulls.map((pull) => pull.number) : [],
        );
      },
    };
  };
  /** Longer than the rows have to rest. */
  const rest = () =>
    new Promise((done) => setTimeout(done, POLICY.lookUpDelayMs + 100));

  it('has the graph show what a hover asked for, and ask nothing', async () => {
    const { fixture, hover, number, pulls, show, told } = setUp();
    hover();
    await expect.poll(number).toBe(12);
    show();
    expect(told()).toEqual([12]);
    await rest();
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
    pulls.dispose();
  });

  it('has a hover show what the graph asked for, and ask nothing', async () => {
    const { fixture, hover, number, pulls, show } = setUp();
    show();
    await expect.poll(number).toBe(12);
    hover();
    await fixture.quiet();
    expect(fixture.asked).toHaveLength(1);
    // The graph leaves, and the hover keeps what it has.
    pulls.dispose();
    await fixture.quiet();
    expect([number(), fixture.asked.length]).toEqual([12, 1]);
  });
});

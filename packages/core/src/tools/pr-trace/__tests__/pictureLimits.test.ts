// filid:contract AC-pr-trace-picture-limits
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GithubFailure } from '#core/tools/github';
import { authorList } from './helpers/authorList';
import { merged, NOW } from './helpers/tracerFixture';

const LIMIT: GithubFailure = { kind: 'rate-limited', retryAfter: 1 };

describe('GitHub is asked for pictures alone, and', () => {
  let here: ReturnType<typeof authorList>;
  beforeEach(() => (here = authorList()));
  afterEach(() => here.on.history.dispose());

  it('a limit stops the numbers too, which are asked for at its end, and the authors once', async () => {
    const window = here.setUp(here.commit('ab'));
    const { ids, list, quiet, requests, state, tracer } = window;
    state.graphqlFailure = LIMIT;
    list();
    await expect.poll(() => requests).toEqual([2]);
    await quiet();
    tracer.watch('line', here.on.wt, ids.slice(0, 1));
    await quiet();
    expect(requests).toEqual([2]);
    expect(window.traces()[0]?.limitedUntil).toBe(NOW + 1);
    state.graphqlFailure = undefined;
    state.now += 1;
    await expect.poll(window.pictures).toEqual(window.all);
    await quiet();
    expect(window.traces()[0]?.number).toBe(7);
    // The number brought the picture of its author.
    expect(requests).toEqual([2, 1, 1]);
    tracer.dispose();
  });

  it('a limit that lasts costs one more request, until something else is shown', async () => {
    const window = here.setUp(here.commit('ab'));
    const { requests, state } = window;
    state.graphqlFailure = LIMIT;
    window.list();
    await expect.poll(() => requests).toEqual([2]);
    await window.quiet();
    for (const expected of [
      [2, 2],
      [2, 2],
      [2, 2],
    ]) {
      await window.endLimit();
      expect(requests).toEqual(expected);
    }
    await window.lookAgain();
    expect(requests).toEqual([2, 2, 2]);
    await window.endLimit();
    await window.endLimit();
    expect(requests).toEqual([2, 2, 2, 2]);
    window.tracer.dispose();
  });

  it('a limit that lasts is met by the numbers first, and costs them no request more than without pictures', async () => {
    const window = here.setUp(here.commit('ab'));
    const { quiet, requests, state, tracer } = window;
    const [first = '', second = ''] = window.ids;
    const ofNumber = () =>
      window.asked.filter((one) => one === `o ${first}`).length;
    state.graphqlFailure = LIMIT;
    tracer.watch('line', here.on.wt, [first]);
    await expect.poll(ofNumber).toBe(1);
    await quiet();
    window.list([second]);
    await quiet();
    const sent = [];
    for (let ends = 0; ends < 3; ends += 1) {
      await window.endLimit();
      sent.push([ofNumber(), requests.length]);
    }
    expect(sent).toEqual([
      [2, 2],
      [2, 3],
      [2, 3],
    ]);
    tracer.dispose();
  });

  it('a limit that only a picture meets at the end of another one is followed by nothing', async () => {
    const window = here.setUp(here.commit('ab'));
    const { ids, list, quiet, requests, state, tracer } = window;
    const [first = '', second = ''] = ids;
    state.graphqlFailure = LIMIT;
    tracer.watch('line', here.on.wt, [first]);
    await expect.poll(() => requests).toEqual([1]);
    list([second]);
    await quiet();
    state.graphqlFailure = undefined;
    state.say = (id) => (id === second ? LIMIT : { pulls: [merged(7)] });
    await window.endLimit();
    expect(window.traces()[0]?.number).toBe(7);
    expect(requests).toEqual([1, 1, 1]);
    await window.endLimit();
    expect(requests).toEqual([1, 1, 1]);
    tracer.dispose();
  });

  it('a limit that is met late does not have the numbers asked for again that are through with theirs', async () => {
    const window = here.setUp(here.commit('ab'));
    const { asked, ids, requests, state, tracer } = window;
    const [first = '', second = ''] = ids;
    const answerPicture = window.hold();
    window.list([second]);
    await expect.poll(() => requests).toEqual([1]);
    // From here on answers come at once, but for that one.
    window.hold();
    window.release();
    state.graphqlFailure = LIMIT;
    tracer.watch('line', here.on.wt, [first]);
    await expect.poll(() => requests).toEqual([1, 1]);
    await window.quiet();
    await window.endLimit();
    await window.endLimit();
    const ofNumber = () => asked.filter((one) => one === `o ${first}`);
    expect(ofNumber()).toHaveLength(2);
    answerPicture();
    await window.quiet();
    await window.endLimit();
    expect(ofNumber()).toHaveLength(2);
    // The picture itself is asked for once more.
    expect(requests).toEqual([1, 1, 1, 1]);
    tracer.dispose();
  });
});

// filid:contract AC-github-cancellation
import { afterEach, describe, expect, it } from 'vitest';
import { silentProxy } from '#core/tools/https-request/__tests__/helpers/silentProxy';
import { HTTP_LIMITS } from '../constants/api';
import { createSender } from '../lib/client/createSender';
import type { RequestStop } from '../types/requestStop';
import {
  clientSetup,
  commit,
  REPOSITORY,
  restPull,
} from './helpers/clientSetup';

const CANCELLED = { ok: false, error: { kind: 'cancelled' } };
const HELD = { tokens: { 'github.com': 'token-$count' }, isHeld: true };

describe('a cancelled lookup', () => {
  let setup: Awaited<ReturnType<typeof clientSetup>>;
  afterEach(() => setup.dispose());
  const ask = (stop?: RequestStop) =>
    setup.client.pullsOfCommit(REPOSITORY, commit('a'), stop);
  /** Ends what has not left yet, and all of it. */
  const ends = () => {
    const [all, unsent] = [new AbortController(), new AbortController()];
    return { all, unsent, stop: { signal: all.signal, unsent: unsent.signal } };
  };

  it('ends its request, as dispose ends every request', async () => {
    setup = await clientSetup(() => 'never');
    const abort = new AbortController();
    const one = ask(abort.signal);
    await expect.poll(() => setup.server.seen.length).toBe(1);
    abort.abort();
    expect(await one).toEqual(CANCELLED);
    const two = setup.client.pullsOfCommits(REPOSITORY, [commit('a')]);
    await expect.poll(() => setup.server.seen.length).toBe(2);
    setup.client.dispose();
    expect(await two).toEqual(CANCELLED);
  });

  it('ends behind a proxy that gives no connection', async () => {
    setup = await clientSetup(() => 'never');
    const proxy = silentProxy();
    try {
      const abort = new AbortController();
      const one = ask(abort.signal);
      await expect.poll(() => proxy.waiting.length).toBe(1);
      abort.abort();
      expect(await one).toEqual(CANCELLED);
      const two = ask();
      await expect.poll(() => proxy.waiting.length).toBe(2);
      setup.client.dispose();
      expect(await two).toEqual(CANCELLED);
    } finally {
      proxy.dispose();
    }
  });

  it('starts no gh when it was cancelled before', async () => {
    setup = await clientSetup(() => ({ body: [] }));
    expect(await ask(AbortSignal.abort())).toEqual(CANCELLED);
    expect(setup.ghStarts()).toBe(0);
  });

  it('does not wait for gh, whose token still serves the next lookup', async () => {
    setup = await clientSetup(() => ({ body: [] }), HELD);
    const abort = new AbortController();
    const cancelled = ask(abort.signal);
    await expect.poll(() => setup.ghStarts()).toBe(1);
    abort.abort();
    expect(await cancelled).toEqual(CANCELLED);
    expect(setup.server.seen).toEqual([]);
    const next = ask();
    setup.releaseGh();
    expect((await next).ok).toBe(true);
    expect(setup.ghStarts()).toBe(1);
  });

  it('does not wait for the token that is read again after a 401', async () => {
    setup = await clientSetup(() => {
      setup.holdGh();
      return { status: 401 };
    });
    const abort = new AbortController();
    const cancelled = ask(abort.signal);
    await expect.poll(() => setup.ghStarts()).toBe(2);
    abort.abort();
    expect(await cancelled).toEqual(CANCELLED);
  });

  it.each([
    ['keeps a request that has left', 1, true],
    ['asks for no further page', 100, false],
  ])('%s when only the rest is ended', async (_, pulls, isAnswered) => {
    const { unsent, stop } = ends();
    setup = await clientSetup(() => {
      unsent.abort();
      return { body: Array.from({ length: pulls }, () => restPull(7)) };
    });
    const answer = await ask(stop);
    expect(answer.ok).toBe(isAnswered);
    expect(setup.server.seen).toHaveLength(1);
  });

  it('ends a request that has left all the same with the other signal', async () => {
    setup = await clientSetup(() => 'never');
    const { all, unsent, stop } = ends();
    const asked = ask(stop);
    await expect.poll(() => setup.server.seen.length).toBe(1);
    unsent.abort();
    all.abort();
    expect(await asked).toEqual(CANCELLED);
  });

  /** Asks as a cursor does that goes down: each line is left once its request is on its way. */
  const pass = async (lines: number, mostAhead = Infinity) => {
    const answers: ReturnType<typeof ask>[] = [];
    for (let line = 0; line < lines; line++) {
      await answers[line - mostAhead];
      const { unsent, stop } = ends();
      const sent = setup.server.seen.length;
      answers.push(ask(stop));
      // Looked at often, so that it is left before its answer comes.
      await expect
        .poll(() => setup.server.seen.length, { interval: 2 })
        .toBe(sent + 1);
      unsent.abort();
    }
    return answers;
  };

  it('keeps the first four that nobody waits for at a silent server, and the next leaves at once', async () => {
    setup = await clientSetup(() => 'never');
    const running = new Set<number>();
    const passed = await pass(12);
    passed.forEach((answer, line) => {
      running.add(line);
      void answer.then(() => running.delete(line));
    });
    expect(await Promise.all(passed.slice(4))).toEqual(
      Array(8).fill(CANCELLED),
    );
    expect([...running]).toEqual([0, 1, 2, 3]);
    const wanted = Array.from({ length: 8 }, () => ask());
    // Four of them leave, which makes eight on their way.
    await expect.poll(() => setup.server.seen.length).toBe(16);
    await new Promise((done) => setTimeout(done, 100));
    expect(setup.server.seen).toHaveLength(16);
    expect([...running]).toEqual([0, 1, 2, 3]);
    setup.client.dispose();
    expect(await Promise.all([...passed, ...wanted])).toEqual(
      Array(20).fill(CANCELLED),
    );
  });

  it('keeps every one of a cursor that goes down while the server answers', async () => {
    setup = await clientSetup(() => ({ body: [restPull(7)], afterMs: 150 }));
    // An answer takes a little longer than a step, so two are on their way.
    const passed = await pass(12, 2);
    expect((await Promise.all(passed)).map(({ ok }) => ok)).toEqual(
      Array(12).fill(true),
    );
    // Their places are free again.
    const again = await pass(4);
    expect((await Promise.all(again)).every(({ ok }) => ok)).toBe(true);
  });

  it('sends none that is ended in the moment in which it gets a connection', async () => {
    setup = await clientSetup(() => 'never');
    const sender = createSender();
    const url = new URL(setup.server.origin);
    const send = (stop?: RequestStop) =>
      sender.send({ method: 'GET', url, headers: {} }, stop);
    for (let count = 0; count < HTTP_LIMITS.atOnce; count++) {
      const { unsent, stop } = ends();
      const sent = send(stop);
      unsent.abort();
      expect(await sent).toEqual(CANCELLED);
    }
    expect(setup.server.seen).toEqual([]);
    // Each gave its connection back.
    const next = send();
    await expect.poll(() => setup.server.seen.length).toBe(1);
    sender.dispose();
    await next;
  });

  it('ends the wait for gh and for a free connection when only the rest is ended', async () => {
    setup = await clientSetup(() => 'never', HELD);
    const first = ends();
    const waiting = ask(first.stop);
    await expect.poll(() => setup.ghStarts()).toBe(1);
    first.unsent.abort();
    expect(await waiting).toEqual(CANCELLED);
    setup.releaseGh();
    const running = Array.from({ length: HTTP_LIMITS.atOnce }, () => ask());
    await expect.poll(() => setup.server.seen.length).toBe(HTTP_LIMITS.atOnce);
    const next = ends();
    const queued = ask(next.stop);
    // The token is known by now, so it waits for a connection.
    await new Promise((done) => setTimeout(done, 50));
    next.unsent.abort();
    expect(await queued).toEqual(CANCELLED);
    setup.client.dispose();
    await Promise.all(running);
    expect(setup.server.seen).toHaveLength(HTTP_LIMITS.atOnce);
  });

  it('is what dispose makes of one that waits for gh', async () => {
    setup = await clientSetup(() => ({ body: [] }), HELD);
    const waiting = ask();
    await expect.poll(() => setup.ghStarts()).toBe(1);
    setup.client.dispose();
    expect(await waiting).toEqual(CANCELLED);
  });
});

// filid:contract AC-pr-trace-batches
import { describe, expect, it } from 'vitest';
import type { GithubFailure, GithubRepository } from '#core/tools/github';
import { UPSTREAM } from './helpers/historyFixture';
import { commits, FAILED, lookupSetup } from './helpers/lookupSetup';

const ENTERPRISE: GithubRepository = {
  ...UPSTREAM,
  host: 'ghe.example',
  kind: 'enterprise',
};
describe('lookups in batches', () => {
  it('asks for five commits one by one, all at once, on an Enterprise host', async () => {
    const { ask, sizes, most } = lookupSetup(() => undefined);
    const { failure, answered } = await ask(5, ENTERPRISE);
    expect(failure).toBeUndefined();
    expect(answered.sort()).toEqual(commits(5));
    expect([sizes, most()]).toEqual([[0, 0, 0, 0, 0], 5]);
  });

  it('asks github.com for one alone, for two in a batch, and for more in batches of 25, one after another', async () => {
    const { ask, sizes, most } = lookupSetup(() => undefined);
    await ask(1);
    await ask(2);
    expect((await ask(60)).answered).toEqual(commits(60));
    expect([sizes, most()]).toEqual([[0, 2, 25, 25, 10], 1]);
  });

  it('starts with batches of 5 on an Enterprise host', async () => {
    const { ask, sizes } = lookupSetup(() => undefined);
    await ask(12, ENTERPRISE);
    await ask(6, ENTERPRISE);
    expect(sizes).toEqual([5, 5, 2, 5, 1]);
  });

  it('halves a batch that fails, sends all of it again, and keeps the size for the host', async () => {
    const { ask, sizes } = lookupSetup((size) =>
      size > 7 ? FAILED : undefined,
    );
    const { failure, answered } = await ask(26);
    expect([failure, answered]).toEqual([undefined, commits(26)]);
    expect(sizes.splice(0)).toEqual([25, 12, 6, 6, 6, 6, 2]);
    await ask(7);
    expect(sizes.splice(0)).toEqual([6, 1]);
    await ask(6, ENTERPRISE);
    expect(sizes).toEqual([5, 1]);
  });

  it('keeps no size below five on github.com, where one failure may pass, but does on an Enterprise host', async () => {
    const once = lookupSetup((_, index) => (index === 0 ? FAILED : undefined));
    await once.ask(2);
    expect(once.sizes.splice(0)).toEqual([2, 1, 1]);
    await once.ask(12);
    expect(once.sizes).toEqual([5, 5, 2]);
    const slow = lookupSetup((size) => (size > 2 ? FAILED : undefined));
    await slow.ask(6, ENTERPRISE);
    expect(slow.sizes.splice(0)).toEqual([5, 2, 2, 2]);
    await slow.ask(6, ENTERPRISE);
    expect(slow.sizes).toEqual([2, 2, 2]);
  });

  it('halves a last batch from its own length', async () => {
    const { ask, sizes } = lookupSetup((size) =>
      size === 5 ? FAILED : undefined,
    );
    await ask(30);
    expect(sizes).toEqual([25, 5, 2, 2, 1]);
  });

  it('does not let a larger batch that ends later raise the size again', async () => {
    const { ask, sizes } = lookupSetup((_, index) =>
      index === 1 ? FAILED : undefined,
    );
    await Promise.all([ask(100), ask(12)]);
    expect(sizes.splice(0)).toEqual([25, 12, 25, 6, 25, 6, 25]);
    await ask(13);
    expect(sizes).toEqual([6, 6, 1]);
  });

  it('does not let a larger size that worked later replace a smaller one', async () => {
    const { ask, sizes } = lookupSetup((_, index) =>
      index < 2 ? FAILED : undefined,
    );
    await Promise.all([ask(25), ask(12)]);
    expect(sizes.splice(0)).toEqual([25, 12, 12, 6, 12, 6, 1]);
    await ask(13);
    expect(sizes).toEqual([6, 6, 1]);
  });

  it.each<[GithubFailure]>([
    [{ kind: 'auth-required' }],
    [{ kind: 'rate-limited' }],
    [{ kind: 'cancelled' }],
  ])('sends nothing more after %j', async (refusal) => {
    const { ask, sizes } = lookupSetup((_, index) =>
      index === 1 ? refusal : undefined,
    );
    const { failure, answered } = await ask(60);
    expect([failure, answered.length, sizes.length]).toEqual([refusal, 25, 2]);
  });

  it('keeps the smaller size when the host is too slow for more, beside a bad commit', async () => {
    const [bad = ''] = commits(1);
    const { ask, sizes } = lookupSetup((size, _, asked) =>
      size > 12 || asked.includes(bad) ? FAILED : undefined,
    );
    expect((await ask(60)).answered).toEqual(commits(60).slice(1));
    sizes.length = 0;
    await ask(24, UPSTREAM, undefined, commits(80).slice(40, 64));
    expect(sizes).toEqual([12, 12]);
  });

  it('stops for a refusal of one single lookup, and keeps the other answers', async () => {
    const refusal: GithubFailure = { kind: 'auth-required' };
    const { ask } = lookupSetup((_, index) =>
      index === 1 ? refusal : undefined,
    );
    const { failure, answered } = await ask(3, ENTERPRISE);
    expect([failure, answered.length]).toEqual([refusal, 2]);
  });

  it('can be cancelled in every request', async () => {
    const { ask, signals } = lookupSetup(() => undefined);
    const { signal } = new AbortController();
    await ask(1, UPSTREAM, signal);
    await ask(6, UPSTREAM, signal);
    expect(signals).toEqual([signal, signal]);
  });
});

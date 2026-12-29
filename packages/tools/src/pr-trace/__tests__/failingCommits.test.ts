// filid:contract AC-pr-trace-failing-commits
import { describe, expect, it } from 'vitest';
import { UPSTREAM } from './helpers/historyFixture';
import { commits, FAILED, lookupSetup } from './helpers/lookupSetup';

describe('commits that fail alone', () => {
  it.each([[0], [10], [39]])(
    'goes on past commit %i that always fails, at the size it had',
    async (bad) => {
      const isBad = (one: string) => one === commits(40)[bad];
      const { ask, sizes } = lookupSetup((_, __, asked) =>
        asked.some(isBad) ? FAILED : undefined,
      );
      const { failure, answered } = await ask(40);
      expect(failure).toBeUndefined();
      expect(answered).toEqual(commits(40).filter((one) => !isBad(one)));
      sizes.length = 0;
      const others = commits(80).slice(40, 65);
      await ask(25, UPSTREAM, undefined, others);
      expect(sizes).toEqual([25]);
    },
  );

  it('asks both of a batch of two alone when it fails, whether it was slow or one is bad', async () => {
    const [bad = '', good = ''] = commits(2);
    const slow = lookupSetup((size) => (size > 1 ? FAILED : undefined));
    expect(await slow.ask(2)).toEqual({
      failure: undefined,
      answered: [bad, good],
    });
    expect(slow.sizes).toEqual([2, 1, 1]);
    const { ask, sizes } = lookupSetup((_, __, asked) =>
      asked.includes(bad) ? FAILED : undefined,
    );
    for (const pair of [
      [bad, good],
      [good, bad],
    ]) {
      expect(await ask(0, UPSTREAM, undefined, pair)).toEqual({
        failure: undefined,
        answered: [good],
      });
      expect(sizes.splice(0)).toEqual([2, 1, 1]);
    }
    await ask(25, UPSTREAM, undefined, commits(80).slice(40, 65));
    expect(sizes).toEqual([25]);
  });

  it('gives up at the second commit that fails alone, and does not keep that size', async () => {
    let isDown = true;
    const { ask, sizes } = lookupSetup(() => (isDown ? FAILED : undefined));
    expect(await ask(25)).toEqual({ failure: FAILED, answered: [] });
    expect(sizes.splice(0)).toEqual([25, 12, 6, 3, 1, 1]);
    isDown = false;
    await ask(25);
    expect(sizes).toEqual([25]);
  });

  it('stops only for the second commit in a row that fails alone', async () => {
    let failing: readonly string[] = [];
    const { ask } = lookupSetup((_, __, asked) =>
      failing.includes(asked[0] ?? '') ? FAILED : undefined,
    );
    const [a = '', b = '', c = ''] = commits(3);
    const one = async (...asked: string[]) =>
      (await ask(0, UPSTREAM, undefined, asked)).failure;
    failing = [a, b];
    expect(await one(a, c)).toBeUndefined();
    expect(await one(a)).toBeUndefined();
    expect(await one(a)).toBeUndefined();
    expect(await one(c)).toBeUndefined();
    expect(await one(b)).toBeUndefined();
    expect(await one(a)).toEqual(FAILED);
    expect(await one(c)).toBeUndefined();
    expect(await one(a, b)).toEqual(FAILED);
    expect(await one(a, b, c)).toBeUndefined();
  });

  it('hides no other commit for good when two neighbours do', async () => {
    const bad = commits(12).slice(3, 5);
    const { ask } = lookupSetup((_, __, asked) =>
      asked.some((one) => bad.includes(one)) ? FAILED : undefined,
    );
    const first = await ask(12);
    expect(first.failure).toEqual(FAILED);
    const left = commits(12).filter((one) => !first.answered.includes(one));
    const second = await ask(0, UPSTREAM, undefined, left);
    expect([...first.answered, ...second.answered].sort()).toEqual(
      commits(12).filter((one) => !bad.includes(one)),
    );
  });
});

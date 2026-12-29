// filid:contract AC-pr-trace-stored-gone
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GithubRepository } from '#core/tools/github';
import { writeEntry } from '../lib/entry/writeEntry';
import { UPSTREAM } from './helpers/historyFixture';
import {
  merged,
  NOW,
  open,
  tracerFixture,
  withoutPulls,
} from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

describe('a stored pull request of a commit on no remote', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit();
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
  });
  afterEach(() => on.history.dispose());

  const of = (owner: string): GithubRepository => ({ ...UPSTREAM, owner });
  type Fixture = ReturnType<typeof tracerFixture>;
  const storeMerged = ({ store }: Fixture, owner: string, number: number) =>
    writeEntry(store, of(owner), on.commit, {
      kind: 'github',
      choice: {
        kind: 'merged',
        number,
        mergedAt: 1_700_000_000,
        repository: { owner, repo: 'r' },
        certain: true,
      },
      pulls: [
        {
          number,
          state: 'merged',
          mergedAt: 1_700_000_000,
          repository: { owner, repo: 'r' },
        },
      ],
      askedAt: NOW,
    });

  it('is shown without a request in the next window after a squash', async () => {
    on.setRef('origin/topic', on.commit);
    const first = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(first);
    first.state.say = () => ({ pulls: [merged(12)] });
    on.prune('origin/topic');
    await on.refsChanged(first);
    const next = tracerFixture({ store: first.store });
    await writeEntry(next.store, of('o'), on.commit, {
      kind: 'local',
      answer: { number: 7 },
      reference: 'x',
    });
    await on.show(next);
    const shown = {
      grade: 'confirmed',
      number: 12,
      url: 'https://github.com/o/r/pull/12',
      host: 'github.com',
      isStored: true,
    };
    expect(withoutPulls(on.trace(next))).toEqual(shown);
    await on.ask(next);
    on.setRef('origin/other', on.main);
    await on.refsChanged(next);
    expect(withoutPulls(on.trace(next))).toEqual(shown);
    expect(next.asked).toEqual([]);
  });

  it("answers the user's request too", async () => {
    const fixture = tracerFixture();
    await storeMerged(fixture, 'o', 12);
    await on.ask(fixture);
    expect(on.trace(fixture)?.number).toBe(12);
    expect(fixture.asked).toEqual([]);
  });

  it('does not wait for the other commits on the screen', async () => {
    const fixture = tracerFixture();
    await storeMerged(fixture, 'o', 12);
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.main, on.commit]);
    await expect.poll(() => fixture.asked).toEqual([`o ${on.main}`]);
    expect(on.trace(fixture)).toMatchObject({ number: 12 });
    expect(on.trace(fixture)?.circumstance).toBeUndefined();
    fixture.release();
  });

  it('is the only stored answer that counts', async () => {
    const fixture = tracerFixture();
    await writeEntry(fixture.store, of('o'), on.commit, {
      kind: 'github',
      choice: { kind: 'none', certain: true },
      pulls: [],
      askedAt: NOW,
    });
    await writeEntry(fixture.store, of('o'), on.commit, {
      kind: 'local',
      answer: { number: 7 },
      reference: 'x',
    });
    await on.show(fixture);
    expect(on.trace(fixture)).toEqual({
      circumstance: 'not-on-remote',
      isStored: false,
    });
    expect(fixture.asked).toEqual([]);
  });

  it('comes from upstream, then origin, then another remote on a supported host', async () => {
    on.history.repository.run([
      'config',
      'remote.lab.url',
      'https://gitlab.com/lab/r',
    ]);
    on.setUrl('more', 'more');
    on.setUrl('upstream', 'up');
    const numbers: (number | undefined)[] = [];
    const stored: [string, number][] = [
      ['lab', 4],
      ['more', 3],
      ['o', 2],
      ['up', 1],
    ];
    for (let count = 1; count <= stored.length; count++) {
      const fixture = tracerFixture();
      for (const [owner, number] of stored.slice(0, count)) {
        await storeMerged(fixture, owner, number);
      }
      await on.show(fixture);
      numbers.push(on.trace(fixture)?.number);
      expect(fixture.asked).toEqual([]);
    }
    expect(numbers).toEqual([undefined, 3, 2, 1]);
  });
});

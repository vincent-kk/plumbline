// filid:contract AC-pr-trace-squashed
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FAILED } from './helpers/lookupSetup';
import {
  merged,
  open,
  tracerFixture,
  withoutPulls,
} from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

describe('an open pull request whose branch is gone', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => (on = watchedCommit()));
  afterEach(() => on.history.dispose());

  /** Shows the commit with its open pull request, then prunes the branch. */
  const pruned = async (
    said: NonNullable<Parameters<typeof tracerFixture>[0]>['say'],
    sayNumbers?: ReturnType<typeof tracerFixture>['state']['sayNumbers'],
  ) => {
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
    on.setRef('origin/topic', on.commit);
    const fixture = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(fixture);
    fixture.state.say = said ?? (() => undefined);
    fixture.state.sayNumbers = sayNumbers ?? fixture.state.sayNumbers;
    on.prune('origin/topic');
    await on.refsChanged(fixture);
    return fixture;
  };
  /** Moves another remote branch. */
  const fetched = async (fixture: ReturnType<typeof tracerFixture>) => {
    on.setRef('origin/other', on.main);
    await on.refsChanged(fixture);
  };

  it('is asked about once more, and confirmed and stored when it was merged', async () => {
    const fixture = await pruned(() => ({ pulls: [merged(12)] }));
    const shown = {
      grade: 'confirmed',
      number: 12,
      url: 'https://github.com/o/r/pull/12',
      host: 'github.com',
      isStored: false,
    };
    expect(withoutPulls(on.trace(fixture))).toEqual(shown);
    expect(fixture.asked).toHaveLength(2);
    // That answer, and that the local rules have ended.
    expect((await fixture.store.stats()).entries).toBe(2);
    await fetched(fixture);
    expect(withoutPulls(on.trace(fixture))).toEqual(shown);
    expect(fixture.asked).toHaveLength(2);
  });

  it('is found by its title when it was rewritten after the merge', async () => {
    on.history.dispose();
    on = watchedCommit('Work (#7)');
    const authored = on.history.repository.text(['log', '-1', '--format=%at']);
    const seven = { ...merged(7), mergedAt: Number(authored) };
    const fixture = await pruned(
      () => undefined,
      () => ({ pulls: [seven] }),
    );
    expect(on.trace(fixture)).toMatchObject({ number: 7, isRewritten: true });
  });

  it.each([
    ['no pull request', {}],
    ['a closed one', { pulls: [{ ...open(12), state: 'closed' as const }] }],
    ['no such commit', { known: false }],
  ])('is on no remote after %s, and nothing is stored', async (_, said) => {
    const fixture = await pruned(() => said);
    expect(withoutPulls(on.trace(fixture))).toEqual({
      circumstance: 'not-on-remote',
      isStored: false,
    });
    expect((await fixture.store.stats()).entries).toBe(0);
    await fetched(fixture);
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(2);
  });

  it('stays open while it is, and is asked about at the next change only', async () => {
    const fixture = await pruned(() => ({ pulls: [open(12)] }));
    expect(on.trace(fixture)).toMatchObject({ grade: 'open', number: 12 });
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(2);
    await fetched(fixture);
    expect(fixture.asked).toHaveLength(3);
  });

  it('is asked about again a minute after a failure', async () => {
    const fixture = await pruned(() => FAILED);
    expect(on.trace(fixture)).toMatchObject({
      number: 12,
      circumstance: 'unreachable',
    });
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(2);
    fixture.state.now += 60;
    fixture.state.say = () => ({ pulls: [merged(12)] });
    await on.show(fixture);
    expect(on.trace(fixture)?.grade).toBe('confirmed');
  });

  it('is an ordinary commit again once the branch is back', async () => {
    const fixture = await pruned(() => ({ pulls: [open(12)] }));
    fixture.state.say = () => undefined;
    on.setRef('origin/topic', on.commit);
    await on.refsChanged(fixture);
    expect(on.trace(fixture)?.grade).toBe('none');
  });

  it('counts also when only the user had asked about it', async () => {
    on.history.dispose();
    on = watchedCommit('Work (#7)');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
    const fixture = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(fixture);
    await on.ask(fixture);
    fixture.state.say = () => ({ pulls: [merged(12)] });
    await fetched(fixture);
    expect(on.trace(fixture)?.grade).toBe('confirmed');
  });

  it('is asked about only when it was open and is on no remote at all', async () => {
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
    on.setRef('origin/topic', on.commit);
    const none = tracerFixture();
    const elsewhere = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(none);
    await on.show(elsewhere);
    on.prune('origin/topic');
    await on.refsChanged(none);
    expect(on.trace(none)?.circumstance).toBe('not-on-remote');
    expect(none.asked).toHaveLength(1);
    on.history.repository.run([
      'config',
      'remote.lab.url',
      'https://gitlab.com/o/r',
    ]);
    on.setRef('lab/topic', on.commit);
    await on.refsChanged(elsewhere);
    expect(on.trace(elsewhere)?.circumstance).toBe('unsupported-host');
    expect(elsewhere.asked).toHaveLength(1);
  });
});

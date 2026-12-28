// filid:contract AC-pr-trace-outdated
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FAILED } from './helpers/lookupSetup';
import { merged, NOW, open, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

describe('an answer that no longer holds', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => (on = watchedCommit()));
  afterEach(() => on.history.dispose());

  it('is the one of a fork once upstream has the commit', async () => {
    on.setUrl('origin', 'fork');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture();
    await on.show(fixture);
    expect(on.trace(fixture)?.grade).toBe('none');
    fixture.state.say = () => ({ pulls: [merged(7)] });
    on.setUrl('upstream', 'o');
    on.setRef('upstream/main', on.commit);
    await on.refsChanged(fixture);
    expect(on.trace(fixture)).toMatchObject({ grade: 'confirmed', number: 7 });
    expect(fixture.asked).toEqual([`fork ${on.commit}`, `o ${on.commit}`]);
  });

  it('is not "no pull request" of a repository that is still the one', async () => {
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture();
    await on.show(fixture);
    on.setRef('origin/other', on.main);
    await fixture.tracer.refsChanged(on.wt);
    expect(on.trace(fixture)?.grade).toBe('none');
    await on.show(fixture);
    expect(on.trace(fixture)?.grade).toBe('none');
    expect(fixture.asked).toHaveLength(1);
  });

  it.each([
    ['an open one', open(12), true, 'open'],
    ['a merged one beside unread pages', merged(12), false, 'unconfirmed'],
    ['a merged one', merged(12), true, 'confirmed'],
  ])(
    'is "no pull request" once GitHub named %s, also in the next window',
    async (_, pull, complete, grade) => {
      on.setUrl('origin', 'o');
      on.setRef('origin/topic', on.commit);
      const fixture = tracerFixture();
      await on.show(fixture);
      expect(on.trace(fixture)?.grade).toBe('none');
      const said = { pulls: [pull], complete };
      fixture.state.say = () => said;
      await on.ask(fixture);
      const shown = { grade, number: 12 };
      expect(on.trace(fixture)).toMatchObject(shown);
      on.setRef('origin/other', on.main);
      await on.refsChanged(fixture);
      expect(on.trace(fixture)).toMatchObject(shown);
      const { store } = fixture;
      const next = tracerFixture({ store, say: () => said });
      await on.show(next);
      expect(on.trace(next)).toMatchObject(shown);
      expect(next.asked).toHaveLength(grade === 'confirmed' ? 0 : 1);
    },
  );

  it('does not hide an open pull request behind a stored older one', async () => {
    on.setUrl('origin', 'o');
    on.setRef('origin/topic', on.commit);
    const other = tracerFixture();
    const fixture = tracerFixture({
      store: other.store,
      say: () => ({ pulls: [open(12)] }),
    });
    await on.show(fixture);
    other.state.now -= 60;
    await on.show(other);
    expect(on.trace(other)?.grade).toBe('none');
    on.setRef('origin/other', on.main);
    await on.refsChanged(fixture);
    expect(on.trace(fixture)).toMatchObject({ grade: 'open', number: 12 });
    expect(fixture.asked).toHaveLength(2);
  });

  it('is the one of the address a remote had, when the user asks', async () => {
    on.setUrl('origin', 'old');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture();
    await on.show(fixture);
    on.setUrl('origin', 'o');
    await on.ask(fixture);
    expect(fixture.asked).toEqual([`old ${on.commit}`, `o ${on.commit}`]);
  });

  it('is not taken for the answer of an address that failed', async () => {
    on.setUrl('origin', 'old');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture({ say: () => ({ pulls: [open(12)] }) });
    await on.show(fixture);
    on.setUrl('origin', 'o');
    fixture.state.say = () => FAILED;
    await on.ask(fixture);
    expect(on.trace(fixture)?.number).toBeUndefined();
    fixture.state.now += 60;
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(3);
  });

  it('is that only the user may ask, once the commit was pushed', async () => {
    on.history.dispose();
    on = watchedCommit('Work (#7)');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
    const fixture = tracerFixture();
    await on.show(fixture);
    await on.ask(fixture);
    fixture.state.say = () => ({ pulls: [open(12)] });
    on.setRef('origin/topic', on.commit);
    await on.refsChanged(fixture);
    expect(on.trace(fixture)?.number).toBe(12);
  });

  it('is the end of a limit that is over', async () => {
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
    const fixture = tracerFixture({
      say: () => ({ kind: 'rate-limited', retryAfter: 90 }),
    });
    await on.show(fixture);
    expect(on.trace(fixture)?.limitedUntil).toBe(NOW + 90);
    fixture.state.now += 89;
    expect(on.trace(fixture)?.limitedUntil).toBe(NOW + 90);
    fixture.state.now += 1;
    expect(on.trace(fixture)?.limitedUntil).toBeUndefined();
    fixture.tracer.dispose();
  });

  it('leaves a commit on no remote to the user, also after a failure', async () => {
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.main);
    const fixture = tracerFixture({ say: () => FAILED });
    await on.show(fixture);
    await on.ask(fixture);
    expect(fixture.asked).toHaveLength(1);
    fixture.state.say = () => undefined;
    fixture.state.now += 60;
    await on.show(fixture);
    expect(fixture.asked).toHaveLength(1);
    await on.ask(fixture);
    expect(fixture.asked).toHaveLength(2);
  });
});

// filid:contract AC-pr-trace-settled
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { merged, tracerFixture } from './helpers/tracerFixture';
import { watchedCommit } from './helpers/watchedCommit';

describe('waiting until a commit is looked up', () => {
  let on: ReturnType<typeof watchedCommit>;
  beforeEach(() => {
    on = watchedCommit('Fix (#12)');
    on.setUrl('origin', 'o');
    on.setRef('origin/main', on.commit);
  });
  afterEach(() => on.history.dispose());
  /** Waits, and tells whether that is over. */
  const waitIn = ({ tracer }: ReturnType<typeof tracerFixture>) => {
    const wait = { isOver: false };
    const over = tracer
      .settled(on.wt, [on.commit])
      .then(() => void (wait.isOver = true));
    return { wait, over };
  };

  it('ends with the answer of GitHub, not with the number of the local history', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    const { wait, over } = waitIn(fixture);
    await expect.poll(() => on.trace(fixture)?.grade).toBe('unconfirmed');
    await fixture.quiet();
    expect(wait.isOver).toBe(false);
    fixture.release();
    await over;
    expect(on.trace(fixture)).toMatchObject({ grade: 'confirmed', number: 12 });
  });

  it('goes on while another job takes the place of one that ended', async () => {
    const fixture = tracerFixture({ say: () => ({ pulls: [merged(12)] }) });
    const letFirstGo = fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked.length).toBe(1);
    const { wait, over } = waitIn(fixture);
    fixture.hold();
    fixture.tracer.forget();
    letFirstGo();
    await expect.poll(() => fixture.asked.length).toBe(2);
    expect(wait.isOver).toBe(false);
    fixture.release();
    await over;
    expect(on.trace(fixture)?.grade).toBe('confirmed');
  });

  it('is over at once for a commit nobody asked about, and once the tracer ends', async () => {
    const fixture = tracerFixture();
    await fixture.tracer.settled(on.wt, [on.commit]);
    fixture.hold();
    fixture.tracer.watch('a', on.wt, [on.commit]);
    await expect.poll(() => fixture.asked.length).toBe(1);
    const { over } = waitIn(fixture);
    fixture.tracer.dispose();
    await over;
    fixture.release();
  });
});

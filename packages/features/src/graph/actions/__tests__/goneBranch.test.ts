// filid:contract AC-graph-actions-gone
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

const REF = 'refs/remotes/origin/topic/a';

describe('a branch that its remote has no more', () => {
  let mine: TestRepository;
  let server: TestRepository;
  beforeEach(() => {
    mine = TestRepository.create();
    const address = mine.sibling('server.git');
    mine.run(['init', '-q', '--bare', '-b', 'main', address]);
    server = mine.adopt('server.git');
    mine.run(['remote', 'add', 'origin', address]);
    mine.write('a.txt', '1');
    mine.commit('One');
    mine.run(['push', '-q', '-u', 'origin', 'main']);
    mine.run(['checkout', '-q', '-b', 'topic/a']);
    mine.write('a.txt', '2');
    mine.commit('Two');
    mine.run(['push', '-q', '-u', 'origin', 'topic/a']);
    // As after a merge elsewhere: git still says that the branch is one behind.
    mine.run(['reset', '-q', '--hard', 'HEAD~1']);
    server.run(['update-ref', '-d', 'refs/heads/topic/a']);
  });
  afterEach(() => mine.dispose());
  /** Where the name of the branch leads here. */
  const known = () =>
    mine.text(['rev-parse', '-q', '--verify', REF], { allowFail: true });

  it.each([
    [[]],
    [['pull.rebase=true']],
    [['pull.rebase=false']],
    [['branch.topic/a.rebase=true']],
    [['pull.ff=only']],
  ])('is told by a pull, which joins nothing, with %j', async (settings) => {
    settings.forEach((setting) => mine.run(['config', ...setting.split('=')]));
    const [head, there] = [mine.head(), known()];
    const { run } = actionsFixture(mine);
    expect(await run('pull', {})).toEqual({
      kind: 'done',
      done: { before: head, after: head, gone: { ref: REF, commit: there } },
    });
    expect([mine.head(), known()]).toEqual([head, there]);
  });

  it('is told by a pull before a way is asked for', async () => {
    mine.write('b.txt', 'mine');
    mine.commit('Mine');
    const { run } = actionsFixture(mine);
    expect(await run('pull', {})).toMatchObject({
      ...{ kind: 'done', done: { gone: { ref: REF } } },
    });
  });

  it('is told without a commit when a setting had git remove the name', async () => {
    mine.run(['config', 'fetch.prune', 'true']);
    const { run } = actionsFixture(mine);
    const at = { before: mine.head(), after: mine.head() };
    expect(await run('pull', {})).toEqual({
      ...{ kind: 'done', done: { ...at, gone: { ref: REF } } },
    });
    expect(known()).toBe('');
  });

  it('is left to a terminal when the remote has it although the fetch did not bring it', async () => {
    const { actions, preview } = actionsFixture(mine);
    const running = actions.run(await preview('pull', {}), {});
    running.onStep(({ name }) => {
      if (name === 'check') {
        server.run(['update-ref', 'refs/heads/topic/a', mine.head()]);
      }
    });
    expect(await running.answer).toMatchObject({
      ...{ kind: 'needs-input', command: { posix: 'git pull' } },
    });
  });

  it('is left to a terminal when the remote does not say, and ends by a cancel', async () => {
    const { actions, preview } = actionsFixture(mine);
    const run = async (
      act: (running: ReturnType<typeof actions.run>) => void,
    ) => {
      const running = actions.run(await preview('pull', {}), {});
      running.onStep(({ name }) => {
        if (name === 'check') {
          act(running);
        }
      });
      return running.answer;
    };
    expect(await run((running) => running.cancel())).toMatchObject({
      ...{ kind: 'cancelled', finished: ['remote'] },
    });
    const moved = mine.sibling('elsewhere.git');
    expect(await run(() => fs.renameSync(server.root, moved))).toMatchObject({
      ...{ kind: 'needs-input', why: 'setting', finished: ['remote'] },
      command: { posix: 'git pull' },
    });
  });

  it('is told by a fetch, from all remotes or from its own', async () => {
    const { run } = actionsFixture(mine);
    const gone = { ref: REF, commit: known() };
    expect(await run('fetch', {})).toEqual({ kind: 'done', done: { gone } });
    const own = await run('fetch', { remote: 'origin' });
    expect(own).toEqual({ kind: 'done', done: { gone } });
  });

  it('is not looked for on another remote, nor without a branch that follows one', async () => {
    mine.run(['remote', 'add', 'other', mine.sibling('server.git')]);
    const { run } = actionsFixture(mine);
    const nothing = { kind: 'done', done: {} };
    expect(await run('fetch', { remote: 'other' })).toEqual(nothing);
    mine.run(['checkout', '-q', '-b', 'alone']);
    expect(await run('fetch', {})).toEqual(nothing);
    mine.run(['checkout', '-q', '--detach']);
    expect(await run('fetch', {})).toEqual(nothing);
  });

  it('is told of as there once it is there again', async () => {
    const { run } = actionsFixture(mine);
    server.run(['update-ref', 'refs/heads/topic/a', known()]);
    expect(await run('fetch', {})).toEqual({
      ...{ kind: 'done', done: { stillThere: REF } },
    });
  });

  it('is asked for once, and only when the fetch did not bring it', async () => {
    const { actions, preview } = actionsFixture(mine);
    const steps = async () => {
      const names: string[] = [];
      const running = actions.run(await preview('fetch', {}), {});
      running.onStep(({ name }) => names.push(name));
      await running.answer;
      return names;
    };
    expect(await steps()).toEqual(['remote', 'check']);
    server.run(['update-ref', 'refs/heads/topic/a', known()]);
    expect(await steps()).toEqual(['remote']);
  });

  it('is found by a fetch also when another remote has one of the same name', async () => {
    const other = mine.sibling('other.git');
    mine.run(['clone', '-q', '--bare', '.', other]);
    mine.run(['remote', 'add', 'other', other]);
    const { run } = actionsFixture(mine);
    expect(await run('fetch', {})).toMatchObject({
      ...{ done: { gone: { ref: REF } } },
    });
  });

  it('is no reason for a fetch to fail that the remote does not say', async () => {
    const { actions, preview } = actionsFixture(mine);
    const running = actions.run(await preview('fetch', {}), {});
    running.onStep(({ name }) => {
      if (name === 'check') {
        running.cancel();
      }
    });
    expect(await running.answer).toEqual({ kind: 'done', done: {} });
  });

  it('is no reason for a fetch to fail that the remote answers with an error', async () => {
    const { actions, preview } = actionsFixture(mine);
    const running = actions.run(await preview('fetch', {}), {});
    running.onStep(({ name }) => {
      if (name === 'check') {
        fs.renameSync(server.root, mine.sibling('elsewhere.git'));
      }
    });
    expect(await running.answer).toEqual({ kind: 'done', done: {} });
  });

  it('is not asked for any more once its name is removed here', async () => {
    const { actions, preview } = actionsFixture(mine);
    mine.run(['update-ref', '-d', REF]);
    const running = actions.run(await preview('fetch', {}), {});
    const names: string[] = [];
    running.onStep(({ name }) => names.push(name));
    expect(await running.answer).toEqual({ kind: 'done', done: {} });
    expect(names).toEqual(['remote']);
  });

  it('loses its name here alone, and only while that is where it was', async () => {
    const commit = known();
    const others = () =>
      mine.text([
        'for-each-ref',
        '--format=%(refname) %(objectname)',
        '--exclude=${REF}'.replace('${REF}', REF),
      ]);
    const before = others();
    const { refusal, run, preview, actions } = actionsFixture(mine);
    const input = { remoteBranch: REF, commit };
    expect((await preview('forget-remote-branch', input)).facts).toMatchObject({
      ...{ remote: 'origin', name: 'topic/a', commit },
    });
    expect(
      await refusal('forget-remote-branch', { ...input, commit: mine.head() }),
    ).toBe('changed');
    const late = await preview('forget-remote-branch', input);
    mine.run(['update-ref', REF, mine.head()]);
    expect(await actions.run(late, {}).answer).toMatchObject({
      reason: 'changed',
    });
    mine.run(['update-ref', REF, commit]);
    expect(await run('forget-remote-branch', input)).toEqual({
      ...{ kind: 'done', done: { removed: commit } },
    });
    expect([known(), others()]).toEqual(['', before]);
    expect(await refusal('forget-remote-branch', input)).toBe('not-found');
    const local = { remoteBranch: 'refs/heads/main', commit: mine.head() };
    expect(await refusal('forget-remote-branch', local)).toBe('not-found');
  });
});

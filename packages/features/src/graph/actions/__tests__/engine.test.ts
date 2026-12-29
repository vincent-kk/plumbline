// filid:contract AC-graph-actions-run
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { testRunner } from '@plumbline/tools/src/__tests__/helpers/countingRunner';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { GitRunner } from '@plumbline/tools/git';
import type { Preview } from '../types/graphActions';
import { actionsFixture } from './helpers/actionsFixture';

describe('an operation', () => {
  let repository: TestRepository;
  let one: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.run(['branch', 'side']);
    repository.write('a.txt', '2');
    repository.commit('Two');
    repository.write('a.txt', 'mine');
    repository.write('new.txt', 'mine too');
  });
  afterEach(() => repository.dispose());
  const hook = (name: string, script: string) => {
    const file = path.join(repository.root, '.git/hooks', name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  };

  it('changes nothing by its preview', async () => {
    const { preview } = actionsFixture(repository);
    const before = repositoryState(repository);
    const { facts } = await preview('delete-branch', { branch: 'side' });
    expect(facts).toMatchObject({
      ...{ head: { kind: 'branch', name: 'main' }, commit: one },
      isMerged: true,
    });
    expect(repositoryState(repository)).toEqual(before);
  });

  it('runs once with its preview, and with no other', async () => {
    const { actions, preview } = actionsFixture(repository);
    const input = { name: 'new', commit: one };
    const given = await preview('create-branch', input);
    const running = actions.run(given, {});
    expect(() => actions.run(given, {})).toThrow(TypeError);
    expect(await running.answer).toEqual({ kind: 'done', done: {} });
    // What a caller without types could pass.
    const made = {
      ...given,
      input: { name: 'x', commit: one },
    } as Preview<'create-branch'>;
    expect(() => actions.run(made, {})).toThrow(TypeError);
    expect(repositoryState(repository).refs).toHaveLength(3);
  });

  it.each([
    [
      'the branch moved',
      () => repository.run(['branch', '-f', 'side', 'main']),
    ],
    ['HEAD moved', () => repository.run(['checkout', '-q', '--detach'])],
    ['the branch is gone', () => repository.run(['branch', '-D', 'side'])],
  ])('changes nothing when %s since the preview', async (_, change) => {
    const { actions, preview } = actionsFixture(repository);
    const given = await preview('delete-branch', { branch: 'side' });
    change();
    const before = repositoryState(repository);
    const answer = await actions.run(given, { force: true }).answer;
    const isGone = !before.refs.some((ref) => ref.includes('/side '));
    expect(answer).toEqual({
      ...{ kind: 'refused', reason: isGone ? 'not-found' : 'changed' },
    });
    expect(repositoryState(repository)).toEqual(before);
  });

  it('is refused at once while another one runs', async () => {
    const { actions, preview, writer } = actionsFixture(repository);
    const given = await preview('delete-branch', { branch: 'side' });
    await writer.hold(repository.worktree(), async () => {
      const answer = await actions.run(given, {}).answer;
      expect(answer).toEqual({ kind: 'refused', reason: 'busy' });
    });
    expect(repositoryState(repository).refs).toHaveLength(2);
  });

  it('fails with what a hook said', async () => {
    hook(
      'reference-transaction',
      '[ "$1" = prepared ] && { echo no; exit 1; }; exit 0',
    );
    const { run } = actionsFixture(repository);
    const answer = await run('delete-branch', { branch: 'side' });
    expect(answer).toMatchObject({
      ...{ kind: 'failed', finished: [], text: expect.stringMatching(/hook/) },
    });
  });

  it('tells the views once when it ended, and nothing when it was let do nothing', async () => {
    const { actions, preview, run, released, writer, worktree } =
      actionsFixture(repository);
    const input = { branch: 'side' };
    const given = await preview('delete-branch', input);
    await writer.hold(worktree, () => actions.run(given, {}).answer);
    // Another one is at work, and ends the hold itself.
    expect(released).toEqual([]);
    const stale = await preview('delete-branch', input);
    repository.run(['branch', '-f', 'side', 'main']);
    await actions.run(stale, {}).answer;
    await run('delete-branch', input);
    hook('post-checkout', 'exit 1');
    repository.run(['checkout', '-q', '--', 'a.txt'], { allowFail: true });
    await run('check-out-commit', { commit: one });
    const { commonDir } = worktree;
    expect(released).toEqual([
      ...([
        [commonDir, false],
        [commonDir, true],
        [commonDir, true],
      ] as const),
    ]);
  });

  it('gives the failure of git when its facts cannot be read', async () => {
    const { actions, worktree } = actionsFixture(repository);
    fs.writeFileSync(path.join(repository.root, '.git/config'), '[broken');
    const read = await actions.preview(worktree, 'delete-branch', {
      branch: 'side',
    });
    expect(read).toMatchObject({ ok: false, error: { kind: 'fatal' } });
  });

  it('that was cancelled before its first step changes nothing', async () => {
    const { actions, preview } = actionsFixture(repository);
    const given = await preview('delete-branch', { branch: 'side' });
    const before = repositoryState(repository);
    const running = actions.run(given, {});
    expect([running.step(), running.cancel()]).toEqual([undefined, true]);
    expect(await running.answer).toMatchObject({
      ...{ kind: 'cancelled', isForced: false, finished: [] },
    });
    expect(repositoryState(repository)).toEqual(before);
  });

  it('that was cancelled after its facts were read starts no step', async () => {
    const inner = testRunner();
    let onRead = () => {};
    // The last read before the first step is whether the branch is merged.
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) => {
        const read = await inner.run(wt, args, options);
        if (args[0] === 'merge-base') {
          onRead();
        }
        return read;
      },
    };
    const { actions, preview } = actionsFixture(repository, { runner });
    const given = await preview('delete-branch', { branch: 'side' });
    const before = repositoryState(repository);
    const running = actions.run(given, {});
    onRead = () => running.cancel();
    expect(await running.answer).toMatchObject({ kind: 'cancelled' });
    expect(repositoryState(repository)).toEqual(before);
  });

  /** Starts a switch whose hook waits, and gives it once the hook runs. */
  const waiting = async () => {
    const started = repository.sibling('started');
    const go = repository.sibling('go');
    // Before the hook is there, since this starts it too.
    repository.run(['checkout', '-q', '--', 'a.txt']);
    hook(
      ...([
        'post-checkout',
        `touch '${started}'; while [ ! -e '${go}' ]; do sleep 0.05; done`,
      ] as const),
    );
    const fixture = actionsFixture(repository);
    const given = await fixture.preview('switch-branch', { branch: 'side' });
    const running = fixture.actions.run(given, {});
    const heard: string[] = [];
    running.onStep(({ name, kind }) => heard.push(`${name} ${kind}`));
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    return { ...fixture, running, heard, go: () => fs.writeFileSync(go, '') };
  };

  it('is not cancelled while it changes the repository', async () => {
    const { running, heard, go } = await waiting();
    expect(running.step()).toEqual({ name: 'local', kind: 'local' });
    expect(running.cancel()).toBe(false);
    go();
    expect(await running.answer).toEqual({ kind: 'done', done: {} });
    expect([heard, running.step()]).toEqual([['local local'], undefined]);
    expect(running.forceStop('local')).toBe(false);
  });

  it('is stopped there only by the name of its step', async () => {
    const { running } = await waiting();
    expect(running.forceStop('drop')).toBe(false);
    expect(running.forceStop('local')).toBe(true);
    expect(await running.answer).toMatchObject({
      ...{ kind: 'cancelled', isForced: true, finished: [] },
    });
  });
});

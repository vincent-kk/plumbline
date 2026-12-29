// filid:contract AC-graph-actions-pull-meanwhile
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { fetchedCommit } from '../lib/facts/fetchedCommit';
import { publicAddress } from '../lib/facts/publicAddress';
import { actionsFixture } from './helpers/actionsFixture';

describe('a pull while others work', () => {
  let first: TestRepository;
  let mine: TestRepository;
  beforeEach(() => {
    first = TestRepository.create();
    const address = first.sibling('server.git');
    first.run(['init', '-q', '--bare', '-b', 'main', address]);
    first.run(['remote', 'add', 'origin', address]);
    first.write('a.txt', '1');
    first.commit('One');
    first.run(['push', '-q', '-u', 'origin', 'main']);
    first.run(['clone', '-q', address, first.sibling('mine')]);
    mine = first.adopt('mine');
    first.write('a.txt', '2');
    first.commit('Two');
    first.run(['push', '-q']);
  });
  afterEach(() => first.dispose());

  it('takes what it fetched, not what came since', async () => {
    const wanted = first.head();
    const { actions, preview } = actionsFixture(mine);
    const running = actions.run(await preview('pull', {}), {});
    running.onStep(({ name }) => {
      if (name === 'prepare') {
        first.write('a.txt', '3');
        first.commit('Three');
        first.run(['push', '-q']);
        mine.run(['fetch', '-q']);
      }
    });
    const { answer } = running;
    expect(await answer).toMatchObject({
      kind: 'done',
      done: { after: wanted },
    });
    expect(mine.head()).toBe(wanted);
    expect(mine.text(['rev-parse', 'FETCH_HEAD'])).not.toBe(wanted);
  });

  it('joins nothing when the remote has a tag that git leaves alone', async () => {
    first.run(['tag', 'v', 'HEAD~1']);
    mine.run(['tag', 'v', 'HEAD']);
    first.run(['tag', '-f', 'v']);
    first.run(['push', '-q', 'origin', 'v']);
    mine.run(['config', 'remote.origin.tagOpt', '--tags']);
    const before = mine.head();
    const { run } = actionsFixture(mine);
    expect(await run('pull', {})).toMatchObject({
      ...{ kind: 'failed', finished: [] },
    });
    expect(mine.head()).toBe(before);
    expect(mine.text(['rev-parse', 'origin/main'])).toBe(first.head());
    // Without that tag it is compared, and nothing is new the second time.
    mine.run(['tag', '-d', 'v']);
    await run('pull', {});
    expect(await run('pull', {})).toEqual({
      ...{ kind: 'done' },
      done: { before: first.head(), after: first.head() },
    });
  });

  it('stops at a conflict and can go back', async () => {
    mine.write('a.txt', 'mine');
    const before = mine.commit('Mine');
    const { run } = actionsFixture(mine);
    const answer = await run('pull', {}, { way: 'rebase' });
    expect(answer).toMatchObject({
      ...{ kind: 'stopped', at: 'rebase', files: ['a.txt'] },
      finished: ['remote'],
    });
    await run('abort', {});
    expect(mine.head()).toBe(before);
  });

  it('is refused without a branch or without one to follow', async () => {
    const { refusal } = actionsFixture(mine);
    mine.run(['checkout', '-q', '-b', 'alone']);
    expect(await refusal('pull', {})).toBe('no-upstream');
    mine.run(['config', 'branch.alone.remote', 'origin']);
    mine.run(['config', 'branch.alone.merge', 'refs/heads/gone']);
    expect(await refusal('pull', {})).toBe('upstream-not-kept');
    mine.run(['checkout', '-q', '--detach']);
    expect(await refusal('pull', {})).toBe('detached-head');
  });
});

it('reads the commit of a fetched branch, whatever happened to it', () => {
  const [old, id] = ['a'.repeat(40), 'b'.repeat(40)];
  const lines = [' ', '+', '*', '='].map(
    (flag) => `${flag} ${old} ${id} refs/remotes/o/x${flag}`,
  );
  const printed = Buffer.from(`${lines.join('\n')}\n`);
  for (const flag of [' ', '+', '*', '=']) {
    expect(fetchedCommit(printed, `refs/remotes/o/x${flag}`)).toBe(id);
  }
  expect(fetchedCommit(printed, 'refs/remotes/o/x')).toBeUndefined();
});

/** Opens the repository on this machine that an address of ssh names; it is no ssh. */
const LOCAL_SSH = '#!/bin/sh\nfor last; do :; done\neval "$last"\n';

it('writes an address into a title as git does when it fetches', () => {
  const repository = TestRepository.create();
  repository.write('a.txt', '1');
  repository.commit('One');
  const ssh = repository.sibling('ssh');
  fs.writeFileSync(ssh, LOCAL_SSH, { mode: 0o755 });
  const env = { GIT_SSH_COMMAND: ssh, GIT_SSH_VARIANT: 'simple' };
  const place = repository.sibling('server.git');
  repository.run(['clone', '-q', '--bare', '.', place]);
  // An address has a path from the root, where the shell of Git for Windows has the drives.
  const rooted = place.replace(/^([A-Z]):/i, '/$1');
  for (const address of [
    `git@h.invalid:${place}`,
    `h.invalid:${place}`,
    `ssh://git@h.invalid${rooted}/`,
    `ssh://user:p%40ss@h.invalid${rooted}`,
    `file://${place}`,
    ...[`${place}/`, place],
  ]) {
    repository.run(['fetch', '-q', address, 'main'], { env });
    const file = `${repository.root}/.git/FETCH_HEAD`;
    const [, , told = ''] = fs.readFileSync(file, 'utf8').trim().split('\t');
    expect(told).toBe(`branch 'main' of ${publicAddress(address)}`);
  }
  repository.dispose();
});

// filid:contract AC-graph-actions-remotes
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { oddName } from '@plumbline/tools/src/__tests__/helpers/oddName';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('a remote', () => {
  let repository: TestRepository;
  let server: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    const address = repository.sibling('server.git');
    repository.run(['init', '-q', '--bare', '-b', 'main', address]);
    server = repository.adopt('server.git');
    repository.run(['remote', 'add', 'o', address]);
    repository.run(['push', '-q', '-u', 'o', 'main']);
    repository.write('a.txt', '2');
    two = repository.commit('Two');
    repository.write('new.txt', 'mine');
  });
  afterEach(() => repository.dispose());
  const at = (ref: string, from = server) =>
    from.text(['rev-parse', '-q', '--verify', ref], { allowFail: true });
  const sent = (ref: string, result: string, name = 'server') => ({
    ...{ address: repository.sibling(name), ref, result },
  });
  const follows = (branch: string) =>
    repository.text([
      ...['for-each-ref', '--format=%(upstream)', `refs/heads/${branch}`],
    ]);

  it('gets a branch where it follows one, and nothing else is pushed', async () => {
    repository.run(['branch', 'other']);
    const before = repositoryState(repository);
    const { run, preview } = actionsFixture(repository);
    const input = { branch: 'main' };
    expect((await preview('push-branch', input)).facts).toMatchObject({
      ...{ commit: two, ahead: 1, behind: 0, followsIt: true },
      to: { remote: 'o', name: 'main', commit: one },
    });
    expect(await run('push-branch', input)).toEqual({
      ...{
        kind: 'done',
        done: {
          pushed: [sent('refs/heads/main', 'updated')],
          stillThere: 'refs/remotes/o/main',
        },
      },
    });
    expect([at('main'), at('other')]).toEqual([two, '']);
    const { files, index, head } = repositoryState(repository);
    expect({ files, index, head }).toEqual({
      ...{ files: before.files, index: before.index, head: before.head },
    });
  });

  it.each(['한글', oddName(`a'b"c`), '$(x)', '-d', 'v1'])(
    'gets a new branch %s, which follows it only when wanted',
    async (branch) => {
      repository.run(['update-ref', `refs/heads/${branch}`, two]);
      repository.run(['tag', 'v1', one]);
      const { run } = actionsFixture(repository);
      await run('push-branch', { branch });
      expect(at(`refs/heads/${branch}`)).toBe(two);
      expect(follows(branch)).toBe('');
      await run('push-branch', { branch }, { setsUpstream: true });
      expect(follows(branch)).toBe(`refs/remotes/o/${branch}`);
    },
  );

  it('is written over only when wanted, and gives what it had', async () => {
    repository.run(['push', '-q', 'o', 'main']);
    repository.run(['reset', '-q', '--hard', one]);
    repository.write('a.txt', '3');
    const three = repository.commit('Three');
    const { run } = actionsFixture(repository);
    const input = { branch: 'main' };
    expect(await run('push-branch', input)).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('rejected') },
    });
    expect(at('main')).toBe(two);
    // Somebody else pushed since the last fetch.
    server.run(['update-ref', 'refs/heads/main', one]);
    expect(await run('push-branch', input, { force: 'lease' })).toMatchObject({
      text: expect.stringContaining('stale info'),
    });
    expect(at('main')).toBe(one);
    server.run(['update-ref', 'refs/heads/main', two]);
    const over = { ...sent('refs/heads/main', 'overwritten'), before: two };
    const done = { pushed: [over], stillThere: 'refs/remotes/o/main' };
    expect(await run('push-branch', input, { force: 'lease' })).toEqual({
      ...{ kind: 'done', done },
    });
    expect(at('main')).toBe(three);
    repository.run(['reset', '-q', '--hard', one]);
    server.run(['update-ref', 'refs/heads/main', two]);
    await run('push-branch', input, { force: 'always' });
    expect(at('main')).toBe(one);
  });

  it('loses a branch that is deleted there, and only while it is known', async () => {
    repository.run([
      'push',
      '-q',
      'o',
      'main:refs/heads/v',
      'main:refs/tags/v',
    ]);
    const { run, refusal } = actionsFixture(repository);
    server.run(['update-ref', 'refs/heads/v', one]);
    const input = { remoteBranch: 'refs/remotes/o/v' };
    expect(await run('delete-remote-branch', input)).toMatchObject({
      ...{ kind: 'failed', remoteMoved: true },
    });
    server.run(['update-ref', 'refs/heads/v', two]);
    expect(await run('delete-remote-branch', input)).toEqual({
      ...{ kind: 'done' },
      done: { removed: two, pushed: [sent('refs/heads/v', 'deleted')] },
    });
    expect([at('refs/heads/v'), at('refs/tags/v')]).toEqual(['', two]);
    expect(await refusal('delete-remote-branch', input)).toBe('not-found');
    repository.run(['push', '-q', 'o', 'main:refs/heads/v']);
    server.run(['update-ref', '-d', 'refs/heads/v']);
    expect(await run('delete-remote-branch', input)).toEqual({
      ...{ kind: 'done' },
      done: { removed: two, pushed: [], wasGoneOnRemote: true },
    });
    expect(await refusal('delete-remote-branch', input)).toBe('not-found');
  });

  it('gets a tag, and keeps its own of the same name', async () => {
    repository.run(['tag', 'v', two]);
    const { run } = actionsFixture(repository);
    const input = { tag: 'v', remote: 'o' };
    await run('push-tag', input);
    expect(at('refs/tags/v')).toBe(two);
    repository.run(['tag', '-f', 'v', one]);
    expect((await run('push-tag', input)).kind).toBe('failed');
    expect(at('refs/tags/v')).toBe(two);
  });

  it('is asked for what is new, alone or with the others', async () => {
    server.run(['update-ref', 'refs/heads/far', one]);
    const second = repository.sibling('second.git');
    repository.run(['clone', '-q', '--bare', server.root, second]);
    repository.run(['remote', 'add', 'p', second]);
    const { run } = actionsFixture(repository);
    const known = (ref: string) => at(`refs/remotes/${ref}`, repository);
    await run('fetch', { remote: 'o' });
    expect([known('o/far'), known('p/far')]).toEqual([one, '']);
    await run('fetch', {});
    expect(known('p/far')).toBe(one);
  });

  it('must be there, and be named when there are several', async () => {
    const { refusal } = actionsFixture(repository);
    repository.run(['branch', 'free', one]);
    expect(await refusal('fetch', { remote: 'x' })).toBe('no-remote');
    repository.run(['remote', 'add', 'p', '/nowhere']);
    const free = refusal('push-branch', { branch: 'free' });
    expect(await free).toBe('no-remote');
    repository.run(['tag', 'v']);
    const tag = { tag: 'v', remote: '--force' };
    expect(await refusal('delete-remote-tag', tag)).toBe('no-remote');
    repository.run(['remote', 'remove', 'o']);
    repository.run(['remote', 'remove', 'p']);
    expect(await refusal('fetch', {})).toBe('no-remote');
  });

  it('may have got what was cancelled on its way', async () => {
    const started = repository.sibling('started');
    const hook = `${server.root}/hooks/pre-receive`;
    fs.mkdirSync(`${server.root}/hooks`, { recursive: true });
    const script = `#!/bin/sh\ntouch '${started}'\nsleep 30\n`;
    fs.writeFileSync(hook, script, { mode: 0o755 });
    const { actions, preview } = actionsFixture(repository);
    const given = await preview('push-branch', { branch: 'main' });
    const running = actions.run(given, {});
    await expect.poll(() => fs.existsSync(started)).toBe(true);
    expect(running.step()).toEqual({ name: 'remote', kind: 'network' });
    expect(running.forceStop('remote')).toBe(false);
    expect(running.cancel()).toBe(true);
    expect(await running.answer).toMatchObject({
      ...{ kind: 'cancelled', isForced: false, mayHaveReachedRemote: true },
    });
  });

  it('loses a tag only while it is the one that is here', async () => {
    repository.run(['tag', '-a', '-m', 'V', 'v']);
    repository.run(['push', '-q', 'o', 'refs/tags/v']);
    const object = repository.text(['rev-parse', 'refs/tags/v']);
    const { run, preview, refusal } = actionsFixture(repository);
    const input = { tag: 'v', remote: 'o' };
    const { facts } = await preview('delete-remote-tag', input);
    expect(facts).toMatchObject({ commit: two, object });
    server.run(['update-ref', 'refs/tags/v', one]);
    expect(await run('delete-remote-tag', input)).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('stale info') },
    });
    expect(at('refs/tags/v')).toBe(one);
    server.run(['update-ref', 'refs/tags/v', object]);
    expect(await run('delete-remote-tag', input)).toEqual({
      ...{ kind: 'done' },
      done: { removed: object, pushed: [sent('refs/tags/v', 'deleted')] },
    });
    repository.run(['tag', '-d', 'v']);
    expect(await refusal('delete-remote-tag', input)).toBe('not-found');
  });

  it('gets the tags that a setting sends along, which the answer names', async () => {
    repository.run(['tag', '-a', '-m', 'V', 'noted']);
    repository.run(['tag', 'light']);
    const { run } = actionsFixture(repository);
    const input = { branch: 'main' };
    repository.run(['config', 'push.followTags', 'true']);
    expect(await run('push-branch', input)).toMatchObject({
      done: {
        pushed: [
          sent('refs/heads/main', 'updated'),
          sent('refs/tags/noted', 'new'),
        ],
      },
    });
  });

  it('with several addresses fails with the words of git where one does not answer', async () => {
    const add = ['config', '--add', 'remote.o.pushurl'];
    repository.run([...add, server.root]);
    repository.run([...add, repository.sibling('gone.git')]);
    const { run } = actionsFixture(repository);
    expect(await run('push-branch', { branch: 'main' })).toMatchObject({
      ...{ kind: 'failed', finished: [] },
      text: expect.stringContaining('gone.git'),
    });
    expect(at('main')).toBe(two);
  });

  it('tells what the address that took it had, when another one does not answer', async () => {
    repository.run(['push', '-q', 'o', 'main']);
    repository.run(['reset', '-q', '--hard', one]);
    const add = ['config', '--add', 'remote.o.pushurl'];
    repository.run([...add, server.root]);
    repository.run([...add, repository.sibling('gone.git')]);
    const { run } = actionsFixture(repository);
    const input = { branch: 'main' };
    const answer = await run('push-branch', input, { force: 'lease' });
    expect(at('main')).toBe(one);
    const text = 'text' in answer ? answer.text : '';
    expect(answer.kind).toBe('failed');
    expect(text).toContain(`To ${server.root}`);
    expect(text).toContain(`${two.slice(0, 7)}...${one.slice(0, 7)}`);
    expect(text).toContain('gone.git');
  });
});

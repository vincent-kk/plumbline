// filid:contract AC-graph-actions-delete-branch
import * as fs from 'node:fs';
import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import type { StayingFacts } from '../types/facts';
import { actionsFixture } from './helpers/actionsFixture';

describe('a branch that is deleted', () => {
  let repository: TestRepository;
  let server: TestRepository;
  let one: string;
  let extra: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.run(['checkout', '-q', '-b', 'side']);
    repository.write('a.txt', '2');
    extra = repository.commit('Extra');
    repository.run(['checkout', '-q', 'main']);
    const address = repository.sibling('server.git');
    repository.run(['init', '-q', '--bare', address]);
    server = repository.adopt('server.git');
    repository.run(['remote', 'add', 'o', address]);
  });
  afterEach(() => repository.dispose());
  /** Says which branch is the default one of the remote, as a fetch does. */
  const setDefault = (name: string) =>
    repository.run([
      ...['symbolic-ref', 'refs/remotes/o/HEAD', `refs/remotes/o/${name}`],
    ]);
  const push = () => {
    repository.run(['push', '-q', 'o', 'main']);
    repository.run(['push', '-q', '-u', 'o', 'side']);
    setDefault('main');
  };
  const refs = (from = repository) =>
    from
      .text(['for-each-ref', '--format=%(refname)'])
      .split('\n')
      .filter((ref) => ref.includes('side'));

  it('gives its commit back, whatever name it had', async () => {
    const { run } = actionsFixture(repository);
    for (const branch of ['-d', '한글', 'side']) {
      repository.run(['update-ref', `refs/heads/${branch}`, extra]);
      repository.run(['update-ref', `refs/tags/${branch}`, one]);
      const before = repositoryState(repository);
      const answer = await run('delete-branch', { branch }, { force: true });
      expect(answer).toEqual({ kind: 'done', done: { removed: extra } });
      const gone = `refs/heads/${branch} ${extra}`;
      expect(repositoryState(repository)).toEqual({
        ...{ ...before, refs: before.refs.filter((ref) => ref !== gone) },
      });
    }
  });

  it('must be merged, or the user must want it all the same', async () => {
    const { run, preview } = actionsFixture(repository);
    const input = { branch: 'side' };
    expect((await preview('delete-branch', input)).facts.isMerged).toBe(false);
    expect(await run('delete-branch', input)).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('not fully merged') },
    });
    expect(refs()).toEqual(['refs/heads/side']);
    // What it follows counts, as for git, and not another one.
    push();
    expect((await preview('delete-branch', input)).facts).toMatchObject({
      ...{ isMerged: true, upstream: { remote: 'o', name: 'side' } },
    });
    expect((await run('delete-branch', input)).kind).toBe('done');
    expect(refs()).toEqual(['refs/remotes/o/side']);
  });

  it('is merged into the local branch that it follows, or is not, as git says', async () => {
    const { run, preview } = actionsFixture(repository);
    repository.run(['branch', '-q', '--track', 'child', 'side']);
    repository.run(['branch', '-q', '--track', 'other', 'main']);
    repository.run(['branch', '-q', '-f', 'other', 'side']);
    const isMerged = async (branch: string) =>
      (await preview('delete-branch', { branch })).facts.isMerged;
    expect([await isMerged('child'), await isMerged('other')]).toEqual([
      ...[true, false],
    ]);
    expect((await run('delete-branch', { branch: 'child' })).kind).toBe('done');
    const kept = await run('delete-branch', { branch: 'other' });
    expect(kept.kind).toBe('failed');
  });

  it('is not one that is checked out, here or elsewhere, nor one that is not there', async () => {
    const { refusal, run } = actionsFixture(repository);
    repository.run(['worktree', 'add', '-q', repository.sibling('w'), 'side']);
    for (const branch of ['main', 'side']) {
      expect(
        await run('delete-branch', { branch }, { force: true }),
      ).toMatchObject({
        ...{ kind: 'failed', text: expect.stringContaining('worktree') },
      });
    }
    expect(await refusal('delete-branch', { branch: 'x' })).toBe('not-found');
  });

  it('goes on the remote too when wanted', async () => {
    push();
    const { run } = actionsFixture(repository);
    const answer = await run(
      ...([
        'delete-branch',
        { branch: 'side' },
        { alsoOnRemote: true },
      ] as const),
    );
    const address = repository.sibling('server');
    const pushed = [{ address, ref: 'refs/heads/side', result: 'deleted' }];
    const done = { removed: extra, removedOnRemote: extra, pushed };
    expect(answer).toEqual({ kind: 'done', done });
    expect([refs(), refs(server)]).toEqual([[], []]);
  });

  it('stays on the remote when somebody pushed there since', async () => {
    push();
    server.run(['update-ref', 'refs/heads/side', one]);
    const { run } = actionsFixture(repository);
    const answer = await run(
      ...([
        'delete-branch',
        { branch: 'side' },
        { alsoOnRemote: true },
      ] as const),
    );
    expect(answer).toMatchObject({
      ...{ kind: 'failed', finished: ['local', 'check'], remoteMoved: true },
      text: expect.stringContaining('stale info'),
    });
    expect(server.text(['rev-parse', 'side'])).toBe(one);
    expect(refs()).toEqual(['refs/remotes/o/side']);
  });

  /** Deletes it here and on the remote. */
  const deleteBoth = () =>
    actionsFixture(repository).run(
      ...([
        'delete-branch',
        { branch: 'side' },
        { alsoOnRemote: true },
      ] as const),
    );
  const loseThere = () => server.run(['update-ref', '-d', 'refs/heads/side']);
  const script = (file: string, ...lines: string[]) => {
    fs.writeFileSync(file, ['#!/bin/sh', ...lines, ''].join('\n'));
    fs.chmodSync(file, 0o755);
  };
  /** Has the remote answered by a program that notes that it was asked what it has. */
  const watchQuestions = (isRefusing: boolean) => {
    const asked = repository.sibling('asked');
    const end = isRefusing ? 'exit 1' : 'exec git-upload-pack "$@"';
    const program = repository.sibling('answer');
    script(program, `touch '${asked}'`, end);
    repository.run(['config', 'remote.o.uploadpack', program]);
    return () => fs.existsSync(asked);
  };

  it('goes when the remote has none any more, with the name of that one here', async () => {
    push();
    loseThere();
    // Somebody goes on in a terminal while the remote answers.
    const hook = `${repository.root}/.git/hooks/pre-push`;
    script(hook, 'cat > /dev/null', 'git checkout -q --detach');
    expect(await deleteBoth()).toEqual({
      kind: 'done',
      done: {
        ...{ removed: extra, removedOnRemote: extra, pushed: [] },
        wasGoneOnRemote: true,
      },
    });
    expect(refs()).toEqual([]);
  });

  it('asks the remote only after it refused, and fails as before when it does not answer', async () => {
    push();
    const wasAsked = watchQuestions(true);
    loseThere();
    const answer = await deleteBoth();
    expect(answer).toMatchObject({
      ...{ kind: 'failed', finished: ['local'] },
      text: expect.stringContaining('stale info'),
    });
    expect(answer).not.toHaveProperty('remoteMoved');
    expect([wasAsked(), refs()]).toEqual([true, ['refs/remotes/o/side']]);
  });

  it('asks the remote nothing when it takes the deletion or refuses it by a rule', async () => {
    push();
    const wasAsked = watchQuestions(false);
    script(`${server.root}/hooks/pre-receive`, 'exit 1');
    expect((await deleteBoth()).kind).toBe('failed');
    script(`${server.root}/hooks/pre-receive`, 'exit 0');
    repository.run(['branch', '-q', '--track', 'side', 'o/side']);
    expect((await deleteBoth()).kind).toBe('done');
    expect(wasAsked()).toBe(false);
  });

  it('is not taken for gone where a push goes to another address than a fetch', async () => {
    push();
    loseThere();
    const address = repository.sibling('other.git');
    repository.run(['init', '-q', '--bare', address]);
    repository.run(['push', '-q', address, 'main:refs/heads/side']);
    repository.run(['config', 'remote.o.pushurl', address]);
    const answer = await deleteBoth();
    expect(answer).toMatchObject({ kind: 'failed', finished: ['local'] });
    expect(answer).not.toHaveProperty('remoteMoved');
    expect(refs()).toEqual(['refs/remotes/o/side']);
  });

  it.each<[string, string, StayingFacts['stays'], () => void]>([
    [
      'was made from another one and follows that',
      'feature',
      'other-name',
      () => repository.run(['branch', '-q', '--track', 'feature', 'o/side']),
    ],
    [
      'is the default one there',
      'side',
      'default-branch',
      () => setDefault('side'),
    ],
    [
      'may be the default one there',
      'side',
      'default-unknown',
      () => repository.run(['symbolic-ref', '-d', 'refs/remotes/o/HEAD']),
    ],
    [
      'has another case of its name',
      'Side',
      'other-name',
      () => {
        repository.run(['branch', '-q', '-M', 'side', 'Side']);
      },
    ],
  ])('stays on the remote when it %s', async (_, branch, stays, make) => {
    push();
    make();
    const { preview, run } = actionsFixture(repository);
    const { facts } = await preview('delete-branch', { branch });
    expect(facts.upstream).toMatchObject({ remote: 'o', name: 'side', stays });
    const choice = { force: true, alsoOnRemote: true };
    expect(await run('delete-branch', { branch }, choice)).toEqual({
      kind: 'refused',
      reason: stays === 'default-unknown' ? stays : 'remote-stays',
    });
    expect(refs(server)).toEqual(['refs/heads/side']);
    expect(repository.text(['rev-parse', branch])).toBe(extra);
    const answer = await run('delete-branch', { branch }, { force: true });
    expect(answer.kind).toBe('done');
    expect(refs(server)).toEqual(['refs/heads/side']);
  });

  it('stays when another one became the default one, or is followed, since the question', async () => {
    push();
    const { actions, preview } = actionsFixture(repository);
    const input = { branch: 'side' };
    const [first, second] = [
      await preview('delete-branch', input),
      await preview('delete-branch', input),
    ];
    const run = async (given: typeof first) =>
      actions.run(given, { alsoOnRemote: true }).answer;
    const changed = { kind: 'refused', reason: 'changed' };
    setDefault('side');
    expect(await run(first)).toEqual(changed);
    setDefault('main');
    repository.run(['branch', '-q', '-u', 'o/main', 'side']);
    expect(await run(second)).toEqual(changed);
    expect([refs(), refs(server)]).toEqual([
      ...[['refs/heads/side', 'refs/remotes/o/side'], ['refs/heads/side']],
    ]);
  });

  it('is refused on a remote it does not follow, before anything is done', async () => {
    const { run } = actionsFixture(repository);
    const choice = { force: true, alsoOnRemote: true };
    expect(await run('delete-branch', { branch: 'side' }, choice)).toEqual({
      ...{ kind: 'refused', reason: 'no-upstream' },
    });
    expect(refs()).toEqual(['refs/heads/side']);
  });

  it('is told apart from the remote one that needs a sign-in in a terminal', async () => {
    push();
    const asking = http.createServer((_, response) =>
      response.writeHead(401, { 'WWW-Authenticate': 'Basic realm="x"' }).end(),
    );
    await new Promise<void>((done) => asking.listen(0, '127.0.0.1', done));
    const { port } = asking.address() as AddressInfo;
    const address = `http://127.0.0.1:${port}/r`;
    repository.run(['config', 'remote.o.pushurl', address]);
    const { run } = actionsFixture(repository);
    const answer = await run(
      ...([
        'delete-branch',
        { branch: 'side' },
        { alsoOnRemote: true },
      ] as const),
    );
    asking.close();
    expect(answer).toMatchObject({
      ...{ kind: 'needs-input', why: 'sign-in', finished: ['local'] },
      command: { posix: 'git push o :refs/heads/side' },
    });
    expect(refs()).toEqual(['refs/remotes/o/side']);
  });
});

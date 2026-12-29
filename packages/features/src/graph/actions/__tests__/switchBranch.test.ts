// filid:contract AC-graph-actions-switch-branch
import * as fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { repositoryState } from '@plumbline/tools/src/__tests__/helpers/repositoryState';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('what is checked out', () => {
  let repository: TestRepository;
  let one: string;
  let two: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    one = repository.commit('One');
    repository.run(['branch', 'side']);
    repository.write('a.txt', '2');
    two = repository.commit('Two');
  });
  afterEach(() => repository.dispose());

  it.each(['-d', '--force', '한글', 'side'])(
    'is switched to by its name %s, also beside a tag of that name',
    async (branch) => {
      repository.run(['update-ref', `refs/heads/${branch}`, one]);
      repository.run(['update-ref', `refs/tags/${branch}`, two]);
      const { run } = actionsFixture(repository);
      const answer = await run('switch-branch', { branch });
      expect(answer.kind).toBe('done');
      const { head, commit } = repositoryState(repository);
      expect([head, commit]).toEqual([`refs/heads/${branch}`, one]);
    },
  );

  it('is not switched to over changes that are in the way', async () => {
    repository.write('a.txt', 'mine');
    const before = repositoryState(repository);
    const { run } = actionsFixture(repository);
    expect(await run('switch-branch', { branch: 'side' })).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('a.txt') },
    });
    expect(repositoryState(repository)).toEqual(before);
  });

  it('stops before an ignored file, which git names', async () => {
    repository.run(['checkout', '-q', 'side']);
    repository.write('local.cfg', 'theirs');
    repository.commit('With it');
    repository.run(['checkout', '-q', 'main']);
    repository.write('.git/info/exclude', 'local.cfg\n');
    repository.write('local.cfg', 'mine');
    const { run } = actionsFixture(repository);
    expect(await run('switch-branch', { branch: 'side' })).toMatchObject({
      ...{ kind: 'failed', text: expect.stringContaining('local.cfg') },
    });
    expect(fs.readFileSync(`${repository.root}/local.cfg`, 'utf8')).toBe(
      'mine',
    );
    expect(repositoryState(repository).head).toBe('refs/heads/main');
  });

  it('is refused to a switch that is none, or that git cannot do', async () => {
    const { refusal } = actionsFixture(repository);
    const to = (branch: string) => refusal('switch-branch', { branch });
    expect(await to('main')).toBe('nothing-to-do');
    expect(await to('gone')).toBe('not-found');
    repository.run(['bisect', 'start']);
    expect(await to('side')).toBe('operation-in-progress');
    // Making one does not touch the files, so it may be done meanwhile.
    const { run } = actionsFixture(repository);
    const input = { name: 'new', commit: one };
    expect((await run('create-branch', input)).kind).toBe('done');
    const other = { ...input, name: 'other' };
    expect(
      await run('create-branch', other, { switchesToIt: true }),
    ).toMatchObject({ reason: 'operation-in-progress' });
  });

  it('follows a remote one from the start, under any name', async () => {
    repository.run(['remote', 'add', 'o', '/nowhere']);
    repository.run(['update-ref', 'refs/remotes/o/far', one]);
    const { run, refusal } = actionsFixture(repository);
    const remoteBranch = 'refs/remotes/o/far';
    const of = (name: string, ref = remoteBranch) =>
      refusal('track-branch', { name, remoteBranch: ref });
    expect(await of('side')).toBe('name-taken');
    expect(await of('new', 'refs/remotes/o/gone')).toBe('not-found');
    await run('track-branch', { name: 'near', remoteBranch });
    const { head, commit } = repositoryState(repository);
    expect([head, commit]).toEqual(['refs/heads/near', one]);
    const format = '--format=%(upstream)';
    const read = ['for-each-ref', format, 'refs/heads/near'];
    expect(repository.text(read)).toBe(remoteBranch);
  });

  it('is left for a commit, which tells the branches there', async () => {
    const { run, preview, refusal } = actionsFixture(repository);
    const given = await preview('check-out-commit', { commit: one });
    expect(given.facts.branches).toEqual(['side']);
    await run('check-out-commit', { commit: one });
    const { head, commit } = repositoryState(repository);
    expect([head, commit]).toEqual(['', one]);
    const again = refusal('check-out-commit', { commit: one });
    expect(await again).toBe('nothing-to-do');
  });

  it('is what was wanted although a hook failed afterwards', async () => {
    const hook = `${repository.root}/.git/hooks/post-checkout`;
    fs.mkdirSync(`${repository.root}/.git/hooks`, { recursive: true });
    const script = '#!/bin/sh\necho no luck >&2; exit 3\n';
    fs.writeFileSync(hook, script, { mode: 0o755 });
    repository.run(['remote', 'add', 'o', '/nowhere']);
    const remoteBranch = 'refs/remotes/o/far';
    repository.run(['update-ref', remoteBranch, one]);
    const { run } = actionsFixture(repository);
    const answers = [
      await run('switch-branch', { branch: 'side' }),
      await run('check-out-commit', { commit: two }),
      await run('track-branch', { name: 'near', remoteBranch }),
      await run(...(['create-branch', { name: 'x', commit: one }] as const), {
        switchesToIt: true,
      }),
    ];
    for (const answer of answers) {
      expect(answer).toMatchObject({
        ...{ kind: 'done', done: {} },
        text: expect.stringContaining('no luck'),
      });
    }
    expect(repositoryState(repository).head).toBe('refs/heads/x');
  });
});

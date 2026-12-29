// filid:contract AC-graph-actions-default-branch
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { actionsFixture } from './helpers/actionsFixture';

describe('the default branch of a remote', () => {
  let repository: TestRepository;
  let address: string;
  beforeEach(() => {
    repository = TestRepository.create();
    repository.write('a.txt', '1');
    repository.commit('One');
    repository.run(['branch', 'side']);
    address = repository.sibling('server.git');
    repository.run(['clone', '-q', '--bare', '.', address]);
  });
  afterEach(() => repository.dispose());
  const isDefault = async (name: string, remote = 'o') => {
    const { preview } = actionsFixture(repository);
    const remoteBranch = `refs/remotes/${remote}/${name}`;
    const given = await preview('delete-remote-branch', { remoteBranch });
    return given.facts.isDefault;
  };

  // Without it a branch could seldom be deleted on its remote along with the local one.
  it.each([
    ['o', ['fetch', '-q', 'o']],
    ['team/o', ['fetch', '-q', '--all']],
  ])('is known after a fetch of %s', async (remote, fetch) => {
    repository.run(['remote', 'add', remote, address]);
    repository.run(fetch);
    expect([
      await isDefault('main', remote),
      await isDefault('side', remote),
    ]).toEqual([true, false]);
  });

  it('is not known when only some branches were fetched, or one was only pushed', async () => {
    repository.run(['remote', 'add', 'o', address]);
    repository.run(['push', '-q', 'o', 'side']);
    expect(await isDefault('side')).toBeUndefined();
    repository.run(['fetch', '-q', 'o', 'main']);
    expect(await isDefault('main')).toBeUndefined();
    repository.run(['remote', 'add', '-t', 'side', 'p', address]);
    repository.run(['fetch', '-q', 'p']);
    expect(await isDefault('side', 'p')).toBeUndefined();
  });

  // A fetch keeps it by its name there, and a clone by the one here.
  it.each<[string, string, string, string, { side: object; other: object }]>([
    [
      'main',
      'after a clone',
      '+refs/heads/*:refs/remotes/mirror/*',
      'refs/remotes/mirror/',
      { side: { isDefault: false }, other: {} },
    ],
    [
      'team/dev',
      'after a clone',
      '+refs/heads/team/*:refs/remotes/origin/*',
      'refs/remotes/origin/',
      { side: { isDefault: false }, other: {} },
    ],
    [
      'main',
      'by a clone',
      '+refs/heads/*:refs/remotes/mirror/*',
      'refs/remotes/mirror/',
      { side: {}, other: { stays: 'default-unknown' } },
    ],
    [
      'team/dev',
      'by a clone',
      '+refs/heads/team/*:refs/remotes/origin/t/*',
      'refs/remotes/origin/t/',
      { side: { isDefault: false }, other: {} },
    ],
  ])(
    'is told, and stays, when it has another name here: %s set %s to %s',
    async (branch, when, fetch, folder, { other, side }) => {
      const server = repository.adopt('server.git');
      server.run(['branch', '-f', 'team/dev', 'main']);
      server.run(['branch', '-f', 'team/side', 'main']);
      server.run(['symbolic-ref', 'HEAD', `refs/heads/${branch}`]);
      const setting = `remote.origin.fetch=${fetch}`;
      const words = when === 'by a clone' ? ['-c', setting] : [];
      const copy = repository.sibling('clone');
      repository.run(['clone', '-q', ...words, address, copy]);
      const clone = repository.adopt('clone');
      clone.run(['config', '--replace-all', ...setting.split('=')]);
      clone.run(['fetch', '-q']);
      clone.run(['branch', 'team/side']);
      clone.run(['config', 'branch.team/side.remote', 'origin']);
      clone.run(['config', 'branch.team/side.merge', 'refs/heads/team/side']);
      const { preview, run } = actionsFixture(clone);
      const nameOf = (name: string) =>
        `${folder}${fetch.includes('/team/') ? name.replace('team/', '') : name}`;

      const own = await preview('delete-branch', { branch: 'team/side' });
      const { ref, remote, remoteRef, name, commit, ...rest } =
        own.facts.upstream ?? {};
      expect([ref, remote, remoteRef, name, commit]).toEqual([
        ...[nameOf('team/side'), 'origin', 'refs/heads/team/side'],
        ...['team/side', repository.head()],
      ]);
      expect(rest).toEqual(other);
      const there = { remoteBranch: nameOf('team/side') };
      const { isDefault, ...known } = (
        await preview('delete-remote-branch', there)
      ).facts;
      expect(known).toMatchObject({ name: 'team/side' });
      expect(isDefault === undefined ? {} : { isDefault }).toEqual(side);

      clone.run(['checkout', '-q', 'team/side']);
      const { facts } = await preview('delete-branch', { branch });
      expect(facts.upstream).toMatchObject({ stays: 'default-branch' });
      const both = { alsoOnRemote: true, force: true };
      expect(await run('delete-branch', { branch }, both)).toEqual({
        ...{ kind: 'refused', reason: 'remote-stays' },
      });
      const remoteBranch = nameOf(branch);
      const alone = await preview('delete-remote-branch', { remoteBranch });
      expect(alone.facts).toMatchObject({ name: branch, isDefault: true });
    },
  );

  it('goes on the remote when the user names it', async () => {
    repository.run(['remote', 'add', 'o', address]);
    repository.run(['fetch', '-q', 'o']);
    const { run } = actionsFixture(repository);
    const server = repository.adopt('server.git');
    // Else the remote itself refuses it.
    server.run(['config', 'receive.denyDeleteCurrent', 'ignore']);
    const input = { remoteBranch: 'refs/remotes/o/main' };
    expect((await run('delete-remote-branch', input)).kind).toBe('done');
    expect(server.text(['branch', '--format=%(refname)'])).toBe(
      'refs/heads/side',
    );
  });
});

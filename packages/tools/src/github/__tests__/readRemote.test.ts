// filid:contract AC-github-remote-read
import { afterEach, describe, expect, it } from 'vitest';
import { countingRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readRemote } from '../lib/remote/readRemote';

const HOSTS = { enterpriseHosts: [], sshHostAliases: {} };

describe('reading a remote through git', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  /** A repository with these configuration lines, and the read of one of its remotes. */
  const remoteOf = async (name: string, ...config: [string, string][]) => {
    repository = TestRepository.create();
    for (const [key, value] of config) {
      repository.run(['config', '--add', key, value]);
    }
    const { runner, calls } = countingRunner();
    const read = await readRemote(
      runner,
      { root: repository.root },
      name,
      HOSTS,
    );
    return { read, calls };
  };
  const found = (repo: string) => ({
    ok: true,
    value: {
      support: 'supported',
      repository: { host: 'github.com', kind: 'github', owner: 'o', repo },
    },
  });

  it('reads the address after insteadOf, with one call', async () => {
    const { read, calls } = await remoteOf(
      'origin',
      ['remote.origin.url', 'work:o/r.git'],
      ['url.https://user:secret@github.com/.insteadOf', 'work:'],
    );
    expect(read).toEqual(found('r'));
    expect(calls).toHaveLength(1);
  });

  it('reads the first of two addresses, and not the push address', async () => {
    const { read } = await remoteOf(
      'origin',
      ['remote.origin.url', 'https://github.com/o/first.git'],
      ['remote.origin.url', 'https://github.com/o/second.git'],
      ['remote.origin.pushurl', 'git@github.com:o/pushed.git'],
    );
    expect(read).toEqual(found('first'));
  });

  it('reads a remote whose name looks like an option', async () => {
    const { read } = await remoteOf(
      '--push',
      ['remote.--push.url', 'https://github.com/o/fetched.git'],
      ['remote.--push.pushurl', 'https://github.com/o/pushed.git'],
    );
    expect(read).toEqual(found('fetched'));
  });

  it('gives the git failure for a remote that does not exist', async () => {
    const { read } = await remoteOf('gone');
    expect(read).toMatchObject({ ok: false, error: { kind: 'exit', code: 2 } });
  });
});

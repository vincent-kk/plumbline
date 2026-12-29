// filid:contract AC-github-candidates
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { testRunner } from '#tools/__tests__/helpers/countingRunner';
import { TestRepository } from '#tools/__tests__/helpers/testRepository';
import { readCandidates } from '../lib/remote/readCandidates';
import { pullUrl } from '../lib/remote/pullUrl';
import { readPullUrl } from '../lib/remote/readPullUrl';
import { repositoryUrl } from '../lib/remote/repositoryUrl';

const HOSTS = { enterpriseHosts: ['ghe.example.com'], sshHostAliases: {} };
const on = (owner: string, host = 'github.com') => ({
  host,
  kind: host === 'github.com' ? 'github' : 'enterprise',
  owner,
  repo: 'r',
});

describe('the repositories of the remotes', () => {
  let repository: TestRepository;
  beforeEach(() => (repository = TestRepository.create()));
  afterEach(() => repository.dispose());
  const candidatesOf = async (...remotes: [string, string][]) => {
    for (const [name, url] of remotes) {
      repository.run(['remote', 'add', name, url]);
    }
    const { root } = repository;
    const read = await readCandidates(testRunner(), { root }, HOSTS);
    return read.ok ? read.value : read.error;
  };

  it('are listed once each, the preferred first, with the choice', async () => {
    expect(
      await candidatesOf(
        ['fork', 'git@github.com:me/r.git'],
        ['local', '/srv/r.git'],
        ['origin', 'https://github.com/O/r'],
        ['upstream', 'https://ghe.example.com/up/r.git'],
        ['same', 'https://github.com/o/R.git'],
      ),
    ).toEqual({
      choice: {
        kind: 'chosen',
        remote: 'upstream',
        repository: on('up', 'ghe.example.com'),
        sameAsOrigin: false,
      },
      candidates: [
        { remote: 'upstream', repository: on('up', 'ghe.example.com') },
        { remote: 'origin', repository: on('O') },
        { remote: 'fork', repository: on('me') },
      ],
    });
  });

  it('are left to the user when none is preferred, and explained when there is none', async () => {
    expect(await candidatesOf()).toEqual({
      choice: { kind: 'none', reason: 'no-github-remote' },
      candidates: [],
    });
    expect(
      await candidatesOf(
        ['one', 'https://github.com/a/r'],
        ['two', 'https://github.com/b/r'],
      ),
    ).toEqual({
      choice: { kind: 'none', reason: 'remote-undecided' },
      candidates: [
        { remote: 'one', repository: on('a') },
        { remote: 'two', repository: on('b') },
      ],
    });
  });
});

describe('the address of a pull request', () => {
  it.each([
    ['https://github.com/o/r/pull/12', on('o'), 12],
    [' https://github.com/o/r/pull/12/files?w=1#diff ', on('o'), 12],
    ['github.com/o/r/pull/12', on('o'), 12],
    ['HTTPS://GitHub.com/o/r/pull/12', on('o'), 12],
    ['<https://github.com/o/r/pull/12>', on('o'), 12],
    ['https://ghe.example.com/o/r/pull/3#note', on('o', 'ghe.example.com'), 3],
  ])('%s names its repository and number', (text, repository, number) => {
    expect(readPullUrl(text, HOSTS)).toEqual({
      number,
      target: { support: 'supported', repository },
    });
  });

  it('of a host that is not registered tells the host', () => {
    expect(readPullUrl('https://git.example.org/o/r/pull/3', HOSTS)).toEqual({
      number: 3,
      target: { support: 'unsupported-host', host: 'git.example.org' },
    });
  });

  it.each([
    'https://github.com/o/r/issues/12',
    'https://github.com/o/r/pull/0',
    'https://github.com/o/r/pull/1000000000',
    'https://github.com/o/pull/12',
    'https://user:word@github.com/o/r/pull/12x',
    'ssh://github.com/o/r/pull/12',
    'http://github.com/o/r/pull/12',
    '<https://github.com/o/r/pull/12',
    '12',
    '',
  ])('is not %j', (text) => {
    expect(readPullUrl(text, HOSTS)).toBeUndefined();
  });

  it('is what the address of the page gives back', () => {
    const repository = { host: 'github.com', owner: 'o', repo: 'r' };
    const url = pullUrl(repository, 7);
    expect(repositoryUrl(repository)).toBe('https://github.com/o/r');
    expect(readPullUrl(url, HOSTS)).toEqual({
      number: 7,
      target: { support: 'supported', repository: on('o') },
    });
  });
});

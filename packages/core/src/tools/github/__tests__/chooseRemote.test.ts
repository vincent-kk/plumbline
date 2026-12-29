// filid:contract AC-github-remote-choice
import { afterEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import { TestRepository } from '#core/__tests__/helpers/testRepository';
import type { GitRunner } from '#core/tools/git';
import { chooseRemote } from '../lib/remote/chooseRemote';

const HOSTS = { enterpriseHosts: ['ghe.example'], sshHostAliases: {} };
const github = (owner: string) => `https://github.com/${owner}/r.git`;
const chosen = (remote: string, owner: string, sameAsOrigin = false) => ({
  kind: 'chosen',
  remote,
  sameAsOrigin,
  byAddressOnly: true,
  repository: { host: 'github.com', kind: 'github', owner, repo: 'r' },
});

describe('the remote that is asked', () => {
  let repository: TestRepository | undefined;
  afterEach(() => repository?.dispose());

  const choiceFor = async (remotes: Record<string, string | string[]>) => {
    repository = TestRepository.create();
    for (const [name, urls] of Object.entries(remotes)) {
      for (const url of [urls].flat()) {
        repository.run(['config', '--add', `remote.${name}.url`, url]);
      }
    }
    const { runner, calls } = countingRunner();
    const choice = await chooseRemote(runner, { root: repository.root }, HOSTS);
    return { choice: choice.ok ? choice.value : choice.error, calls };
  };

  it.each<[string, Record<string, string | string[]>, object]>([
    [
      'upstream before origin',
      { origin: github('fork'), upstream: github('o'), a: github('a') },
      chosen('upstream', 'o'),
    ],
    [
      'upstream that is origin too',
      { origin: github('O'), upstream: github('o') },
      chosen('upstream', 'o', true),
    ],
    [
      'origin before others',
      { a: github('a'), origin: github('o') },
      chosen('origin', 'o', true),
    ],
    [
      'origin when upstream is on another host',
      { upstream: 'https://gitlab.com/o/r.git', origin: github('o') },
      chosen('origin', 'o', true),
    ],
    ['the only one', { 'a.b': github('o') }, chosen('a.b', 'o')],
    [
      'the first of two that name one repository, by its first address',
      { a: [github('o'), github('x')], b: github('O') },
      chosen('a', 'o'),
    ],
    [
      'upstream, which is not the repository of that name on another host',
      { origin: 'https://ghe.example/o/r.git', upstream: github('o') },
      chosen('upstream', 'o'),
    ],
    [
      'the only one on a supported host',
      { origin: 'https://gitlab.com/o/r.git', mirror: github('o') },
      chosen('mirror', 'o'),
    ],
    [
      'none of two others',
      { a: github('a'), b: github('b') },
      { kind: 'none', reason: 'remote-undecided' },
    ],
    [
      'an alias before a foreign host',
      { origin: 'https://gitlab.com/o/r.git', work: 'git@work:o/r.git' },
      { kind: 'none', reason: 'host-undecided', host: 'work' },
    ],
    [
      'a foreign host',
      { origin: 'https://gitlab.com/o/r.git', local: '/srv/r' },
      { kind: 'none', reason: 'unsupported-host', host: 'gitlab.com' },
    ],
    [
      'a local path',
      { origin: '/srv/r' },
      { kind: 'none', reason: 'no-github-remote' },
    ],
    ['no remote', {}, { kind: 'none', reason: 'no-github-remote' }],
  ])('chooses %s', async (_, remotes, expected) => {
    expect((await choiceFor(remotes)).choice).toEqual(expected);
  });

  it('reads no more remotes than the choice needs, in background calls', async () => {
    const others = Object.fromEntries(
      Array.from({ length: 5 }, (_, n) => [`fork${n}`, github(`f${n}`)]),
    );
    const read = async (remotes: Record<string, string | string[]>) =>
      (await choiceFor(remotes)).calls.slice(1).map((call) => call.at(-1));
    expect(await read({ ...others, origin: github('o') })).toEqual(['origin']);
    repository?.dispose();
    expect(await read({ a: [github('o'), github('x')] })).toEqual(['a']);
    repository?.dispose();
    expect(await read(others)).toEqual(['fork0', 'fork1']);
    const inner = testRunner();
    const background: unknown[] = [];
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        background.push(options?.background);
        return inner.run(wt, args, options);
      },
    };
    await chooseRemote(runner, { root: repository?.root ?? '' }, HOSTS);
    expect(background).toEqual([true, true, true]);
  });

  it('gives the failure of git, also when a later remote could answer', async () => {
    const missing = { root: '/nonexistent-plumbline-folder' };
    expect((await chooseRemote(testRunner(), missing, HOSTS)).ok).toBe(false);
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: async (wt, args, options) =>
        args.at(-1) === 'upstream'
          ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
          : inner.run(wt, args, options),
    };
    await choiceFor({ upstream: github('u'), origin: github('o') });
    const wt = { root: repository?.root ?? '' };
    expect((await chooseRemote(runner, wt, HOSTS)).ok).toBe(false);
  });
});

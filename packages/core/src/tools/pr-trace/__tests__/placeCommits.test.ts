// filid:contract AC-pr-trace-placement
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  countingRunner,
  testRunner,
} from '#core/__tests__/helpers/countingRunner';
import type { GitRunner, Sha } from '#core/tools/git';
import { createReach } from '../lib/reach/createReach';
import { placeCommits } from '../lib/remote/placeCommits';
import { historyFixture, skewedHistory } from './helpers/historyFixture';

const HOSTS = { enterpriseHosts: [], sshHostAliases: {} };
const github = (owner: string) => `https://github.com/${owner}/r.git`;
const NOWHERE = { kind: 'none', reason: 'not-on-remote' };

describe('the remote asked about a commit', () => {
  let history: ReturnType<typeof historyFixture>;
  beforeEach(() => (history = historyFixture()));
  afterEach(() => history.dispose());

  const remotes = (urls: Record<string, string>) =>
    Object.entries(urls).forEach(([name, url]) =>
      history.repository.run(['config', `remote.${name}.url`, url]),
    );
  const setRef = (name: string, id: Sha) =>
    history.repository.run(['update-ref', `refs/remotes/${name}`, id]);
  const place = async (commits: Sha[], runner: GitRunner = testRunner()) => {
    const reach = createReach(runner);
    const { wt } = history;
    const placed = await placeCommits(
      { runner, reach, wt, hosts: HOSTS },
      commits,
    );
    return placed.ok ? placed.value : placed.error;
  };
  /** The remote, or the reason and the host, for each group, with its commits. */
  const summary = async (commits: Sha[]) => {
    const placed = await place(commits);
    return Array.isArray(placed)
      ? placed.map(({ choice, commits: own }) => [
          choice.remote ?? choice.reason,
          choice.host ?? choice.repository?.owner,
          own,
        ])
      : placed;
  };

  it('is the fork for a commit that only the fork contains', async () => {
    remotes({ origin: github('fork'), upstream: github('up') });
    const shared = history.repository.head();
    setRef('upstream/main', shared);
    const inFork = history.commit('Merged in the fork (#5)');
    setRef('origin/main', inFork);
    const local = history.commit('Not pushed');
    expect(await summary([local, inFork, shared])).toEqual([
      ['not-on-remote', undefined, [local]],
      ['origin', 'fork', [inFork]],
      ['upstream', 'up', [shared]],
    ]);
  });

  it('is the fork for every pushed commit when it is the only remote', async () => {
    remotes({ origin: github('fork') });
    const old = history.repository.head();
    const pushed = history.commit('From the upstream (#1234)');
    setRef('origin/main', pushed);
    expect(await place([old, pushed])).toEqual([
      {
        choice: {
          kind: 'chosen',
          remote: 'origin',
          sameAsOrigin: true,
          repository: {
            host: 'github.com',
            kind: 'github',
            owner: 'fork',
            repo: 'r',
          },
        },
        commits: [old, pushed],
      },
    ]);
  });

  it('is the upstream for a commit of its whose clock ran ahead', async () => {
    remotes({ origin: github('fork'), upstream: github('up') });
    const { early, tip } = skewedHistory(history.repository, 'upstream/main');
    setRef('origin/main', tip);
    expect(await summary([early])).toEqual([['upstream', 'up', [early]]]);
  });

  it('tells whether origin is the same repository', async () => {
    remotes({ origin: github('UP'), upstream: github('up') });
    const pushed = history.repository.head();
    setRef('upstream/main', pushed);
    expect(await place([pushed])).toMatchObject([
      { choice: { remote: 'upstream', sameAsOrigin: true } },
    ]);
  });

  it('is another remote when one repository contains the commit, else undecided', async () => {
    remotes({
      origin: github('o'),
      ann: github('ann'),
      bob: github('bob'),
      bob2: github('Bob'),
    });
    const both = history.repository.head();
    const one = history.commit('On two remotes of one repository');
    setRef('ann/x', both);
    setRef('bob/x', one);
    setRef('bob2/x', one);
    expect(await summary([both, one])).toEqual([
      ['remote-undecided', undefined, [both]],
      ['bob', 'bob', [one]],
    ]);
  });

  it.each([
    ['https://gitlab.example/o/r.git', 'unsupported-host', 'gitlab.example'],
    ['git@work:o/r.git', 'host-undecided', 'work'],
    ['/srv/r', 'no-github-remote', undefined],
  ])('is none for a commit only %s contains', async (url, reason, host) => {
    remotes({ upstream: github('up'), origin: url });
    const pushed = history.repository.head();
    setRef('origin/main', pushed);
    expect(await summary([pushed])).toEqual([[reason, host, [pushed]]]);
  });

  it('is origin when the upstream that has the commit too is on another host', async () => {
    remotes({ upstream: 'https://gitlab.example/o/r', origin: github('o') });
    const pushed = history.repository.head();
    setRef('upstream/main', pushed);
    setRef('origin/main', pushed);
    expect(await summary([pushed])).toEqual([['origin', 'o', [pushed]]]);
  });

  it('is none for a commit that only a removed remote contains', async () => {
    remotes({ origin: github('o') });
    const pushed = history.repository.head();
    setRef('gone/main', pushed);
    expect(await summary([pushed])).toEqual([
      ['no-github-remote', undefined, [pushed]],
    ]);
  });

  it('is the first choice for all without any remote-tracking reference', async () => {
    const commits = [history.repository.head(), history.commit('Second')];
    expect(await summary(commits)).toEqual([
      ['no-github-remote', undefined, commits],
    ]);
    remotes({ origin: github('fork'), upstream: github('up') });
    expect(await summary(commits)).toEqual([['upstream', 'up', commits]]);
    expect(await place(commits)).toMatchObject([
      { choice: { byAddressOnly: true } },
    ]);
    const file = path.join(history.wt.gitDir, 'refs/remotes/origin/lost');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${'d'.repeat(40)}\n`);
    const background: unknown[] = [];
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        background.push(options?.background);
        return inner.run(wt, args, options);
      },
    };
    expect(await place(commits, runner)).toMatchObject([
      { choice: { remote: 'upstream' }, commits },
    ]);
    expect(new Set(background)).toEqual(new Set([true]));
  });

  it('is none for a commit on no remote branch, whatever the others are', async () => {
    remotes({ origin: github('o') });
    setRef('origin/main', history.repository.head());
    const local = history.commit('Not pushed');
    expect(await place([local])).toEqual([
      { choice: NOWHERE, commits: [local] },
    ]);
  });

  it('makes no more calls than it needs', async () => {
    remotes({
      a: github('a'),
      b: github('b'),
      origin: github('fork'),
      upstream: github('up'),
    });
    const pushed = history.repository.head();
    setRef('upstream/main', pushed);
    const local = history.commit('Not pushed');
    const { runner, calls } = countingRunner();
    await place([pushed, local], runner);
    expect(calls.flat()).not.toContain('-1');
    const read = calls.filter(([, name]) => name === 'remote');
    expect(read.map((call) => call.at(-1)).sort()).toEqual([
      'origin',
      'upstream',
    ]);
  });

  it('gives the failure of any call', async () => {
    remotes({ origin: github('o') });
    const pushed = history.repository.head();
    setRef('origin/main', pushed);
    const inner = testRunner();
    const local = history.commit('Not pushed');
    for (const [failing, asked] of [
      ['--not', pushed],
      ['--remotes=origin', pushed],
      ['config', pushed],
      ['remote', pushed],
      ['-1', local],
    ] as const) {
      const runner: GitRunner = {
        ...inner,
        run: async (wt, args, options) =>
          args.includes(failing)
            ? { ok: false, error: { kind: 'killed', signal: 'SIGKILL' } }
            : inner.run(wt, args, options),
      };
      expect(await place([asked], runner), failing).toMatchObject({
        kind: 'killed',
      });
    }
  });

  it('can be cancelled in every call', async () => {
    remotes({ origin: github('o') });
    const pushed = history.repository.head();
    setRef('origin/main', pushed);
    const local = history.commit('Not pushed');
    const signals: unknown[] = [];
    const inner = testRunner();
    const runner: GitRunner = {
      ...inner,
      run: (wt, args, options) => {
        signals.push(options?.signal);
        return inner.run(wt, args, options);
      },
      stream: (wt, args, options) => {
        signals.push(options?.signal);
        return inner.stream(wt, args, options);
      },
    };
    const { signal } = new AbortController();
    const reach = createReach(runner);
    const { wt } = history;
    for (const commits of [[pushed, local], [local]]) {
      await placeCommits({ runner, reach, wt, hosts: HOSTS }, commits, signal);
    }
    expect(signals.length).toBeGreaterThan(5);
    expect(signals.every((one) => one === signal)).toBe(true);
  });
});

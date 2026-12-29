import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { MemoryPlan } from '../types';
import { madeHistory } from './madeHistory';

const COMMITS = 12_000;
/** The files that are opened in turn; enough for a new one each time, as what is kept of a commit grows with new ones only. */
const FILES = 600;
const TEXT = /\.(c|cc|go|java|js|json|kt|md|mjs|py|rs|swift|ts|tsx|txt)$/;
const LEAST_BYTES = 1_000;
const MOST_BYTES = 100_000;
/** The commits that stand for the head of a pull request, and how many files one may have. */
const PULLS = 12;
const PULL_FILES = { least: 2, most: 150 };
/** How far the other branch is behind. */
const BEHIND = 30;
const SIDE = 'plumbline-side';

/** Takes some of a list, evenly from its beginning to its end. */
const evenly = <T>(all: readonly T[], most: number): readonly T[] =>
  all.filter((_, at) => at % Math.max(1, Math.ceil(all.length / most)) === 0);

/**
 * Makes the repository in which the window works, with a server beside it that stands for the one on GitHub.
 * @param folder - An empty one, in which both are made.
 * @param env - The environment for git, without the settings of this machine.
 * @param source - A repository on this machine that is copied, and only read; without one a history is made up.
 */
export function prepareRepository(
  folder: string,
  env: NodeJS.ProcessEnv,
  source?: string,
): MemoryPlan {
  const root = path.join(folder, 'repo');
  const server = path.join(folder, 'server.git');
  const git = (args: readonly string[], input?: string, cwd = root) => {
    const ended = spawnSync('git', ['-c', 'maintenance.auto=false', ...args], {
      ...{ cwd, env, input, encoding: 'utf8', maxBuffer: 1 << 28 },
    });
    if (ended.status !== 0) {
      throw new Error(`git ${args[0]} failed: ${ended.stderr}`);
    }
    return ended.stdout.trim();
  };
  if (source === undefined) {
    fs.mkdirSync(root);
    git(['init', '-q', '-b', 'main']);
    git(['fast-import', '--quiet'], [...madeHistory(COMMITS)].join(''));
    git(['checkout', '-q', 'main']);
  } else {
    // Hard links would share the files with the source, whose times git may set.
    git(
      ['clone', '-q', '--no-hardlinks', path.resolve(source), root],
      undefined,
      folder,
    );
  }
  const main = git(['symbolic-ref', '--short', 'HEAD']);
  git(['clone', '-q', '--bare', '--shared', root, server], undefined, folder);
  const ssh = path.join(folder, 'ssh.sh');
  fs.writeFileSync(ssh, `#!/bin/sh\nexec git upload-pack '${server}'\n`);
  const back = git(['rev-list', '--first-parent', `-n${BEHIND + 1}`, 'HEAD']);
  git(['branch', SIDE, back.split('\n').at(-1) ?? 'HEAD']);
  for (const [name, value] of [
    // Nothing leads to where the copy came from.
    ...[['remote.origin.url', 'git@github.com:o/r.git']],
    ...[['core.sshCommand', `sh '${ssh}'`]],
    ...[['ssh.variant', 'simple']],
    ...[['user.name', 'Synthetic Author']],
    ...[['user.email', 'author@example.invalid']],
    ...[['commit.gpgsign', 'false']],
  ] as const) {
    git(['config', name ?? '', value ?? '']);
  }
  const files = git(['ls-files', '-z'])
    .split('\0')
    .filter((name) => TEXT.test(name))
    .filter((name) => {
      const { size } = fs.lstatSync(path.join(root, name));
      return size >= LEAST_BYTES && size <= MOST_BYTES;
    });
  const told = git([
    ...['log', '--first-parent', '-n400', '--shortstat', '-m'],
    '--format=%x00%H %P',
  ]).split('\0');
  const pulls = told
    .flatMap((one, at) => {
      const [, head, base] = /^(\w+) (\w+)/.exec(one) ?? [];
      const count = (word: string) =>
        Number(new RegExp(`(\\d+) ${word}`).exec(one)?.[1] ?? 0);
      const changed = count('file');
      return head === undefined ||
        base === undefined ||
        changed < PULL_FILES.least ||
        changed > PULL_FILES.most
        ? []
        : [
            {
              ...{ number: 1_000 + at, head, base, files: changed },
              additions: count('insertion'),
              deletions: count('deletion'),
            },
          ];
    })
    .slice(0, PULLS);
  for (const { head, number } of pulls) {
    git(['update-ref', `refs/pull/${number}/head`, head], undefined, server);
  }
  return { root, files: evenly(files, FILES), side: SIDE, main, pulls };
}

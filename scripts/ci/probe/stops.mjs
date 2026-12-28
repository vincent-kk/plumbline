import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  endByForce,
  isGit,
  IS_WINDOWS,
  listProcesses,
  startedSince,
  treeOf,
} from './processList.mjs';
import { makeRepository, waitForFile } from './repository.mjs';

/** How long a git may take to end after a stop. */
const END_MS = 8_000;
const WAIT = ': > hook-waits\nsleep 120';

/** Each makes a repository whose git waits in a hook, and names the arguments that lead there. */
const CASES = {
  'commit, pre-commit waits': (repository) => {
    fs.writeFileSync(path.join(repository.root, 'one.txt'), 'two\n');
    repository.run('add', 'one.txt');
    repository.hook('pre-commit', WAIT);
    return ['commit', '-m', 'Two'];
  },
  'commit -a, pre-commit waits': (repository) => {
    fs.writeFileSync(path.join(repository.root, 'one.txt'), 'two\n');
    repository.hook('pre-commit', WAIT);
    return ['commit', '-a', '-m', 'Two'];
  },
  'rebase, prepare-commit-msg waits at the second of three': ({
    run,
    save,
    hook,
  }) => {
    run('switch', '-q', '-c', 'topic');
    ['a.txt', 'b.txt', 'c.txt'].forEach((name) => save(name, name));
    run('switch', '-q', 'main');
    save('two.txt', 'two\n');
    run('switch', '-q', 'topic');
    hook(
      'prepare-commit-msg',
      `if [ -e first-done ]; then ${WAIT.replace('\n', '; ')}; fi\n: > first-done`,
    );
    return ['rebase', 'main'];
  },
  'push, pre-push waits': ({ root, run, hook }) => {
    run('init', '-q', '--bare', 'other.git');
    run('remote', 'add', 'origin', path.join(root, 'other.git'));
    hook('pre-push', WAIT);
    return ['push', 'origin', 'main'];
  },
  'push, pre-receive of the other side waits': ({ root, run, hook }) => {
    const other = path.join(root, 'other.git');
    run('init', '-q', '--bare', 'other.git');
    run('remote', 'add', 'origin', other);
    hook(
      'pre-receive',
      `: > "${root.replaceAll('\\', '/')}/hook-waits"\nsleep 120`,
      other,
    );
    return ['push', 'origin', 'main'];
  },
};

/** The ways to stop, each of which gets the started process and its tree. */
const WAYS = {
  'the hook alone by force': (_child, tree) => {
    const others = tree.filter((one) => !isGit(one));
    const tops = others.filter(
      ({ parent }) => !others.some(({ pid }) => pid === parent),
    );
    return tops.map(({ pid }) => endByForce(pid, IS_WINDOWS)).join(', ');
  },
  'the whole tree by force': (child) => endByForce(child.pid, true),
  'child.kill()': (child) => String(child.kill()),
};

/** Tells what a repository holds after a stop. */
function leftIn({ root, run }) {
  const names = fs.readdirSync(root, { recursive: true }).map(String);
  const kept = names.filter(
    (name) => name.endsWith('.lock') || /rebase-(?:merge|apply)$/.test(name),
  );
  const tried = (...args) => {
    try {
      return run(...args).replaceAll('\n', ' / ');
    } catch (error) {
      return `refused: ${error.message.trim().replaceAll('\n', ' / ')}`;
    }
  };
  return {
    'locks and half-done': kept.join(' ') || 'none',
    commits: tried('log', '--format=%s', '--all'),
    status: tried('status', '--short', '--branch', '--untracked-files=no'),
    other: fs.existsSync(path.join(root, 'other.git'))
      ? tried('--git-dir=other.git', 'for-each-ref', '--format=%(refname)') ||
        'no reference'
      : undefined,
  };
}

/** Stops a waiting git in each way, and shows how it ended, who is left, and what the repository holds. */
export async function probeStops({ folder, git }) {
  console.log(git);
  let at = 0;
  for (const [named, prepare] of Object.entries(CASES)) {
    for (const [way, stop] of Object.entries(WAYS)) {
      const repository = makeRepository({ folder, git, name: `stop-${at++}` });
      const { root, env } = repository;
      const args = prepare(repository);
      const before = listProcesses();
      const child = spawn(git, args, {
        ...{ cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] },
        ...{ detached: !IS_WINDOWS, windowsHide: true },
      });
      let said = '';
      [child.stdout, child.stderr].forEach((one) =>
        one.on('data', (text) => (said += text)),
      );
      let end = 'did not end';
      const started = { at: 0 };
      child.once('exit', (code, signal) => {
        end = `ended with ${code ?? signal} after ${Date.now() - started.at} ms`;
      });
      console.log(`\n${named}; stopped: ${way}`);
      try {
        await waitForFile(path.join(root, 'hook-waits'));
        const tree = treeOf(child.pid, listProcesses());
        started.at = Date.now();
        console.log('  answer:', stop(child, tree));
        const until = Date.now() + END_MS;
        while (
          child.exitCode === null &&
          child.signalCode === null &&
          Date.now() < until
        ) {
          await sleep(50);
        }
        await sleep(500);
        const alive = startedSince(before, listProcesses());
        console.log('  git:', end);
        console.log(
          '  still runs:',
          alive.map(({ name }) => path.basename(name)).join(', ') || 'none',
        );
        for (const [name, value] of Object.entries(leftIn(repository))) {
          if (value !== undefined) {
            console.log(`  ${name}: ${value}`);
          }
        }
        console.log('  it said:', JSON.stringify(said));
        alive.forEach(({ pid }) => endByForce(pid));
      } catch (error) {
        console.log(
          '  could not be told:',
          error.message,
          JSON.stringify(said),
        );
        endByForce(child.pid, true);
      }
    }
  }
}

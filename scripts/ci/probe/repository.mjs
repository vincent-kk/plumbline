import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** The environment of every git here: no settings of the machine, and no question. */
export function gitEnvironment(folder) {
  const settings = path.join(folder, 'no-settings');
  fs.writeFileSync(settings, '');
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: settings,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_EDITOR: 'true',
    GIT_AUTHOR_NAME: 'Synthetic Author',
    GIT_AUTHOR_EMAIL: 'author@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic Committer',
    GIT_COMMITTER_EMAIL: 'committer@example.invalid',
  };
}

/**
 * Makes a repository with one commit on `main`.
 * @returns Its folder, `run` which gives what git printed or throws, and `hook` which writes one.
 */
export function makeRepository({ folder, git, name }) {
  const root = path.join(folder, name);
  const env = gitEnvironment(folder);
  fs.mkdirSync(root, { recursive: true });
  const run = (...args) => {
    const { status, stdout, stderr, error } = spawnSync(git, args, {
      cwd: root,
      env,
      encoding: 'utf8',
    });
    if (status !== 0) {
      throw new Error(`git ${args.join(' ')}: ${error ?? stderr}`);
    }
    return stdout.trimEnd();
  };
  const save = (file, text) => {
    fs.writeFileSync(path.join(root, file), text);
    run('add', file);
    run('commit', '-q', '-m', `Write ${file}`);
  };
  const hook = (named, body, gitFolder = path.join(root, '.git')) => {
    const file = path.join(gitFolder, 'hooks', named);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  };
  run('init', '-q', '-b', 'main');
  save('one.txt', 'one\n');
  return { root, env, run, save, hook };
}

/** Waits until a file is there. */
export async function waitForFile(file, limitMs = 20_000) {
  const until = Date.now() + limitMs;
  while (!fs.existsSync(file)) {
    if (Date.now() > until) {
      throw new Error(`${path.basename(file)} did not come in ${limitMs} ms`);
    }
    await new Promise((done) => setTimeout(done, 50));
  }
}

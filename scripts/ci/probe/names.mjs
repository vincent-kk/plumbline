import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { gitEnvironment, makeRepository } from './repository.mjs';

/** Prints how the system and git name things, and whether git takes the null device by its name of Unix. */
export function probeNames({ folder, gits, usual }) {
  console.log(
    `${os.platform()} ${os.release()} ${os.arch()}, node ${process.version}`,
  );
  for (const git of gits) {
    const say = (...args) =>
      spawnSync(git, args, { encoding: 'utf8' }).stdout?.trim();
    console.log(
      `${git}: ${say('--version')}, programs in ${say('--exec-path')}`,
    );
  }
  console.log('asked below:', usual);
  console.log(
    'variable of the search path:',
    Object.keys(process.env).filter((name) => /^path$/i.test(name)),
  );
  console.log('PATHEXT:', process.env.PATHEXT);
  console.log('LOCALAPPDATA:', process.env.LOCALAPPDATA);
  console.log('temporary folder:', os.tmpdir());
  console.log('  its real path:', fs.realpathSync(os.tmpdir()));
  console.log('  by the system:', fs.realpathSync.native(os.tmpdir()));

  const { root, run } = makeRepository({
    folder,
    git: usual,
    name: 'names 이름',
  });
  run('worktree', 'add', '-q', path.join(folder, 'names-second'));
  console.log('\nNode:', root);
  for (const args of [
    ['rev-parse', '--show-toplevel'],
    ['rev-parse', '--absolute-git-dir'],
    ['rev-parse', '--path-format=absolute', '--git-common-dir'],
    ['worktree', 'list', '--porcelain'],
  ]) {
    console.log(
      `git ${args.join(' ')}: ${run(...args).replaceAll('\n', ' / ')}`,
    );
  }

  console.log('');
  fs.writeFileSync(path.join(root, 'one.txt'), 'other\n');
  const env = gitEnvironment(folder);
  for (const [name, value] of [
    ['/dev/null', '/dev/null'],
    ['os.devNull', os.devNull],
  ]) {
    const ask = (args, more = {}) => {
      const { status, stdout, stderr } = spawnSync(usual, args, {
        ...{ cwd: root, encoding: 'utf8' },
        env: { ...env, ...more },
      });
      return `${status}, ${stdout.length} letters${stderr && `, ${stderr.trim()}`}`;
    };
    console.log(
      `GIT_CONFIG_GLOBAL=${name}: ${ask(['config', '--global', '--list'], { GIT_CONFIG_GLOBAL: value })}`,
    );
    console.log(`diff -O${name}: ${ask(['diff', `-O${value}`])}`);
    console.log(
      `diff --no-index ${name}: ${ask(['diff', '--no-index', value, 'one.txt'])}`,
    );
  }
}

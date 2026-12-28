import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeRepository } from './repository.mjs';

const HEAR_MS = 1_500;

/** Tells what a watch of `.git` with all below it hears, and whether the watched folder can be renamed. */
export async function probeWatch({ folder, git }) {
  const { root, run } = makeRepository({ folder, git, name: 'watched' });
  let heard = [];
  const watcher = fs.watch(
    path.join(root, '.git'),
    { recursive: true },
    (kind, name) => heard.push(`${kind} ${name}`),
  );
  watcher.on('error', (error) => heard.push(`error ${error.code}`));
  await sleep(HEAR_MS);
  for (const args of [
    ['update-ref', 'refs/heads/a/b/c', 'HEAD'],
    ['update-ref', 'refs/heads/a/b/d', 'HEAD'],
    ['pack-refs', '--all'],
    ['update-ref', 'refs/heads/e/f/g', 'HEAD'],
  ]) {
    heard = [];
    run(...args);
    await sleep(HEAR_MS);
    console.log(
      `git ${args.join(' ')}: ${[...new Set(heard)].join(', ') || 'nothing heard'}`,
    );
  }
  try {
    fs.renameSync(root, `${root}-moved`);
    console.log('rename of the repository while it is watched: done');
  } catch (error) {
    console.log('rename of the repository while it is watched:', error.code);
  }
  watcher.close();
}

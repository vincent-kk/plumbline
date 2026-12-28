import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { makeRepository } from './repository.mjs';

const TIMES = 20;

/** Starts a program without waiting on this thread, as the product does, and gives how long it took. */
const run = (program, args, options) =>
  new Promise((done, fail) => {
    const started = performance.now();
    const child = spawn(program, args, {
      ...{ ...options, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
    });
    child.stdout.resume();
    child.stderr.resume();
    child.once('error', fail);
    child.once('close', () => done(performance.now() - started));
  });

const told = (values) => {
  const sorted = values.toSorted((one, other) => one - other);
  const [least, median, most] = [0, Math.floor(sorted.length / 2), -1].map(
    (at) => sorted.at(at).toFixed(0),
  );
  return `median ${median} ms, from ${least} to ${most}`;
};

/** Tells what one start costs: of each git by itself and four beside each other, and of Node, to compare with. */
export async function probeStarts({ folder, gits }) {
  const programs = [
    ...gits.flatMap((git) => [
      [git, ['version']],
      [git, ['rev-parse', 'HEAD']],
    ]),
    [process.execPath, ['-e', '0']],
  ];
  const { root: cwd, env } = makeRepository({
    folder,
    git: gits[0],
    name: 'starts',
  });
  for (const [program, args] of programs) {
    // The first start reads the program from the disk.
    const first = await run(program, args, { cwd, env });
    const alone = [];
    for (let time = 0; time < TIMES; time++) {
      alone.push(await run(program, args, { cwd, env }));
    }
    const beside = [];
    for (let time = 0; time < TIMES / 4; time++) {
      const four = [1, 2, 3, 4].map(() => run(program, args, { cwd, env }));
      beside.push(...(await Promise.all(four)));
    }
    console.log(`${program} ${args.join(' ')}`);
    console.log(
      `  first ${first.toFixed(0)} ms; alone ${told(alone)}; four at once ${told(beside)}`,
    );
  }
}

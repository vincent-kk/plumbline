import { spawnSync } from 'node:child_process';
import { mulberry32, sample, SEED } from '../../verify/samples/seededSample';

/** A repository to measure on, and files that are checked out in it. */
export interface MeasuredCopy {
  readonly root: string;
  /** Relative to the root. */
  readonly files: readonly string[];
  readonly environment: NodeJS.ProcessEnv;
}

/** Files whose code can have lenses. */
const CODE = /\.(?:tsx?|jsx?|py|go|java|rs|c|cpp)$/;

/**
 * Makes a copy that shares the objects of a repository, with some files in its working tree, the same ones each time.
 * @param count - How many files.
 */
export function copyRepository(
  source: string,
  root: string,
  count: number,
): MeasuredCopy {
  const environment = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  const git = (...args: string[]) => {
    const { status, stdout } = spawnSync('git', args, {
      env: environment,
      maxBuffer: 1 << 28,
    });
    if (status !== 0) {
      throw new Error(`git ${args[0]} exited ${status}`);
    }
    return stdout.toString();
  };
  git('clone', '-q', '--shared', '--no-checkout', source, root);
  const inCopy = (...args: string[]) => git('-C', root, ...args);
  inCopy('read-tree', 'HEAD');
  const all = inCopy('ls-files', '-z').split('\0');
  const code = all.filter((name) => CODE.test(name));
  const files = sample(code, count, mulberry32(SEED));
  inCopy('checkout-index', '-f', '-u', '--', ...files);
  return { root, files, environment };
}

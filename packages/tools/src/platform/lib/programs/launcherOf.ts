import * as fs from 'node:fs';
import { START_FAILURE } from '../../constants/startFailure';
import type { Launcher, StartFailure } from '../../types/launcher';
import type { Environment, SystemKind } from '../../types/systemKind';
import { findProgram } from './findProgram';
import { isBareName } from './isBareName';
import { readShim } from './shim/readShim';

/** A text that only `cmd.exe` can run. */
const SHIM = /\.(?:cmd|bat)$/i;

/**
 * Tells how to start a program without a shell. Windows starts no `.cmd`, which is what npm and pnpm install, and
 * `cmd.exe` would change empty arguments and signs such as `*`. So the program that the `.cmd` starts is read out of it.
 * @param file - A bare name or a path.
 * @param env - The environment in which it will run.
 * @returns The file as it is on macOS and Linux, whose own search gives the failures. On Windows never a bare name: the
 *   system would look for it in the working folder first. The failure has the code that a start would end with: that of a missing
 *   program, or that of a `.cmd` which starts no script of Node and no `.exe`.
 */
export function launcherOf(
  file: string,
  env: Environment,
  kind: SystemKind,
): Launcher | StartFailure {
  if (kind !== 'windows') {
    return { file, args: [] };
  }
  const found = isBareName(file) ? findProgram(file, env, kind) : file;
  if (found === undefined) {
    return { failure: START_FAILURE.missing };
  }
  if (!SHIM.test(found)) {
    return { file: found, args: [] };
  }
  let text: string;
  try {
    text = fs.readFileSync(found, 'utf8');
  } catch {
    return { failure: START_FAILURE.missing };
  }
  return readShim(text, found, () => findProgram('node', env, kind));
}

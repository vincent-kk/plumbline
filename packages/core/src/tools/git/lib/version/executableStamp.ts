import * as fs from 'node:fs';
import {
  findProgram,
  isBareName,
  type Environment,
  type SystemKind,
} from '#core/tools/platform';
import { outlivingGit } from '../process/outlivingGit';

/**
 * Identifies the git executable a process start would run: the file `gitPath` names, or for a bare name the one that
 * the search path has for it, as its path, inode, size and modification time. A changed stamp means another or a
 * replaced git.
 * @param gitPath - The runner's executable, a bare name or a path.
 * @param env - The scrubbed environment, whose search path counts.
 * @returns The stamp, or `undefined` when no such file is found; never throws.
 */
export function executableStamp(
  gitPath: string,
  env: Environment,
  kind: SystemKind,
): string | undefined {
  const file = isBareName(gitPath) ? findProgram(gitPath, env, kind) : gitPath;
  return file === undefined ? undefined : stampOf(outlivingGit(file, kind));
}

/** The stamp of one executable regular file, or `undefined`. */
function stampOf(file: string): string | undefined {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    const stat = fs.statSync(file);
    return stat.isFile()
      ? `${file}:${stat.ino}:${stat.size}:${stat.mtimeMs}`
      : undefined;
  } catch {
    return undefined;
  }
}

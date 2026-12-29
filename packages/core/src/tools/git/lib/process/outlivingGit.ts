import * as fs from 'node:fs';
import * as path from 'node:path';
import type { SystemKind } from '#core/tools/platform';

/** The true git of an installation of Git for Windows; its folder has another name for each way it was built. */
const TRUE_GIT =
  /^(.+)[\\/][^\\/]+[\\/](?:bin|libexec[\\/]git-core)[\\/]git\.exe$/i;

/**
 * Gives the git that goes on when this process is gone. Windows ends with it each program that it started itself, but none that such a
 * program started. `cmd\git.exe` of Git for Windows starts the true one and waits for it. The search path has the true one
 * first in a window that was opened from the shell of Git, and a rebase would be cut there.
 * @param file - The whole path of the git that was found.
 * @returns The one in `cmd` of the same installation, or the found one where there is none.
 */
export function outlivingGit(file: string, kind: SystemKind): string {
  const root = kind === 'windows' ? TRUE_GIT.exec(file)?.[1] : undefined;
  if (root === undefined) {
    return file;
  }
  const wrapper = path.join(root, 'cmd', 'git.exe');
  return fs.existsSync(wrapper) ? wrapper : file;
}

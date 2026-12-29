import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { systemKind } from '@plumbline/tools/platform';
import type { RepoWorktree } from '@plumbline/tools/repo';

const FOLDER = 'hooks';

/**
 * Names the hooks that git would start.
 * @param hooksPath - `core.hooksPath`, from the top of the worktree when it is relative.
 * @param kind - The system. On Windows git starts `pre-commit.exe` too, and asks of neither whether it may be started.
 */
export async function readHooks(
  { root, commonDir }: RepoWorktree,
  hooksPath: string | undefined,
  names: readonly string[],
  kind = systemKind(),
): Promise<readonly string[]> {
  const folder =
    hooksPath === undefined
      ? path.join(commonDir, FOLDER)
      : path.resolve(root, hooksPath);
  const endings = kind === 'windows' ? ['', '.exe'] : [''];
  const isThere = (file: string) =>
    fs.access(path.join(folder, file), fs.constants.X_OK).then(
      () => true,
      () => false,
    );
  const runs = await Promise.all(
    names.map((name) =>
      Promise.all(endings.map((ending) => isThere(name + ending))),
    ),
  );
  return names.filter((_, at) => runs[at]?.includes(true));
}

import * as path from 'node:path';
import type { Result } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { Session } from '../../types/session';
import { failureOf } from '../failures/failureOf';

/** Any name of a file in the folder; it need not be there, since git is asked about its folder. */
const ANY_FILE = 'any';

/** Finds the repository that a folder is in, or gives a sentence that says why there is none. */
export async function findWorktree(
  { locator }: Pick<Session, 'locator'>,
  folder: string,
): Promise<Result<RepoWorktree, string>> {
  const found = await locator.locate(path.join(folder, ANY_FILE));
  if (!found.ok) {
    return { ok: false, error: failureOf(found.error) };
  }
  return found.value === undefined
    ? { ok: false, error: `${folder} is in no git repository.` }
    : { ok: true, value: found.value.worktree };
}

import {
  GIT_OPTION,
  GIT_SUBCOMMAND,
  type GitRunner,
  type Sha,
} from '#core/tools/git';
import type { RepoWorktree } from '#core/tools/repo';

/** Lists only what the index has under another name than a commit, as a kind and both paths. */
const STAGED_RENAMES = ['--cached', '--name-status', '--diff-filter=R'];

/**
 * Finds the name that a file has in a commit while its new one is only staged.
 * @param options - As for every call of the list that asks.
 * @returns The old path; nothing for a file that is new or not staged, and when git cannot tell.
 */
export async function readStagedSource(
  runner: GitRunner,
  wt: RepoWorktree,
  head: Sha,
  path: Uint8Array,
  options: { readonly signal?: AbortSignal; readonly background?: boolean },
): Promise<Uint8Array | undefined> {
  const { detectMoves, nulTerminated } = GIT_OPTION;
  const args = [...STAGED_RENAMES, detectMoves, nulTerminated, head];
  const read = await runner.run(wt, [GIT_SUBCOMMAND.diff, ...args], options);
  if (!read.ok) {
    return undefined;
  }
  // Paths are bytes, each of which is one letter here.
  const fields = Buffer.from(read.value).toString('latin1').split('\0');
  // It is no old path of another file, since the commit does not know it.
  const at = fields.indexOf(Buffer.from(path).toString('latin1'));
  const source = fields[at - 1];
  return source === undefined ? undefined : Buffer.from(source, 'latin1');
}

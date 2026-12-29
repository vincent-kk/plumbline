import {
  fieldsForm,
  GIT_OPTION,
  GIT_SUBCOMMAND,
  readRecords,
  type GitError,
  type GitRunner,
  type Result,
  type Sha,
  type Worktree,
} from '#core/tools/git';
import type { CommitInBase } from '../../types/commitInBase';
import type { DescendantGraph } from '../../types/localAnswer';

/** Keeps only the commits between both ends of the range that descend from its start. */
const ANCESTRY_PATH = '--ancestry-path';

/** Prints the id, the parents and the title. */
const FORM = fieldsForm(['%H', '%P', '%s']);

/**
 * Reads the descendants of `commit` up to `base` in one background call, which walks all
 * the history between them.
 * @returns The descendants by id; empty when `base` does not contain `commit`.
 */
export async function readDescendants(
  runner: GitRunner,
  wt: Worktree,
  { commit, base }: CommitInBase,
  signal: AbortSignal | undefined,
): Promise<Result<DescendantGraph, GitError>> {
  const output = await runner.run(
    wt,
    [
      GIT_SUBCOMMAND.log,
      ANCESTRY_PATH,
      GIT_OPTION.encodingUtf8,
      GIT_OPTION.noShowSignature,
      GIT_OPTION.nulTerminated,
      FORM.option,
      `${commit}..${base}`,
    ],
    { background: true, signal },
  );
  if (!output.ok) {
    return output;
  }
  const graph = new Map<Sha, { parents: readonly Sha[]; title: string }>();
  for (const record of readRecords(output.value, FORM.count)) {
    const [id = '', parents = '', title = ''] = record;
    graph.set(id, { parents: parents.split(' '), title });
  }
  return { ok: true, value: graph };
}

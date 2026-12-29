import type { GitError, GitRunner, Result } from '@plumbline/tools/git';
import { listRemotes } from '@plumbline/tools/github';
import type { RepoWorktree } from '@plumbline/tools/repo';
import { HEAD_REF, REF_FOLDER, STASH_REF } from '../../constants/refFolders';
import type { GraphRefs } from '../../types/graphRefs';
import { findBrokenRefs } from './findBrokenRefs';
import { readHeadOf } from './readHeadOf';
import { readRefRows } from './readRefRows';
import { readStashes } from './readStashes';
import { localBranchesOf, remoteBranchesOf } from './utils/branchesOf';
import { lostStashes } from './utils/lostStashes';
import { tagsOf } from './utils/tagsOf';

/**
 * Reads the references the graph draws, in background calls. One reads them all, and the remotes are read beside it,
 * since most repositories have some; the stash and `HEAD` are asked for only when it shows that there is something to ask.
 * @returns The references with the names of those that could not be read, or the failure of a call.
 */
export async function readGraphRefs(
  runner: GitRunner,
  wt: RepoWorktree,
  signal?: AbortSignal,
): Promise<Result<GraphRefs, GitError>> {
  const [listed, listedRemotes] = await Promise.all([
    readRefRows(runner, wt, signal),
    listRemotes(runner, wt, signal),
  ]);
  if (!listed.ok) {
    return listed;
  }
  const { rows, leftOut } = listed.value;
  const known = new Set([...rows.map(({ ref }) => ref), ...leftOut]);
  const has = (folder: string) =>
    rows.some(({ ref }) => ref.startsWith(folder));
  const none = { ok: true, value: [] } as const;
  const branches = localBranchesOf(rows);
  const headRow = rows.find(({ isHead }) => isHead === '*');
  // Without a branch of theirs it does not matter whether they could be read.
  const remotes = has(REF_FOLDER.remoteBranches) ? listedRemotes : none;
  const [stashes, broken] = await Promise.all([
    has(STASH_REF) ? readStashes(runner, wt, signal) : none,
    findBrokenRefs(wt.commonDir, known),
  ]);
  if (!remotes.ok) {
    return remotes;
  }
  if (!stashes.ok) {
    return stashes;
  }
  // A partial clone has every commit, so a tag that misses its object is one of a file, which the
  // graph never draws.
  const lost = leftOut.filter(
    (ref) => !wt.partialClone || !ref.startsWith(REF_FOLDER.tags),
  );
  const unreadable = [...lost, ...broken, ...lostStashes(stashes.value)];
  const head = await readHeadOf(
    runner,
    wt,
    branches.find(({ ref }) => ref === headRow?.ref),
    unreadable,
    signal,
  );
  if (!head.ok) {
    return head;
  }
  return {
    ok: true,
    value: {
      head: head.value.head,
      branches,
      remoteBranches: remoteBranchesOf(rows, remotes.value),
      tags: tagsOf(rows),
      stashes: stashes.value,
      unreadable: [
        ...unreadable,
        ...(head.value.isLost ? [HEAD_REF] : []),
      ].toSorted(),
    },
  };
}

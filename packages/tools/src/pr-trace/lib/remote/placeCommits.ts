import type { GitError, Result, Sha } from '#tools/git';
import {
  chooseAmong,
  chooseRemote,
  listRemotes,
  orderRemotes,
} from '#tools/github';
import { listBehindEnd } from '#tools/repo';
import {
  IGNORE_BROKEN_REFERENCES,
  REMOTE_REFERENCES,
} from '../../constants/references';
import { NOT_ASKED } from '../../constants/remotes';
import type { Placement } from '../../types/placement';
import { findHolders, type Placing } from './findHolders';
import { hasRemoteReference } from './hasRemoteReference';

/** The commits that one remote is asked about, or that none is for one reason. */
export interface PlacedCommits {
  readonly choice: Placement;
  readonly commits: readonly Sha[];
}

/**
 * Chooses for each commit the remote that is asked about it (card `prt-13`), among those
 * whose remote-tracking references contain it: a fork and its upstream number their pull
 * requests apart, so the wrong one would answer with a foreign number. One that they can have before the end of a shallow clone goes to
 * the remote that the addresses alone name, since GitHub knows whether it was pushed.
 * @param commits - Full ids of commits the repository has, each once.
 * @returns The groups, each commit in one, or the failure of a git call.
 */
export async function placeCommits(
  placing: Placing,
  commits: readonly Sha[],
  signal?: AbortSignal,
): Promise<Result<readonly PlacedCommits[], GitError>> {
  const { hosts, reach, runner, wt } = placing;
  const nowhere = await reach.outside(wt, commits, undefined, signal);
  if (!nowhere.ok) {
    return nowhere;
  }
  if (nowhere.value.length === commits.length) {
    const has = await hasRemoteReference(runner, wt, signal);
    if (!has.ok) {
      return has;
    }
    if (!has.value) {
      const choice = await chooseRemote(runner, wt, hosts, signal);
      return choice.ok
        ? { ok: true, value: [{ choice: choice.value, commits }] }
        : choice;
    }
  }
  const listed = await listRemotes(runner, wt, signal);
  if (!listed.ok) {
    return listed;
  }
  const pushed = commits.filter((commit) => !nowhere.value.includes(commit));
  const names = orderRemotes(listed.value);
  const found = await findHolders(placing, pushed, names, signal);
  if (!found.ok) {
    return found;
  }
  const groups = new Map<string, { choice: Placement; commits: Sha[] }>();
  const add = (choice: Placement, commit: Sha) => {
    const key = JSON.stringify(choice);
    const group = groups.get(key) ?? { choice, commits: [] };
    groups.set(key, group);
    group.commits.push(commit);
  };
  const of = {
    commits: nowhere.value,
    base: [IGNORE_BROKEN_REFERENCES, REMOTE_REFERENCES],
  };
  const hidden = await listBehindEnd(runner, wt, of, signal);
  if (!hidden.ok) {
    return hidden;
  }
  const byAddress =
    hidden.value.length > 0
      ? await chooseRemote(runner, wt, hosts, signal)
      : undefined;
  if (byAddress?.ok === false) {
    return byAddress;
  }
  const none = { kind: 'none', reason: NOT_ASKED.notOnRemote } as const;
  nowhere.value.forEach((commit) =>
    add(
      byAddress !== undefined && hidden.value.includes(commit)
        ? byAddress.value
        : none,
      commit,
    ),
  );
  const { doubtful, holders, origin } = found.value;
  holders.forEach((own, commit) => {
    const choice = chooseAmong(own, origin);
    add(
      choice.kind === 'chosen' && doubtful.has(commit)
        ? { ...choice, isUnsure: true }
        : choice,
      commit,
    );
  });
  return { ok: true, value: [...groups.values()] };
}

import type { GraphRefs } from '@plumbline/core/features/graph/data';
import type { RefLabel } from '../../types/refLabel';
import { named } from '../words/named';
import { quoted } from '../words/quoted';
import { joinRemotes } from './joinRemotes';

/**
 * Names the references of each commit, the current branch first. A local branch and those of the
 * remotes with its name at the same commit are one.
 */
export function refLabels({
  branches,
  head,
  remoteBranches,
  stashes,
  tags,
}: GraphRefs): ReadonlyMap<string, readonly RefLabel[]> {
  const labels = new Map<string, RefLabel[]>();
  const add = (commit: string, label: RefLabel) =>
    labels.set(commit, [...(labels.get(commit) ?? []), label]);
  const joined = new Set<string>();
  if (head.kind === 'detached') {
    const told = 'HEAD, on no branch';
    const label = {
      icon: 'target',
      name: 'HEAD',
      ref: 'HEAD',
      remotes: [],
      told,
    } as const;
    add(head.commit, { kind: 'detached', ...label });
  }
  const current = head.kind === 'branch' ? head.name : undefined;
  const remotesOf = joinRemotes(remoteBranches);
  const ordered = [...branches].sort(
    (a, b) => Number(b.name === current) - Number(a.name === current),
  );
  for (const { commit, name, otherWorktree, ref, upstream } of ordered) {
    const same = remotesOf({ commit, name, follows: upstream?.ref });
    same.forEach((one) => joined.add(one.ref));
    const remotes = same.map(({ remote }) => remote);
    const also =
      remotes.length > 0 ? `, also on ${remotes.map(named).join(', ')}` : '';
    if (name === current) {
      const told = `Current branch ${named(name)}${also}`;
      add(commit, { kind: 'current', icon: 'check', name, ref, remotes, told });
    } else if (otherWorktree !== undefined) {
      const told = `Branch ${named(name)}${also}, checked out in ${quoted(otherWorktree)}`;
      const icon = 'folder-library';
      add(commit, { kind: 'elsewhere', icon, name, ref, remotes, told });
    } else {
      const told = `Branch ${named(name)}${also}`;
      add(commit, {
        kind: 'local',
        icon: 'git-branch',
        name,
        ref,
        remotes,
        told,
      });
    }
  }
  for (const { commit, name, ref, remote } of remoteBranches) {
    if (!joined.has(ref)) {
      const full = `${remote}/${name}`;
      const label = { icon: 'cloud', name: full, ref, remotes: [] } as const;
      add(commit, {
        ...{ kind: 'remote', ...label, remote },
        told: `Remote branch ${named(full)}`,
      });
    }
  }
  for (const { commit, name } of tags) {
    const label = {
      icon: 'tag',
      name,
      ref: `refs/tags/${name}`,
      remotes: [],
    } as const;
    add(commit, { kind: 'tag', ...label, told: `Tag ${named(name)}` });
  }
  for (const { commit, name } of stashes) {
    const label = { icon: 'archive', name, ref: commit, remotes: [] } as const;
    add(commit, { kind: 'stash', ...label, told: `Stash ${name}` });
  }
  return labels;
}

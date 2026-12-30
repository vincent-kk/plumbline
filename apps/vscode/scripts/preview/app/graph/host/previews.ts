import type {
  OperationName,
  Operations,
} from '@plumbline/features/src/graph/actions/types/operations';
import type { MadeUpRepository } from '../data/madeUpRepository';
import { ownCommits } from '../data/ownCommits';
import { reached } from '../data/reached';
import type { Asked } from './asked';

type Told<N extends OperationName> = Pick<Operations[N], 'input' | 'facts'>;

const REMOTE = 'origin';
/** Stands for a branch that the made-up remote does not have. */
const UNKNOWN = {
  remote: REMOTE,
  name: '',
  ref: '',
  remoteRef: '',
  commit: '',
};

/** What is known of a made-up repository about one reference or commit. */
function look(from: MadeUpRepository, { commit, name, ref }: Asked) {
  const { changes, commits, refs } = from;
  const { branches, head, remoteBranches, stashes } = refs;
  const now = head.kind === 'unborn' ? '' : head.commit;
  const common = {
    head,
    ...(changes.operation && { operation: changes.operation }),
  };
  const known = (id: string) => reached(commits, [id]);
  const only = (these: string, others: string) => {
    const other = known(others);
    return [...known(these)].filter((id) => !other.has(id)).length;
  };
  const branch = branches.find((one) => one.name === name);
  /** The made-up remotes have every branch under its own name. */
  const kept = (wanted: string | undefined) => {
    const found = remoteBranches.find((one) => one.ref === wanted);
    return found && { ...found, remoteRef: `refs/heads/${found.name}` };
  };
  const upstream = kept(branch?.upstream?.ref);
  const pushed = reached(
    commits,
    remoteBranches.map((one) => one.commit),
  );
  /** What making commits again means, the first of them the newest. */
  const rewritten = (these: readonly string[]) => ({
    pushed: these.filter((id) => pushed.has(id)),
  });
  const stashAt = Math.max(
    0,
    stashes.findIndex((one) => one.commit === commit),
  );
  return {
    ...{
      branch,
      branches,
      changes,
      common,
      known,
      now,
      only,
      rewritten,
      upstream,
    },
    own: ownCommits(from).map((one) => one.commit),
    writing: { ...common, commit },
    remoteBranch: kept(ref),
    stash: { index: stashAt, message: stashes[stashAt]?.message ?? '' },
    subjectOf: (id: string) =>
      commits.find((one) => one.commit === id)?.subject ?? '',
  };
}

const pending = (asked: Asked, from: MadeUpRepository) => {
  const { operation = 'merge' } = from.changes;
  return {
    input: {},
    facts: {
      ...look(from, asked).common,
      // The page offers to end neither of the two.
      operation:
        operation === 'am' || operation === 'bisect' ? 'merge' : operation,
      changes: from.changes,
    },
  } as const;
};

/** Makes what the preview of each operation would tell, from a made-up repository. */
export const PREVIEWS: {
  readonly [N in OperationName]: (
    asked: Asked,
    from: MadeUpRepository,
  ) => Told<N>;
} = {
  'switch-branch': (asked, from) => ({
    input: { branch: asked.name ?? '' },
    facts: look(from, asked).writing,
  }),
  'track-branch': (asked, from) => {
    const { remoteBranch, writing } = look(from, asked);
    return {
      input: {
        name: asked.text ?? remoteBranch?.name ?? '',
        remoteBranch: asked.ref ?? '',
      },
      facts: writing,
    };
  },
  'check-out-commit': (asked, from) => {
    const { branches, writing } = look(from, asked);
    const here = branches.filter((one) => one.commit === asked.commit);
    return {
      input: { commit: asked.commit },
      facts: { ...writing, branches: here.map((one) => one.name) },
    };
  },
  'create-branch': (asked, from) => ({
    input: { name: asked.text ?? '', commit: asked.commit },
    facts: look(from, asked).writing,
  }),
  'rename-branch': (asked, from) => {
    const { upstream, writing } = look(from, asked);
    const { name = '' } = asked;
    return {
      input: { branch: name, name: asked.text ?? name },
      facts: { ...writing, ...(upstream && { upstream }) },
    };
  },
  'delete-branch': (asked, from) => {
    const { known, now, upstream, writing } = look(from, asked);
    return {
      input: { branch: asked.name ?? '' },
      facts: {
        ...writing,
        isMerged: known(upstream?.commit ?? now).has(asked.commit),
        ...(upstream && {
          upstream: {
            ...{ ...upstream },
            ...(upstream.name === 'main' && {
              stays: 'default-branch' as const,
            }),
          },
        }),
      },
    };
  },
  'delete-remote-branch': (asked, from) => {
    const { common, remoteBranch } = look(from, asked);
    const { commit } = asked;
    return {
      input: { remoteBranch: asked.ref ?? '' },
      facts: { ...common, ...(remoteBranch ?? { ...UNKNOWN, commit }) },
    };
  },
  'forget-remote-branch': (asked, from) => {
    const { common, remoteBranch } = look(from, asked);
    const { commit } = remoteBranch ?? UNKNOWN;
    return {
      input: { remoteBranch: asked.ref ?? '', commit },
      facts: { ...common, ...(remoteBranch ?? UNKNOWN) },
    };
  },
  'push-branch': (asked, from) => {
    const { only, upstream, writing } = look(from, asked);
    const { commit } = asked;
    const { name = asked.name ?? '', remote = REMOTE } = upstream ?? {};
    const there = upstream?.commit;
    return {
      input: { branch: asked.name ?? '' },
      facts: {
        ...writing,
        ahead: only(commit, there ?? ''),
        behind: there === undefined ? 0 : only(there, commit),
        to: { name, remote, ...(there !== undefined && { commit: there }) },
        followsIt: upstream !== undefined,
        isGitsPlace: upstream?.name === asked.name,
      },
    };
  },
  fetch: (asked, from) => ({
    input: {},
    facts: { ...look(from, asked).common, remotes: [REMOTE] },
  }),
  pull: (asked, from) => {
    const { head } = from.refs;
    const branch = head.kind === 'branch' ? { name: head.name } : {};
    const known = look(from, { ...asked, ...branch });
    const { changes, now, only, upstream, writing } = known;
    const theirs = upstream ?? { ...UNKNOWN, commit: now };
    const { commit } = theirs;
    return {
      input: {},
      facts: {
        ...{ ...writing, changes, from: theirs },
        ...{ ahead: only(now, commit), behind: only(commit, now) },
        ...{ address: 'https://github.com/o/r', settings: {} },
        // Without a setting the user chooses, and a merge is one of the ways.
        ...{ needsWay: true, mayMerge: true },
      },
    };
  },
  'cherry-pick': (asked, from) => ({
    input: { commit: asked.commit },
    facts: look(from, asked).writing,
  }),
  revert: (asked, from) => ({
    input: { commit: asked.commit },
    facts: look(from, asked).writing,
  }),
  merge: (asked, from) => {
    const { now, only, writing } = look(from, asked);
    const { commit, ref = '' } = asked;
    const [ahead, behind] = [only(now, commit), only(commit, now)];
    return { input: { ref }, facts: { ...writing, ahead, behind } };
  },
  rebase: (asked, from) => {
    const { known, now, only, rewritten, writing } = look(from, asked);
    const { commit, ref = '' } = asked;
    const [ahead, behind] = [only(now, commit), only(commit, now)];
    const there = known(commit);
    const moved = [...known(now)].filter((id) => !there.has(id));
    const merges = from.commits.filter(
      (one) => moved.includes(one.commit) && one.parents.length > 1,
    ).length;
    return {
      input: { ref },
      facts: { ...writing, ...rewritten(moved), ahead, behind, merges },
    };
  },
  reset: (asked, from) => {
    const { mode = 'mixed' } = asked;
    const { changes } = from;
    return {
      input: { commit: asked.commit, mode },
      facts: { ...look(from, asked).common, changes },
    };
  },
  'drop-commit': (asked, from) => {
    const { own, rewritten, writing } = look(from, asked);
    const at = own.indexOf(asked.commit);
    return {
      input: { commit: asked.commit },
      facts: {
        ...{ ...writing, ...rewritten(own.slice(0, at + 1)) },
        parent: own[at + 1] ?? '',
        later: at,
      },
    };
  },
  'create-tag': (asked, from) => ({
    input: { name: asked.text ?? '', commit: asked.commit },
    facts: look(from, asked).common,
  }),
  'delete-tag': (asked, from) => ({
    input: { tag: asked.name ?? '' },
    facts: { ...look(from, asked).writing, object: asked.commit },
  }),
  'push-tag': (asked, from) => ({
    input: { tag: asked.name ?? '', remote: REMOTE },
    facts: { ...look(from, asked).writing },
  }),
  'delete-remote-tag': (asked, from) => ({
    input: { tag: asked.name ?? '', remote: REMOTE },
    facts: {
      ...{ ...look(from, asked).writing },
      object: asked.commit,
    },
  }),
  'push-stash': (asked, from) => ({
    input: { ...(asked.text && { message: asked.text }) },
    facts: { ...look(from, asked).common, changes: from.changes },
  }),
  'apply-stash': (asked, from) => {
    const { stash, writing } = look(from, asked);
    return { input: { stash: asked.commit }, facts: { ...writing, ...stash } };
  },
  'drop-stash': (asked, from) => {
    const { common, stash } = look(from, asked);
    return { input: { stash: asked.commit }, facts: { ...common, ...stash } };
  },
  'branch-from-stash': (asked, from) => {
    const { stash, writing } = look(from, asked);
    return {
      input: { stash: asked.commit, name: asked.text ?? '' },
      facts: { ...writing, ...stash },
    };
  },
  abort: pending,
  continue: pending,
  rewrite: (asked, from) => {
    const { common, rewritten, subjectOf } = look(from, asked);
    const { plan = { groups: [] } } = asked;
    const joined = plan.groups.filter(({ commits }) => commits.length > 1);
    const planned = plan.groups.flatMap(({ commits }) => commits);
    return {
      input: { plan },
      facts: {
        ...{ ...common, ...rewritten([...planned].reverse()) },
        messages: joined.map(
          ({ commits }) => from.message ?? commits.map(subjectOf).join('\n\n'),
        ),
        ...{ isSigned: false, losingSignature: [], skippedHooks: [] },
      },
    };
  },
  'undo-rewrite': (asked, from) => {
    const { common, now } = look(from, asked);
    return {
      input: { made: now },
      facts: { ...common, before: now, after: asked.commit },
    };
  },
};

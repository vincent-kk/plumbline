import type {
  OperationName,
  Operations,
} from '@plumbline/core/features/graph/actions';
import type { FoundAgain, OutcomeButton } from '../../types/outcome';
import type { NameOf } from '../../types/nameOf';
import { named } from '../words/named';
import { quoted } from '../words/quoted';
import { counted } from '../words/counted';
import { headName } from '../words/headName';
import { goneTold } from './outcomes/goneTold';
import { leftHead } from './utils/leftHead';
import { listed } from './utils/listed';
import { putAwayTold } from './utils/putAwayTold';
import { wasAt } from './utils/wasAt';

/** What is told of something that was done. */
export interface Told {
  readonly text: string;
  /** See `Outcome`. */
  readonly facts?: readonly string[];
  /** All that this took away. */
  readonly found?: readonly FoundAgain[];
  readonly buttons?: readonly OutcomeButton[];
  /** What git said although it ended well. */
  readonly said?: string;
  /** The user has to know it although it went well: it ended otherwise than one expects, or something is left to do. */
  readonly isNews?: true;
}

type Moved = Operations['merge']['done'];
type Head = Operations['merge']['facts']['head'];

const RESULTS = {
  new: 'New',
  updated: 'Updated',
  overwritten: 'Written over',
  deleted: 'Deleted',
  unchanged: 'Already there',
} as const;
/** What each operation tells once it is done. */
type DoneTexts = {
  readonly [N in OperationName]: (
    done: Operations[N]['done'],
    input: Operations[N]['input'],
    facts: Operations[N]['facts'],
  ) => Told;
};

/** Says what each operation did, and gives every id that it took away. */
export function doneTexts(nameOf: NameOf): DoneTexts {
  const at = (name: string, id: string) => wasAt(name, id, nameOf);
  /** Tells where the present branch and those that moved with it were. */
  const moved = (
    { before, others = [] }: Moved,
    head: Head,
  ): Pick<Told, 'found'> => ({
    found: [
      { id: before, line: `${headName(head)} was at ${nameOf(before)}` },
      ...others.map((one) => at(one.ref, one.before)),
    ],
  });
  /** Tells what each address did with each reference, tags that went along among them. */
  const pushed = (
    all: Operations['push-tag']['done']['pushed'],
  ): Pick<Told, 'facts' | 'found' | 'isNews'> => ({
    // What was written over can be the work of others.
    ...(all.some(({ before }) => before !== undefined) && { isNews: true }),
    facts: all.map(
      ({ address, ref, result }) =>
        `${RESULTS[result]}: ${named(ref)} at ${quoted(address)}`,
    ),
    found: all.flatMap(({ address, before, ref }) =>
      before === undefined
        ? []
        : [
            {
              id: before,
              line: `${named(ref)} at ${quoted(address)} was at ${nameOf(before)}`,
            },
          ],
    ),
  });

  /** Tells which stash is gone, which can be another one than was meant: git drops one by its place alone. */
  const dropped = (removed: string, meant: string) => ({
    ...(removed !== meant && { isNews: true as const }),
    found: [{ id: removed, line: `The dropped stash was ${nameOf(removed)}` }],
  });

  return {
    'switch-branch': (_, { branch }, { commit, head }) => ({
      text: `Switched to ${named(branch)}`,
      found: leftHead(head, commit, nameOf),
    }),
    'track-branch': (_, { name }, { commit, head }) => ({
      text: `Switched to ${named(name)}`,
      found: leftHead(head, commit, nameOf),
    }),
    'check-out-commit': (_, { commit }, { head }) => ({
      text: `Checked out ${nameOf(commit)}, on no branch`,
      found: leftHead(head, commit, nameOf),
    }),
    'create-branch': ({ isSwitched }, { commit, name }, { head }) => ({
      text: `Created ${named(name)}`,
      found: isSwitched ? leftHead(head, commit, nameOf) : [],
    }),
    'rename-branch': (_, { branch, name }) => ({
      text: `Renamed ${named(branch)} to ${named(name)}`,
    }),
    'delete-branch': (
      { pushed: sent = [], removed, removedOnRemote, wasGoneOnRemote },
      { branch },
      { upstream },
    ) => {
      const { facts = [], found = [] } = pushed(sent);
      const there = `${upstream?.remote ?? ''}/${upstream?.name ?? branch}`;
      return {
        text: wasGoneOnRemote
          ? `Deleted ${named(branch)} here. On the remote it was deleted already`
          : `Deleted ${named(branch)}${removedOnRemote ? ', also on the remote' : ''}`,
        facts,
        found: [
          at(branch, removed),
          ...(removedOnRemote ? [at(there, removedOnRemote)] : []),
          ...found,
        ],
      };
    },
    'delete-remote-branch': (
      { pushed: sent, removed, wasGoneOnRemote },
      { remoteBranch },
    ) => {
      const { facts, found = [] } = pushed(sent);
      return {
        text: wasGoneOnRemote
          ? `${named(remoteBranch)} was deleted on the remote already, and is now gone here too`
          : `Deleted ${named(remoteBranch)}`,
        ...(facts && { facts }),
        found: [at(remoteBranch, removed), ...found],
      };
    },
    'forget-remote-branch': ({ removed }, { remoteBranch }) => ({
      text: `Removed ${named(remoteBranch)} here`,
      found: [at(remoteBranch, removed)],
    }),
    'push-branch': ({ pushed: sent }, { branch }) => ({
      text: `Pushed ${named(branch)}`,
      ...pushed(sent),
    }),
    fetch: () => ({ text: 'Fetched' }),
    // A setting can keep a merge from making its commit too.
    pull: (done, _, { from, head }) => {
      if (done.gone !== undefined) {
        return goneTold(done.gone, from);
      }
      return done.before === done.after
        ? { text: `Fetched; ${headName(head)} is where it was` }
        : { text: 'Pulled', ...moved(done, head) };
    },
    'cherry-pick': (done, { commit }, { head }) => ({
      text: `Cherry-picked ${nameOf(commit)}`,
      ...moved(done, head),
    }),
    revert: (done, { commit }, { head }) => ({
      text: `Reverted ${nameOf(commit)}`,
      ...moved(done, head),
    }),
    merge: (done, { ref }, { head }) =>
      // As `branch.<name>.mergeOptions` can have it.
      done.before === done.after
        ? {
            text: `git merged ${named(ref)} and made no commit. The changes are in the files`,
            isNews: true,
          }
        : { text: `Merged ${named(ref)}`, ...moved(done, head) },
    rebase: (done, { ref }, { head }) => ({
      text: `Rebased ${headName(head)} onto ${named(ref)}`,
      ...moved(done, head),
    }),
    reset: (done, { commit }, { head }) => ({
      text: `Reset ${headName(head)} to ${nameOf(commit)}`,
      ...moved(done, head),
    }),
    'drop-commit': (done, { commit }, { head }) => ({
      text: `Dropped ${nameOf(commit)}`,
      ...moved(done, head),
    }),
    'create-tag': (_, { name }) => ({ text: `Created the tag ${named(name)}` }),
    'delete-tag': ({ removed }, { tag }) => ({
      text: `Deleted the tag ${named(tag)}`,
      found: [at(tag, removed)],
    }),
    'push-tag': ({ pushed: sent }, { tag }) => ({
      text: `Pushed the tag ${named(tag)}`,
      ...pushed(sent),
    }),
    'delete-remote-tag': ({ pushed: sent, removed }, { remote, tag }) => {
      const { facts, found = [] } = pushed(sent);
      return {
        text: `Deleted the tag ${named(tag)} on ${named(remote)}`,
        ...(facts && { facts }),
        found: [at(tag, removed), ...found],
      };
    },
    'push-stash': () => ({ text: 'Stashed the changes' }),
    'apply-stash': ({ removed }, { stash }, { message }) => ({
      text:
        removed === stash
          ? `Applied ${quoted(message)} and dropped it`
          : `Applied ${quoted(message)}`,
      ...(removed ? dropped(removed, stash) : {}),
    }),
    'drop-stash': ({ removed }, { stash }, { message }) => ({
      text:
        removed === stash
          ? `Dropped ${quoted(message)}`
          : `Dropped a stash, but not ${quoted(message)}`,
      ...dropped(removed, stash),
    }),
    'branch-from-stash': ({ removed }, { name, stash }, { head }) => {
      const { found, ...more } = dropped(removed, stash);
      return {
        text: `Created ${named(name)} from the stash`,
        ...more,
        found: [...leftHead(head, undefined, nameOf), ...found],
      };
    },
    abort: ({ after, before, said }, _, { operation, putAway }) => ({
      text: `Aborted the ${operation}`,
      ...(said !== undefined && { said, isNews: true }),
      found: [
        ...(before === undefined || before === after
          ? []
          : [{ id: before, line: `HEAD was at ${nameOf(before)}` }]),
        ...putAwayTold(putAway, nameOf),
      ],
    }),
    continue: ({ after, before }, _, { operation }) => ({
      text: `Continued the ${operation} to the end`,
      found:
        before === undefined || before === after
          ? []
          : [{ id: before, line: `The branch was at ${nameOf(before)}` }],
    }),
    rewrite: (done, { plan }, { head }) => ({
      text: plan.groups.some(({ commits }) => commits.length > 1)
        ? 'Squashed the commits'
        : 'Moved the commits',
      facts:
        done.dropped.length > 0
          ? [
              `Left out ${counted(done.dropped.length, 'commit')} that became empty: ${listed(done.dropped.map(nameOf), 3)}`,
            ]
          : [],
      ...moved(done, head),
    }),
    'undo-rewrite': (done, _, { head }) => ({
      text: 'Took the last change back',
      ...moved(done, head),
    }),
  };
}

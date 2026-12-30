import type {
  OperationName,
  Operations,
} from '@plumbline/features/graph/actions';
import type { AskedChoices, AskedInputs } from '../../types/asked';
import type { NameOf } from '../../types/nameOf';
import type { Confirmation } from '../../types/confirmation';
import { named } from '../words/named';
import { quoted } from '../words/quoted';
import { namesakeSwitch } from './parts/namesakeSwitch';
import { pullWays } from './parts/pullWays';
import { onRemote } from './parts/onRemote';
import { squashedPlace } from './parts/squashedPlace';
import { uncommitted } from './parts/uncommitted';
import { counted } from '../words/counted';
import { headName } from '../words/headName';
import { listed } from './utils/listed';
import { oneLine } from './utils/oneLine';

/** Why a remote branch is left where it is when the local one that follows it is deleted. */
const STAYS = {
  'other-name': 'it has another name',
  'default-branch': 'it is the default branch there',
  'default-unknown':
    'nothing here tells whether it is the default branch there. A fetch usually tells',
} as const;

/** What a confirmation is made from. */
export interface Given<N extends OperationName> {
  /** What the preview was made for, by names and ids. */
  readonly input: Operations[N]['input'];
  readonly facts: Operations[N]['facts'];
  /** What the user chose before the facts were read, such as beside a name. */
  readonly choice: AskedChoices[N];
  readonly nameOf: NameOf;
  /** The remote has the branch no more that a push goes to. */
  readonly isGoneThere?: boolean;
  /** What the page asked with, which a text that is written goes into. */
  readonly asked: AskedInputs[N];
}

/** Said of counts that the end of a shallow clone can make wrong. */
const COUNTS_IN_DOUBT = 'This clone is shallow, so the numbers can be wrong';
/** The same where git joins two sides: it goes by what both have in common, and sees only an older commit of that. */
const JOIN_IN_DOUBT = `${COUNTS_IN_DOUBT}, and what was taken back before can come again`;

/** What a reset does with the changes since its commit. */
const RESET_WAYS = [
  ['soft', 'Keep all, staged'],
  ['mixed', 'Keep all, not staged'],
  ['hard', 'Discard changes'],
] as const;

/** Makes the confirmation of each operation from what its preview tells. */
export const CONFIRMATIONS: {
  readonly [N in OperationName]: (
    given: Given<N>,
  ) => Confirmation<AskedInputs[N], AskedChoices[N]>;
} = {
  'switch-branch': ({ asked: { namesake }, input }) => ({
    title: `Switch to ${named(input.branch)}${namesake ? '' : '?'}`,
    ...(namesake ? namesakeSwitch(namesake) : { changes: [], options: [] }),
    action: 'Switch',
  }),
  'track-branch': ({ input }) => ({
    title: `Switch to ${named(input.remoteBranch)}?`,
    changes: [`Creates ${named(input.name)}, which follows it`],
    options: [],
    action: 'Switch',
  }),
  'check-out-commit': ({ nameOf, facts, input }) => ({
    title: `Check out ${nameOf(input.commit)}?`,
    changes: oneLine(
      'HEAD will be on no branch',
      facts.branches.length > 0 &&
        `The commit has ${listed(facts.branches.map(named))}`,
    ),
    options: [],
    action: 'Check Out',
  }),
  // Without a switch no file is touched.
  'create-branch': ({ nameOf, input }) => ({
    title: `Create ${named(input.name)} at ${nameOf(input.commit)}?`,
    changes: [],
    options: [],
    action: 'Create',
  }),
  'rename-branch': ({ facts, input }) => ({
    title: `Rename ${named(input.branch)} to ${named(input.name)}?`,
    changes: facts.upstream
      ? [
          `${named(`${facts.upstream.remote}/${facts.upstream.name}`)} keeps its name`,
        ]
      : [],
    options: [],
    action: 'Rename',
  }),
  'delete-branch': ({ nameOf, facts, input }) => {
    const { commit, isMerged, mayBeMerged, upstream } = facts;
    // Another name, or the default branch, may be the work of others: a branch follows the one it was made from.
    const along = upstream?.stays === undefined ? upstream : undefined;
    const there = along?.commit;
    // What the remote has may be in no branch here, whether this one is merged or not.
    const isOther = along !== undefined && there !== commit;
    const at = there === undefined ? '' : nameOf(there);
    const remoteName = (one: {
      readonly remote: string;
      readonly name: string;
    }) => named(`${one.remote}/${one.name}`);
    return {
      title: `Delete ${named(input.branch)}?`,
      changes: oneLine(
        !isMerged &&
          (mayBeMerged
            ? 'This clone is shallow, so nothing here tells whether it is merged'
            : 'It is not merged'),
        upstream?.stays !== undefined &&
          `${remoteName(upstream)} stays: ${STAYS[upstream.stays]}`,
        isOther && `${remoteName(along)} is at ${at}, not at ${nameOf(commit)}`,
      ),
      // git refuses it without, and the line has said why.
      ...(!isMerged && { chooses: { force: true } }),
      options: along
        ? [
            {
              choice: { alsoOnRemote: true },
              label: `Also delete ${remoteName(along)}${isOther ? `, at ${at}` : ''}`,
            },
          ]
        : [],
      action: 'Delete',
      isHard: !isMerged || isOther,
    };
  },
  'delete-remote-branch': ({ nameOf, facts }) => ({
    title: `Delete ${named(facts.name)} on ${named(facts.remote)}?`,
    changes: oneLine(
      `It is at ${nameOf(facts.commit)}`,
      facts.isDefault && 'It is the default branch there',
      facts.isDefault === undefined &&
        'Nothing here tells whether it is the default branch there. A fetch does',
    ),
    options: [],
    action: 'Delete on Remote',
    isHard: true,
  }),
  // It is done without a question.
  'forget-remote-branch': ({ nameOf, facts }) => ({
    title: `Remove ${named(`${facts.remote}/${facts.name}`)} here?`,
    changes: [`It is at ${nameOf(facts.commit)}`],
    options: [],
    action: 'Remove Here',
  }),
  'push-branch': ({ facts, input, isGoneThere }) => {
    const { ahead, behind, followsIt, isInDoubt, to } = facts;
    const isForced = behind > 0 && !isGoneThere;
    const sent = isGoneThere
      ? 'The remote has the branch no more. This makes it there again'
      : ahead > 0
        ? `Sends ${counted(ahead, 'commit')}`
        : 'Has no new commit to send';
    return {
      title: `Push ${named(input.branch)} to ${named(`${to.remote}/${to.name}`)}?`,
      changes: oneLine(
        to.commit === undefined
          ? 'The branch is new there, or was never fetched'
          : sent,
        isForced &&
          `The remote has ${counted(behind, 'commit')} that this branch lacks`,
        isInDoubt && COUNTS_IN_DOUBT,
      ),
      options: [
        ...(followsIt
          ? []
          : [
              {
                choice: { setsUpstream: true },
                label: 'Follow it from now on',
              },
            ]),
        ...(isForced
          ? [
              {
                ...{ group: 'force', choice: { force: 'lease' as const } },
                label: 'Force, unless somebody pushed meanwhile',
              },
              {
                ...{ group: 'force', choice: { force: 'always' as const } },
                label: 'Force in any case',
              },
            ]
          : []),
      ],
      action: 'Push',
      isHard: isForced,
    };
  },
  fetch: ({ facts }) => ({
    title: `Fetch from ${facts.remotes.map(named).join(', ')}?`,
    changes: [],
    options: [],
    action: 'Fetch',
  }),
  pull: ({ facts }) => {
    const { ahead, behind, from, head, isInDoubt, mayMerge } = facts;
    const doubt = ahead > 0 && mayMerge ? JOIN_IN_DOUBT : COUNTS_IN_DOUBT;
    const { changes, options } = pullWays(facts);
    const there = named(`${from.remote}/${from.name}`);
    const own = ahead > 0 ? `, and it has ${ahead} of its own` : '';
    return {
      title: `Pull ${there} into ${headName(head)}?`,
      changes: oneLine(
        behind > 0
          ? `${there} has ${counted(behind, 'commit')} that ${headName(head)} lacks${own}`
          : 'What is new there is known after the fetch',
        isInDoubt && doubt,
        ...changes,
      ),
      options,
      action: 'Pull',
    };
  },
  'cherry-pick': ({ nameOf, facts, input }) => ({
    title: `Cherry-pick ${nameOf(input.commit)} onto ${headName(facts.head)}?`,
    changes: [],
    options: [],
    action: 'Cherry-Pick',
  }),
  revert: ({ nameOf, facts, input }) => ({
    title: `Revert ${nameOf(input.commit)} on ${headName(facts.head)}?`,
    changes: [],
    options: [],
    action: 'Revert',
  }),
  merge: ({ facts, input }) => ({
    title: `Merge ${named(input.ref)} into ${headName(facts.head)}?`,
    changes: oneLine(
      `${named(input.ref)} has ${counted(facts.behind, 'commit')} that ${headName(facts.head)} lacks`,
      facts.ahead === 0 && `${headName(facts.head)} has none of its own`,
      facts.isInDoubt && (facts.ahead > 0 ? JOIN_IN_DOUBT : COUNTS_IN_DOUBT),
    ),
    options:
      facts.ahead === 0
        ? [
            {
              choice: { alwaysMakesCommit: true },
              label: 'Make a merge commit all the same',
            },
          ]
        : [],
    action: 'Merge',
  }),
  rebase: ({ facts, input }) => {
    const { ahead, head, merges, pushed } = facts;
    const joining = merges > 0 ? `, ${merges} of them a merge` : '';
    return {
      title: `Rebase ${headName(head)} onto ${named(input.ref)}?`,
      changes: oneLine(
        `${headName(head)} has ${counted(ahead, 'commit')} that ${named(input.ref)} lacks${joining}`,
        onRemote(pushed),
      ),
      options: [],
      action: 'Rebase',
      isHard: pushed.length > 0,
    };
  },
  reset: ({ nameOf, asked, facts, input }) => {
    const isHard = input.mode === 'hard';
    return {
      title: `Reset ${headName(facts.head)} to ${nameOf(input.commit)}${isHard ? ' and discard changes' : ''}?`,
      changes: uncommitted(facts.changes),
      options: [],
      ways: RESET_WAYS.map(([mode, label]) => ({
        ...{ label, isNow: mode === input.mode },
        to: { operation: 'reset', input: { ...asked, mode } },
      })),
      ...{ action: 'Reset', isHard },
    };
  },
  'drop-commit': ({ nameOf, facts, input }) => {
    // A remote that has a commit has all before it, so the one that is dropped is always among them.
    const after = facts.pushed.length - 1;
    return {
      title: `Drop ${nameOf(input.commit)} from ${headName(facts.head)}?`,
      changes: oneLine(
        facts.later > 0 &&
          `${counted(facts.later, 'commit after it is', 'commits after it are')} made again`,
        after === 0 && 'It is on the remote already',
        after > 0 && `It and ${after} after it are on the remote already`,
      ),
      options: [],
      action: 'Drop',
      isHard: true,
    };
  },
  'create-tag': ({ nameOf, input }) => ({
    title: `Create the tag ${named(input.name)} at ${nameOf(input.commit)}?`,
    changes: [],
    options: [],
    action: 'Create',
  }),
  'delete-tag': ({ nameOf, facts, input }) => ({
    title: `Delete the tag ${named(input.tag)}?`,
    changes: [`It is at ${nameOf(facts.commit)}`],
    options: [],
    action: 'Delete',
  }),
  'push-tag': ({ nameOf, facts, input }) => ({
    title: `Push the tag ${named(input.tag)} to ${named(input.remote)}?`,
    changes: [`It is at ${nameOf(facts.commit)}`],
    options: [],
    action: 'Push',
  }),
  'delete-remote-tag': ({ nameOf, facts, input }) => ({
    title: `Delete the tag ${named(input.tag)} on ${named(input.remote)}?`,
    changes: [`Here it is at ${nameOf(facts.commit)}`],
    options: [],
    action: 'Delete on Remote',
    isHard: true,
  }),
  'push-stash': ({ facts, input }) => {
    const { conflicted, untracked } = facts.changes;
    return {
      title: 'Stash the changes?',
      changes: oneLine(
        ...uncommitted(facts.changes),
        conflicted > 0 &&
          `${counted(conflicted, 'of them is', 'of them are')} in conflict`,
      ),
      options:
        untracked > 0
          ? [
              {
                choice: { includesUntracked: true },
                label: `Also ${counted(untracked, 'file')} git does not track`,
              },
            ]
          : [],
      field: {
        ...{ label: 'Message', value: input.message ?? '', isOptional: true },
        ...{ most: 'messageMax' as const },
        write: (message) => (message === '' ? {} : { message }),
      },
      action: 'Stash',
    };
  },
  'apply-stash': ({ facts }) => ({
    title: `Apply stash@{${facts.index}} ${quoted(facts.message)}?`,
    changes: [],
    options: [{ choice: { dropsIt: true }, label: 'Drop it when it fits' }],
    action: 'Apply',
  }),
  'drop-stash': ({ facts }) => ({
    title: `Drop stash@{${facts.index}} ${quoted(facts.message)}?`,
    changes: [],
    options: [],
    action: 'Drop',
    isHard: true,
  }),
  'branch-from-stash': ({ facts, input }) => ({
    title: `Create ${named(input.name)} from stash@{${facts.index}} ${quoted(facts.message)}?`,
    changes: [],
    options: [],
    action: 'Create',
  }),
  abort: ({ facts }) => ({
    title: `Abort the ${facts.operation}?`,
    changes: uncommitted(facts.changes),
    options: [],
    action: 'Abort',
    isHard: true,
  }),
  continue: ({ facts }) => ({
    title: `Continue the ${facts.operation}?`,
    changes: uncommitted(facts.changes),
    options: [],
    action: 'Continue',
  }),
  rewrite: ({ nameOf, asked, facts }) => {
    const { groups } = asked;
    const joined = groups.filter(({ commits }) => commits.length > 1);
    const count = joined.reduce((sum, { commits }) => sum + commits.length, 0);
    const [first = ''] = facts.messages;
    const value = joined[0]?.message ?? first;
    return {
      title:
        count > 0
          ? `Squash ${count} commits into one?`
          : `Move the commit on ${headName(facts.head)}?`,
      changes: [
        ...squashedPlace(asked, nameOf),
        // More are made again than those that are joined or moved.
        ...(facts.pushed.length > 0
          ? [
              `${counted(facts.pushed.length, 'commit that is made again is', 'commits that are made again are')} on the remote already`,
            ]
          : []),
        ...(facts.isSigned ? ['The new commits get your signature'] : []),
        ...(facts.losingSignature.length > 0
          ? [
              `Without a signature then: ${listed(facts.losingSignature.map(nameOf))}`,
            ]
          : []),
        ...(facts.skippedHooks.length > 0
          ? [`Does not run: ${facts.skippedHooks.join(', ')}`]
          : []),
      ],
      options: [],
      ...(count > 0 && {
        field: {
          ...{
            label: 'Message',
            value,
            isLong: true,
            most: 'messageMax' as const,
          },
          write: (message: string) => ({
            ...asked,
            groups: groups.map((group) =>
              group === joined[0] && message !== first
                ? { ...group, message }
                : group,
            ),
          }),
        },
      }),
      action: count > 0 ? 'Squash' : 'Move',
      isHard: facts.pushed.length > 0,
    };
  },
  // It is done without a question.
  'undo-rewrite': ({ facts }) => ({
    title: `Take the last change of ${headName(facts.head)} back?`,
    changes: [],
    options: [],
    action: 'Undo',
  }),
};

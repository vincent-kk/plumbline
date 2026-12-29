import type { FastForward, WriteCall } from '#core/tools/git/types/writeCall';
import type { WriteStep } from '#core/tools/git/types/gitWriter';
import { SLOT, type PrivateWord } from './slots';

/** What one call gives to git. */
export interface WriteInvocation {
  readonly argv: readonly (string | PrivateWord)[];
  readonly stdin?: Uint8Array;
  /** Variables of this call alone. */
  readonly env?: Readonly<Record<string, string>>;
}

type Form = WriteCall['form'];

/** One row: what the call does, and the only words it may run with. */
interface WriteForm<F extends Form> {
  readonly step: WriteStep;
  invoke(call: WriteCall & { readonly form: F }): WriteInvocation;
}

/** Every word after it is a name, also one that begins with `-`. */
const NAMES = '--end-of-options';

/** Replaced objects would give a new history other contents than the one it stands for. */
const AS_STORED = '--no-replace-objects';

const FAST_FORWARD: Readonly<Record<FastForward, string>> = {
  allow: '--ff',
  never: '--no-ff',
  only: '--ff-only',
};

const SEQUENCES = {
  merge: 'merge',
  rebase: 'rebase',
  'cherry-pick': 'cherry-pick',
  revert: 'revert',
};

/** The words that git puts before the name of what is merged. */
const MERGED = {
  branch: 'branch ',
  'remote-tracking branch': 'remote-tracking branch ',
  tag: 'tag ',
  reference: '',
} as const;

const { askedRef, name, nameToSwitch, newName, ref, id, remote, text, line } =
  SLOT;
const message = (value: string) => text('--message=', value);
const place = (index: number) => {
  if (!Number.isSafeInteger(index) || index < 0) {
    throw new TypeError('not a place in a list');
  }
  return index;
};
// The short name fails as soon as a branch or a tag is called stash.
const stash = (index: number) => `refs/stash@{${place(index)}}`;
/** Finds what stands for a choice; one that is not there must not reach git as `undefined`. */
const wordsOf = <K extends string, T>(
  table: Readonly<Record<K, T>>,
  choice: K,
): T => {
  if (!Object.hasOwn(table, choice)) {
    throw new TypeError('not a choice of this form');
  }
  return table[choice];
};
/** Adds words when a choice was made. */
const when = (isChosen: boolean | undefined, ...words: string[]) =>
  isChosen === true ? words : [];
/** Makes git stop before it writes over a file it ignores; it has this for a switch and a fast-forward alone. */
const KEEPS_IGNORED = '--no-overwrite-ignore';
const words = (...argv: (string | PrivateWord)[]): WriteInvocation => ({
  argv,
});

/**
 * Every form in which a repository is changed; there is no other. A commit is always named by its
 * id or its whole reference name, because a short name can also be that of a tag.
 */
export const WRITE_FORMS: { readonly [F in Form]: WriteForm<F> } = {
  // `checkout` would restore a file of that name, and lose what was edited in it.
  switch: {
    step: 'local',
    // Without the option git makes a branch when only a remote has one of the name.
    invoke: (call) =>
      words(
        ...['switch', '--no-guess', KEEPS_IGNORED],
        ...[NAMES, nameToSwitch(call.name)],
      ),
  },
  'switch-detach': {
    step: 'local',
    invoke: (call) => words('switch', '--detach', KEEPS_IGNORED, id(call.id)),
  },
  'switch-create': {
    step: 'local',
    invoke: ({ newName: made, start }) =>
      words(
        ...['switch', KEEPS_IGNORED, '-c', newName(made)],
        ...('follows' in start
          ? ['--track', ref(start.follows)]
          : ['--no-track', id(start.id)]),
      ),
  },
  'branch-create': {
    step: 'local',
    invoke: (call) =>
      words('branch', NAMES, newName(call.newName), id(call.id)),
  },
  'branch-rename': {
    step: 'local',
    invoke: (call) =>
      words('branch', '-m', NAMES, name(call.name), newName(call.newName)),
  },
  'branch-delete': {
    step: 'local',
    invoke: (call) =>
      words('branch', call.force ? '-D' : '-d', NAMES, name(call.name)),
  },
  merge: {
    step: 'local',
    // The message has the list of commits already when the user wants one.
    invoke: ({ fastForward, ...call }) =>
      words(
        ...['merge', '--no-edit', '--no-log', KEEPS_IGNORED],
        ...(fastForward === undefined
          ? []
          : [wordsOf(FAST_FORWARD, fastForward)]),
        ...[message(call.message), id(call.id)],
      ),
  },
  rebase: {
    step: 'local',
    invoke: ({ keepsMerges, onto, after }) =>
      words(
        'rebase',
        ...when(keepsMerges, '--rebase-merges'),
        ...['--onto', id(onto), id(after)],
      ),
  },
  reset: {
    step: 'local',
    invoke: ({ mode, ...call }) =>
      words(
        'reset',
        wordsOf({ soft: '--soft', mixed: '--mixed', hard: '--hard' }, mode),
        ...[id(call.id), '--'],
      ),
  },
  'cherry-pick': {
    step: 'local',
    invoke: (call) => words('cherry-pick', id(call.id)),
  },
  revert: {
    step: 'local',
    invoke: (call) => words('revert', '--no-edit', id(call.id)),
  },
  sequence: {
    step: 'local',
    invoke: ({ command, action }) =>
      words(
        wordsOf(SEQUENCES, command),
        wordsOf({ abort: '--abort', continue: '--continue' }, action),
      ),
  },
  'tag-create': {
    step: 'local',
    invoke: (call) =>
      words(
        'tag',
        ...(call.message === undefined
          ? []
          : // Else git takes lines that begin with # for remarks.
            ['-a', '--cleanup=whitespace', message(call.message)]),
        ...[NAMES, newName(call.newName), id(call.id)],
      ),
  },
  'tag-delete': {
    step: 'local',
    invoke: (call) => words('tag', '-d', NAMES, name(call.name)),
  },
  'stash-push': {
    step: 'local',
    invoke: (call) =>
      words(
        ...['stash', 'push'],
        ...when(call.includesUntracked, '--include-untracked'),
        ...(call.message === undefined ? [] : [message(call.message)]),
      ),
  },
  'stash-apply': {
    step: 'local',
    invoke: (call) => words('stash', 'apply', id(call.id)),
  },
  'stash-drop': {
    step: 'local',
    invoke: ({ index }) => words('stash', 'drop', stash(index)),
  },
  'stash-branch': {
    step: 'local',
    invoke: (call) =>
      words('stash', 'branch', newName(call.newName), id(call.id)),
  },
  'refresh-index': {
    step: 'local',
    invoke: () => words('update-index', '-q', '--refresh'),
  },
  'move-branch': {
    step: 'local',
    invoke: ({ reason, to, from, ...call }) =>
      words(
        ...['update-ref', '--create-reflog', '-m', line(reason)],
        ...[ref(call.ref), id(to), id(from)],
      ),
  },
  'forget-remote-branch': {
    step: 'local',
    invoke: ({ expected, ...call }) =>
      words('update-ref', '-d', ref(call.ref), id(expected)),
  },
  'merge-trees': {
    step: 'compute',
    invoke: ({ base, ours, theirs }) =>
      words(
        ...[AS_STORED, 'merge-tree', '--write-tree', '-z', '--name-only'],
        ...['--no-messages', `--merge-base=${id(base)}`, id(ours), id(theirs)],
      ),
  },
  'make-commit': {
    step: 'compute',
    invoke: ({ tree, parents, author, encoding = 'UTF-8', ...call }) => ({
      argv: [
        ...[AS_STORED, '-c', `i18n.commitEncoding=${line(encoding)}`],
        // It does not read `commit.gpgSign` itself.
        ...['commit-tree', ...when(call.isSigned, '-S')],
        ...[...parents.flatMap((one) => ['-p', id(one)]), id(tree)],
      ],
      stdin: call.message,
      env: {
        GIT_AUTHOR_NAME: line(author.name),
        GIT_AUTHOR_EMAIL: line(author.email),
        GIT_AUTHOR_DATE: `@${line(author.date)}`,
      },
    }),
  },
  // Makes the title that a merge of the user's would have, with the settings for it.
  'merge-title': {
    step: 'compute',
    invoke: ({ address = '.', of = 'branch', ...call }) => ({
      argv: ['fmt-merge-msg'],
      stdin: new TextEncoder().encode(
        `${id(call.id)}\t\t${wordsOf(MERGED, of)}'${name(call.name)}' of ${line(address)}\n`,
      ),
    }),
  },
  fetch: {
    step: 'network',
    invoke: (call) =>
      words(
        'fetch',
        ...(call.remote === undefined ? ['--all'] : [remote(call.remote)]),
      ),
  },
  // Prints the commit of each reference, also of those that stay.
  'fetch-told': {
    step: 'network',
    invoke: (call) =>
      words('fetch', '--porcelain', '--verbose', remote(call.remote)),
  },
  'remote-ref': {
    step: 'network',
    invoke: (call) =>
      words('ls-remote', remote(call.remote), askedRef(call.ref)),
  },
  push: {
    step: 'network',
    invoke: ({ force, from, to, ...call }) =>
      words(
        ...['push', '--porcelain'],
        ...when(call.setsUpstream, '--set-upstream'),
        ...when(force === 'always', '--force'),
        ...(typeof force === 'object'
          ? [`--force-with-lease=${ref(to)}:${id(force.expected)}`]
          : []),
        ...[remote(call.remote), `${ref(from)}:${ref(to)}`],
      ),
  },
  'push-delete': {
    step: 'network',
    invoke: ({ expected, ...call }) =>
      words(
        ...['push', '--porcelain'],
        ...(expected === undefined
          ? []
          : [`--force-with-lease=${ref(call.ref)}:${id(expected)}`]),
        ...[remote(call.remote), `:${ref(call.ref)}`],
      ),
  },
};

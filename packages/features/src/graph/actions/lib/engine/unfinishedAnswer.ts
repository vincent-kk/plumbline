import type { GraphOperation } from '#features/graph/data';
import {
  readMissingAccess,
  writeStepOf,
  type GitRunner,
  type Sha,
  type WriteCall,
  type WriteEnd,
} from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { Answer } from '../../types/answer';
import type { StateBefore } from '../../types/stateBefore';
import type { StepName } from '../../types/stepName';
import { removeCommand } from '../command/removeCommand';
import { typedCommand } from '../command/typedCommand';
import { countNotStaged } from './countNotStaged';
import { hasNewConflicts } from './hasNewConflicts';
import { readConflicts } from './readConflicts';
import { createFactReader } from '../facts/createFactReader';
import { readLocks } from '../facts/readLocks';

/** A call after which the run cannot go on. */
export interface UnfinishedStep {
  readonly call: WriteCall;
  readonly end: WriteEnd;
  readonly finished: readonly StepName[];
  /** The same for a terminal. */
  readonly typed?: readonly string[];
  /** What git waits in although the call ended well; `stash` when changes that it had put away do not fit. */
  readonly pausedAt?: GraphOperation | 'stash';
  /** The stash that git made during the call of changes that it had put away. */
  readonly stash?: Sha | undefined;
  /** See `Answer`. */
  readonly remoteMoved?: true;
}

/** A server that knows the user and refuses them; a terminal would hear the same. */
const NOT_ALLOWED = /Permission to .* denied to /;

const PUSHES: readonly WriteCall['form'][] = ['push', 'push-delete'];

/** Answers for a run that could not go on after its last call, from what git left. */
export async function unfinishedAnswer(
  runner: GitRunner,
  wt: RepoWorktree,
  { call, end, finished, pausedAt, remoteMoved, stash, typed }: UnfinishedStep,
  before: StateBefore,
): Promise<Exclude<Answer, { readonly kind: 'done' }>> {
  const text = end.kind === 'not-started' ? end.code : end.text;
  const step = writeStepOf(call);
  if (step === 'network' && end.kind === 'exited' && typed !== undefined) {
    const why = NOT_ALLOWED.test(text) ? undefined : readMissingAccess(text);
    if (why !== undefined) {
      const command = typedCommand(typed);
      return { kind: 'needs-input', why, command, text, finished };
    }
  }
  if (end.kind === 'cancelled' || end.kind === 'forced') {
    // One that was ended by force cannot remove them, and nothing would tell the user why each later git fails.
    const files = await readLocks(wt);
    return {
      ...{ kind: 'cancelled', isForced: end.kind === 'forced' },
      ...{ text, finished },
      ...(PUSHES.includes(call.form) && { mayHaveReachedRemote: true }),
      ...(files.length > 0 && {
        locks: { files, command: removeCommand(files) },
      }),
    };
  }
  const read = createFactReader(runner, wt);
  // Not from `git status`, which can fail for the same reason as the call did.
  const { operation } = await read.common();
  // Without a count from before one of now tells nothing.
  const conflicted =
    before.conflicted === undefined ? 0 : await read.conflicted();
  // Conflicts are told on standard output.
  const said = (end.kind === 'exited' && end.said) || text;
  const isPaused = pausedAt !== undefined;
  const at =
    pausedAt ??
    operation ??
    (call.form === 'stash-apply' ? 'stash' : undefined);
  const isInConflict = hasNewConflicts(conflicted, before);
  const waits = operation !== undefined && before.operation === undefined;
  if (step === 'local' && at && (isInConflict || isPaused || waits)) {
    const files = await readConflicts(runner, wt);
    return {
      ...{ kind: 'stopped', at, files, text: said, finished },
      ...(stash && { stash }),
    };
  }
  const isNotGoneOn =
    call.form === 'sequence' &&
    call.command === 'rebase' &&
    call.action === 'continue' &&
    conflicted === 0;
  const notStaged = isNotGoneOn ? await countNotStaged(runner, wt) : 0;
  return {
    ...{ kind: 'failed', text: said, finished },
    ...(notStaged > 0 && { notStaged }),
    ...(remoteMoved && { remoteMoved }),
  };
}

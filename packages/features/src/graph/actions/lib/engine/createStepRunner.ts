import {
  redactSecrets,
  writeStepOf,
  type GitRunner,
  type WriteCall,
  type WriteEnd,
  type WriteOne,
} from '@plumbline/tools/git';
import { readHead, type RepoWorktree } from '@plumbline/tools/repo';
import type { GraphHead } from '#features/graph/data';
import type { FactReader, StepRunner } from '../../types/operationSpec';
import type { StateBefore } from '../../types/stateBefore';
import type { StepName } from '../../types/stepName';
import { createFactReader } from '../facts/createFactReader';
import { readPushed } from '../facts/readPushed';
import { readWasFetched } from '../facts/readWasFetched';
import { valueOf } from '../facts/valueOf';
import type { RunControl } from './createRunning';
import { hasNewConflicts } from './hasNewConflicts';
import { refuse } from './refuse';
import { HandedOver, Unfinished } from './runEnds';

type ExitedEnd = Extract<WriteEnd, { kind: 'exited' }>;

/**
 * Puts what a push printed for each address and reference before what git said, which tells only that not all was done:
 * why one was refused, and the commit that was written over where another address took it.
 */
const withPrinted = (end: ExitedEnd): ExitedEnd => ({
  ...end,
  text: redactSecrets(
    [Buffer.from(end.stdout).toString().trimEnd(), end.text]
      .filter((one) => one !== '')
      .join('\n'),
  ),
});

/** Local calls after which git may bring back changes it had put away, by a setting of the user. */
const BRINGS_BACK: readonly WriteCall['form'][] = [
  ...(['merge', 'rebase', 'sequence'] as const),
];

/** Local calls that mean the same whatever is checked out. */
const WITHOUT_HEAD: readonly WriteCall['form'][] = ['forget-remote-branch'];

/** What the calls of one run have in common. */
export interface StepContext {
  readonly runner: GitRunner;
  readonly worktree: RepoWorktree;
  readonly write: WriteOne;
  readonly control: RunControl;
  /** Gets the name of every step that ended well. */
  readonly finished: StepName[];
  /** What was checked out at the preview. */
  readonly head: GraphHead;
  /** What was there before the run. */
  readonly before: StateBefore;
  /** What the facts were read with again. */
  readonly read: FactReader;
}

/** Creates what runs the calls of one run, while its repository is held. */
export function createStepRunner({
  runner,
  worktree: wt,
  write,
  finished,
  head,
  before,
  read,
  control: { cancelled, perform },
}: StepContext): StepRunner {
  // A run changes what these tell.
  const now = () => createFactReader(runner, wt);
  let hasWaited = false;
  const step = async (
    name: StepName,
    call: WriteCall,
    typed: readonly string[] | undefined,
  ): Promise<ExitedEnd> => {
    const kind = writeStepOf(call);
    if (kind === 'local' && hasWaited && !WITHOUT_HEAD.includes(call.form)) {
      // The user can have gone on in a terminal while a remote answered.
      const { head: present } = await now().refs();
      if (JSON.stringify(present) !== JSON.stringify(head)) {
        refuse('changed');
      }
    }
    hasWaited ||= kind === 'network';
    const end = await (cancelled.aborted
      ? ({ kind: 'cancelled', text: '' } as const)
      : perform(write, name, call));
    if (end.kind !== 'exited' || end.exitCode !== 0) {
      throw new Unfinished({ call, end, finished, typed });
    }
    if (BRINGS_BACK.includes(call.form)) {
      const present = now();
      // Not from `git status`, which can fail where the call ended well: that would tell it as failed.
      const { operation } = await present.common();
      const conflicted = await present.conflicted();
      const [newest] = (await present.refs()).stashes;
      const [older] = (await read.refs()).stashes;
      // git makes a stash of them where they do not fit any more, and ends well.
      const stash =
        newest?.commit === older?.commit ? undefined : newest?.commit;
      // git also ends well when it stops again where the list of a rebase says so.
      const waits = call.form === 'sequence' && operation === call.command;
      if (hasNewConflicts(conflicted, before) || waits || stash !== undefined) {
        const pausedAt = operation ?? 'stash';
        throw new Unfinished({ call, end, finished, typed, stash, pausedAt });
      }
    }
    finished.push(name);
    return end;
  };
  return {
    commonDir: wt.commonDir,
    run: async (name, call, typed) => (await step(name, call, typed)).stdout,
    runTold: async (name, call) =>
      (await step(name, call, undefined)).text.trim(),
    push: async (name, call, typed) => {
      try {
        return readPushed((await step(name, call, typed)).stdout);
      } catch (error) {
        if (error instanceof Unfinished && error.step.end.kind === 'exited') {
          const end = withPrinted(error.step.end);
          throw new Unfinished({ ...error.step, end });
        }
        throw error;
      }
    },
    compute: async (call) => {
      const end = await perform(write, 'prepare', call);
      if (end.kind !== 'exited') {
        throw new Unfinished({ call, end, finished });
      }
      return {
        ...end,
        giveUp: () => {
          throw new Unfinished({ call, end, finished });
        },
      };
    },
    rawCommits: (commits) => now().rawCommits(commits),
    handOver: (typed) => {
      throw new HandedOver(typed);
    },
    distance: (ours, theirs) => now().distance(ours, theirs),
    requireRange: (base, head, onto) => now().requireRange(base, head, onto),
    refs: () => now().refs(),
    addressOf: (remote) => now().addressOf(remote),
    wasFetched: async ({ remote, remoteRef }) =>
      readWasFetched(wt, await now().addressOf(remote), remoteRef),
    refreshIndex: async () => void (await write({ form: 'refresh-index' })),
    head: async () => valueOf(await readHead(runner, wt)) ?? '',
  };
}

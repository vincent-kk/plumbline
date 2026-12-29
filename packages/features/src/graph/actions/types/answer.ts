import type { GraphOperation } from '#features/graph/data';
import type { Sha } from '@plumbline/tools/git';
import type { OperationName, Operations } from './operations';
import type { StepName } from './stepName';

/** Why nothing was tried. */
export type Reason =
  /** Another operation runs in the repository. */
  | 'busy'
  /** Something the preview told is not so any more. */
  | 'changed'
  | 'operation-in-progress'
  | 'no-operation'
  /** git is in the middle of what has no command here, such as a bisect or, to go on, several picked commits. */
  | 'unsupported-operation'
  | 'invalid-name'
  | 'name-taken'
  /** What was named does not exist. */
  | 'not-found'
  | 'detached-head'
  | 'unborn-head'
  | 'no-upstream'
  /** The remote branch it follows has another name, or is the default one there. */
  | 'remote-stays'
  /** Nothing here tells whether it is; a fetch of the remote does. */
  | 'default-unknown'
  /** The branch follows one that no fetch keeps here; `git pull` in a terminal may know it. */
  | 'upstream-not-kept'
  | 'no-remote'
  /** Both sides have new commits, and neither a setting nor the user chose a way. */
  | 'way-not-chosen'
  | 'merge-commit'
  | 'root-commit'
  | 'not-on-branch'
  | 'nothing-to-do'
  | 'merge-in-range'
  /** A shallow clone ends within the commits. */
  | 'history-cut'
  /** The plan leaves out a commit, or names one twice. */
  | 'plan-not-whole'
  | 'would-conflict'
  /** An author cannot be written again as it is. */
  | 'author-not-kept'
  | 'cannot-sign'
  /** The files would not be the same after it. */
  | 'files-differ'
  | 'nothing-to-undo'
  /** The branch is not where the rewrite left it. */
  | 'moved-since';

/** A command for the user to run in a terminal. */
export interface TypedCommand {
  readonly argv: readonly string[];
  /** For sh, bash and zsh. */
  readonly posix: string;
  /** For PowerShell; missing when it cannot pass one of the words on. */
  readonly powershell?: string;
}

/** Locks of git in a repository; no later git can change what they stand for. */
export interface LeftLocks {
  /** Whole paths. Another git can be at work and need one, so nobody but the user removes them. */
  readonly files: readonly string[];
  readonly command: TypedCommand;
}

/** What was done before an answer that is not `done`. */
interface Unfinished {
  /** The steps that ended well. */
  readonly finished: readonly StepName[];
  /** What git and the hooks said, without credentials; written by others, so only a text. */
  readonly text: string;
}

/** Nothing was changed, for a reason, but for what a fetch before it brought. */
export interface Refusal {
  readonly kind: 'refused';
  readonly reason: Reason;
  /** The commit that would conflict, or that the reason is about. */
  readonly commit?: Sha;
  /** The files that would conflict. */
  readonly files?: readonly string[];
}

/** How a run ended. */
export type Answer<N extends OperationName = OperationName> =
  | {
      readonly kind: 'done';
      readonly done: Operations[N]['done'];
      /** What git and the hooks said, when git ended with an error although `HEAD` is where it was to go. */
      readonly text?: string;
    }
  /** git stopped at a conflict, or where the list of a rebase says so, and waits for the user. */
  | (Unfinished & {
      readonly kind: 'stopped';
      /** `stash` has nothing to abort: the stash is kept. */
      readonly at: GraphOperation | 'stash';
      /** Those in conflict; none when it only paused. */
      readonly files: readonly string[];
      /** Set when git ended the operation and made this stash of the changes that it had put away for it. */
      readonly stash?: Sha;
    })
  /** Only a terminal can go on. */
  | (Unfinished & {
      readonly kind: 'needs-input';
      readonly why: 'sign-in' | 'unknown-host' | 'setting';
      readonly command: TypedCommand;
    })
  | Refusal
  | (Unfinished & {
      readonly kind: 'failed';
      /** How many files have changes that are not staged, when git did not go on with a rebase: its words do not say why. */
      readonly notStaged?: number;
      /** The branch was to be deleted on a remote and stays, since it has other commits there than were fetched last. */
      readonly remoteMoved?: true;
    })
  | (Unfinished & {
      readonly kind: 'cancelled';
      /** Whether a local step was stopped by `forceStop`. */
      readonly isForced: boolean;
      /** Set when a push may have arrived; only a fetch can tell. */
      readonly mayHaveReachedRemote?: true;
      /** What git left because it was ended, and what removes it. */
      readonly locks?: LeftLocks;
    });

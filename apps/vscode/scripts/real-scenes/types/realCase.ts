import type {
  BlameAnswer,
  CommitInfo,
} from '@plumbline/core/tools/blame-engine';
import type { LineDiff } from '@plumbline/core/tools/blame-engine/history';
import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import type { CaseKind } from '../collect/caseKinds';

/** A line of a real file with everything the lenses were told about it. */
export interface RealCase {
  /** Unique, such as `cli/cli merge 1a2b3c4`. */
  readonly title: string;
  readonly kind: CaseKind;
  readonly worktree: RepoWorktree;
  readonly head: Sha;
  /** From the top of the worktree. */
  readonly path: string;
  readonly text: string;
  /** Counted from 1. */
  readonly line: number;
  /** The commit of the line. */
  readonly commit: Sha;
  readonly answer: BlameAnswer;
  /** What is known of each commit of the file. */
  readonly infos: readonly (readonly [Sha, CommitInfo])[];
  /** The whole message of the commit. */
  readonly message: string;
  /** The commits the message names, by the ids it uses. */
  readonly named: readonly (readonly [string, Sha])[];
  readonly change?: LineDiff;
  readonly trace?: PullTrace;
  readonly hasPicture: boolean;
}

/** What a run collected. */
export interface RealCases {
  /** When, in Unix seconds; the clock of the scenes stands still there. */
  readonly now: number;
  readonly cases: readonly RealCase[];
}

/** One reference as `for-each-ref` printed it; a text is empty where git has nothing to say. */
export interface RefRow {
  readonly ref: string;
  readonly type: string;
  readonly id: string;
  /** What an annotated tag leads to in the end. */
  readonly targetType: string;
  readonly targetId: string;
  readonly committedAt: string;
  readonly upstream: string;
  /** The remote that has what it follows, `.` for one of this repository, and the whole name there. */
  readonly upstreamRemote: string;
  readonly upstreamThere: string;
  /** The name here of what a push of git by itself goes to; empty when git refuses it, and in some cases when it does not. */
  readonly push: string;
  readonly pushRemote: string;
  /** The whole name there, only where a setting of the remote says what is pushed. */
  readonly pushThere: string;
  /** What it stands for, when it is another name of a reference. */
  readonly symref: string;
  /** `*` for the branch of the worktree that was asked. */
  readonly isHead: string;
  readonly worktree: string;
}

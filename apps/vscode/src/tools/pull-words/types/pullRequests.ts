import type { PullTracer } from '@plumbline/core/tools/pr-trace';
import type { Sha } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';

/** What a view tells beside its commits. */
export type ShownDetails = NonNullable<Parameters<PullTracer['watch']>[3]>;

/** The pull requests of commits, as the extension wires them for the lenses. */
export interface PullRequests extends Pick<
  PullTracer,
  'unwatch' | 'ask' | 'reopened' | 'get' | 'refsChanged'
> {
  /**
   * Says which commits a view shows now, as the tracer takes it.
   * @param details - `showsAuthors` when the view draws the pictures of their authors, which are loaded then.
   */
  watch(
    view: string,
    wt: RepoWorktree,
    commits: readonly Sha[],
    details?: ShownDetails,
  ): void;
  /**
   * Gives the picture of a commit's author as every view draws it, embedded and in its shape: the figure while there is
   * none. It asks for nothing, and `onChange` tells of another one.
   */
  picture(wt: RepoWorktree, commit: Sha): string;
  /** Whether what is shown is looked up without the user's request. */
  mayLookUp(): boolean;
  /** Where the token in use for a host came from; `undefined` before one was read. */
  authSource(host: string): 'gh' | 'vscode' | undefined;
  /**
   * Hears of worktrees with a trace that may have changed, often several times in a row.
   * @returns What ends the listening.
   */
  onChange(listener: (wt: RepoWorktree) => void): { dispose(): void };
}

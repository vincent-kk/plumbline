import type { GitError, Result, Sha } from '@plumbline/core/tools/git';
import type { RepoLocator, RepoWorktree } from '@plumbline/core/tools/repo';

/** How a document is read. */
interface ReadPermit {
  /** Whether git may fetch what a partial clone lacks. */
  readonly mayFetch: boolean;
}

/** What a commit did, as a text. */
interface Patch {
  /** It ends at a whole line when the limit cut it. */
  readonly text: string;
  /** The limit cut the text. */
  readonly truncated: boolean;
}

/** Where the read-only documents take their contents from. */
export interface RevisionSource {
  readonly history: {
    /**
     * Reads a file at a commit, as raw bytes. With the id of its content it can be read together with others that are asked
     * for at the same time.
     */
    readFile(
      wt: RepoWorktree,
      commit: Sha,
      path: Uint8Array,
      permit: ReadPermit & { readonly content?: Sha | undefined },
    ): Promise<Result<Uint8Array, GitError>>;
    /** Reads a commit's header, stat and patch, cut at `limitBytes`. */
    readPatch(
      wt: RepoWorktree,
      commit: Sha,
      limitBytes: number,
      permit: ReadPermit,
    ): Promise<Result<Patch, GitError>>;
  };
  /** Gives the worktree of a git folder once something found it. */
  readonly locator: Pick<RepoLocator, 'known' | 'onKnown'>;
}

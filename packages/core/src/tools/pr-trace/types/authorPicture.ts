import type { Sha } from '#core/tools/git';
import type { ApiHost } from '#core/tools/github';
import type { RepoWorktree } from '#core/tools/repo';

/** Reads the mail addresses of the authors of commits, in the background; those it cannot read are left out. */
export type ReadMails = (
  wt: RepoWorktree,
  commits: readonly Sha[],
) => Promise<ReadonlyMap<Sha, string>>;

/** The author of commits on a host; the same person is another one on another host. */
export interface Author {
  readonly host: ApiHost;
  /** In lowercase. It stays in memory. */
  readonly email: string;
}

/** What is stored of an author. */
export interface AuthorPicture {
  /** The address of the picture; missing when GitHub had none. */
  readonly picture?: string;
  /** When GitHub was asked, in Unix seconds. */
  readonly askedAt: number;
}

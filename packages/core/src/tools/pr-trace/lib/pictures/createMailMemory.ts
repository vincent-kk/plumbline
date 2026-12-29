import type { Sha } from '#core/tools/git';
import type { CommitMemory, RepoWorktree } from '#core/tools/repo';
import type { ReadMails } from '../../types/authorPicture';

/** An address is the same in every worktree. */
const EVERYWHERE = '';

/** The mail addresses of the authors of commits, in memory only. */
export interface MailMemory {
  /** Reads those that are not known yet; a commit is not read twice at a time. */
  read(wt: RepoWorktree, commits: readonly Sha[]): Promise<void>;
  /** Gives one in lowercase, once it was read. */
  of(commit: Sha): string | undefined;
}

/**
 * Creates it.
 * @param reader - Gives what reads them; nothing while they are not wanted.
 * @param onRead - Called with each commit whose address became known.
 * @param mails - Holds them.
 */
export function createMailMemory(
  reader: () => ReadMails | undefined,
  onRead: (wt: RepoWorktree, commit: Sha) => void,
  mails: CommitMemory<string>,
): MailMemory {
  const reading = new Map<Sha, Promise<void>>();
  const start = async (
    readMails: ReadMails,
    wt: RepoWorktree,
    commits: readonly Sha[],
  ) => {
    // Without an address there is no picture, and nothing else is missing.
    const found = await readMails(wt, commits).catch(() => new Map());
    found.forEach((mail, commit) => {
      mails.set(EVERYWHERE, commit, mail.toLowerCase());
      onRead(wt, commit);
    });
    commits.forEach((commit) => reading.delete(commit));
  };
  return {
    read: async (wt, commits) => {
      const readMails = reader();
      const open = commits.filter(
        (commit) => !mails.has(EVERYWHERE, commit) && !reading.has(commit),
      );
      if (readMails !== undefined && open.length > 0) {
        const done = start(readMails, wt, open);
        open.forEach((commit) => reading.set(commit, done));
      }
      await Promise.all(commits.map((commit) => reading.get(commit)));
    },
    of: (commit) => mails.get(EVERYWHERE, commit),
  };
}

import type { CommitInfoReader } from '@tools/blame-engine';
import type { ReadMails } from '@tools/pr-trace';

/** Reads the mail addresses of the authors of commits with their names, which are in memory for most of them. */
export const readMails =
  (commits: CommitInfoReader): ReadMails =>
  async (wt, ids) => {
    const read = await commits.read(wt, ids);
    const infos = read.ok ? [...read.value] : [];
    return new Map(infos.map(([id, { authorMail }]) => [id, authorMail]));
  };

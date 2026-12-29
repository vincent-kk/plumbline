import type { RawCommit } from '#core/features/graph/actions/types/rawCommit';
import type { CommitAuthor } from '#core/tools/git';

/** What follows the mail: the seconds and the zone. */
const DATE = /^> (-?\d+ [+-]\d+)$/;

/** Reads bytes in the encoding of a commit; what does not fit it is not kept as it was. */
export const textOf = (
  bytes: Uint8Array,
  { encoding = 'utf-8' }: Pick<RawCommit, 'encoding'>,
): string => {
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    // An encoding that only git's converter knows.
    return new TextDecoder().decode(bytes);
  }
};

/**
 * Takes the author of a commit apart, for `commit-tree`. All parts are empty when it is not in the
 * form git writes.
 */
export function authorOf(commit: RawCommit): CommitAuthor {
  const text = textOf(commit.author, commit);
  const open = text.indexOf('<');
  const close = text.lastIndexOf('>');
  const [, date] = DATE.exec(text.slice(close)) ?? [];
  return open === -1 || close < open || date === undefined
    ? { name: '', email: '', date: '' }
    : {
        name: text.slice(0, open).replace(/ $/, ''),
        email: text.slice(open + 1, close),
        date,
      };
}

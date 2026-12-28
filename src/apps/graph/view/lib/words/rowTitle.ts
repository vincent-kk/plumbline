import type { RowWords } from '../../types/row';

/** What GitHub writes for a merge; it only repeats the number and names the branch. */
const MERGE_TITLE = /^Merge pull request #(\d+) /;

/**
 * Says in a row what a commit brought: its title as git has it, or for a merge that of its pull request, once it is
 * known. The title of another one, which the merge does not name, takes no place of its words.
 */
export function rowTitle({ pull, subject }: RowWords): string {
  const [, number] = MERGE_TITLE.exec(subject) ?? [];
  const isOwn = number !== undefined && Number(number) === pull?.number;
  return (isOwn ? pull?.title : undefined) ?? subject;
}

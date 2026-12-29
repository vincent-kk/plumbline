import { REVISION_TEXT } from '#vscode/tools/revisions/constants/presentation';
import type { PageRange } from '#vscode/tools/revisions/types/filePage';
import { TIME_WORDS } from '#vscode/tools/time-words';
import { isWhole } from './isWhole';

/**
 * Gives the title of a tab, which says which files of how many are open unless all are. VS Code cuts what is at the end of a long title,
 * so this stands behind the first word.
 * @param title - That of the tab with all files. It begins with the number of a pull request or the id of a commit.
 */
export function pageTitle(title: string, page: PageRange): string {
  if (isWhole(page)) {
    return title;
  }
  const { of, separator, to } = REVISION_TEXT.page;
  const [first, last, all] = [page.start + 1, page.end, page.total].map((one) =>
    one.toLocaleString(TIME_WORDS.dateLocale),
  );
  const [name = '', ...words] = title.split(' ');
  const range = first === last ? first : `${first}${to}${last}`;
  return [
    ...[name, `${range} ${of} ${all}`],
    ...(words.length > 0 ? [words.join(' ')] : []),
  ].join(separator);
}

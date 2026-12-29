import { shortId } from '#vscode/tools/commit-facts';
import { quoted } from './quoted';

/** The most characters of a title inside of a sentence. */
const TITLE = 60;

/** Names a commit by its id and its title, since nobody knows a commit by an id alone. */
export function commitName(id: string, title: string | undefined): string {
  if (title === undefined || title === '') {
    return shortId(id);
  }
  const letters = [...title];
  const isLong = letters.length > TITLE;
  const cut = isLong ? `${letters.slice(0, TITLE - 1).join('')}…` : title;
  return `${shortId(id)} ${quoted(cut)}`;
}

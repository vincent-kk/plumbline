import type { Markup } from '#vscode/features/blame/types/markup';
import { COMMIT_ACTS, type TextPart } from '#vscode/tools/commit-facts';
import { commandLink } from '../markup/commandLink';
import { escapeText } from '../markup/gates/escapeText';
import { joinMarkup } from '../markup/joinMarkup';
import { pageLink } from '../markup/pageLink';

/**
 * Writes a text somebody else wrote: only addresses, numbers and the commits that are here become
 * links.
 * @param parts - What `readLinks` found in it.
 * @param open - The command that opens a commit, and a document whose worktree has it.
 */
export function linkText(
  parts: readonly TextPart[],
  { command, uri }: { readonly command: string; readonly uri: string },
): Markup {
  const { text: name } = COMMIT_ACTS.actions.openCommit;
  return joinMarkup(
    parts.map(({ text, url, commit }) => {
      const face = escapeText(text);
      if ((url ?? commit) === undefined) {
        return face;
      }
      return url === undefined
        ? commandLink(face, command, { uri, commit }, name)
        : pageLink(face, url, url);
    }),
  );
}

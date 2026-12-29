import type { Markup } from '#vscode/features/blame/types/markup';
import { pageLink } from './pageLink';

/**
 * Makes a link that runs a command.
 * @param face - What is shown of it.
 * @param argument - The command's one argument; none is passed when it is `undefined`.
 * @param name - The tooltip.
 */
export function commandLink(
  face: Markup,
  command: string,
  argument: unknown,
  name: string,
): Markup {
  const query =
    argument === undefined
      ? ''
      : `?${encodeURIComponent(JSON.stringify([argument]))}`;
  return pageLink(face, `command:${command}${query}`, name);
}

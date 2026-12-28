/**
 * A line of a codicon, then its text (card `len-11`).
 * @returns Text such as `$(warning) Blame fetch failed`.
 */
export const statusLine = ({
  icon,
  text,
}: {
  readonly icon: string;
  readonly text: string;
}): string => `$(${icon}) ${text}`;

/**
 * Takes the number of a pull request from the end of a commit's title, where GitHub writes it when a pull request is squashed.
 * @param number - That of the pull request; the title keeps any other.
 */
export function withoutPullNumber(
  summary: string,
  number: number | undefined,
): string {
  const title = summary.trimEnd();
  const end = `(#${number})`;
  return number !== undefined && title.endsWith(end)
    ? title.slice(0, -end.length)
    : summary;
}

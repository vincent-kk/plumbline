import type { Sha } from '@plumbline/core/tools/git';
import type { LinkPlaces } from '../../types/linkPlaces';

/** A piece of a text somebody else wrote: plain, or with an address or a commit to open. */
export interface TextPart {
  readonly text: string;
  readonly url?: string;
  readonly commit?: Sha;
}

/**
 * An address, a number with or without its repository, or what may be a commit id. A browser reads
 * a backslash in an address as a slash, which would hide the server it leads to. The names have the
 * lengths GitHub allows, so that a long row of letters is not read again from each one.
 */
const LINKS =
  /(?<url>https?:\/\/(?:\[[\da-f:.]{2,45}\](?![^\s<>"\\]*[^\s<>"\\.,;:!?)\]'])|[^\s<>"\\]*[^\s<>"\\.,;:!?)\]']))|(?<![\w/#])(?<repository>[\w.-]{1,39}\/[\w.-]{1,100})?#(?<number>\d{1,10})\b|\b(?<id>[0-9a-f]{7,64})\b/g;

/** A longer address is no link: each line it is broken into would hold it whole. */
const ADDRESS_MAX = 1000;

/**
 * Finds the links a text may have; everything else of it stays text. A number leads to the page of
 * an issue, from which GitHub sends on to a pull request, so nothing has to be asked for it.
 */
export function readLinks(
  text: string,
  { repositoryUrl, commits, isWithoutLinks }: LinkPlaces,
): readonly TextPart[] {
  if (isWithoutLinks) {
    return [{ text }];
  }
  const pageOf = (number: string, repository?: string) =>
    repositoryUrl &&
    `${repository === undefined ? repositoryUrl : new URL(`/${repository}`, repositoryUrl).toString()}/issues/${number}`;
  const parts: TextPart[] = [];
  let end = 0;
  for (const match of text.matchAll(LINKS)) {
    const { url, repository, number, id } = match.groups ?? {};
    const page =
      url === undefined
        ? number && pageOf(number, repository)
        : url.length <= ADDRESS_MAX && url;
    const commit = id && commits.get(id);
    parts.push(
      { text: text.slice(end, match.index) },
      { text: match[0], ...(page && { url: page }), ...(commit && { commit }) },
    );
    end = match.index + match[0].length;
  }
  return [...parts, { text: text.slice(end) }].filter((part) => part.text);
}

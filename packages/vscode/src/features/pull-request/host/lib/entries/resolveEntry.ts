import { repositoryName } from '@plumbline/core/tools/github';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { Place } from '../../types/review';
import type { ReviewDependencies } from '../../types/reviewDependencies';
import type { Places } from '../state/findPlaces';

/** A number alone, as the user may write it. */
const NUMBER = /^#?(\d{1,9})$/;

/** What an entry leads to: a pull request, a choice the user must make, or why neither. */
export type Entry =
  | { readonly place: Place; readonly number: number }
  /** A number while several repositories could be meant. */
  | { readonly number: number }
  | { readonly message: string };

/**
 * Finds the pull request a text names.
 * @param text - A number, or the address of a page.
 * @param found - The repositories of the worktree; an address of any other is refused, since
 *   its commits could only come from a server no remote names.
 */
export function resolveEntry(
  { readPullUrl }: Pick<ReviewDependencies, 'readPullUrl'>,
  text: string,
  { place, places }: Pick<Places, 'place' | 'places'>,
): Entry {
  const { invalid, otherHost, otherRepository } = REVIEW_TEXT.entry;
  const [, digits] = NUMBER.exec(text.trim()) ?? [];
  if (digits !== undefined && Number(digits) > 0) {
    const number = Number(digits);
    return place === undefined ? { number } : { place, number };
  }
  const page = readPullUrl(text);
  if (page === undefined || page.target.support === 'not-github') {
    return { message: invalid };
  }
  const { target, number } = page;
  if (target.support !== 'supported') {
    return { message: `${target.host} ${otherHost}` };
  }
  const { owner, repo } = target.repository;
  const name = repositoryName(target.repository);
  const named = places.find((one) => repositoryName(one.repository) === name);
  return named === undefined
    ? { message: `${owner}/${repo} ${otherRepository}` }
    : { place: named, number };
}

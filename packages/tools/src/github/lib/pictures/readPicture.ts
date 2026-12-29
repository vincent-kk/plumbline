import {
  GITHUB_PICTURE_HOST,
  PICTURE_LENGTH_MAX,
  PICTURE_QUERIES,
} from '../../constants/pictures';
import type { ApiHost } from '../../types/auth';

/** A path that stays one address wherever it is written, also in Markdown. */
const PLAIN_PATH = /^[\w./~-]+$/;

/** Whether the pictures of a GitHub host come from this server, which is it or below it. */
const isServerOf = ({ host, kind }: ApiHost, server: string) =>
  kind === 'github'
    ? server === GITHUB_PICTURE_HOST
    : server === host || server.endsWith(`.${host}`);

/**
 * Reads the address of a picture GitHub gave.
 * @param host - The host that was asked; a picture of any other server is refused.
 * @returns The address without its query, to which the caller may add `?s=<pixels>`; `undefined`
 *   for one that may hold more than a picture's place, such as a mail address or a token.
 */
export function readPicture(value: unknown, host: ApiHost): string | undefined {
  const url = typeof value === 'string' ? URL.parse(value) : null;
  if (
    url === null ||
    url.protocol !== 'https:' ||
    `${url.username}${url.password}` !== '' ||
    !isServerOf(host, url.host) ||
    !PLAIN_PATH.test(url.pathname) ||
    [...url.searchParams.keys()].some((key) => !PICTURE_QUERIES.includes(key))
  ) {
    return undefined;
  }
  const address = `${url.origin}${url.pathname}`;
  return address.length > PICTURE_LENGTH_MAX ? undefined : address;
}

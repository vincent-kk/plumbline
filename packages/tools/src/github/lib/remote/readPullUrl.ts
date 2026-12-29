import type { RemoteHosts, RemoteTarget } from '../../types/remote';
import { isPullNumber } from '../pulls/isPullNumber';
import { identifyRemote } from './identifyRemote';
import { parseRemoteAddress } from './parseRemoteAddress';

/**
 * The page of a pull request or of a part of it: its repository's address and its number. The
 * scheme may be missing, as when a browser hides it.
 */
const PULL_PAGE =
  /^(?:https:\/\/)?((?:[^/?#\s]+\/){2}[^/?#\s]+)\/pull\/(\d{1,9})(?:[/?#]\S*)?$/i;

/** An address between angle brackets, as mail and Markdown write it. */
const IN_BRACKETS = /^<(.*)>$/;

/**
 * Reads the address of a pull request's page as the user copies it from a browser.
 * @param text - What the user wrote.
 * @param hosts - The user's settings about hosts; they decide which ones are GitHub.
 * @returns The number, and what the address points to; `undefined` for any other text.
 */
export function readPullUrl(
  text: string,
  hosts: RemoteHosts,
): { readonly target: RemoteTarget; readonly number: number } | undefined {
  const address = text.trim().replace(IN_BRACKETS, '$1');
  const [, repository, digits] = PULL_PAGE.exec(address) ?? [];
  const number = Number(digits);
  return repository !== undefined && isPullNumber(number)
    ? {
        target: identifyRemote(
          parseRemoteAddress(`https://${repository}`),
          hosts,
        ),
        number,
      }
    : undefined;
}

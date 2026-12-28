import { GITHUB_PICTURE_HOST } from '../../constants/pictures';
import type { ApiHost } from '../../types/auth';

/** The address GitHub gives an account that hides its own; it starts with the account's id. */
const NO_REPLY = /^(\d+)\+[^@]+@users\.noreply\.github\.com$/i;

/**
 * Makes the address of the picture of an author from their mail address alone.
 * @param host - The host of the repository; only github.com has these accounts.
 * @returns The address, to which the caller may add `?s=<pixels>`, or `undefined`.
 */
export function noreplyPicture(
  email: string,
  { kind }: ApiHost,
): string | undefined {
  const id = kind === 'github' ? NO_REPLY.exec(email)?.[1] : undefined;
  return id && `https://${GITHUB_PICTURE_HOST}/u/${id}`;
}

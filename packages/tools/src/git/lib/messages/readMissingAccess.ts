/**
 * What git prints when the host wants a sign-in or refuses the one it got. A host may also answer
 * "not found" for a repository it hides.
 */
const SIGN_IN = [
  /could not read (?:Username|Password) for/,
  /Authentication failed for/,
  /The requested URL returned error: 40[13]\b/,
  /Permission denied \(/,
  /Too many authentication failures/,
  /enabled or enforced SAML SSO/,
  /repository '.*' not found/,
  /ERROR: Repository not found/,
];

/**
 * What `ssh` prints for a host it has not met, and what it prints before that for a key that has
 * changed or was revoked, by `known_hosts` or by the file of `RevokedHostKeys`.
 */
const HOST_KEY = /Host key verification failed/;
const HOST_KEY_REFUSED =
  /REMOTE HOST IDENTIFICATION HAS CHANGED|REVOKED HOST KEY DETECTED|revoked (?:by|keys) file/;

/**
 * Tells what a call to a remote failed for, when only the user can give it in a terminal.
 * @param text - What git said, in English.
 * @returns Nothing for every other failure, and for a host whose key is not the one it had.
 */
export function readMissingAccess(
  text: string,
): 'sign-in' | 'unknown-host' | undefined {
  if (SIGN_IN.some((message) => message.test(text))) {
    return 'sign-in';
  }
  return HOST_KEY.test(text) && !HOST_KEY_REFUSED.test(text)
    ? 'unknown-host'
    : undefined;
}

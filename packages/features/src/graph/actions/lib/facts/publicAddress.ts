const SLASH = '/';

/** Takes the user name off the short form of ssh, such as git@host:path. */
function withoutUser(address: string): string {
  const colon = address.indexOf(':');
  const host = address.slice(0, Math.max(colon, 0));
  const at = host.lastIndexOf('@');
  return host.includes(SLASH) || at === host.length - 1
    ? address
    : address.slice(at + 1);
}

/**
 * Gives an address as git writes it into the title of a merge: without the user information, and
 * without what is the same for every repository at its end.
 */
export function publicAddress(address: string): string {
  const shown = withoutUser(
    address.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/]*@/i, '$1'),
  );
  let end = shown.length;
  while (shown[end - 1] === SLASH) {
    end -= 1;
  }
  return shown.slice(0, end).replace(/\.git$/, '');
}

const SCHEME_END = '://';
/** A user name and a colon before the first slash. */
const HAS_COLON = /^[^/?#:]*:/;
/** What cannot stand in the user information as it is, so that the host is not known for sure. */
const ODD = /[/?#]/;

/**
 * Leaves the user information out of an address. A password may hold a slash as it is, which
 * nothing tells from a path with an @; all before the last @ then becomes the mask. Only an @ right
 * behind a slash is spared, as in the name of a package, when no colon comes before the first slash.
 * An address that has the mask already stays.
 * @param address - From the end of the scheme to the next space or quotation mark.
 */
export function hideUserOf(address: string, mask: string): string {
  const rest = address.slice(SCHEME_END.length);
  // An address in the path has a user name and a colon of its own.
  const hidesAll = HAS_COLON.test(rest) || rest.includes(SCHEME_END);
  let at = rest.lastIndexOf('@');
  while (at > 0 && !hidesAll && rest[at - 1] === '/') {
    at = rest.lastIndexOf('@', at - 1);
  }
  if (at === -1 || rest.slice(0, at) === mask) {
    return address;
  }
  const isOdd = ODD.test(rest.slice(0, at));
  return `${SCHEME_END}${isOdd ? `${mask}@` : ''}${rest.slice(at + 1)}`;
}

import { WEB_SCHEMES } from '#core/tools/github/constants/remoteAddress';

/** The syntactic parts of an address with a host; the user part is already gone. */
export interface AddressParts {
  readonly scheme: string;
  readonly host: string;
  readonly port?: number;
  readonly path: string;
  readonly hadCredentials: boolean;
}

const URL_FORM = /^([a-z][a-z0-9+.-]*):\/\/([^/]*)(\/.*)?$/i;
const HOST_AND_PORT = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d+))?$/i;

/**
 * Splits an address of the form `scheme://user@host:port/path`.
 * @param address - The trimmed address.
 * @returns The parts; `local` for a `file:` URL; `invalid` for a URL whose host cannot be
 *   told from its user part; `undefined` when the address is not a URL.
 */
export function splitUrl(
  address: string,
): AddressParts | 'local' | 'invalid' | undefined {
  const [, scheme, authority, path = ''] = URL_FORM.exec(address) ?? [];
  if (scheme === undefined || authority === undefined) {
    return undefined;
  }
  const [before = '', after, ...more] = authority.split('@');
  if (more.length > 0) {
    return 'invalid';
  }
  const name = scheme.toLowerCase();
  if (name === 'file') {
    return 'local';
  }
  const [, host, port] = HOST_AND_PORT.exec(after ?? before) ?? [];
  if (host === undefined) {
    return 'invalid';
  }
  return {
    scheme: name,
    host: host.toLowerCase(),
    ...(port === undefined ? {} : { port: Number(port) }),
    path,
    hadCredentials:
      after !== undefined &&
      (WEB_SCHEMES.includes(name) || before.includes(':')),
  };
}

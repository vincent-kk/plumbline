import { DEFAULT_PORTS } from '../../constants/remoteAddress';
import type { RemoteAddress } from '../../types/remote';
import { readRepositoryPath } from './parse/readRepositoryPath';
import { splitScp } from './parse/splitScp';
import { splitUrl } from './parse/splitUrl';

/** Characters that make an address refused: a query, a fragment or inner whitespace. */
const REFUSED = /[\s?#]/;

const withoutHost = (form: 'local' | 'invalid', hadCredentials: boolean) => ({
  form,
  pathPrefix: '',
  isRepositoryPath: false,
  hadCredentials,
});

/**
 * Splits what `git remote get-url` printed, without git, network or SSH configuration
 * (card `gh-2`).
 * @param output - The address after `insteadOf`, never the configured text.
 * @returns The parts. The user part is dropped, and a refused address leaves every part
 *   empty, so no secret of the address is in the result.
 */
export function parseRemoteAddress(output: string): RemoteAddress {
  const address = output.trim();
  const url = splitUrl(address);
  const parts =
    address === '' || REFUSED.test(address)
      ? 'invalid'
      : (url ?? splitScp(address));
  if (parts === 'local') {
    return withoutHost('local', false);
  }
  if (parts === 'invalid') {
    return withoutHost('invalid', /[@?#]/.test(address));
  }
  const { path, ...rest } = parts;
  return {
    form: url === undefined ? 'scp' : 'url',
    ...rest,
    ...readRepositoryPath(DEFAULT_PORTS.has(parts.scheme) ? path : ''),
  };
}

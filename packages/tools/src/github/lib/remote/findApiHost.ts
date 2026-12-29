import {
  GITHUB_HOST,
  GITHUB_HOST_NAMES,
  WEB_SCHEMES,
} from '../../constants/remoteAddress';
import type { GithubRepository } from '../../types/remote';
import { hostName } from './hostName';
import { registeredHosts } from './registeredHosts';

/**
 * Finds the GitHub host an address belongs to.
 * @param scheme - The scheme of the address. The port of a web address is the API's; the
 *   port of any other says nothing about the API, so those compare by name.
 * @param host - The host of the address in lower case, with a port that is not the default.
 * @param enterpriseHosts - The registered hosts, as the user wrote them; one no API
 *   address can be made from is ignored.
 * @returns github.com or the registered host; `ambiguous` when the name is registered with
 *   several ports and the address does not tell which; `undefined` when there is none.
 */
export function findApiHost(
  scheme: string,
  host: string,
  enterpriseHosts: readonly string[],
): Pick<GithubRepository, 'host' | 'kind'> | 'ambiguous' | undefined {
  if (GITHUB_HOST_NAMES.includes(hostName(host))) {
    return { host: GITHUB_HOST, kind: 'github' };
  }
  const isWeb = WEB_SCHEMES.includes(scheme);
  const [found, ...others] = registeredHosts(enterpriseHosts).hosts.filter(
    (name) => (isWeb ? name === host : hostName(name) === hostName(host)),
  );
  if (found === undefined) {
    return undefined;
  }
  return others.length > 0 ? 'ambiguous' : { host: found, kind: 'enterprise' };
}

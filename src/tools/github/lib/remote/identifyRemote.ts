import {
  DEFAULT_PORTS,
  SSH_SCHEMES,
  WEB_SCHEMES,
} from '../../constants/remoteAddress';
import type {
  RemoteAddress,
  RemoteHosts,
  RemoteTarget,
} from '../../types/remote';
import { findApiHost } from './findApiHost';

/** The scheme by which a mapped host is compared: with its port, as the API is reached. */
const API_SCHEME = 'https';

/** The host the user mapped an alias to, without regard to case. */
const aliasTarget = (aliases: RemoteHosts['sshHostAliases'], alias: string) =>
  Object.entries(aliases)
    .find(([name]) => name.trim().toLowerCase() === alias)?.[1]
    .trim()
    .toLowerCase();

/** The host of a web address with its port, unless it is the default; else the name. */
const hostOf = (scheme: string, host: string, port: number | undefined) =>
  port === undefined ||
  !WEB_SCHEMES.includes(scheme) ||
  port === DEFAULT_PORTS.get(scheme)
    ? host
    : `${host}:${port}`;

/**
 * Decides what an address points to under the user's settings (cards `gh-1`, `gh-2`,
 * `gh-10`).
 * @param address - The split address.
 * @param hosts - The registered Enterprise hosts and the SSH aliases.
 * @returns The repository, or why GitHub is not asked. An alias maps an SSH host that is
 *   neither github.com nor registered, and only to a host that is one of them.
 */
export function identifyRemote(
  address: RemoteAddress,
  hosts: RemoteHosts,
): RemoteTarget {
  const { scheme, owner, repo } = address;
  if (
    !address.isRepositoryPath ||
    scheme === undefined ||
    address.host === undefined ||
    owner === undefined ||
    repo === undefined
  ) {
    return { support: 'not-github' };
  }
  const own = hostOf(scheme, address.host, address.port);
  const direct = findApiHost(scheme, own, hosts.enterpriseHosts);
  const mayBeAlias = direct === undefined && SSH_SCHEMES.includes(scheme);
  const mapped = mayBeAlias
    ? aliasTarget(hosts.sshHostAliases, own)
    : undefined;
  if (mayBeAlias && mapped === undefined) {
    return { support: 'unresolved-alias', host: own };
  }
  const api =
    mapped === undefined
      ? direct
      : findApiHost(API_SCHEME, mapped, hosts.enterpriseHosts);
  return api === undefined || api === 'ambiguous'
    ? { support: 'unsupported-host', host: mapped ?? own }
    : { support: 'supported', repository: { ...api, owner, repo } };
}

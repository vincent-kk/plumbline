import { TENANT_HOST } from '../../constants/api';
import { hostName } from './hostName';

/** Whether an API address can be made from a registered name (card `gh-11`). */
const isUsable = (name: string) =>
  URL.canParse(`https://${name}`) &&
  new URL(`https://${name}`).host === name &&
  (!/(?:^|\.)ghe\.com$/.test(hostName(name)) || TENANT_HOST.test(name));

/**
 * Splits the Enterprise hosts the user registered by whether they can be used.
 * @param entries - The setting's entries, as the user wrote them.
 * @returns The hosts in lower case, each once and without the default port, and the entries
 *   no API address can be made from, unchanged.
 */
export function registeredHosts(entries: readonly string[]): {
  readonly hosts: readonly string[];
  readonly ignored: readonly string[];
} {
  const normalized = entries.map((entry) => ({
    entry,
    host: entry.trim().toLowerCase().replace(/:443$/, ''),
  }));
  const usable = normalized.filter(({ host }) => isUsable(host));
  return {
    hosts: [...new Set(usable.map(({ host }) => host))],
    ignored: normalized
      .filter(({ host }) => !isUsable(host))
      .map(({ entry }) => entry),
  };
}

import type { RemoteHosts } from '@plumbline/core/tools/github';
import { SETTING_KEY } from '../../constants/settings';
import type { SettingsSource } from './readSettings';

/** The settings about GitHub (card `gh-10`); none changes a stored result. */
export interface GithubSettings {
  readonly hosts: RemoteHosts;
  /** Gives the `gh` account the user named for a host. */
  readonly accountOf: (host: string) => string | undefined;
}

/** The entries of a table whose value is a text; none for a value that is no table. */
const textEntries = (value: unknown): readonly [string, string][] =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      )
    : [];

/**
 * Reads the settings about GitHub.
 * @param source - The `plumbline` configuration section.
 * @returns The settings without the entries of another type, because `settings.json` is
 *   user input that the manifest schema does not enforce.
 */
export function readGithubSettings(source: SettingsSource): GithubSettings {
  const listed = source.get(SETTING_KEY.githubEnterpriseHosts);
  const accounts = textEntries(source.get(SETTING_KEY.githubAccounts));
  return {
    hosts: {
      enterpriseHosts: Array.isArray(listed)
        ? listed.filter((entry) => typeof entry === 'string')
        : [],
      sshHostAliases: Object.fromEntries(
        textEntries(source.get(SETTING_KEY.githubSshHostAliases)),
      ),
    },
    accountOf: (host) =>
      accounts
        .find(([name]) => name.trim().toLowerCase() === host.toLowerCase())?.[1]
        .trim() || undefined,
  };
}

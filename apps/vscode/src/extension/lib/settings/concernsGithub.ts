import { ENTERPRISE_SERVER_SETTINGS } from '../../constants/github';
import { WATCHED_SETTINGS } from '../../constants/settings';

/**
 * Tells whether a change of the settings may change what GitHub is asked, and with which
 * token. VS Code's own Enterprise settings count, since they decide whose session is used.
 */
export function concernsGithub(event: {
  affectsConfiguration(section: string): boolean;
}): boolean {
  return [WATCHED_SETTINGS.github, ENTERPRISE_SERVER_SETTINGS.section].some(
    (section) => event.affectsConfiguration(section),
  );
}

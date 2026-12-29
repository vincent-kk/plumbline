import type { Filter } from '#vscode/features/pull-request';
import { SETTING_KEY } from '../../constants/settings';
import type { SettingsSource } from './readSettings';

/**
 * Reads the filters of the reviewer (cards `prv-2`, `prv-4`). VS Code has merged the scopes by
 * name before, so a workspace changes one filter without repeating the others.
 * @param source - The `plumbline` configuration section.
 * @returns The filters that have a list of rules or hide by comments, in the order of the setting; `null` turns one
 *   off, and any other value is left out, because `settings.json` is user input.
 */
export function readReviewFilters(source: SettingsSource): Filter[] {
  const table = source.get(SETTING_KEY.pullRequestFilters);
  if (typeof table !== 'object' || table === null || Array.isArray(table)) {
    return [];
  }
  return Object.entries(table).flatMap(([name, value]) => {
    const { exclude, hideCommentOnly } = (value ?? {}) as {
      exclude?: unknown;
      hideCommentOnly?: unknown;
    };
    const rules: unknown[] = Array.isArray(exclude) ? exclude : [];
    const hidesComments = hideCommentOnly === true;
    return Array.isArray(exclude) || hidesComments
      ? [
          {
            ...{
              name,
              exclude: rules.filter((rule) => typeof rule === 'string'),
            },
            ...(hidesComments && { hideCommentOnly }),
          },
        ]
      : [];
  });
}

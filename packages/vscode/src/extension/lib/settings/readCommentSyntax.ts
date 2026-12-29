import {
  toCommentSyntax,
  type CommentSyntax,
} from '@plumbline/core/features/pull-request/diff';
import { SETTING_KEY } from '../../constants/settings';
import type { SettingsSource } from './readSettings';

/** The languages of the setting, and why others are left out. */
export interface CommentLanguages {
  readonly languages: readonly CommentSyntax[];
  /** A line for the log for each that is wrong. */
  readonly problems: readonly string[];
}

/**
 * Reads how the comments of the languages are written (card `prd-8`). VS Code has merged the scopes by name before, so
 * a workspace changes one language without repeating the others.
 * @param source - The `plumbline` configuration section.
 */
export function readCommentSyntax(source: SettingsSource): CommentLanguages {
  // VS Code gives a proxy, which cannot go to another thread; the setting is JSON.
  const table: unknown = JSON.parse(
    JSON.stringify(source.get(SETTING_KEY.pullRequestCommentSyntax) ?? null),
  );
  const languages: CommentSyntax[] = [];
  const problems: string[] = [];
  const isTable =
    typeof table === 'object' && table !== null && !Array.isArray(table);
  for (const [name, value] of Object.entries(isTable ? table : {})) {
    if (value === null) {
      continue;
    }
    const read = toCommentSyntax(value);
    if ('wrong' in read) {
      const keys = read.wrong.map((key) => JSON.stringify(key)).join(', ');
      problems.push(
        `plumbline.${SETTING_KEY.pullRequestCommentSyntax}: ${JSON.stringify(name)} is left out. ${keys === '' ? 'It is no object' : `Not usable: ${keys}`}`,
      );
    } else {
      languages.push(read);
    }
  }
  return { languages, problems };
}

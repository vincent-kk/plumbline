import { SHOWN_PULLS_MAX } from '../../constants/traces';
import type { StorableAnswer, StoredAnswer } from '../../types/storedAnswer';
import { isMerged } from './isMerged';

/**
 * Gives the entry an answer may be stored as (cards `prt-8`, `prt-13`).
 * @returns The entry, or `undefined` for an answer that lives in memory only: an open pull
 *   request, only closed ones, a commit GitHub does not have, or unread pages.
 */
export function storedFrom(answer: StorableAnswer): StoredAnswer | undefined {
  if (answer.kind === 'local' || answer.kind === 'search') {
    return answer;
  }
  if (answer.kind === 'no-longer-none') {
    return { kind: 'none', checkedAt: 0 };
  }
  const { choice, pulls, askedAt, picture } = answer;
  const extra = picture === undefined ? {} : { picture };
  if (choice.kind === 'merged' && choice.certain) {
    const [chosen, ...others] = pulls
      .filter(isMerged)
      .slice(0, SHOWN_PULLS_MAX);
    const { fromTitle } = choice;
    return (
      chosen && {
        ...{ kind: 'found', pulls: [chosen, ...others], ...extra },
        ...(fromTitle && { fromTitle }),
      }
    );
  }
  return choice.kind === 'none' && choice.certain
    ? {
        ...{ kind: 'none', checkedAt: askedAt, ...extra },
        ...(choice.refuted !== undefined && { refuted: choice.refuted }),
      }
    : undefined;
}

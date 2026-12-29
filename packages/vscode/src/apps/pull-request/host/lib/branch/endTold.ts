import { cleanText } from '@plumbline/core/tools/safe-text';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { CheckoutEnd } from '../../types/checkout';
import type { Told } from '../../types/toPage';
import { pullProblem } from '../state/pullProblem';
import { toldOf } from '../view/shown/toldOf';

const TEXT = REVIEW_TEXT.branch;

/** Joins the parts that say something. */
const joined = (...parts: readonly string[]) => parts.filter(Boolean).join(' ');
const wordsOfGit = (words: string) =>
  words.trim() === '' ? '' : `${TEXT.git} ${words.trim()}`;

/**
 * Says what a press on the button for the branch did not do.
 * @param name - Of the branch that was to be checked out.
 * @param host - Of the repository, for a fetch that failed.
 * @returns Nothing when all was done or the user stopped it, which the button itself shows.
 */
export function endTold(
  end: CheckoutEnd,
  name: string,
  host: string,
  nowSeconds: number,
): Told | undefined {
  switch (end.kind) {
    case 'done': {
      const { notUpdated, said } = end;
      const [before, after] = TEXT.notUpdated;
      return notUpdated !== undefined
        ? {
            kind: 'warning',
            text: joined(
              `${before} “${cleanText(name)}”, ${after}`,
              wordsOfGit(notUpdated),
            ),
          }
        : said !== undefined
          ? { kind: 'warning', text: joined(TEXT.said, wordsOfGit(said)) }
          : undefined;
    }
    case 'refused': {
      const reason = end.reason === undefined ? '' : TEXT.reasons[end.reason];
      return { kind: 'note', text: joined(TEXT.notSwitched, reason) };
    }
    case 'failed':
      return {
        kind: 'problem',
        text: joined(TEXT.notSwitched, wordsOfGit(end.text)),
      };
    case 'not-fetched': {
      const { failure } = end;
      if (failure.kind === 'cancelled') {
        return undefined;
      }
      // Its button would ask for the pull request again, and not switch.
      const { kind, text } = toldOf(pullProblem(failure, host, nowSeconds));
      return { kind, text: joined(TEXT.notSwitched, text) };
    }
  }
}

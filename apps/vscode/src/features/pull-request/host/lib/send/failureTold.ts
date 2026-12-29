import { cleanText } from '@plumbline/core/tools/safe-text';
import type { SendFailure } from '@plumbline/core/tools/github';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { Told } from '../../types/toPage';
import { githubProblem } from '../state/githubProblem';
import { toldOf } from '../view/shown/toldOf';

/**
 * Says why not all was sent.
 * @param now - In Unix seconds, from which a limit is counted.
 */
export function failureTold(
  failure: SendFailure,
  host: string,
  now: number,
): Told {
  const { lost, marksUnknown, notAll, refused } = REVIEW_TEXT.sending;
  switch (failure.kind) {
    case 'refused': {
      const words = failure.words.map((one) => cleanText(one));
      return { kind: 'problem', text: [refused, ...words].join(' ') };
    }
    case 'not-sent': {
      const told = toldOf(githubProblem(failure.failure, host, now));
      // To do again what failed is another press on `send`.
      const act = told.act === 'signIn' ? { act: told.act } : {};
      return { kind: told.kind, text: `${notAll} ${told.text}`, ...act };
    }
    case 'unknown':
      return {
        kind: 'warning',
        text: failure.isReview ? lost : marksUnknown,
      };
  }
}

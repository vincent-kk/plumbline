// filid:contract AC-pr-review-page-rules
import { expect, it, vi } from 'vitest';
import { MOST_MESSAGE_CHARACTERS } from '#vscode/features/pull-request/view/constants/messageLimit';
import { VERDICTS } from '#vscode/features/pull-request/view/constants/texts';
import { maySend } from '#vscode/features/pull-request/view/lib/model/maySend';
import { waitingOf } from '#vscode/features/pull-request/view/lib/model/waitingOf';
import { MOST_COMMENT_CHARACTERS } from '../constants/commentLimit';
import { planSend } from '../lib/send/planSend';
import { whyNotSent } from '../lib/send/whyNotSent';
import type { Unsent } from '../types/unsent';
import { changed, diffOf, HEAD } from './helpers/reviewSetup';
import { NEW_HEAD, WAITING } from './helpers/sendingSetup';

vi.mock('vscode', () => import('#vscode/__tests__/helpers/fakeVscode'));

const DIFF = diffOf([changed('docs/b.md')]);
const TICKS: Unsent['ticks'] = new Map([
  ['docs/b.md', { isViewed: true, blob: 'c'.repeat(40) }],
]);

it.each(
  VERDICTS.flatMap(([verdict]) =>
    ['', ' \n', 'Good'].map((message) => [verdict, message] as const),
  ),
)(
  'the button for "%s" with the message %j can be pressed exactly when something would be sent',
  (verdict, message) => {
    for (const comments of [[], [WAITING]]) {
      for (const ticks of [new Map() as Unsent['ticks'], TICKS]) {
        for (const head of [HEAD, NEW_HEAD]) {
          const draft = { verdict, body: message };
          const reviews = new Set<string>();
          const marks = new Map<string, never>();
          const sent = { attempts: [], comments, draft, reviews };
          const unsent = { ...sent, marks, ticks };
          const plan = planSend(unsent, DIFF, head);
          const { review } = plan;
          const isAllowed =
            whyNotSent(true, { isMine: false }, draft) === undefined;
          const counts = { files: ticks.size, comments: comments.length };
          const all = counts.files + counts.comments;
          const waiting = waitingOf({ ...counts, all }, head !== HEAD);
          expect(maySend({ verdict, message }, waiting)).toBe(
            isAllowed && (review !== undefined || plan.marks.length > 0),
          );
        }
      }
    }
  },
);

it('the limit of a message is the same', () => {
  expect(MOST_MESSAGE_CHARACTERS).toBe(MOST_COMMENT_CHARACTERS);
});

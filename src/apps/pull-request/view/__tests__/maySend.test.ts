// filid:contract AC-pr-view-sending
import { expect, it } from 'vitest';
import { maySend } from '../lib/model/maySend';
import { whatWaits } from '../lib/words/whatWaits';
import { VERDICTS } from '../constants/texts';

it.each([
  ['approve', '', 0, true],
  ['request-changes', '', 3, false],
  ['request-changes', ' \n', 3, false],
  ['request-changes', 'The left side is missing', 0, true],
  ['comment', '', 0, false],
  ['comment', ' ', 0, false],
  ['comment', 'Well done', 0, true],
  ['comment', '', 1, true],
] as const)(
  'a review with "%s", the message "%s" and %i that wait can be sent: %s',
  (verdict, message, unsent, can) => {
    expect(maySend({ verdict, message }, unsent)).toBe(can);
  },
);

it('names what waits, and something whenever a review can be sent', () => {
  const none = { files: 0, comments: 0, all: 0 };
  const some = { files: 2, comments: 1, all: 3 };
  const empty = { verdict: 'comment', message: '' } as const;
  const approval = { verdict: 'approve', message: '' } as const;
  const message = 'Well done';
  expect(whatWaits(empty, none)).toEqual([]);
  expect(whatWaits({ ...empty, message: ' ' }, none)).toEqual([]);
  expect(whatWaits({ ...empty, message }, none)).toEqual(['message']);
  expect(whatWaits(approval, none)).toEqual(['approval']);
  const refusal = { ...empty, verdict: 'request-changes' } as const;
  expect(whatWaits(refusal, none)).toEqual(['request for changes']);
  expect(whatWaits({ ...approval, message }, some)).toEqual([
    ...['Viewed 2', '1 comment', 'message', 'approval'],
  ]);
  for (const [verdict] of VERDICTS) {
    for (const said of ['', message]) {
      for (const unsent of [none, some]) {
        const form = { verdict, message: said };
        const isNamed = whatWaits(form, unsent).length > 0;
        expect([form, isNamed || !maySend(form, unsent.all)]).toEqual([
          ...[form, true],
        ]);
      }
    }
  }
});

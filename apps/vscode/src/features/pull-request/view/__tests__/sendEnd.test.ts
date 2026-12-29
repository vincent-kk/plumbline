// filid:contract AC-pr-view-end
import { expect, it } from 'vitest';
import { waitingOf } from '../lib/model/waitingOf';
import { tellEnd } from '../lib/words/tellEnd';
import type { SendEnd } from '../types/told';

const COMMIT = '5d1b9f2'.padEnd(40, '0');
/** 14:00 in UTC. */
const NOW = 1_766_584_800;
const REFUSED = { kind: 'problem', text: 'GitHub refused it' } as const;
const endOf = (more: Partial<SendEnd>): SendEnd => ({
  ...{ marks: 0, left: 0 },
  ...more,
});
const SHOWN = { isBehind: false, isRenewing: false };
const linesOf = (more: Partial<SendEnd>, now = NOW, pull = SHOWN) => {
  const end = endOf(more);
  const { kind, more: others = [], text } = tellEnd(end, pull, now, 'UTC');
  return [kind, text, ...others];
};

it('says what has arrived by its parts', () => {
  expect(linesOf({ review: COMMIT, marks: 3 })).toEqual([
    ...['good', 'Sent to GitHub: review · 3 viewed marks'],
  ]);
  expect(linesOf({ marks: 1 })).toEqual([
    ...['good', 'Sent to GitHub: 1 viewed mark'],
  ]);
});

it('names the commit of a review and what stays when there are new commits', () => {
  expect(
    linesOf({ review: COMMIT, left: 2, newHead: { marksLeft: 2 } }),
  ).toEqual([
    ...['warning', 'Sent to GitHub: review of 5d1b9f2'],
    'New commits came, which are shown now. 2 viewed marks were not sent.',
  ]);
  expect(linesOf({ review: COMMIT, newHead: { marksLeft: 0 } })).toEqual([
    ...['warning', 'Sent to GitHub: review of 5d1b9f2'],
    'New commits came, which are shown now.',
  ]);
});

it('says of new commits that they are shown only when they are', () => {
  const refused = { newHead: { marksLeft: 2 }, told: REFUSED } as const;
  // The comments that wait keep the reviewer at the commits before, which the form says.
  for (const what of ['isBehind', 'isRenewing']) {
    expect(linesOf(refused, NOW, { ...SHOWN, [what]: true })).toEqual([
      ...['problem', 'GitHub refused it', '2 viewed marks were not sent.'],
    ]);
  }
});

it('does not say that something was sent when nothing arrived', () => {
  expect(linesOf({})).toEqual(['warning', 'Nothing was sent.']);
  expect(linesOf({ left: 1, newHead: { marksLeft: 1 } })).toEqual([
    ...['warning', 'Nothing was sent.'],
    'New commits came, which are shown now. 1 viewed mark was not sent.',
  ]);
  const told = REFUSED;
  expect(linesOf({ left: 4, told })).toEqual([
    ...['problem', 'GitHub refused it'],
  ]);
});

it('says of a part what arrived and why the rest did not', () => {
  const end = { review: COMMIT, marks: 50, left: 9 } as const;
  expect(linesOf({ ...end, told: REFUSED })).toEqual([
    ...['problem', 'Sent to GitHub: review · 50 viewed marks'],
    'GitHub refused it',
  ]);
});

it('has no empty line when no mark is left for commits that are not shown yet', () => {
  const end = { review: COMMIT, newHead: { marksLeft: 0 } };
  expect(linesOf(end, NOW, { ...SHOWN, isRenewing: true })).toEqual([
    ...['warning', 'Sent to GitHub: review of 5d1b9f2'],
  ]);
});

it('offers what the host offers', () => {
  const told = { ...REFUSED, act: 'signIn' } as const;
  const { act } = tellEnd(endOf({ told }), SHOWN, NOW);
  expect(act).toBe('signIn');
});

it('names the time from which it can be sent again', () => {
  const told = { kind: 'warning', text: 'No answer came' } as const;
  // Never a minute that begins before that time.
  const end = { left: 1, told, again: NOW + 45 } as const;
  const tell = (now: number) => linesOf(end, now);
  expect(tell(NOW)).toEqual([
    ...['warning', 'No answer came', 'Send it again from 2:01 PM.'],
  ]);
  expect(tell(NOW + 45)[2]).toBe('It can be sent again.');
});

it('leaves marks where they are while newer commits are not shown', () => {
  const unsent = { files: 2, comments: 1, all: 3 };
  expect(waitingOf(unsent, false)).toBe(3);
  expect(waitingOf(unsent, true)).toBe(1);
});

import { formatClock } from '#vscode/tools/time-words';
import { TEXTS } from '../../constants/texts';
import type { Said } from '../../types/said';
import type { PullShown, SendEnd } from '../../types/told';
import { counted } from './counted';
import { shortId } from '#vscode/tools/commit-facts';

const { ends } = TEXTS;
const MINUTE = 60;

/** Names what has arrived, and the commit of the review when it is not the newest. */
const arrivedOf = ({ marks, newHead, review }: SendEnd) => {
  const of =
    newHead === undefined ? '' : ` ${ends.of} ${shortId(review ?? '')}`;
  return [
    ...(review === undefined ? [] : [ends.review + of]),
    ...(marks > 0 ? [counted(marks, ends.mark)] : []),
  ].join(' · ');
};

/** Tells of the commits that came meanwhile, once they are shown, and of the marks that stay because of them. */
const tellNewCommits = (stay: number, isBehind: boolean) =>
  [
    ...(isBehind ? [] : [`${ends.newCommits}.`]),
    ...(stay > 0
      ? [
          `${counted(stay, ends.mark)} ${stay === 1 ? ends.wasNot : ends.wereNot}.`,
        ]
      : []),
  ].join(' ');

/**
 * Tells what became of a press on `Send to GitHub`. It says of nothing that it was sent but of what has arrived.
 * @param pull - Newer commits can be known and not shown yet, or not for as long as comments wait; the form says so then.
 * @param nowSeconds - The present in Unix seconds.
 * @param timeZone - An IANA zone; the machine's local zone when omitted.
 */
export function tellEnd(
  end: SendEnd,
  { isBehind, isRenewing }: Pick<PullShown, 'isBehind' | 'isRenewing'>,
  nowSeconds: number,
  timeZone?: string,
): Said {
  const { again, newHead, told } = end;
  const arrived = arrivedOf(end);
  const isAll = arrived !== '' && newHead === undefined;
  // The minute that is named has begun when it can be sent, or it would be named too early.
  const from = Math.ceil((again ?? 0) / MINUTE) * MINUTE;
  return {
    kind: told?.kind ?? (isAll ? 'good' : 'warning'),
    // The host says itself of a failure whether anything was sent.
    text:
      arrived === ''
        ? (told?.text ?? ends.nothing)
        : `${ends.sent}: ${arrived}`,
    more: [
      // First, for the narrowest side bar has no room for the longest reason.
      ...(again === undefined
        ? []
        : [
            again > nowSeconds
              ? `${ends.from} ${formatClock(from, timeZone)}.`
              : ends.now,
          ]),
      ...(told && arrived !== '' ? [told.text] : []),
      ...(newHead === undefined
        ? []
        : [tellNewCommits(newHead.marksLeft, isBehind || isRenewing)]),
    ].filter((line) => line !== ''),
    ...(told?.act && { act: told.act }),
  };
}

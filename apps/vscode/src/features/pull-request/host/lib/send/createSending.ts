import { ATTEMPT_WAIT } from '../../constants/sending';
import { REVIEW_TEXT } from '../../constants/presentation';
import type { OpenState } from '../../types/review';
import type { ReadPull, SendingParts } from '../../types/sending';
import type { SendEnd, Told } from '../../types/toPage';
import type { Unsent, UnsentDraft } from '../../types/unsent';
import { isSameAccount } from '../accounts/isSameAccount';
import { attempt } from '../state/attempt';
import { githubProblem } from '../state/githubProblem';
import { countUnsent } from '../unsent/countUnsent';
import { hasWords, isSameWords, NO_WORDS } from '../unsent/words';
import { toldOf } from '../view/shown/toldOf';
import { attemptWait } from './attemptWait';
import { beginAttempt } from './beginAttempt';
import { failureTold } from './failureTold';
import { noteLeaving } from './noteLeaving';
import { planSend } from './planSend';
import { sendPlanned } from './sendPlanned';
import { settleAttempts } from './settleAttempts';
import { whyNotSent } from './whyNotSent';

/** What became of a press, for the page and for what follows. */
export interface Sent {
  readonly end: SendEnd;
  /** GitHub has another head than the commit that was read. */
  readonly isBehind: boolean;
}

/** Sends what waits for a pull request. */
export interface Sending {
  /** Whether something of this pull request is on its way. */
  isSending(open: OpenState): boolean;
  /** The pull request that something is on its way to. */
  target(): OpenState | undefined;
  /**
   * Sends the review and the ticks. It never rejects, and goes on when another pull request is opened.
   * @param seen - The id of the last review that had arrived when the user was shown the form.
   * @returns What became of it; nothing for a further press while the same is sent.
   */
  send(open: OpenState, seen: string | undefined): Promise<Sent | undefined>;
}

const problem = (text: string): Told => ({ kind: 'problem', text });
const note = (text: string): Told => ({ kind: 'note', text });

/**
 * Creates it.
 * @param onChange - Called when `isSending` says something else.
 */
export function createSending(
  parts: SendingParts,
  onChange: () => void,
): Sending {
  const text = REVIEW_TEXT.sending;
  const { deps, work } = parts;
  /** The name of the pull request of which something is sent. */
  let running: string | undefined;
  let target: OpenState | undefined;

  /** Makes the end of a press with what still waits. */
  const ended = (open: OpenState, more: Partial<SendEnd> = {}): SendEnd => {
    const left = countUnsent(work.waiting(open));
    return { marks: 0, left, ...more };
  };

  const run = async (
    open: ReadPull,
    seen: string | undefined,
  ): Promise<Sent> => {
    const { diff, number, opened, place } = open;
    const { host } = place.repository;
    const { head } = diff.facts;
    /** What the form says that the user has pressed. Nothing goes that says something else. */
    let words: UnsentDraft = work.waiting(open).draft ?? NO_WORDS;
    let isBehind = false;
    /** What was pressed for is found on GitHub, so that it would be wrong to say that nothing was sent. */
    let isFound = false;
    const notSent = (told: Told, more: Partial<SendEnd> = {}): Sent => ({
      end: ended(open, { told, ...more }),
      isBehind,
    });
    const why = (reason: string) =>
      note(isFound ? reason : `${text.nothingSent} ${reason}`);
    /** Tells why what waits is not what was pressed. */
    const whyOther = ({ comments, draft }: Unsent) =>
      !isSameWords(draft, words)
        ? text.changed
        : comments.some(({ commit }) => commit !== head)
          ? text.otherCommits
          : undefined;

    const refused = whyNotSent(deps.mayWrite(), opened, words);
    if (refused !== undefined) {
      return notSent(note(refused));
    }
    let waits = await work.reread(open);
    // A review that this window has not told of can have said the same, also when the form was changed since.
    // None is known any more once the file was removed for its age.
    const { taken } = waits;
    const isUnseen = taken && taken.id !== seen && hasWords(words);
    let other = isUnseen ? text.changed : whyOther(waits);
    if (other !== undefined) {
      return notSent(why(other));
    }
    const { attempts } = waits;
    const again = attemptWait(attempts, deps.nowSeconds());
    if (again !== undefined) {
      return notSent(why(text.waits), { again });
    }
    if (attempts.length === 0 && ended(open).left === 0) {
      return notSent(note(text.nothing));
    }

    // The reviews are asked for only when one of them can be a lost one.
    const author = attempts.length > 0 ? opened.viewer : undefined;
    const answer = await attempt(() =>
      deps.openWriting(place.repository, number, author),
    );
    if (!answer.ok) {
      const failed = githubProblem(answer.error, host, deps.nowSeconds());
      const { act, kind, text: reason } = toldOf(failed);
      return notSent({
        ...{ kind, text: `${text.nothingSent} ${reason}` },
        // To ask again is another press on `send`.
        ...(act === 'signIn' && { act }),
      });
    }
    const writing = answer.value;
    if (writing === undefined) {
      return notSent(toldOf({ kind: 'no-such-pull' }));
    }
    if (!isSameAccount(writing.viewer, opened.viewer)) {
      return notSent(problem(`${text.otherAccount} ${opened.viewer}`));
    }
    isBehind = writing.head !== head;
    // Another window can have settled one while GitHub was asked. One that it has begun meanwhile can still be on its way.
    const still =
      attempts.length > 0 ? (await work.reread(open)).attempts : attempts;
    const ids = new Set(still.map(({ id }) => id));
    const unsettled = attempts.filter(({ id }) => ids.has(id));
    const found = await settleAttempts(parts, open, unsettled, writing);
    const own = found && isSameWords(found, words) ? found : undefined;
    isFound = own !== undefined;
    words = isFound ? NO_WORDS : words;
    const finish = (end: SendEnd): Sent => {
      const review = end.review ?? own?.commit;
      const isOld =
        isBehind || (review !== undefined && review !== writing.head);
      const { size } = work.waiting(open).ticks;
      return {
        isBehind,
        end: {
          ...end,
          ...(review !== undefined && { review }),
          ...(isOld && { newHead: { marksLeft: size } }),
        },
      };
    };

    // The question took its time, in which another window can have sent, deleted or changed something.
    waits = await work.reread(open);
    other = whyOther(waits);
    if (other !== undefined) {
      return finish(notSent(why(other)).end);
    }
    const plan = planSend(waits, diff, writing.head);
    if (plan.review === undefined && plan.marks.length === 0) {
      return finish(
        found !== undefined || isBehind
          ? ended(open)
          : notSent(note(text.nothing)).end,
      );
    }
    const leaving = await noteLeaving(work, open, plan.marks);
    const begun =
      plan.review &&
      (await beginAttempt(parts, open, plan.review, writing.answeredAt));
    if (begun?.kind === 'changed') {
      return finish(notSent(why(text.changed)).end);
    }
    if (begun?.kind === 'waits') {
      const until = begun.first.at + ATTEMPT_WAIT.left;
      return finish(notSent(why(text.waits), { again: until }).end);
    }

    const { failure, isReviewed, marks } = await sendPlanned(
      ...([parts, open, writing] as const),
      ...([{ ...plan, marks: leaving }, begun?.id] as const),
    );
    const arrived = { marks, ...(isReviewed && { review: head }) };
    if (failure === undefined) {
      return finish(ended(open, arrived));
    }
    if (failure.kind === 'not-noted') {
      const told = problem(text.notNoted);
      return finish(ended(open, { ...arrived, told }));
    }
    const now = deps.nowSeconds();
    const more = { ...arrived, told: failureTold(failure, host, now) };
    if (failure.kind === 'unknown' && failure.isReview) {
      const until = now + ATTEMPT_WAIT.lost;
      return finish(ended(open, { ...more, again: until }));
    }
    return finish(ended(open, more));
  };

  return {
    target: () => target,
    isSending: (open) => running !== undefined && running === work.nameOf(open),
    send: async (open, seen) => {
      const { diff, opened } = open;
      const name = work.nameOf(open);
      const notNow = (told: Told): Sent => ({
        end: ended(open, { told }),
        isBehind: false,
      });
      if (name === undefined || diff === undefined || opened === undefined) {
        return notNow(note(text.nothing));
      }
      if (running !== undefined) {
        return running === name ? undefined : notNow(note(text.other));
      }
      running = name;
      target = open;
      onChange();
      try {
        return await run({ ...open, diff, opened }, seen);
      } catch {
        // Only the disk throws here, and before the review has left.
        return notNow(problem(text.notWritten));
      } finally {
        running = undefined;
        target = undefined;
        onChange();
      }
    },
  };
}

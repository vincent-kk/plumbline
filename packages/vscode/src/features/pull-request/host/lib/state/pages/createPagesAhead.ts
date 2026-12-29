import type {
  GithubFailure,
  PullNext,
  PullPieces,
} from '@plumbline/core/tools/github';
import type { Result } from '@plumbline/core/tools/git';
import type { Unexpected } from '#vscode/features/pull-request/host/types/review';
import { KEPT } from '#vscode/features/pull-request/host/constants/kept';
import { keepLast } from '../../keepLast';
import { askTogether } from './askTogether';

/**
 * How many requests for pages are on their way at once. The client has room for eight to each server, and two are left for
 * what the user does meanwhile.
 */
const MOST_AT_ONCE = 6;

type PageAnswer = Result<PullPieces, GithubFailure | Unexpected>;

/** The ways to ask for a page by where it begins; neither rejects. */
interface PageQuestions {
  /** Asks until nothing was sent meanwhile. */
  readonly ask: (from: PullNext) => Promise<PageAnswer>;
  /** Asks once. */
  readonly askAhead: (
    from: PullNext,
    signal: AbortSignal,
  ) => Promise<PageAnswer>;
  /** Tells how often something was sent. */
  readonly sent: () => number;
}

/** The further pages of one answer about a pull request. */
export interface PagesWalk {
  /** Gives the page that begins where the one before it ended, or the first one. */
  next(from: PullNext): Promise<PageAnswer>;
  /** Asks for no more of them. */
  end(): void;
}

/** Knows where the pages of the pull requests began, as long as the window is open. */
export interface PagesAhead {
  /**
   * Begins to read the pages of an answer.
   * @param pull - Names the pull request.
   * @param head - Its commit. What is known of another one does not count.
   */
  walk(
    pull: string,
    head: string,
    questions: PageQuestions,
    signal: AbortSignal,
  ): PagesWalk;
}

const nameOf = (from: PullNext | undefined) => JSON.stringify(from);

/** Counts the requests that a page takes: the files from the end have one of their own. */
const costOf = ({ files, fromEnd, threads }: PullNext) =>
  Number(files !== undefined || threads !== undefined) + Number(!!fromEnd);

/**
 * Creates it. Where a page begins is a text of the server, which only the page before it tells. So when a pull request is
 * read again, pages are asked for side by side where the last answer for the same commit had them begin, and each is taken
 * only when the one before it ends there again. Else the rest is read one after the other.
 */
export function createPagesAhead(): PagesAhead {
  const known = new Map<string, { head: string; steps: readonly PullNext[] }>();
  return {
    walk: (pull, head, { ask, askAhead, sent }, signal) => {
      const before = known.get(pull);
      let steps = before?.head === head ? before.steps : [];
      let at: number | undefined;
      const ending = new AbortController();
      const both = AbortSignal.any([signal, ending.signal]);
      const keep = (next: readonly PullNext[]) => {
        steps = next;
        keepLast(known, pull, { head, steps }, KEPT.pulls);
      };
      const askFrom = (first: number) => {
        const rest = steps.slice(first);
        /** GitHub refuses a client that goes on to ask after it said no; the reading ends when its turn comes. */
        let hasFailed = false;
        const asked = rest.map((from) => ({
          cost: costOf(from),
          ask: async () => {
            if (both.aborted || hasFailed) {
              return undefined;
            }
            const before = sent();
            const answer = await askAhead(from, both);
            hasFailed ||= !answer.ok;
            return { sent: before, answer };
          },
        }));
        const answers = askTogether(asked, MOST_AT_ONCE);
        return new Map(rest.map((from, step) => [nameOf(from), answers[step]]));
      };
      let ahead: ReturnType<typeof askFrom> = new Map();
      return {
        next: async (from) => {
          const name = nameOf(from);
          if (at === undefined) {
            const first = steps.findIndex((one) => nameOf(one) === name);
            at = Math.max(first, 0);
            ahead = first < 0 ? ahead : askFrom(first);
          } else {
            at += 1;
          }
          if (nameOf(steps[at]) !== name) {
            ending.abort();
            keep([...steps.slice(0, at), from]);
          }
          const early = both.aborted ? undefined : await ahead.get(name);
          if (early !== undefined && early.sent !== sent()) {
            // The others were asked for before that too, and what is asked now has to have room.
            ending.abort();
          }
          const isGood = early !== undefined && !both.aborted;
          const answer = isGood ? early.answer : await ask(from);
          if (!answer.ok) {
            ending.abort();
          } else if (answer.value.next === undefined) {
            ending.abort();
            keep(steps.slice(0, at + 1));
          }
          return answer;
        },
        end: () => ending.abort(),
      };
    },
  };
}

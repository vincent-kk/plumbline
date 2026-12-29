import { readTitleNumber } from '@plumbline/core/src/tools/pr-trace/lib/rules/readTitleNumber';

/** A commit of the history, as far as a case is chosen by it. */
export interface LoggedCommit {
  readonly commit: string;
  readonly parents: readonly string[];
  /** Both in Unix seconds. */
  readonly authorTime: number;
  readonly commitTime: number;
  readonly subject: string;
  readonly body: string;
}

/** The body of a long message has more letters than a hover shows at first. */
const LONG_BODY = 1500;
/** A commit that a merge made is written and committed at one moment. */
const SAME_MOMENT = 60;

const numbersOf = ({ subject, body }: LoggedCommit) =>
  new Set(
    [...`${subject}\n${body}`.matchAll(/(?<![\w/&])#(\d+)/g)].map(
      ([, number]) => number,
    ),
  );
const isPlain = ({ parents }: LoggedCommit) => parents.length === 1;

/** What a commit must be for each kind that its log entry tells. */
export const LOGGED_KINDS = {
  rewritten: (commit: LoggedCommit) =>
    readTitleNumber(commit.subject) !== undefined &&
    commit.commitTime - commit.authorTime > SAME_MOMENT,
  merge: ({ parents }: LoggedCommit) => parents.length > 1,
  revert: ({ subject }: LoggedCommit) => subject.startsWith('Revert "'),
  'long message': ({ body }: LoggedCommit) => body.length >= LONG_BODY,
  'title only': (commit: LoggedCommit) =>
    isPlain(commit) && commit.body.trim() === '',
  'Korean title': ({ subject }: LoggedCommit) => /[가-힣]/.test(subject),
  'several numbers': (commit: LoggedCommit) => numbersOf(commit).size > 1,
  'number in title': (commit: LoggedCommit) =>
    readTitleNumber(commit.subject) !== undefined,
  'no number': (commit: LoggedCommit) =>
    isPlain(commit) && numbersOf(commit).size === 0,
} as const;

/** Every kind; the last two are not told by a log entry. */
export type CaseKind =
  keyof typeof LOGGED_KINDS | 'renamed file' | 'not pushed';

/** Gives the entries in an order that is spread over the list however few are taken. */
export function spread<T>(list: readonly T[]): T[] {
  const taken = new Set<number>();
  for (let parts = 1; taken.size < list.length; parts *= 2) {
    for (let part = 0; part < parts; part++) {
      taken.add(Math.floor((list.length * (2 * part + 1)) / (2 * parts)));
    }
  }
  return [...taken].map((at) => list[at]!);
}

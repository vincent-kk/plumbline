import type { CommitSubject, Subject } from '../../types/subject';

/** Which commit the side bar shows. */
export interface Selection {
  /**
   * Tells what the line of the cursor is about.
   * @param place - Names the line; another one ends a choice.
   */
  follow(subject: Subject, place: string): void;
  /** Shows a commit that the user opened, until the cursor goes to another line. */
  choose(subject: CommitSubject): void;
  /** Keeps a commit while the cursor moves. */
  pin(subject: CommitSubject): void;
  unpin(): void;
  isPinned(): boolean;
  /** The commit that is pinned or chosen, which need not be that of the cursor. */
  kept(): CommitSubject | undefined;
  current(): Subject;
}

/** Creates a selection that follows the cursor. */
export function createSelection(): Selection {
  let atCursor: Subject = { kind: 'none' };
  let place = '';
  let kept: CommitSubject | undefined;
  let isPinned = false;
  return {
    follow: (subject, at) => {
      if (!isPinned && at !== place) {
        kept = undefined;
      }
      atCursor = subject;
      place = at;
    },
    choose: (subject) => {
      kept = subject;
    },
    pin: (subject) => {
      kept = subject;
      isPinned = true;
    },
    unpin: () => {
      kept = undefined;
      isPinned = false;
    },
    isPinned: () => isPinned,
    kept: () => kept,
    current: () => kept ?? atCursor,
  };
}

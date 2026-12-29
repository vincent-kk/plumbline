/**
 * How long a press waits for a review that may still arrive, in seconds: after its answer was lost, since GitHub gives up a
 * request after 10; and after it left, when nothing more is known, since a request is given up after 30 here.
 */
export const ATTEMPT_WAIT = { lost: 15, left: 45 } as const;

/**
 * How much older than its attempt a review may be, in seconds: by the clock of GitHub, of which not every machine has the
 * same second; and by the clock of this machine when GitHub did not tell its own. The file that says which
 * reviews arrived is removed after a day without a write, which has to stay far longer than this.
 */
export const CLOCK_DIFFERENCE = { github: 5, machine: 300 } as const;

/**
 * How long a comment that was sent is shown although a newer answer of GitHub does not tell of it, in seconds: that can come
 * from a server which does not have it yet.
 */
export const SENT_STAYS_SECONDS = 60;

/** How long the status bar says that something arrived, in milliseconds: long enough to look up from a file and read it. */
export const ARRIVED_MS = 8000;

/** The most comments of one review that are read again. */
export const MOST_COMMENTS = 10_000;

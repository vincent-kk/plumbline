/**
 * Formats the log line of what a commit message was not written from. It has numbers alone, no name of a file (card
 * `sh-12`).
 * @param namesOnly - Of how many files only the name was sent.
 * @param shortened - How many files were not sent in full.
 * @returns For example `2026-12-22T03:00:00.000Z commit-message names-only=1 shortened=2`.
 */
export const formatWithheldRecord = (
  at: Date,
  namesOnly: number,
  shortened: number,
): string =>
  `${at.toISOString()} commit-message names-only=${namesOnly} shortened=${shortened}`;

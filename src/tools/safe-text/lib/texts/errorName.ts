/**
 * Names an error for the log, which must hold no path and nothing that git said (card `sh-12`): a message
 * can have both.
 * @returns The code of a failure of the system, such as `EACCES`, or else the name of its class.
 */
export function errorName(error: unknown): string {
  if (!(error instanceof Error)) {
    return typeof error;
  }
  return 'code' in error && typeof error.code === 'string'
    ? error.code
    : error.name;
}

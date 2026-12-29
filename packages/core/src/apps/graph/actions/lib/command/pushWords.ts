/** What a user types to push one reference over another, or over nothing to delete it. */
export const pushWords = (
  remote: string,
  from: string,
  to: string,
  ...options: readonly string[]
): readonly string[] => ['git', 'push', ...options, remote, `${from}:${to}`];

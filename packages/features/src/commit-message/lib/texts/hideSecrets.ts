import { redactSecrets } from '@plumbline/tools/git';

/** Hides known secrets in a text: those of several lines first, and then in each line those that are known only at its start. */
export const hideSecrets = (text: string): string =>
  redactSecrets(text).split('\n').map(redactSecrets).join('\n');

/** What may be a commit id, as `readLinks` finds it. */
const IDS = /\b[0-9a-f]{7,64}\b/g;

/**
 * Finds the words of a commit message that may be ids of commits, each once, the first ones first.
 * @param most - How many to give, since each is looked up in the repository.
 */
export const namedCommitIds = (
  message: string,
  most: number,
): readonly string[] => [...new Set(message.match(IDS) ?? [])].slice(0, most);

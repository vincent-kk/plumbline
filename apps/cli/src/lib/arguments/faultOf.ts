/** Between two sentences of Node. */
const NEXT_SENTENCE = /\.\s/;

/**
 * Says what `parseArgs` found wrong with the options. Only the first sentence of Node is told: the next ones break off in the middle of an
 * example, or go over several lines.
 * @param error - What `parseArgs` threw.
 * @returns One sentence with its full stop.
 */
export function faultOf(error: unknown): string {
  const said = error instanceof Error ? error.message : String(error);
  const [first = said] = said.split(NEXT_SENTENCE, 1);
  return first.endsWith('.') ? first : `${first}.`;
}

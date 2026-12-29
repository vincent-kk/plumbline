import type { Note } from '#vscode/features/graph/host';

const LEFT_WORDS = {
  text: 'The graph shows another repository now, so its open question was closed. What you wrote there can still be copied.',
  copy: 'Copy Text',
} as const;

/**
 * Says that a question went without an answer, and gives back what was written in it.
 * @param written - The text, which nothing else holds any more.
 */
export const leftNote = (written: string): Note => ({
  ...{ tone: 'attention', text: LEFT_WORDS.text },
  buttons: [{ label: LEFT_WORDS.copy, act: { kind: 'copy', text: written } }],
});

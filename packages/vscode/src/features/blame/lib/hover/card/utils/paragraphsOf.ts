import { cleanText } from '@plumbline/core/tools/safe-text';

/**
 * Splits a message where it has empty lines.
 * @returns Its paragraphs with their lines, none of which is empty.
 */
export function paragraphsOf(text: string): readonly (readonly string[])[] {
  const paragraphs: string[][] = [[]];
  for (const line of text.split('\n').map(cleanText)) {
    if (line === '') {
      paragraphs.push([]);
    } else {
      paragraphs.at(-1)?.push(line);
    }
  }
  return paragraphs.filter(({ length }) => length > 0);
}

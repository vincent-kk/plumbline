import { textWidth } from '../textWidth';

/** Breaks a word into pieces of a width, each of one letter at least. */
export function breakWord(word: string, width: number): string[] {
  const pieces: string[] = [];
  let taken = Infinity;
  for (const letter of word) {
    const more = textWidth(letter);
    if (taken + more > width) {
      pieces.push(letter);
      taken = more;
    } else {
      pieces[pieces.length - 1] += letter;
      taken += more;
    }
  }
  return pieces;
}

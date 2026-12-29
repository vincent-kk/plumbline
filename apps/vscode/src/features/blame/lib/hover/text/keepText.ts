import { textWidth } from './textWidth';

/** Gives the beginning of a text that fits in a width, up to a word that ends in its second half. */
export function keepText(text: string, width: number): string {
  if (textWidth(text) <= width) {
    return text;
  }
  let room = width;
  let kept = '';
  for (const letter of text) {
    room -= textWidth(letter);
    if (room < 0) {
      break;
    }
    kept += letter;
  }
  const space = kept.lastIndexOf(' ');
  const isInWord = text[kept.length] !== ' ' && space > kept.length / 2;
  return (isInWord ? kept.slice(0, space) : kept).trimEnd();
}

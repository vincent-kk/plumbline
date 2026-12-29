import {
  type LinkPlaces,
  readLinks,
  type TextPart,
} from '#vscode/tools/commit-facts';
import { splitParts } from '../../text/splitParts';
import { wrapText } from '../../text/wrapText';

/** A line of a text, and its parts. */
export interface TextLine {
  readonly text: string;
  readonly parts: readonly TextPart[];
}

/**
 * Breaks a text into lines of a width. Its links are found before it is broken, since a part of an
 * address would lead elsewhere.
 */
export function textLines(
  text: string,
  places: LinkPlaces,
  width: number,
): readonly TextLine[] {
  const spans = wrapText(text, width);
  const lines = splitParts(readLinks(text, places), spans);
  return spans.map(({ start, end }, at) => ({
    text: text.slice(start, end),
    parts: lines[at] ?? [],
  }));
}

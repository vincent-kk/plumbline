import { hasTypesInComments } from '../../lib/comments/compiler/hasTypesInComments';
import { readSource } from '../../lib/comments/compiler/readSource';
import { readTags } from '../../lib/comments/compiler/readTags';

/** Lists all that the compiler takes from a file: its tokens, and the tags and names in its comments. */
export function codeOf(name: string, text: string): string[] | undefined {
  const reading = readSource({ name, text });
  if (reading === undefined) {
    return undefined;
  }
  let end = 0;
  const ends = { start: text.length, end: text.length };
  return [...reading.spans, ends].flatMap((span) => {
    const { names, tags } = readTags(text.slice(end, span.start));
    end = span.end;
    const told = hasTypesInComments(name) ? [names, tags] : [names];
    return [
      ...told.filter((one) => one !== ''),
      text.slice(span.start, span.end),
    ];
  });
}

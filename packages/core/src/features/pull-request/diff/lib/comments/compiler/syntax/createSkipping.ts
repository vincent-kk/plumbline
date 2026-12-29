import type { BlockForm } from '#core/features/pull-request/diff/types/commentSyntax';
import type { FoundMark, Marks } from './createMarks';
import { plainPattern } from './plainPattern';

const LINE_END = '\\n';

/**
 * Creates what gives the place after a comment or a string, and nothing where it does not end as it has to. Code within
 * a string is read like all other code, since it can hold strings and brackets of its own.
 */
export function createSkipping(
  text: string,
  { find, next }: Marks,
): (mark: FoundMark) => number | undefined {
  const skipBlock = ({ end, nests, start }: BlockForm, from: number) => {
    let [place, depth] = [from, 1];
    while (depth > 0) {
      const last = find(plainPattern(end), '', place);
      if (last === undefined) {
        return undefined;
      }
      const inner = nests ? find(plainPattern(start), '', place) : undefined;
      const isDeeper = inner !== undefined && inner.index < last.index;
      depth += isDeeper ? 1 : -1;
      place = isDeeper
        ? inner.index + start.length
        : last.index + last[0].length;
    }
    return place;
  };
  const skipCode = (from: number, closing: string): number | undefined => {
    let [place, depth] = [from, 1];
    while (depth > 0) {
      const mark = next(place, closing);
      const after = mark && skip(mark);
      if (mark === undefined || after === undefined) {
        return undefined;
      }
      depth += mark.kind === 'open' ? 1 : mark.kind === 'close' ? -1 : 0;
      place = after;
    }
    return place;
  };
  const skipString = ({
    form: { code, end, escape, lines },
    found,
  }: Extract<FoundMark, { readonly kind: 'string' }>) => {
    const [whole, first = ''] = found;
    let place = found.index + whole.length;
    if (end === undefined) {
      return place;
    }
    for (;;) {
      const at = (pattern?: string) =>
        pattern === undefined ? undefined : find(pattern, first, place);
      const [passed, inner, last] = [at(escape), at(code?.[0]), at(end)];
      const [passedAt, innerAt, lastAt] = [passed, inner, last].map(
        (one) => one?.index ?? Infinity,
      ) as [number, number, number];
      const nearest = Math.min(passedAt, innerAt, lastAt);
      const isCut = !lines && (at(LINE_END)?.index ?? Infinity) < nearest;
      if (nearest === Infinity || isCut) {
        return undefined;
      }
      if (passed && passedAt === nearest) {
        place = passedAt + passed[0].length;
      } else if (inner && code && innerAt === nearest) {
        const begin = innerAt + inner[0].length;
        const after = skipCode(begin, code[1]);
        if (
          after === undefined ||
          (!lines && text.slice(begin, after).includes('\n'))
        ) {
          return undefined;
        }
        place = after;
      } else {
        return lastAt + (last?.[0].length ?? 0);
      }
    }
  };
  const skip = (mark: FoundMark): number | undefined => {
    const { index, 0: whole } = mark.found;
    const after = index + whole.length;
    switch (mark.kind) {
      case 'string':
        return skipString(mark);
      case 'block':
        return skipBlock(mark.form, after);
      case 'line':
        return find(LINE_END, '', after)?.index ?? text.length;
      default:
        return after;
    }
  };
  return skip;
}

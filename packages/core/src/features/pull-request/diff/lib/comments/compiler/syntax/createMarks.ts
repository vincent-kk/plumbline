import type {
  BlockForm,
  CommentSyntax,
  StringForm,
} from '#core/features/pull-request/diff/types/commentSyntax';
import { createFinder, type Finder } from './createFinder';
import { plainPattern } from './plainPattern';

/** What begins at a place of the code. */
export type Mark =
  | { readonly kind: 'string'; readonly form: StringForm }
  | { readonly kind: 'block'; readonly form: BlockForm }
  | { readonly kind: 'line' }
  | { readonly kind: 'open' | 'close' };

/** A mark where it was found. */
export type FoundMark = Mark & { readonly found: RegExpExecArray };

const OPENING: Readonly<Record<string, string>> = {
  '}': '{',
  ')': '(',
  ']': '[',
};

/** Finds the marks of a language in one text. */
export interface Marks {
  /**
   * Finds what begins next in the code; of several at one place a string, then a comment over lines.
   * @param closing - The bracket that ends the code, for code within a string.
   */
  next(from: number, closing?: string): FoundMark | undefined;
  /** Finds the next place of a pattern in which `$1` stands for a text. */
  find(
    pattern: string,
    first: string,
    from: number,
  ): RegExpExecArray | undefined;
}

/** Creates it. */
export function createMarks(
  text: string,
  { block = [], line = [], strings = [] }: CommentSyntax,
): Marks {
  const finders = new Map<string, Finder>();
  const find: Marks['find'] = (pattern, first, from) => {
    const whole = pattern.replaceAll('$1', () => plainPattern(first));
    const finder = finders.get(whole) ?? createFinder(text, whole);
    finders.set(whole, finder);
    return finder(from);
  };
  const all: readonly (readonly [string, Mark])[] = [
    ...strings.map((form) => [form.start, { kind: 'string', form }] as const),
    ...block.map(
      (form) => [plainPattern(form.start), { kind: 'block', form }] as const,
    ),
    ...line.map((start) => [plainPattern(start), { kind: 'line' }] as const),
  ];
  const bracketsOf = (closing: string): typeof all => [
    [plainPattern(closing), { kind: 'close' }],
    ...(OPENING[closing] === undefined
      ? []
      : [[plainPattern(OPENING[closing]), { kind: 'open' }] as const]),
  ];
  return {
    find,
    next: (from, closing) => {
      let first: FoundMark | undefined;
      const wanted =
        closing === undefined ? all : [...all, ...bracketsOf(closing)];
      for (const [pattern, mark] of wanted) {
        const found = find(pattern, '', from);
        if (found && found.index < (first?.found.index ?? Infinity)) {
          first = { ...mark, found };
        }
      }
      return first;
    },
  };
}

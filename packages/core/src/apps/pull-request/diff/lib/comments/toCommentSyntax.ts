import type { CommentSyntax } from '../../types/commentSyntax';

/** Tells whether a value is right for one key of a language. */
type Check = (value: unknown) => boolean;

const isText: Check = (value) => typeof value === 'string' && value !== '';
const isFlag: Check = (value) =>
  value === undefined || typeof value === 'boolean';
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const listOf =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(check);
const shape =
  (checks: Readonly<Record<string, Check>>): Check =>
  (value) =>
    typeof value === 'object' &&
    value !== null &&
    Object.entries(checks).every(([key, check]) =>
      check(new Map<string, unknown>(Object.entries(value)).get(key)),
    ) &&
    Object.keys(value).every((key) => key in checks);

/** `$1` is put in before it is used, so another text stands for it here. */
const isPattern: Check = (value) => {
  if (typeof value !== 'string' || value === '') {
    return false;
  }
  try {
    new RegExp(value.replaceAll('$1', 'x'));
    return true;
  } catch {
    return false;
  }
};
const isEnding: Check = (value) =>
  typeof value === 'string' && /^\.[^/\\]+$/.test(value);

const CHECKS: Readonly<Record<keyof CommentSyntax, Check>> = {
  endings: listOf(isEnding),
  line: optional(listOf(isText)),
  block: optional(listOf(shape({ start: isText, end: isText, nests: isFlag }))),
  strings: optional(
    listOf(
      shape({
        start: isPattern,
        ...{ end: optional(isPattern), escape: optional(isPattern) },
        lines: isFlag,
        code: optional(
          (value) =>
            Array.isArray(value) &&
            value.length === 2 &&
            isPattern(value[0]) &&
            isText(value[1]),
        ),
      }),
    ),
  ),
  keep: optional(listOf(isPattern)),
  unless: optional(listOf(isPattern)),
};

const isSyntax = (value: unknown): value is CommentSyntax =>
  shape(CHECKS)(value);

/**
 * Takes how the comments of a language are written from what a user wrote. A key that is wrong or not known makes the
 * whole of it useless: a string that is not told would have its marks taken for comments.
 * @returns It, or the keys that are wrong; none of them when it is no object at all.
 */
export function toCommentSyntax(
  value: unknown,
): CommentSyntax | { readonly wrong: readonly string[] } {
  if (isSyntax(value)) {
    return value;
  }
  if (typeof value !== 'object' || value === null) {
    return { wrong: [] };
  }
  const written = new Map<string, unknown>(Object.entries(value));
  const checks = new Map<string, Check>(Object.entries(CHECKS));
  const keys = new Set(['endings', ...written.keys()]);
  return {
    wrong: [...keys].filter((key) => !checks.get(key)?.(written.get(key))),
  };
}

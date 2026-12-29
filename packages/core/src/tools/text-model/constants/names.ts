import type { NameShape } from '../types/nameShape';

/** `5.0` is written `5` by the makers. */
const withoutZeros = (version: readonly number[]) =>
  version.slice(0, Math.max(1, version.findLastIndex((part) => part > 0) + 1));

/**
 * How makers put a family, a version and at times a date together to the name of a model. No family is named here, so that a
 * new one needs no change.
 */
export const NAME_SHAPES = {
  /** Such as `claude-opus-5-5` and `claude-opus-5-20260101`. */
  anthropic: {
    form: /^claude-(?<family>[a-z]+)-(?<version>\d{1,4}(?:-\d{1,4})*)(?:-(?<date>\d{8}))?$/,
    write: ({ family, version }) =>
      `claude-${family}-${withoutZeros(version).join('-')}`,
  },
  /** Such as `gpt-6.3-astra` and `gpt-6-astra-2026-01-01`. */
  openai: {
    form: /^gpt-(?<version>\d{1,4}(?:\.\d{1,4})*)-(?<family>[a-z]+)(?:-(?<date>\d{4}-\d{2}-\d{2}))?$/,
    write: ({ family, version }) =>
      `gpt-${withoutZeros(version).join('.')}-${family}`,
  },
} as const satisfies Readonly<Record<string, NameShape>>;

/** The words with which a whole name begins, so that no family is read from them. */
export const MAKER_WORDS: readonly string[] = ['claude', 'gpt'];

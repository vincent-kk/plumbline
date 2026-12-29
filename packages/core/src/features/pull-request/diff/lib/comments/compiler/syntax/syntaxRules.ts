import { KEPT_ANYWHERE } from '#core/features/pull-request/diff/constants/directives';
import type { CommentSyntax } from '#core/features/pull-request/diff/types/commentSyntax';
import type { SourceRules } from '#core/features/pull-request/diff/types/sourceRules';
import { readBySyntax } from './readBySyntax';

/** Stands for the code after a space, which a comment that does not end would take in. */
const CODE = 'x';

/** Makes the rules of a language that is known by how its comments and strings are written. */
export function syntaxRules(syntax: CommentSyntax): SourceRules {
  const kept = [
    ...KEPT_ANYWHERE,
    ...(syntax.keep ?? []).map((one) => new RegExp(one)),
  ];
  const isDirective = (comment: string) =>
    kept.some((one) => one.test(comment));
  return {
    ...{ isDirective, isKept: isDirective, keepsLinesOfCode: true },
    read: (text) => readBySyntax(text, syntax),
    isOnlyComments: (space, isLast) => {
      const after = isLast ? '' : CODE;
      const found = readBySyntax(space + after, syntax)?.spans;
      return (
        found?.length === after.length &&
        found.every(({ start }) => start === space.length)
      );
    },
    // No compiler that is known to do so is among them; what a tool reads is in `keep`.
    meaningOf: () => '',
  };
}

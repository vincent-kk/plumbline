import { DIRECTIVES } from '#core/features/pull-request/diff/constants/directives';

/** Tells whether a comment tells a program something, such as a linter. */
export const isDirective = (comment: string): boolean =>
  DIRECTIVES.some((one) => one.test(comment));

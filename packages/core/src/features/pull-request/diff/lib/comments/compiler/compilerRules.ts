import type { SourceRules } from '#core/features/pull-request/diff/types/sourceRules';
import { COMMENT } from './commentPattern';
import { hasTypesInComments } from './hasTypesInComments';
import { isDirective } from './isDirective';
import { readSource } from './readSource';
import { readTags } from './readTags';

/** Makes the rules of a file in TypeScript or JavaScript, which the compiler reads. */
export function compilerRules(name: string): SourceRules {
  const isTyped = hasTypesInComments(name);
  return {
    isDirective,
    keepsLinesOfCode: false,
    read: (text) => readSource({ name, text }),
    isOnlyComments: (space) => space.replace(COMMENT, '').trim() === '',
    meaningOf: (space) => {
      const { names, tags } = readTags(space);
      return JSON.stringify([names, isTyped && tags]);
    },
    isKept: (comment) =>
      isDirective(comment) || (isTyped && readTags(comment).tags !== ''),
  };
}

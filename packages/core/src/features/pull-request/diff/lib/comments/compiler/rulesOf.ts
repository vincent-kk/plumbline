import type { CommentSyntax } from '#core/features/pull-request/diff/types/commentSyntax';
import type { SourceRules } from '#core/features/pull-request/diff/types/sourceRules';
import type { SourceText } from '#core/features/pull-request/diff/types/sourceText';
import { compilerRules } from './compilerRules';
import { syntaxRules } from './syntax/syntaxRules';

/** Each is made once, though every change of a file asks for it. */
const made = new WeakMap<CommentSyntax, SourceRules>();

/** Gives the rules by which a file is read. */
export function rulesOf({
  name,
  syntax,
}: Pick<SourceText, 'name' | 'syntax'>): SourceRules {
  if (syntax === undefined) {
    return compilerRules(name);
  }
  const rules = made.get(syntax) ?? syntaxRules(syntax);
  made.set(syntax, rules);
  return rules;
}

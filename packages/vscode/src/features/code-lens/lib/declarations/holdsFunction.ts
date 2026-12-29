import { codeSigns } from './codeSigns';

/** A function in one of these is a member, an item or a type, and not what the variable holds. */
const APART = /[{[<:]/;
const DEFAULT_EXPORT = /^export\s+default\b/;

/**
 * Tells whether a variable or a property holds a function, by its code: an arrow function, a `function`, or what a call makes of
 * one, such as `memo(() => …)`. An object, a class and a list hold none themselves.
 * @param code - From its name, or from a word such as `readonly` or `export default` before it, to its end.
 * @param isOfObject - Whether it is a property of an object, whose value follows a colon.
 */
export function holdsFunction(code: string, isOfObject: boolean): boolean {
  const start = DEFAULT_EXPORT.exec(code)?.[0].length ?? 0;
  /** What stands before the value, once it was met. */
  let sign = start > 0 ? '=' : '';
  let isFirst = true;
  for (const { text, within } of codeSigns(code.slice(start))) {
    if (sign === '') {
      const isValueNext = text === '=' || (isOfObject && text === ':');
      sign = within === '' && isValueNext ? text : '';
      continue;
    }
    // VS Code calls a function of an object a method, so a property that begins like one after its colon is of a type.
    const isOfType = sign === ':' && text === '(';
    if (isFirst && (text === '{' || text === '[' || isOfType)) {
      return false;
    }
    isFirst = false;
    if ((text === '=>' || text === 'function') && !APART.test(within)) {
      return true;
    }
  }
  return false;
}

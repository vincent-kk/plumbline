import { codeSigns } from './codeSigns';

/** What a function has before its body, or instead of a name. */
const BODY_SIGNS = ['{', '=>', 'function'];

/** Tells whether a method of an object has a body, by its code; one of a type, such as `run(): void`, has none. */
export function hasBody(code: string): boolean {
  for (const { text, within } of codeSigns(code)) {
    if (within === '' && BODY_SIGNS.includes(text)) {
      return true;
    }
  }
  return false;
}

/** A sign or a word of a code. */
export interface CodeSign {
  /** A word after a point has the point with it, such as `.function`, for it is a name whatever it is. */
  readonly text: string;
  /**
   * What is open there: the brackets, such as `({`, a `<` where it begins the arguments of a type, and a `:` where a type
   * follows `as` or `satisfies`.
   */
  readonly within: string;
}

/**
 * The comments, the texts and the regular expressions, which are passed over, then the words and the signs. What has no end
 * goes on to the end of the code or of its line, so that no place is looked at twice.
 */
const SIGNS =
  /\/\/.*|\/\*(?:[^*]|\*(?!\/))*(?:\*\/)?|'(?:[^'\\\n]|\\.)*'?|"(?:[^"\\\n]|\\.)*"?|`(?:[^`\\]|\\[^])*`?|(?<=[=(,:!&|?[{;]\s?)\/(?:[^/\\\n]|\\.)+\/?|\.?[\w$]+|=>|[=!<>]=+|&&|\|\||[(){}[\]<>=:,;?]/g;
const PASSED_OVER = /^["'`/]/;
const WORD_END = /[\w$]$/;
const VALUE_END = /[\w$)\]}"'`]$/;
const BEFORE_TYPE = ['as', 'satisfies'];
/** What ends the type after a value, unless it is in a bracket of the type. */
const TYPE_ENDS = [',', ';', '?', '&&', '||'];
const OPENERS: Readonly<Record<string, string>> = {
  ')': '(',
  ']': '[',
  '}': '{',
};

/**
 * Reads the words and the signs of a code in JavaScript or TypeScript that tell what a declaration holds, without a
 * compiler. It is meant for the text of one declaration, and stops being right where the code has errors.
 */
export function* codeSigns(code: string): Generator<CodeSign> {
  let within = '';
  let before = '';
  let end = 0;
  for (const { 0: text, index } of code.matchAll(SIGNS)) {
    const isAttached = index === end && WORD_END.test(before);
    const isTypeNext = BEFORE_TYPE.includes(text) && VALUE_END.test(before);
    [before, end] = [text, index + text.length];
    if (PASSED_OVER.test(text)) {
      continue;
    }
    const opener = OPENERS[text];
    if (opener !== undefined) {
      // A `<` that compared two numbers is dropped with the bracket around it, and a type after a value ends there.
      within = within.slice(0, Math.max(within.lastIndexOf(opener), 0));
    } else if (text === '>' && within.endsWith('<')) {
      within = within.slice(0, -1);
    } else if (TYPE_ENDS.includes(text)) {
      while (within.endsWith(':')) {
        within = within.slice(0, -1);
      }
    }
    yield { text, within };
    if (isTypeNext) {
      within += ':';
    } else if ('({['.includes(text) || (text === '<' && isAttached)) {
      within += text;
    }
  }
}

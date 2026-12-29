/**
 * Remembers the last answer of a function that is slow for many files, and gives it again while it is asked with the same
 * things.
 * @param ask - Its answer depends on nothing but what it is given, which is never changed afterwards.
 */
export function rememberLast<Given extends readonly unknown[], Answer>(
  ask: (...given: Given) => Answer,
): (...given: Given) => Answer {
  let last: { readonly given: Given; readonly answer: Answer } | undefined;
  return (...given) => {
    if (
      last === undefined ||
      given.some((one, at) => one !== last?.given[at])
    ) {
      last = { given, answer: ask(...given) };
    }
    return last.answer;
  };
}

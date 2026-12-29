/** Finds the next place of a pattern in one text, for places that only go forward. */
export type Finder = (from: number) => RegExpExecArray | undefined;

/**
 * Creates it. It remembers the last place it found, so that a pattern that is rare is not looked for again at each step.
 * A pattern that finds a place without a length finds nothing there.
 */
export function createFinder(text: string, pattern: string): Finder {
  const finding = new RegExp(pattern, 'gm');
  let last: RegExpExecArray | null | undefined;
  return (from) => {
    if (last === null || (last !== undefined && last.index >= from)) {
      return last ?? undefined;
    }
    finding.lastIndex = from;
    last = finding.exec(text);
    while (last !== null && last[0] === '') {
      finding.lastIndex = last.index + 1;
      last = finding.exec(text);
    }
    return last ?? undefined;
  };
}

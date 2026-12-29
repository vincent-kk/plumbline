import * as vm from 'node:vm';

/** Goes on with the next line after each hit, so that a line is found once. */
const SCAN = new vm.Script(`(() => {
  // What is global here is slow to reach.
  const [all, one, found] = [text, pattern, []];
  one.lastIndex = 0;
  for (let hit = one.exec(all); hit !== null; hit = one.exec(all)) {
    const end = all.indexOf('\\n', hit.index);
    if (end === -1) break;
    found.push(hit.index);
    one.lastIndex = end + 1;
  }
  return found;
})()`);

/**
 * Finds the lines of a text that a pattern is in.
 * @param text - Has a line feed after every line.
 * @param mostMs - Ends it after so many milliseconds: a pattern of the user can take for ever, and nothing
 *   else ends one.
 * @returns Their places from 0; nothing when it could not be brought to an end.
 */
export function findLines(
  text: string,
  pattern: RegExp,
  mostMs?: number,
): readonly number[] | undefined {
  let hits: readonly number[];
  try {
    const scope = vm.createContext({ text, pattern });
    hits = SCAN.runInContext(scope, { timeout: mostMs });
  } catch {
    // Its time was over, or its steps were too many to remember.
    return undefined;
  }
  const lines: number[] = [];
  let line = 0;
  let end = text.indexOf('\n');
  for (const hit of hits) {
    while (end < hit) {
      line += 1;
      end = text.indexOf('\n', end + 1);
    }
    lines.push(line);
  }
  return lines;
}

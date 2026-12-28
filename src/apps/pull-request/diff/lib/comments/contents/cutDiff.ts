const LINE_END = '\n';
/** What each file of a diff begins with. A line of a text has a mark before it, so none of them looks so. */
const FILE = 'diff --git ';
/** The line with the ids of both contents. No line of a text begins so either. */
const IDS = /\nindex ([0-9a-f]+)\.\.([0-9a-f]+)/;

/** Names two contents that were compared. */
export const pairOf = (oldId: string, newId: string): string =>
  `${oldId} ${newId}`;

/**
 * Cuts the diff of many files into those of each, found by the ids of both contents and not by a path: whatever git
 * takes for renamed, the texts under two ids are the texts of these ids.
 * @param diff - Printed with whole ids.
 * @returns The files whose ids it tells. One whose mode or name alone changed has none.
 */
export function cutDiff(diff: Buffer): ReadonlyMap<string, Buffer> {
  const files = new Map<string, Buffer>();
  for (let from = 0; from < diff.length;) {
    // By the bytes: a lone `\r` and other ends of lines are part of a text.
    const next = diff.indexOf(LINE_END + FILE, from);
    const end = next < 0 ? diff.length : next + LINE_END.length;
    const file = diff.subarray(from, end);
    const [, oldId, newId] = IDS.exec(file.toString()) ?? [];
    if (oldId !== undefined && newId !== undefined) {
      files.set(pairOf(oldId, newId), file);
    }
    from = end;
  }
  return files;
}

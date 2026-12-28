// A made-up pull request of the size of a large real one: the same number of files, folders and commits, with its files
// nine folders deep on average and a few folders with hundreds of files.
const AREAS = ['doors', 'floors', 'roofs', 'stairs', 'walls', 'windows'];
const PARTS = ['reading', 'drawing', 'printing', 'checking', 'storing'];
const KINDS = ['A', 'A', 'A', 'A', 'A', 'D', 'D', 'R', 'M', 'M'];
const NAMES = ['angle', 'edge', 'foot', 'height', 'lean', 'level', 'offset'];
/** So many files of a hundred are in a few large folders. */
const IN_LARGE = 15;
const LARGE_FOLDERS = 3;

const pick = (all: readonly string[], at: number) => all[at % all.length] ?? '';

/** Gives as many folders as asked for, in chains of nine that begin at the top or up to five folders below it. */
function foldersOf(count: number): readonly string[] {
  const made: string[] = [];
  for (let at = 0; at < count; at += 1) {
    const chain = Math.floor(at / 9);
    const beside = made[Math.floor(at / 3)]?.split('/') ?? [];
    const above =
      at % 9 === 0 ? beside.slice(0, chain % 6) : [made[at - 1] ?? ''];
    const name = `${pick(at % 2 === 0 ? AREAS : PARTS, at)}-${at}`;
    made.push([...above, name].join('/'));
  }
  return made;
}

/** Makes the files, in the order of their paths, as git tells them. */
export function madeUpFiles(fileCount: number, folderCount: number) {
  const folders = foldersOf(folderCount);
  const files = Array.from({ length: fileCount }, (_, at) => {
    // Every folder has a file, so that there are as many as asked for.
    const isLarge = at >= folderCount && at % 100 < IN_LARGE;
    const folder = isLarge
      ? folders[(at % LARGE_FOLDERS) * Math.floor(folderCount / LARGE_FOLDERS)]
      : folders[at % folderCount];
    const kind = pick(KINDS, at);
    return {
      path: `${folder}/${pick(NAMES, at)}Of${at}.${at % 5 === 0 ? 'test.ts' : 'ts'}`,
      ...{ kind, viewed: 'unknown', threads: at % 200 === 0 ? 2 : 0 },
      ...{ hasText: true, added: at % 90, removed: at % 40 },
    };
  });
  return files.toSorted((one, other) => (one.path < other.path ? -1 : 1));
}

/** Makes the commits, the oldest first. */
export const madeUpCommits = (count: number) =>
  Array.from({ length: count }, (_, at) => ({
    id: at.toString(16).padStart(40, '0'),
    title: `Measure the ${pick(NAMES, at)} of the ${pick(AREAS, at)} once more`,
    author: 'ann',
    at: 1_790_000_000 + at * 600,
  }));

/** Makes a description with headings, lists and code, as long as that of a large pull request. */
export const madeUpBody = (parts: number) =>
  Array.from(
    { length: parts },
    (_, at) =>
      `<h2>Step ${at + 1}</h2><p>Measures the <strong>${pick(AREAS, at)}</strong> with <code>${pick(NAMES, at)}Of</code>, see <a href="https://example.invalid/${at}">the plan</a>.</p><ul><li>Reads the drawing.</li><li>Prints the ${pick(PARTS, at)}.</li></ul>`,
  ).join('');

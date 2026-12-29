import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { OBJECT_ID } from '@plumbline/tools/git';
import { REF_FOLDER, STASH_REF } from '../../constants/refFolders';

/** What git writes beside a reference until it is whole. */
const LOCK_SUFFIX = '.lock';
/** No reference begins so, but files that other programs leave in every folder do. */
const HIDDEN = '.';
/** The beginning of a reference that is another name of one. */
const SYMBOLIC = 'ref:';

/** Lists the files below a folder of references, by their whole names. */
async function filesOf(commonDir: string, folder: string): Promise<string[]> {
  const options = { recursive: true, withFileTypes: true } as const;
  const entries = await fs
    .readdir(path.join(commonDir, folder), options)
    .catch(() => []);
  return entries
    .filter(
      ({ name }) => !name.endsWith(LOCK_SUFFIX) && !name.startsWith(HIDDEN),
    )
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) =>
      path
        .relative(commonDir, path.join(parentPath, name))
        .split(path.sep)
        .join('/'),
    );
}

/**
 * Finds the references whose file holds no commit, as after a crash. git leaves them out with a
 * warning that nobody sees.
 * @param known - The references that were read; their files are not opened.
 */
export async function findBrokenRefs(
  commonDir: string,
  known: ReadonlySet<string>,
): Promise<string[]> {
  const folders = Object.values(REF_FOLDER);
  const files = await Promise.all(
    folders.map((one) => filesOf(commonDir, one)),
  );
  const unknown = [...files.flat(), STASH_REF].filter((ref) => !known.has(ref));
  const broken = await Promise.all(
    unknown.map(async (ref) => {
      const read = fs.readFile(path.join(commonDir, ref), 'utf8');
      // One that is gone again was not broken, and one that is whole is only newer.
      const text = (await read.catch(() => SYMBOLIC)).trim();
      return !text.startsWith(SYMBOLIC) && !OBJECT_ID.test(text);
    }),
  );
  return unknown.filter((_, at) => broken[at]);
}

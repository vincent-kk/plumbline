import * as fs from 'node:fs';
import * as path from 'node:path';

/** The top of the repository, from which every path here is told. */
export const ROOT = path.resolve(__dirname, '../../../..');
const PACKAGES = 'packages';

/** Gives the files of the products with their texts, by their paths from the top, which have `/` on every system. */
export const productFiles = (): { file: string; text: string }[] =>
  fs
    .readdirSync(path.join(ROOT, PACKAGES))
    .map((name) => path.join(PACKAGES, name, 'src'))
    .filter((folder) => fs.existsSync(path.join(ROOT, folder)))
    .flatMap((folder) =>
      fs
        .readdirSync(path.join(ROOT, folder), {
          ...{ recursive: true, encoding: 'utf8' },
        })
        .map((file) => path.join(folder, file).replaceAll(path.sep, '/')),
    )
    .filter((file) => file.endsWith('.ts') && !file.includes('__tests__'))
    .toSorted()
    .map((file) => ({
      file,
      text: fs.readFileSync(path.join(ROOT, file), 'utf8'),
    }));

import * as fs from 'node:fs';
import * as path from 'node:path';

/** The top of the repository, from which every path here is told. */
export const ROOT = path.resolve(__dirname, '../../../..');

/** The folders of all packages, from the top: what is released is in `apps`, and what goes into it in `packages`. */
export const PACKAGES: readonly string[] = ['apps', 'packages'].flatMap(
  (parent) =>
    fs
      .readdirSync(path.join(ROOT, parent))
      .map((name) => `${parent}/${name}`)
      .filter((folder) =>
        fs.existsSync(path.join(ROOT, folder, 'package.json')),
      ),
);

/** Gives the files of the products with their texts, by their paths from the top, which have `/` on every system. */
export const productFiles = (): { file: string; text: string }[] =>
  PACKAGES.map((folder) => path.join(folder, 'src'))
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

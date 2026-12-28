import * as fs from 'node:fs';
import * as path from 'node:path';

const SRC = path.resolve(__dirname, '../..');

/** Gives the files of the product with their texts, by their paths below `src`, which have `/` on every system. */
export const productFiles = (): { file: string; text: string }[] =>
  fs
    .readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll(path.sep, '/'))
    .filter((file) => file.endsWith('.ts') && !file.includes('__tests__'))
    .toSorted()
    .map((file) => ({
      file,
      text: fs.readFileSync(path.join(SRC, file), 'utf8'),
    }));

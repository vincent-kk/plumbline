import type { MadeUpFile } from '../madeUpPull';
import { file } from './file';

/** So many have names of their own; more of them go to the next house. */
const IN_HOUSE = 216;
const PARTS = ['walls', 'doors', 'windows', 'floors', 'stairs', 'roofs'];
const NAMES = ['angle', 'edge', 'foot', 'height', 'lean', 'level', 'offset'];

/** Makes the files of a large pull request: each measure of each part, with its test, and a page of the manual. */
export function manyFiles(count: number): readonly MadeUpFile[] {
  return Array.from({ length: count }, (_, at) => {
    const house = Math.floor(at / IN_HOUSE);
    const root = house === 0 ? '' : `houses/${house}/`;
    const part = PARTS[Math.floor(at / 36) % PARTS.length] ?? '';
    const name = NAMES[Math.floor(at / 2) % NAMES.length] ?? '';
    const place = `${name}${Math.floor((at % 36) / 14) + 1}`;
    const read = `export const ${name}Of = (it: Measured) => it.${name};`;
    if (at % 36 === 35) {
      return file(
        `${root}docs/${part}.md`,
        [],
        [`# Measuring ${part}`, '', read],
      );
    }
    const state = at < 9 ? 'viewed' : at === 12 ? 'dismissed' : 'unviewed';
    return at % 2 === 0
      ? file(
          `${root}src/measure/${part}/${place}.ts`,
          ["import type { Measured } from '../Measured';", '', read],
          ["import type { Measured } from '@measure/Measured';", '', read],
          state,
        )
      : file(
          `${root}src/measure/${part}/${place}.test.ts`,
          [],
          [`it('reads the ${name}', () => {`, '  expect(1).toBe(1);', '});'],
          state,
        );
  }).toSorted((one, other) => one.path.localeCompare(other.path));
}

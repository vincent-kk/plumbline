// filid:contract AC-scripts-left-out-way
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '../../..');
/** Where tests are: in the sources and scripts of each package, and in the scripts of the repository. */
const FOLDERS = [
  ...fs
    .readdirSync(path.join(ROOT, 'packages'))
    .flatMap((name) => [`packages/${name}/src`, `packages/${name}/scripts`]),
  'scripts',
].filter((folder) => fs.existsSync(path.join(ROOT, folder)));
/**
 * What leaves a test out, or asks for the system, in the text of a test. The `skip` of a running test is none: it takes a
 * reason, and tells of what is not installed.
 */
const OTHER_WAY =
  /process\.platform|os\.platform|\b(?:skipIf|runIf)\b|\b(?:it|test|describe)\.(?:skip|todo|only)\b/;
/** The files that make the one way, the test of them, and this one. */
const ONE_WAY = [
  ...['leaveOut.ts', 'needs.ts', 'system.ts'],
  ...['needs.test.ts', 'leftOutTests.test.ts'],
];

describe('a test that not every system can run', () => {
  it('is left out in this one way, and asks for no system by its name', () => {
    const tests = FOLDERS.flatMap((folder) =>
      fs
        .readdirSync(path.join(ROOT, folder), {
          ...{ recursive: true, encoding: 'utf8' },
        })
        .filter((file) => file.includes('__tests__') && file.endsWith('.ts'))
        .map((file) => path.join(ROOT, folder, file)),
    );
    expect(tests.length).toBeGreaterThan(500);
    const others = tests
      .filter((file) => !ONE_WAY.includes(path.basename(file)))
      .filter((file) => OTHER_WAY.test(fs.readFileSync(file, 'utf8')));
    expect(others).toEqual([]);
  });
});

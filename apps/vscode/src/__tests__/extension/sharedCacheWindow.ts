// Window check of two VS Code windows of one user sharing the disk cache (card cs-10).
// scripts/window/test-extension.mjs starts two windows at once with PLUMBLINE_SHARED_ROLE set to
// `first` and `second`, one clone each, one cache folder, and a folder of marker files
// through which the two windows take turns.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { blamedText, documentOf, open, pause, until } from './windowHelpers';

/** What the launcher passes to each of the two windows. */
export interface SharedWindowSetup {
  readonly role: 'first' | 'second';
  /** The folder of marker files. */
  readonly markers: string;
  /** The root of this window's clone. */
  readonly clone: string;
}

/**
 * The first window blames f1 and the second reads it from the cache; the second blames f2
 * and the first, already running, reads it from the cache too.
 */
export async function checkSharedCacheWindow(
  { role, markers, clone }: SharedWindowSetup,
  measure: (line: string) => void,
): Promise<void> {
  const mark = (name: string) => fs.writeFileSync(path.join(markers, name), '');
  const marked = async (name: string) => {
    for (
      let waited = 0;
      !fs.existsSync(path.join(markers, name));
      waited += 25
    ) {
      assert.ok(
        waited < 90000,
        `timed out waiting for the other window's ${name}`,
      );
      await pause(25);
    }
  };
  const sourceOf = async (name: string) => {
    const file = path.join(clone, name);
    const started = performance.now();
    await open(file, 0);
    const source = await until(
      `the line end of ${name} in the ${role} window`,
      (s) => {
        const document = documentOf(s, file);
        return blamedText(s, file) !== undefined ? document?.source : undefined;
      },
      30000,
    );
    measure(
      `shared-cache ${role} ${name} source=${source} ms=${(performance.now() - started).toFixed(1)}`,
    );
    return source;
  };
  if (role === 'first') {
    assert.equal(await sourceOf('f1.txt'), 'git');
    mark('f1');
    await marked('f2');
    assert.equal(
      await sourceOf('f2.txt'),
      'cache',
      'the first window did not read the entry the second window wrote',
    );
    mark('done');
    return;
  }
  await sourceOf('warm.txt');
  await marked('f1');
  assert.equal(
    await sourceOf('f1.txt'),
    'cache',
    'the second window did not read the entry the first window wrote',
  );
  assert.equal(await sourceOf('f2.txt'), 'git');
  mark('f2');
  await marked('done');
}

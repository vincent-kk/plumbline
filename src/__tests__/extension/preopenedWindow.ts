// Window check of the first refresh for an editor that was already open when the
// extension woke (card sh-10). scripts/window/test-extension.mjs opens the file named by
// PLUMBLINE_PREOPENED_FILE with the window and runs only this check in that session.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { checkGraphPage } from './graphPageWindow';
import { blamedText, documentOf, open, snapshot, until } from './windowHelpers';

/**
 * Checks that the pre-opened file gets its line end without any editor event; then,
 * since the first session blamed the repository's `g.txt` into the same cache folder,
 * that this session reads it from the disk cache. At last it opens the graph with the page of the product, also at a commit.
 */
export async function checkPreopenedWindow(
  file: string,
  measure: (line: string) => void,
): Promise<void> {
  const text = await until(
    'the line end of the pre-opened file',
    (s) => blamedText(s, file),
    30000,
  );
  assert.match(text, /^Synthetic Author, .+ · Seed the file$/);
  measure(
    `restart pre-opened source=${documentOf(await snapshot(), file)?.source}`,
  );
  const other = path.join(path.dirname(file), 'g.txt');
  const started = performance.now();
  await open(other, 0);
  const source = await until('the line end of g.txt after the restart', (s) => {
    const document = documentOf(s, other);
    return blamedText(s, other) !== undefined ? document?.source : undefined;
  });
  measure(
    `restart second-open source=${source} ms=${(performance.now() - started).toFixed(1)}`,
  );
  assert.equal(
    source,
    'cache',
    'the restarted window did not read the entry of the first session',
  );
  const cacheDir = process.env.PLUMBLINE_TEST_CACHE_DIR ?? '';
  assert.ok(
    fs.existsSync(path.join(cacheDir, '0000000000.shard')),
    'the cache folder holds no first shard',
  );
  await checkGraphPage();
}

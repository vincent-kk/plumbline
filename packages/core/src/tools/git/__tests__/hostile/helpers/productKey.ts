import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import type { GitRunner } from '#core/tools/git/types/gitRunner';
import { createKeyMemory } from '#core/tools/key-memory';

/**
 * Builds the cache key of the product as a window that was just opened would, so that nothing is remembered from
 * before a setting was changed.
 * How a blame writes the ignore file into its options is not looked at here; the tests of `blame-engine` do that.
 * @param gitDir - The repository's git folder, such as `<root>/.git`.
 * @param ignoreFile - The caller's `--ignore-revs-file`, whose contents are part of the options of a blame.
 * @returns The key as a text that differs when any part of it does, or why there is none.
 */
export async function productKey(
  runner: GitRunner,
  root: string,
  gitDir: string,
  revision: string,
  file: string,
  ignoreFile?: string,
): Promise<string> {
  const options =
    ignoreFile === undefined
      ? ''
      : crypto
          .createHash('sha256')
          .update(fs.readFileSync(ignoreFile))
          .digest('hex');
  const key = await createKeyMemory(runner).keyFor(
    { root, gitDir, commonDir: gitDir, partialClone: false },
    Uint8Array.from(Buffer.from(file)),
    revision,
    options,
  );
  return JSON.stringify(key.ok ? key.value : key.error);
}

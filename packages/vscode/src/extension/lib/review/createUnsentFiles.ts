import { createHash } from 'node:crypto';
import { appendFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { createReviewer } from '#vscode/features/pull-request';
import { parseLines } from './utils/parseLines';
import { removeOldFile } from './utils/removeOldFile';

type UnsentFiles = Parameters<typeof createReviewer>[0]['unsent'];
type UnsentOwner = Parameters<UnsentFiles['read']>[0];

const ENDING = '.jsonl';
/** How much of the hash names a file; a clash of two would mix their work. */
const NAME_LENGTH = 40;

/** Names the file of an owner. The name tells neither the repository nor the account to whoever lists the folder. */
const nameOf = ({ host, login, number, owner, repo }: UnsentOwner) =>
  createHash('sha256')
    .update([host, `${owner}/${repo}`, number, login].join('\n'))
    .digest('hex')
    .slice(0, NAME_LENGTH) + ENDING;

const isMissing = (error: unknown) =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Keeps the unsent work of the reviewer in a folder of this machine, one file for each pull request and account, with an
 * operation on each line. The folder is made with the first one.
 */
export function createUnsentFiles(folder: string): UnsentFiles {
  const fileOf = (owner: UnsentOwner) => path.join(folder, nameOf(owner));
  return {
    read: async (owner) => {
      try {
        const written = await fs.readFile(fileOf(owner), 'utf8');
        return parseLines(written).values;
      } catch (error) {
        if (isMissing(error)) {
          return [];
        }
        throw error;
      }
    },
    append: async (owner, operations) => {
      await fs.mkdir(folder, { recursive: true });
      // The end of a line comes first, so that what follows a line that was cut stands by itself. One call writes all,
      // for another window can write at the same time.
      const lines = operations.map((one) => `\n${JSON.stringify(one)}`);
      // Opened and written at once: the file could else be removed in between, by a window that finds it old.
      appendFileSync(fileOf(owner), lines.join(''));
    },
    // The reviewer has seen that nothing waits.
    removeOld: (owner) => removeOldFile(fileOf(owner), () => true),
    removeAllOld: async (isDone) => {
      const names = await fs.readdir(folder).catch(() => []);
      for (const name of names.filter((one) => one.endsWith(ENDING))) {
        const file = path.join(folder, name);
        await removeOldFile(file, isDone).catch(() => undefined);
      }
    },
  };
}

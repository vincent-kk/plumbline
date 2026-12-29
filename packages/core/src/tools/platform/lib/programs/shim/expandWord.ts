import * as path from 'node:path';

/** The folder of the `.cmd`, as npm (`%dp0%`) and pnpm (`%~dp0`) write it. */
const OWN_FOLDER = /^(?:%dp0%|%~dp0)[\\/]*/i;

/**
 * Gives a word of a `.cmd` as the program would get it.
 * @param folder - That of the `.cmd`.
 * @returns Nothing when it holds another variable, whose value nobody knows here.
 */
export function expandWord(word: string, folder: string): string | undefined {
  const below = word.replace(OWN_FOLDER, '');
  if (below.includes('%')) {
    return undefined;
  }
  return below === word ? word : path.join(folder, ...below.split(/[\\/]+/));
}

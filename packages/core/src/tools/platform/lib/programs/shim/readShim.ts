import * as fs from 'node:fs';
import * as path from 'node:path';
import { START_FAILURE } from '#core/tools/platform/constants/startFailure';
import type {
  Launcher,
  StartFailure,
} from '#core/tools/platform/types/launcher';
import { commandWords } from './commandWords';
import { expandWord } from './expandWord';

const SCRIPT = /\.[cm]?js$/i;
const PROGRAM = /\.exe$/i;
/** npm keeps the program in a variable, which it sets once for a Node beside the `.cmd` and once for any other. */
const PROGRAM_VARIABLE = '%_prog%';
const PROGRAM_SET = /SET "_prog=([^"]*)"/gi;
const NODE = /(?:^|[\\/])node(?:\.exe)?$/i;
const NODE_FILE = 'node.exe';
const UNKNOWN = { failure: START_FAILURE.unknownForm } as const;

/**
 * Reads what a `.cmd` of npm or pnpm starts. Both end in a line with the program, its options, the file and `%*` for
 * the arguments; pnpm has two of them, which differ only in where Node is.
 * @param text - All of the `.cmd`.
 * @param file - Its path, which its paths start from.
 * @param findNode - Looks Node up on the search path. The Node of this process is no answer: in VS Code it is VS Code.
 * @returns A failure for a `.cmd` of another form, and that of a missing program when there is no Node for its script.
 */
export function readShim(
  text: string,
  file: string,
  findNode: () => string | undefined,
): Launcher | StartFailure {
  const folder = path.dirname(file);
  const [program, ...rest] = commandWords(text);
  if (program === undefined) {
    return UNKNOWN;
  }
  const named =
    program === PROGRAM_VARIABLE
      ? ([...text.matchAll(PROGRAM_SET)].at(-1)?.[1] ?? '')
      : program;
  const args = rest.map((word) => expandWord(word, folder));
  if (!args.every((word) => word !== undefined)) {
    return UNKNOWN;
  }
  if (!NODE.test(named)) {
    const started = expandWord(named, folder);
    return started !== undefined &&
      path.isAbsolute(started) &&
      PROGRAM.test(started)
      ? { file: started, args }
      : UNKNOWN;
  }
  if (!args.some((word) => SCRIPT.test(word) && path.isAbsolute(word))) {
    return UNKNOWN;
  }
  const own = [named, path.join(folder, NODE_FILE)].find(
    (one) => path.isAbsolute(one) && fs.existsSync(one),
  );
  const node = own ?? findNode();
  return node === undefined
    ? { failure: START_FAILURE.missing }
    : { file: node, args };
}

/** The most rules one rule may stand for; each becomes arguments of a git process. */
const EXPANDED_RULES_MAX = 64;

/** What comes before the first pair of braces, what is in it, and what follows. */
const FIRST_PAIR = /^((?:\\.|[^\\{}])*)\{((?:\\.|[^\\{}])*)\}(.*)$/s;

/** A text without braces; a backslash takes the meaning of the character after it. */
const WITHOUT_BRACES = /^(?:\\.|[^\\{}])*\\?$/s;

const COMMA = /(?<!\\),/;

/** A backslash with the character after it; only braces and commas have a meaning here that it takes away. */
const ESCAPED = /\\(.)/gs;

/**
 * Writes a part without the backslashes that were for the braces: to git these are plain characters, and Git for Windows takes
 * a backslash for the end of a folder. Those before other signs, as in `\*`, are for git.
 */
const plain = (part: string) =>
  part.replace(ESCAPED, (pair, letter: string) =>
    '{},'.includes(letter) ? letter : pair,
  );

/**
 * Writes out the braces of a glob, which git reads as plain characters: `*.{a,b}` stands for
 * `*.a` and `*.b`.
 * @returns The globs; `undefined` when braces are nested or unpaired, or make too many.
 */
export function expandBraces(glob: string): readonly string[] | undefined {
  const pair = FIRST_PAIR.exec(glob);
  if (pair === null) {
    return WITHOUT_BRACES.test(glob) ? [plain(glob)] : undefined;
  }
  const [, before = '', choices = '', after = ''] = pair;
  const rest = expandBraces(after);
  const parts = choices.split(COMMA);
  return rest === undefined || parts.length * rest.length > EXPANDED_RULES_MAX
    ? undefined
    : parts.flatMap((part) => rest.map((end) => plain(before + part) + end));
}

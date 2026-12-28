import * as vm from 'node:vm';
import type { ProductPattern } from './productPatterns';

type Pattern = Pick<ProductPattern, 'source' | 'flags'>;

/** What a text of somebody else may repeat to keep an expression busy. */
const UNITS = [
  ...[
    ' ',
    '\t',
    '\n',
    '\r',
    '-',
    '.',
    '_',
    '/',
    '\\',
    '#',
    '(',
    ')',
    '(#',
    '(#1)',
  ],
  ...[
    '#1',
    '1',
    'a',
    'A',
    'f',
    '0',
    '@',
    ':',
    '"',
    '`',
    '*',
    '$(',
    '$(a) ',
    '<',
  ],
  ...[
    '>',
    '&',
    '{',
    '}',
    '[',
    '](',
    'a/',
    'a.',
    'a-',
    'a@',
    '//',
    '://',
    'http://',
  ],
  ...[
    'a:',
    'a=',
    '--',
    '\0',
    '가',
    '\u200b',
    ' (#1) ',
    'x ',
    '%',
    '=',
    '{a,',
    'a b ',
  ],
];
const textsOf = (unit: string, length: number) => {
  const run = unit.repeat(Math.ceil(length / unit.length));
  return [run, `a${run}b`, `${run}!\0`];
};

/** An expression this fast on a long text is not looked at any closer. */
const LENGTH = 10_000;
const FAST_MS = 4;
/** Ends an expression that would never end; far above what a linear one needs. */
const LIMIT_MS = 500;
const TRIES = 4;
/** So much more text takes 4 times as long with a linear expression, and 16 times with a slow one. */
const LONGER = 4;
const GROWTH = 8;

const context = vm.createContext({ own: undefined, text: '' });
const script = new vm.Script(
  'own.lastIndex = 0; own.flags.includes("g") ? text.replace(own, "") : own.exec(text);',
);

/** The time the processor worked for this process, which others on the computer do not lengthen. */
const workedMs = () => {
  const { user, system } = process.cpuUsage();
  return (user + system) / 1000;
};

/** Gives how long an expression needs for a text; infinite when it was ended. */
function timeOf({ source, flags }: Pattern, text: string): number {
  context['own'] = new RegExp(source, flags);
  context['text'] = text;
  const started = workedMs();
  try {
    script.runInContext(context, { timeout: LIMIT_MS });
    return workedMs() - started;
  } catch {
    return Infinity;
  }
}

/** The shortest of several times: whatever else this process does only makes one longer. */
const bestOf = (pattern: Pattern, text: string) => {
  let best = Infinity;
  for (let left = TRIES; left > 0 && best > 0; left--) {
    best = Math.min(best, timeOf(pattern, text));
  }
  return best;
};

/** Tells whether the time grows faster than the text, at the first length that takes any time. */
function growsTooFast(pattern: Pattern, unit: string, shape: number): boolean {
  const text = (length: number) => textsOf(unit, length)[shape] ?? '';
  for (let length = 250; length <= LENGTH; length *= 2) {
    const once = bestOf(pattern, text(length));
    if (once > FAST_MS / 4) {
      const longer =
        once === Infinity ? once : bestOf(pattern, text(LONGER * length));
      return longer === Infinity || longer > GROWTH * once;
    }
  }
  return false;
}

/**
 * Finds a repeated text for which an expression takes ever longer, or nothing. It is told by the
 * growth and not by the time, so that a busy computer does not matter.
 */
export function slowText(pattern: Pattern): string | undefined {
  return UNITS.find((unit) =>
    textsOf(unit, LENGTH).some(
      (text, shape) =>
        timeOf(pattern, text) > FAST_MS && growsTooFast(pattern, unit, shape),
    ),
  );
}

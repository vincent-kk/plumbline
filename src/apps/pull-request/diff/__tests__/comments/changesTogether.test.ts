// filid:contract AC-pr-diff-together
import { describe, expect, it } from 'vitest';
import { judgeChanges } from '../../lib/comments/compiler/judgeChanges';
import type { LineRange } from '../../types/commentVerdict';
import { codeOf } from '../helpers/codeOf';
import { comparisonOf } from '../helpers/comparisonOf';

const NONE = { kind: 'judged', changes: [], isCommentsOnly: false };
/** Lines of which two can begin and end a comment for each other. */
const LINES = [
  ...['/*', '*/', '// */', '// a', '// b', '/* c */', ' p', 'f();'],
  ...['*/ /*', '/* d', '', '/** @type {A} */', '`'],
];
const numbers = (seed: number) => () => {
  seed = (seed * 48_271) % 2_147_483_647;
  return seed;
};

/** Makes the told changes in one side by the lines of the other. */
function withTold(
  text: string,
  other: string,
  told: readonly (readonly [LineRange, LineRange])[],
): string {
  const [lines, others] = [text, other].map((one) => one.split('\n'));
  for (const [here, there] of [...told].reverse()) {
    const count = here.end - here.start;
    lines!.splice(here.start, count, ...others!.slice(there.start, there.end));
  }
  return lines!.join('\n');
}

describe('all the changes of a file that are told', () => {
  it('are none when two of them, each harmless alone, bring back code', () => {
    const verdict = judgeChanges(
      comparisonOf(
        'a.ts',
        '/*\n p\n// v\n/*\nf();\n// */\ng();\n',
        '/*\n*/\n// v\n// z\nf();\n// */\ng();\n',
      ),
    );
    expect(verdict).toEqual(NONE);
  });

  it.each(['a.ts', 'a.js'])(
    'leave the code of both sides, made in the old one and taken back in the new, in %s',
    (name) => {
      const next = numbers(11);
      const pick = () => LINES[next() % LINES.length]!;
      let several = 0;
      for (let round = 0; round < 60_000; round += 1) {
        const base = Array.from({ length: 3 + (next() % 6) }, pick);
        const head = [...base];
        for (let edits = 1 + (next() % 4); edits > 0; edits -= 1) {
          const at = next() % (head.length + 1);
          head.splice(at, next() % 2, ...(next() % 3 ? [pick()] : []));
        }
        const [before, after] = [base, head].map(
          (one) => `${one.join('\n')}\n`,
        );
        const compared = comparisonOf(name, before!, after!);
        const verdict = judgeChanges(compared);
        if (verdict.kind !== 'judged') {
          continue;
        }
        const told = verdict.changes.map(
          ({ base: one, head: other }) => [one, other] as const,
        );
        several += told.length > 1 ? 1 : 0;
        const made = withTold(before!, after!, told);
        const undone = withTold(
          after!,
          before!,
          told.map(([one, other]) => [other, one] as const),
        );
        expect([before, after, codeOf(name, made)]).toEqual([
          ...[before, after, codeOf(name, before!)],
        ]);
        expect([before, after, codeOf(name, undone)]).toEqual([
          ...[before, after, codeOf(name, after!)],
        ]);
      }
      expect(several).toBeGreaterThan(300);
    },
    180_000,
  );
});

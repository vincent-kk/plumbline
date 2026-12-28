import type { Change } from '../../types/commentVerdict';
import type { CommentSyntax } from '../../types/commentSyntax';
import type { Comparison } from '../../types/comparison';

/** Compares two texts line by line, as a diff without lines around its changes. */
export function comparisonOf(
  name: string,
  base: string,
  head: string,
  syntax?: CommentSyntax,
): Comparison {
  const old = base.split('\n');
  const present = head.split('\n');
  /** How many lines the rests of both have in common. */
  const common = [...old, ''].map(() => [...present, ''].map(() => 0));
  const at = (line: number, other: number) => common[line]?.[other] ?? 0;
  for (let i = old.length - 1; i >= 0; i -= 1) {
    for (let j = present.length - 1; j >= 0; j -= 1) {
      common[i]![j] =
        old[i] === present[j]
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  const changes: Change[] = [];
  let [i, j] = [0, 0];
  while (i < old.length || j < present.length) {
    const [from, to] = [i, j];
    while (
      (i < old.length || j < present.length) &&
      (i >= old.length || old[i] !== present[j])
    ) {
      if (
        j >= present.length ||
        (i < old.length && at(i + 1, j) >= at(i, j + 1))
      ) {
        i += 1;
      } else {
        j += 1;
      }
    }
    if (from !== i || to !== j) {
      changes.push({
        base: { start: from, end: i },
        head: { start: to, end: j },
      });
    }
    i += 1;
    j += 1;
  }
  const known = { name, ...(syntax && { syntax }) };
  return {
    base: { ...known, text: base },
    head: { ...known, text: head },
    changes,
  };
}

import type { FileBlame } from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';
import type { LineSpan } from '../../types/lineSpan';

/** Gives the commits of the lines in `spans`, each once, in the order of the lines. */
export function commitsOnLines(
  blame: FileBlame,
  spans: readonly LineSpan[],
): Sha[] {
  const shown = blame.groups.filter(({ finalLine, count }) =>
    spans.some(
      ({ start, end }) => finalLine - 1 <= end && finalLine - 1 + count > start,
    ),
  );
  return [...new Set(shown.map(({ commit }) => commit))];
}

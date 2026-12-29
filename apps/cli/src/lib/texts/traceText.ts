import { cleanText } from '@plumbline/core/tools/safe-text';
import type { TraceAnswer } from '../../types/answers';
import { commitLine } from './commitLine';
import { pullLine } from './pullLine';
import { rangeText } from './rangeText';

/** Writes the answer of `trace` for a reader: each pull request, and below it its commits with their lines. */
export const traceText = ({
  file,
  groups,
  lines,
  uncommitted,
}: TraceAnswer): string =>
  [
    `${cleanText(file)}:${rangeText([lines])}`,
    ...groups.flatMap(({ commits, ...pull }) => [
      pullLine(pull),
      ...commits.map(
        (commit) => `  ${commitLine(commit)}  [${rangeText(commit.lines)}]`,
      ),
    ]),
    ...(uncommitted.length > 0
      ? [`not committed yet  [${rangeText(uncommitted)}]`]
      : []),
  ].join('\n');

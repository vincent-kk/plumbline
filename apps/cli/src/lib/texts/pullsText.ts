import type { PullsAnswer } from '../../types/answers';
import { commitLine } from './commitLine';
import { pullLine } from './pullLine';

/** Writes the answer of `pulls` for a reader: each pull request, and below it its commits. */
export const pullsText = ({ groups }: PullsAnswer): string =>
  groups.length === 0
    ? 'no commits'
    : groups
        .flatMap(({ commits, ...pull }) => [
          pullLine(pull),
          ...commits.map((commit) => `  ${commitLine(commit)}`),
        ])
        .join('\n');

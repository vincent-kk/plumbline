import { cleanText } from '@plumbline/core/tools/safe-text';
import type { LandedAnswer, LandedCommit } from '../../types/answers';
import { commitLine } from './commitLine';
import { pullLine } from './pullLine';

const wayOf = ({ merges, way }: LandedCommit, into: string): string[] => {
  switch (way) {
    case 'direct':
      return [`on the line of ${cleanText(into)} itself`];
    case 'absent':
      return [`not in ${cleanText(into)}`];
    case 'merged':
      return merges.map(
        ({ id, title }) => `by ${id.slice(0, 12)}  ${cleanText(title)}`,
      );
  }
};

/** Writes the answer of `landed` for a reader: each commit, and below it its merges and its pull request. */
export const landedText = ({ commits, into }: LandedAnswer): string =>
  commits.length === 0
    ? 'no commits'
    : commits
        .flatMap((commit) => [
          commitLine(commit),
          ...wayOf(commit, into).map((line) => `  ${line}`),
          `  ${pullLine(commit.pull)}`,
        ])
        .join('\n');

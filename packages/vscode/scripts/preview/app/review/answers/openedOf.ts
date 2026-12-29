import type { OpenedPull } from '@plumbline/core/tools/github';
import type { MadeUpPull } from '../madeUpPull';
import { USER } from '../pulls';
import { diffOf } from './diffOf';
import { summaryOf } from './summaryOf';

/** Tells of a made-up pull request what GitHub tells when it is opened. */
export function openedOf(pull: MadeUpPull, nowSeconds: number): OpenedPull {
  const { body, branch, commits, files, isMine, number, threads } = pull;
  const { author, updatedAt } = summaryOf(pull, nowSeconds);
  return {
    ...{ facts: diffOf(pull).facts, id: `PR_${number}`, updatedAt, branch },
    ...{ viewer: USER, isMine: isMine === true, commits: commits.length },
    ...{ isFromFork: false, isBranchGone: false },
    ...(author !== undefined && { author }),
    ...{ bodyHtml: body, missing: [], threads: threads ?? [] },
    viewed: new Map(
      files.map(({ path, viewed = 'unviewed' }) => [path, viewed]),
    ),
    ...pull.review,
  };
}

import type { PullTrace } from '@plumbline/core/tools/pr-trace';
import {
  canLookUp,
  circumstanceRow,
  PULL_TEXT,
} from '#vscode/tools/pull-words';
import { keepIconSpace, statusLine } from '@plumbline/core/tools/safe-text';

/** The pull request in a code lens (card `len-25`). */
export interface PullSlot {
  /** Such as `$(git-merge) PR #12`. */
  readonly title: string;
  /** What pressing it does, or why it does nothing, and how sure the number is. */
  readonly tooltip: string;
  /** Left out when there is no page to open and asking GitHub again would change nothing. */
  readonly action?: 'open' | 'lookUp';
}

/**
 * Makes the pull request slot of a code lens.
 * @returns `undefined` while no number is known.
 */
export function pullSlot(trace: PullTrace | undefined): PullSlot | undefined {
  if (trace?.number === undefined || trace.grade === undefined) {
    return undefined;
  }
  const { number, url, circumstance } = trace;
  const { grades, label, open, lookUp, separator } = PULL_TEXT;
  const { icon, text: grade } = grades[trace.grade];
  const does =
    url !== undefined
      ? ({ action: 'open', name: `${open.text} #${number}` } as const)
      : canLookUp(trace)
        ? ({ action: 'lookUp', name: lookUp.text } as const)
        : undefined;
  const reason =
    does === undefined && circumstance !== undefined
      ? circumstanceRow(trace, circumstance).text
      : undefined;
  return {
    title: keepIconSpace(statusLine({ icon, text: `${label}${number}` })),
    tooltip: [does?.name, grade, reason].filter(Boolean).join(separator),
    ...(does && { action: does.action }),
  };
}

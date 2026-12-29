import type { DocumentRecord } from '../../types/documentRecord';
import type { Blame } from '../../types/blame';
import type { BlameDependencies } from '../../types/blameDependencies';
import { openFileAtCommit } from './openFileAtCommit';
import { isUncommitted } from '@plumbline/core/tools/blame-engine';
import { openPreviousChange } from './openPreviousChange';
import { openUncommittedChange } from './openUncommittedChange';
import { resolveCommitted } from './resolveCommitted';
import { resolveTarget } from './resolveTarget';
import { showFileHistory } from './showFileHistory';
import { tellNoCommit } from './tellNoCommit';

/**
 * Creates the commands on the line of a link or of the cursor, which say so when nothing can be done with it.
 * @param records - The open documents' records, by URI.
 */
export function lineCommands(
  deps: Pick<
    BlameDependencies,
    'commits' | 'history' | 'nowSeconds' | 'pullRequests' | 'readCutCommits'
  >,
  records: ReadonlyMap<string, DocumentRecord>,
): Pick<
  Blame,
  | 'lookUpPullRequest'
  | 'openFileAtCommit'
  | 'openPreviousChange'
  | 'showFileHistory'
> {
  return {
    openFileAtCommit: async (args) => {
      const target = resolveCommitted(records, args);
      if (target !== undefined) {
        await openFileAtCommit(target);
      }
    },
    openPreviousChange: async (args) => {
      const asked = resolveTarget(records, args);
      const { group } = asked ?? {};
      if (
        asked !== undefined &&
        group?.previousCommit !== undefined &&
        isUncommitted(group.commit)
      ) {
        await openUncommittedChange({ ...asked, group });
        return;
      }
      const target = resolveCommitted(records, args);
      if (target !== undefined) {
        await openPreviousChange(target, deps);
      }
    },
    lookUpPullRequest: (args) => {
      const target = resolveCommitted(records, args);
      if (target !== undefined) {
        const { group, record } = target;
        deps.pullRequests.ask(record.file.worktree, group.commit);
      }
    },
    showFileHistory: async (args) => {
      const target = resolveTarget(records, args);
      if (target?.record.head === undefined) {
        tellNoCommit(records, args, true);
      } else {
        await showFileHistory(deps, target.record.file, target.record.head);
      }
    },
  };
}

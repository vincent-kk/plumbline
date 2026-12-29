import { isUncommitted } from '@plumbline/core/tools/blame-engine';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import { blameState } from '../rules/blameState';
import { whyNoBlame } from '../status/whyNoBlame';
import type { ActionTarget } from './resolveTarget';

/**
 * Says why a line has no commit that something could be done with.
 * @param target - The line; nothing when no file of a repository is shown.
 * @param record - What is known of the file that is shown.
 */
export function whyNoCommit(
  target: Pick<ActionTarget, 'group' | 'isChanged'> | undefined,
  record: DocumentRecord | undefined,
): string {
  if (target?.isChanged === true) {
    return PRESENTATION.lineChanged;
  }
  if (target?.group !== undefined && isUncommitted(target.group.commit)) {
    return PRESENTATION.lineUncommitted;
  }
  const isNew = blameState(record, false).kind === 'new';
  return record?.answer === undefined && !isNew
    ? whyNoBlame(record)
    : PRESENTATION.lineNotCounted;
}

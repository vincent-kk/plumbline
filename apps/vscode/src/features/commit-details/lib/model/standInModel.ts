import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import { SIDE_BAR } from '../../constants/presentation';
import type { DetailsModel } from '../../types/detailsModel';
import type { Subject } from '../../types/subject';

/** Tells what `Commit Details` shows where there is no commit. */
export function standInModel(
  subject: Exclude<Subject, { kind: 'commit' }>,
): DetailsModel {
  const { notCommitted, notCommittedIcon } = COMMIT_TEXT;
  switch (subject.kind) {
    case 'none':
      return { kind: 'empty' };
    case 'without':
      return { kind: 'note', icon: SIDE_BAR.withoutIcon, text: subject.why };
    case 'running':
      return { kind: 'waiting' };
    case 'uncommitted':
      return { kind: 'note', icon: notCommittedIcon, text: notCommitted };
    case 'status': {
      const { icon, text } = subject.status;
      return { kind: 'note', icon, text };
    }
  }
}

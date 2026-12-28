import { SIDE_BAR } from '../../constants/presentation';
import type { NoHistory } from '../../types/history';
import type { Subject } from '../../types/subject';
import { standInModel } from './standInModel';

/** Tells what a list shows where there is no commit. */
export function withoutCommit(
  subject: Exclude<Subject, { kind: 'commit' }>,
): NoHistory {
  const model = standInModel(subject);
  switch (model.kind) {
    case 'waiting':
      return { kind: 'waiting' };
    case 'note':
      return { kind: 'note', text: model.text };
    default:
      return { kind: 'note', text: SIDE_BAR.panel.empty };
  }
}

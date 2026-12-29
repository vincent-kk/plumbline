import { SIDE_BAR } from '../../constants/presentation';
import { REST_ROW_ID } from '../../constants/views';
import type {
  HistoryModel,
  HistoryNode,
  HistoryTexts,
} from '../../types/history';
import { mayGoOn } from './mayGoOn';
import { restRow } from './restRow';

/**
 * Gives the rows of a history: its commits, then why there are no more of them.
 * @param fetchCommand - The command of the row that has the rest fetched.
 * @returns None before anything was read.
 */
export function historyNodes(
  model: HistoryModel,
  { cut, failed, id }: Pick<HistoryTexts, 'cut' | 'failed' | 'id'>,
  fetchCommand: string,
): readonly HistoryNode[] {
  if (model.kind !== 'rows') {
    return [];
  }
  const { entries, truncated } = model.list;
  const { cutIcon } = SIDE_BAR.panel;
  const { missing: text } = SIDE_BAR.history;
  return [
    ...entries.map((change): HistoryNode => {
      const { commit } = change;
      return {
        ...{ kind: 'change', view: id, commit, change },
        ...(commit === model.restCommit && { id: REST_ROW_ID }),
      };
    }),
    ...(truncated
      ? [{ kind: 'remark', icon: cutIcon, text: cut } as const]
      : []),
    ...(entries.some(({ parentIsMissing }) => parentIsMissing)
      ? [{ kind: 'remark', icon: SIDE_BAR.cutIcon, text } as const]
      : []),
    ...(mayGoOn(entries) ? [restRow(id, fetchCommand, model.rest)] : []),
    ...(model.isFailed
      ? [{ ...failed, text: model.texts?.unread ?? failed.text }]
      : []),
  ];
}

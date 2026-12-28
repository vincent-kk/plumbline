import { SIDE_BAR } from '../../constants/presentation';
import { REST_ROW_ID } from '../../constants/views';
import type { HistoryModel, HistoryNode } from '../../types/history';

type Rest = Extract<HistoryModel, { kind: 'rows' }>['rest'];

/**
 * Makes the last row of a history that may go on where the contents tell it.
 * @param view - The id of the view that it stands in.
 * @param command - The id of the command that fetches the rest.
 * @param rest - How it stands with it; nothing before the user asks.
 */
export function restRow(
  view: string,
  command: string,
  rest: Rest,
): Extract<HistoryNode, { kind: 'remark' }> {
  const { ask, failed, fetchingIcon } = SIDE_BAR.history.rest;
  return {
    ...{ kind: 'remark', id: REST_ROW_ID, command, argument: { view } },
    ...(rest === 'failed' ? failed : ask),
    ...(rest === 'fetching' && { icon: fetchingIcon }),
  };
}

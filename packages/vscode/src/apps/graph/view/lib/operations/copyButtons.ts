import type { OutcomeButton } from '../../types/outcome';
import { shortId } from '#vscode/tools/commit-facts';

/** More of them leave no room for the text beside them. */
const MOST = 2;

/** Makes the buttons that copy commit ids, with which something lost is found again. */
export const copyButtons = (
  ids: readonly string[],
): readonly OutcomeButton[] =>
  ids.length > MOST
    ? [{ label: 'Copy IDs', act: { kind: 'copy', text: ids.join('\n') } }]
    : ids.map((id) => ({
        label: `Copy ${shortId(id)}`,
        act: { kind: 'copy', text: id },
      }));

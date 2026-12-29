import type { FoundAgain } from '#vscode/apps/graph/view/types/outcome';
import type { NameOf } from '#vscode/apps/graph/view/types/nameOf';
import { named } from '../../words/named';

/** Says where a branch or a tag was, which is the only way back to it. */
export const wasAt = (
  name: string,
  id: string,
  nameOf: NameOf,
): FoundAgain => ({
  id,
  line: `${named(name)} was at ${nameOf(id)}`,
});

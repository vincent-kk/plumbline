import type { Namesake } from '#vscode/features/graph/view/types/asked';
import { named } from '#vscode/features/graph/view/lib/words/named';

/** Says of a local branch how it stands to the remote one of its name that it does not follow. */
export const namesakeTold = ({ follows, of }: Namesake): string =>
  follows === undefined
    ? `does not follow ${named(of)}`
    : `follows ${named(follows)}, not ${named(of)}`;

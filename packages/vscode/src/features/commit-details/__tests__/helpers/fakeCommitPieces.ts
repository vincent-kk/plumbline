import { piece } from '@plumbline/core/tools/safe-text';
import type { CommitFiles } from '@plumbline/core/tools/blame-engine/history';
import type { CommitPieces } from '../../types/commitPieces';

type OnPiece = Parameters<CommitPieces['open']>[2];

/** Pieces that are told when the test says so, and record every call. */
export function fakeCommitPieces() {
  const calls: unknown[][] = [];
  const state = { fails: false };
  let tell: OnPiece | undefined;
  const pieces: CommitPieces = {
    open: (_wt, commit, onPiece) => {
      calls.push(['open', commit]);
      tell = onPiece;
      return {
        act: async (name, at) => {
          calls.push(['act', name, at]);
          if (state.fails) {
            throw new Error('refused');
          }
        },
        dispose: () => {
          calls.push(['dispose', commit]);
          tell = undefined;
        },
      };
    },
    forget: ({ gitDir }) => calls.push(['forget', gitDir]),
  };
  return {
    ...{ pieces, calls, state },
    /**
     * Tells of the open commit.
     * @param files - None for a failed read, and `undefined` while they are read.
     */
    say: (version: number, files?: CommitFiles | 'failed') =>
      tell?.({
        ...{
          html: piece`<p>${version}</p>`,
          areFilesRead: files !== undefined,
        },
        ...(files !== undefined && files !== 'failed' && { files }),
      }),
  };
}

import type { HostMessage, Note, SeekEnd } from '#vscode/features/graph/host';
import { SEEK_ENDS, SEEK_WORDS } from '../../constants/seekWords';
import { shortId } from '#vscode/tools/commit-facts';

/** A search that ended without its commit. */
type Ended = Pick<
  Extract<HostMessage, { readonly kind: 'seek' }>,
  'commit' | 'seek'
> & { readonly why: SeekEnd };

/** Says why the graph does not go to a commit, and offers to clear the filters where these hide it. */
export const seekNote = ({ commit, seek, why }: Ended): Note => ({
  tone: 'attention',
  text: `${SEEK_WORDS.commit} ${shortId(commit)} ${SEEK_ENDS[why]}`,
  buttons:
    why === 'hidden'
      ? [{ label: SEEK_WORDS.unfilter, act: { kind: 'unfilter', seek } }]
      : [],
});

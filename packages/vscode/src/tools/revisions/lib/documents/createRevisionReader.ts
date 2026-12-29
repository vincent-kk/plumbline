import { blobId, type GitError } from '@plumbline/core/tools/git';
import type { RepoWorktree } from '@plumbline/core/tools/repo';
import { COMMIT_LIMIT_MIB } from '../../constants/commitLimit';
import { REVISION_TEXT } from '../../constants/presentation';
import { REVISION_KIND } from '../../constants/revisionKinds';
import type { RevisionSource } from '../../types/revisionSource';
import { binaryText } from './binaryText';
import { revisionFailure } from './revisionFailure';
import type { RevisionQuery } from './revisionQuery';

const COMMIT_LIMIT_BYTES = COMMIT_LIMIT_MIB * 1024 * 1024;

/** What a document shows. */
export interface Reading {
  readonly text: string;
  /** Whether that is its content, and not why there is none. */
  readonly isRead: boolean;
}

/** Reads the text of a document that has one; `mayFetch` tells whether git may ask a remote for it. */
export type RevisionReader = (
  query: Exclude<RevisionQuery, { readonly kind: typeof REVISION_KIND.empty }>,
  wt: RepoWorktree,
  mayFetch: boolean,
) => Promise<Reading>;

/** Creates it. A commit is cut at `COMMIT_LIMIT_MIB` with a last line saying so. */
export const createRevisionReader =
  (history: RevisionSource['history']): RevisionReader =>
  async (query, wt, mayFetch) => {
    const { commit } = query;
    const permit = { mayFetch };
    const read = (text: string): Reading => ({ text, isRead: true });
    const fail = (error: GitError, path?: string): Reading => ({
      text: revisionFailure(error, wt.partialClone, mayFetch, path),
      isRead: false,
    });
    if (query.kind === REVISION_KIND.commit) {
      const limit = COMMIT_LIMIT_BYTES;
      const patch = await history.readPatch(wt, commit, limit, permit);
      if (!patch.ok) {
        return fail(patch.error);
      }
      const { text, truncated } = patch.value;
      return read(truncated ? `${text}\n${REVISION_TEXT.commitCut}\n` : text);
    }
    const path = Buffer.from(query.path, 'hex');
    const file = await history.readFile(wt, commit, path, {
      ...{ mayFetch, content: query.content },
    });
    if (!file.ok) {
      return fail(file.error, path.toString('utf8'));
    }
    return read(
      file.value.includes(0)
        ? binaryText(
            file.value.length,
            query.content ?? blobId(file.value, commit.length),
          )
        : Buffer.from(file.value).toString('utf8'),
    );
  };

import { OBJECT_ID } from '@plumbline/core/tools/git';
import { REVISION_KIND } from '../../constants/revisionKinds';

/**
 * What a `plumbline-revision` document shows: a commit's patch, a file at a commit, or
 * nothing, as the left side of a diff without a previous commit.
 */
export type RevisionQuery =
  | {
      readonly kind: typeof REVISION_KIND.commit;
      readonly gitDir: string;
      readonly commit: string;
    }
  | {
      readonly kind: typeof REVISION_KIND.file;
      readonly gitDir: string;
      readonly commit: string;
      /** The path's bytes in hexadecimal. */
      readonly path: string;
      /** The id of the content, when whoever made the address knew it; it is read by this, and shown. */
      readonly content?: string;
    }
  | { readonly kind: typeof REVISION_KIND.empty };

/** Bytes in hexadecimal without NUL, which no path has and no argument may hold. */
const HEX = /^(?:(?!00)[0-9a-f]{2})*$/;

/** The URI query of a revision document. */
export function encodeRevisionQuery(query: RevisionQuery): string {
  return JSON.stringify(query);
}

/**
 * Reads a revision document's URI query, refusing anything this module did not write:
 * the URI reaches git as a commit id and a path.
 * @returns The query, or `undefined` for another kind, a malformed commit id or path,
 *   or a field of the wrong type.
 */
export function decodeRevisionQuery(text: string): RevisionQuery | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof value !== 'object' || value === null || !('kind' in value)) {
    return undefined;
  }
  if (value.kind === REVISION_KIND.empty) {
    return { kind: REVISION_KIND.empty };
  }
  const gitDir = 'gitDir' in value ? value.gitDir : undefined;
  const commit = 'commit' in value ? value.commit : undefined;
  if (
    typeof gitDir !== 'string' ||
    typeof commit !== 'string' ||
    !OBJECT_ID.test(commit)
  ) {
    return undefined;
  }
  if (value.kind === REVISION_KIND.commit) {
    return { kind: REVISION_KIND.commit, gitDir, commit };
  }
  const path = 'path' in value ? value.path : undefined;
  const content = 'content' in value ? value.content : undefined;
  const isKnown = typeof content === 'string' && OBJECT_ID.test(content);
  return value.kind === REVISION_KIND.file &&
    typeof path === 'string' &&
    HEX.test(path)
    ? {
        kind: REVISION_KIND.file,
        gitDir,
        commit,
        path,
        ...(isKnown && { content }),
      }
    : undefined;
}

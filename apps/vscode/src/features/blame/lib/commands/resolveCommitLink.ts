import { OBJECT_ID, type Sha } from '@plumbline/core/tools/git';
import type { LocatedFile } from '@plumbline/core/tools/repo';
import type { DocumentRecord } from '../../types/documentRecord';

/**
 * Reads a link to a commit, `{ uri, commit }`, checked.
 * @returns The commit and the document's file, or `undefined` for
 *   anything else and for a document that is not open.
 */
export function resolveCommitLink(
  records: ReadonlyMap<string, DocumentRecord>,
  args: unknown,
): { readonly file: LocatedFile; readonly commit: Sha } | undefined {
  if (
    typeof args !== 'object' ||
    args === null ||
    !('uri' in args && 'commit' in args) ||
    typeof args.uri !== 'string' ||
    typeof args.commit !== 'string' ||
    !OBJECT_ID.test(args.commit)
  ) {
    return undefined;
  }
  const file = records.get(args.uri)?.file;
  return file && { file, commit: args.commit };
}

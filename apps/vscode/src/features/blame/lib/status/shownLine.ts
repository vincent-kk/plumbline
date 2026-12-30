import { isUncommitted } from '@plumbline/tools/blame-engine';
import type { Sha } from '@plumbline/tools/git';
import type { RepoWorktree } from '@plumbline/tools/repo';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownEditor } from '../documents/utils/shownEditor';
import { blameState } from '../rules/blameState';
import { groupOfLine } from '../rules/groupOfLine';

/** What is known of the line of the cursor. */
export type ShownLine = { readonly place: string } &
  /** Nothing yet, but something runs that will tell. */
  (
    | { readonly kind: 'unknown' }
    | { readonly kind: 'none' }
    | { readonly kind: 'uncommitted' }
    | {
        readonly kind: 'commit';
        readonly worktree: RepoWorktree;
        readonly commit: Sha;
        /** Whether a shallow clone ends at the commit, so that the line can be older. */
        readonly isCloneEnd: boolean;
      }
  );

/** Tells what the line of the cursor is, in the active or a shown file editor. */
export function shownLine(
  records: ReadonlyMap<string, DocumentRecord>,
): ShownLine {
  const editor = shownEditor(records);
  if (editor === undefined) {
    return { kind: 'none', place: '' };
  }
  const { isDirty, uri } = editor.document;
  const { line } = editor.selection.active;
  const place = `${uri.toString()}#${line}`;
  const record = records.get(uri.toString());
  const state = blameState(record, isDirty);
  const group = groupOfLine(record, editor.document, line);
  if (group !== undefined && record?.file !== undefined) {
    const { commit } = group;
    return isUncommitted(commit)
      ? { kind: 'uncommitted', place }
      : {
          ...{ kind: 'commit', place, commit },
          isCloneEnd: record.cut?.has(commit) === true,
          worktree: record.file.worktree,
        };
  }
  const isToCome =
    state.kind === 'unknown' ||
    state.kind === 'waiting' ||
    (state.kind === 'status' && state.isRetried) ||
    (state.kind === 'table' && record?.answer === undefined);
  return { kind: isToCome ? 'unknown' : 'none', place };
}

/** Names a line with what is known of it, so that a text and a card can be told to be about the same one. */
export const lineKey = (line: ShownLine): string =>
  `${line.place} ${line.kind === 'commit' ? line.commit : line.kind}`;

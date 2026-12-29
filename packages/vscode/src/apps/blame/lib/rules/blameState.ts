import type { FileBlame } from '@plumbline/core/tools/blame-engine';
import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import { shownTable } from './shownTable';
import type { StatusText } from './statusFor';

/** How it stands with the blame of a document. */
export type BlameState =
  /** Lines can be looked up; without an answer they are those that arrived, and more will come. */
  | { readonly kind: 'table'; readonly table: FileBlame }
  /** Something runs that will tell. */
  | { readonly kind: 'waiting'; readonly status: StatusText }
  | {
      readonly kind: 'status';
      readonly status: StatusText;
      /** It is tried again just now. */
      readonly isRetried: boolean;
    }
  /** The text is another one than the saved one, and only that could be blamed. */
  | { readonly kind: 'unsaved' }
  /** The file is in no repository. */
  | { readonly kind: 'outside' }
  /** The file is still to be committed, so that no line of it has a commit. */
  | { readonly kind: 'new' }
  /** git has no history of the file, and will have none while it ignores it. */
  | { readonly kind: 'without' }
  /** Nothing was read yet, and nothing runs. */
  | { readonly kind: 'unknown' };

/**
 * Decides how it stands with the blame of a document. Whatever speaks of a missing blame asks here, so that two places never
 * say different things of one line.
 * @param record - What is known of the document; nothing when none is shown or it was never read.
 * @param isDirty - Whether it has unsaved edits, over which arrived lines are not shown.
 */
export function blameState(
  record: DocumentRecord | undefined,
  isDirty: boolean,
): BlameState {
  if (record === undefined) {
    return { kind: 'unknown' };
  }
  const { file, isNew, isSettled, requestedAt, status, unsavedText } = record;
  const table = file && shownTable(record, isDirty);
  if (table !== undefined) {
    return { kind: 'table', table };
  }
  const { fetching, loading } = PRESENTATION.status;
  const isRunning = requestedAt !== undefined;
  if (status !== undefined) {
    return status === fetching
      ? { kind: 'waiting', status }
      : { kind: 'status', status, isRetried: isRunning };
  }
  // It stays so while it is asked about again, or its lines would lose their text at each save.
  if (isNew === true) {
    return { kind: 'new' };
  }
  if (isRunning || unsavedText === 'awaited') {
    return { kind: 'waiting', status: loading };
  }
  if (isSettled !== true) {
    return { kind: 'unknown' };
  }
  if (unsavedText === 'unread') {
    return { kind: 'unsaved' };
  }
  return { kind: file === undefined ? 'outside' : 'without' };
}

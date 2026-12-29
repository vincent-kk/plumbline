import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import { blameState } from '../rules/blameState';
import { noteFor } from '../rules/noteFor';
import type { StatusText } from '../rules/statusFor';

/** What is so for a document now. */
export interface CurrentStatus {
  readonly text: StatusText;
  /** The user waits for its end. */
  readonly isWait: boolean;
}

/** Tells the one thing there is to tell of a document's blame; nothing when all is as usual. */
export function currentStatus(
  record: DocumentRecord | undefined,
): CurrentStatus | undefined {
  const { fetching, loading } = PRESENTATION.status;
  // Whether lines have arrived makes no difference here.
  const state = blameState(record, false);
  if (state.kind === 'waiting') {
    return { text: state.status, isWait: true };
  }
  if (state.kind === 'status') {
    return { text: state.status, isWait: false };
  }
  if (state.kind !== 'table') {
    return undefined;
  }
  if (record?.answer === undefined) {
    return { text: loading, isWait: true };
  }
  const text = record.status ?? noteFor(record.answer);
  return text && { text, isWait: text === fetching };
}

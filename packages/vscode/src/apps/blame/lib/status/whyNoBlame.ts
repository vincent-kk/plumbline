import { PRESENTATION } from '../../constants/presentation';
import type { DocumentRecord } from '../../types/documentRecord';
import { blameState } from '../rules/blameState';
import { currentStatus } from './currentStatus';

/**
 * Says why a document has no blame, in the words of the list of the status bar.
 * @param record - What is known of it; nothing when no file is shown.
 */
export function whyNoBlame(record: DocumentRecord | undefined): string {
  const status = currentStatus(record)?.text;
  const { noFile, noHistory, noRepository, notYet, unsaved } =
    PRESENTATION.statusItem;
  if (status !== undefined) {
    return `${notYet} ${status.text}`;
  }
  switch (blameState(record, false).kind) {
    case 'unknown':
      return noFile;
    case 'outside':
      return noRepository;
    case 'unsaved':
      return unsaved;
    default:
      return noHistory;
  }
}

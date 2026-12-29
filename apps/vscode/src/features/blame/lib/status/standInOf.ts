import { COMMIT_TEXT } from '#vscode/tools/commit-facts';
import type { StandIn } from '../../types/cursorLine';
import type { DocumentRecord } from '../../types/documentRecord';
import { blameState } from '../rules/blameState';
import { whyNoBlame } from './whyNoBlame';

/** Tells what stands in for the history of a document whose `HEAD` is not known. */
export function standInOf(record: DocumentRecord | undefined): StandIn {
  const state = blameState(record, false);
  switch (state.kind) {
    case 'status':
      return { kind: 'note', text: state.status.text };
    case 'waiting':
    case 'unknown':
      return { kind: 'waiting' };
    case 'new':
      return { kind: 'note', text: COMMIT_TEXT.notCommitted };
    default:
      return { kind: 'note', text: whyNoBlame(record) };
  }
}

import type * as vscode from 'vscode';
import type {
  Change,
  LineRange,
} from '@plumbline/core/features/pull-request/diff';
import type { Pair } from '../open/pairOf';

/** Gives the side of a change that is in this document of the comparison. */
export const placeIn = (
  { left }: Pick<Pair, 'left'>,
  { uri }: Pick<vscode.TextDocument, 'uri'>,
  { base, head }: Change,
): LineRange => (left === String(uri) ? base : head);

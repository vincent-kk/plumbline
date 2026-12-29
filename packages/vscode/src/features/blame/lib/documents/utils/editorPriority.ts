import * as vscode from 'vscode';
import { priorityOf } from '../../rules/priorityOf';
import type { BlamePriority } from '../../schedule/createBlameScheduler';
import { isVisible } from './isVisible';

/**
 * The priority of a document's blame work, from its editor now.
 * @param document - The document the work is for.
 * @returns The priority of an active, visible or hidden editor's work.
 */
export function priorityFor(document: vscode.TextDocument): BlamePriority {
  return priorityOf(
    vscode.window.activeTextEditor?.document === document,
    isVisible(document),
  );
}

import type * as vscode from 'vscode';
import { documentStates } from './documentStates';

/**
 * Has to be called right before a command of the user opens documents: only then may git fetch what a partial clone
 * lacks of them. One that VS Code restores, or asks for again by itself, never makes git ask a remote.
 * @param uris - Those of other documents may be among them; nobody asks for these.
 */
export function permitFetch(...uris: readonly vscode.Uri[]): void {
  uris.forEach(documentStates.press);
}

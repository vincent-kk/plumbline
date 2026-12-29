import * as vscode from 'vscode';
import { registeredHosts } from '@plumbline/core/tools/github';
import { COMMAND_TEXT } from '../../constants/commands';

/**
 * Creates the message about registered Enterprise hosts that cannot be used.
 * @returns A function that names those of `entries` to the user, unless it named the same
 *   ones last; it shows nothing when all can be used.
 */
export function createHostWarning(): (entries: readonly string[]) => void {
  let named = '';
  return (entries) => {
    const ignored = registeredHosts(entries).ignored.join(', ');
    if (ignored !== named && ignored !== '') {
      void vscode.window.showWarningMessage(
        `${COMMAND_TEXT.ignoredHosts} ${ignored}`,
      );
    }
    named = ignored;
  };
}

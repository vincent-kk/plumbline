import * as vscode from 'vscode';
import {
  registeredHosts,
  type GithubClient,
} from '@plumbline/core/tools/github';
import { COMMAND_TEXT } from '../../constants/commands';
import { PUBLIC_HOST } from '../../constants/github';
import { apiHostOf } from './apiHostOf';

/**
 * Lets VS Code show its sign-in dialog, because the user ran the command, and tells how it
 * ended. With registered Enterprise hosts the user chooses the host first.
 * @param entries - The registered Enterprise hosts, as the user wrote them.
 */
export async function signInToGithub(
  client: Pick<GithubClient, 'signIn'>,
  entries: readonly string[],
): Promise<void> {
  const { hosts } = registeredHosts(entries);
  const host =
    hosts.length === 0
      ? PUBLIC_HOST
      : await vscode.window.showQuickPick([PUBLIC_HOST, ...hosts], {
          placeHolder: COMMAND_TEXT.signInHost,
        });
  if (host === undefined) {
    return;
  }
  const source = await client.signIn(apiHostOf(host));
  if (source === undefined) {
    void vscode.window.showWarningMessage(
      `${COMMAND_TEXT.notSignedIn} ${host}. ${COMMAND_TEXT.signInWithGh} gh auth login --hostname ${host}`,
    );
  } else {
    void vscode.window.showInformationMessage(
      `${COMMAND_TEXT.signedIn} ${host}.`,
    );
  }
}

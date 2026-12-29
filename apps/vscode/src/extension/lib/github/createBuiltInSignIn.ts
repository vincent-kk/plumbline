import * as vscode from 'vscode';
import type { BuiltInSignIn } from '@plumbline/core/tools/github';
import {
  ENTERPRISE_SERVER_SETTINGS,
  SIGN_IN_SCOPES,
} from '../../constants/github';

/** How VS Code is told when it may show its dialog. */
const DIALOG_OPTIONS = {
  never: { silent: true },
  'if-needed': { createIfNone: true },
  always: { forceNewSession: true },
} as const;

/**
 * Gives the `github` module VS Code's own sign-in. A read that may show no dialog is
 * silent: it shows neither the dialog nor a badge on the accounts icon.
 */
export function createBuiltInSignIn(): BuiltInSignIn {
  return {
    readSession: async (provider, dialog) => {
      const session = await vscode.authentication.getSession(
        provider,
        SIGN_IN_SCOPES,
        DIALOG_OPTIONS[dialog],
      );
      return session === undefined
        ? undefined
        : {
            accessToken: session.accessToken,
            accountLabel: session.account.label,
          };
    },
    enterpriseServers: () => {
      const { section, keys } = ENTERPRISE_SERVER_SETTINGS;
      const settings = vscode.workspace.getConfiguration(section);
      const named = keys
        .flatMap((key) => settings.get<unknown>(key))
        .filter((server) => typeof server === 'string' && server !== '');
      return [...new Set(named as string[])];
    },
  };
}

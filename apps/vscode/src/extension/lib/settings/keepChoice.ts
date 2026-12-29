import * as vscode from 'vscode';
import type { FileBlameStyle } from '#vscode/features/blame';
import type { FilesViewMode, SETTING_KEY } from '../../constants/settings';

/** The settings under `plumbline.`; `vscode.WorkspaceConfiguration` satisfies it. */
export interface WritableSettings {
  inspect(section: string): { readonly workspaceValue?: unknown } | undefined;
  update(
    section: string,
    value: unknown,
    target: vscode.ConfigurationTarget,
  ): PromiseLike<void>;
}

/** What a press in a view chooses, by the setting that keeps it. */
interface Choices {
  readonly [SETTING_KEY.fileBlameStyle]: FileBlameStyle;
  readonly [SETTING_KEY.filesViewMode]: FilesViewMode;
}

/**
 * Writes what the user chose into the settings that decide it: those of the workspace when they have it, else those of
 * the user.
 */
export async function keepChoice<K extends keyof Choices>(
  settings: WritableSettings,
  key: K,
  value: Choices[K],
): Promise<void> {
  const { Global, Workspace } = vscode.ConfigurationTarget;
  const own = settings.inspect(key)?.workspaceValue;
  await settings.update(key, value, own === undefined ? Global : Workspace);
}

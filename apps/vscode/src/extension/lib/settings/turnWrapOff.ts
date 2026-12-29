import * as vscode from 'vscode';

/** Said when the setting could not be written. */
const NOT_KEPT = 'Word wrap could not be turned off in your user settings.';

/**
 * Turns word wrap off for one language in the settings of the user. A failure is told to the user, who has pressed for it.
 * @param onFault - Hears the error of a failure, for the log.
 * @returns Whether it was written.
 */
export async function turnWrapOff(
  languageId: string,
  onFault: (error: unknown) => void,
): Promise<boolean> {
  const isForLanguage = true;
  try {
    await vscode.workspace
      .getConfiguration('editor', { languageId })
      .update(
        ...(['wordWrap', 'off'] as const),
        vscode.ConfigurationTarget.Global,
        isForLanguage,
      );
    return true;
  } catch (error) {
    onFault(error);
    void vscode.window.showErrorMessage(NOT_KEPT);
    return false;
  }
}

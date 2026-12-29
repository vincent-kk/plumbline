import * as vscode from 'vscode';
import type { FileBlameStyle } from '#vscode/features/blame';
import { SETTING_KEY, SETTINGS_SECTION } from '../../constants/settings';
import { keepChoice, type WritableSettings } from './keepChoice';

/** Said when the setting could not be written. */
const NOT_KEPT = `The setting ${SETTINGS_SECTION}.${SETTING_KEY.fileBlameStyle} could not be changed.`;

/**
 * Writes whether the heatmap has the column of commits. A failure is told to the user: nothing changed on the screen then, which
 * looks like a press that was not heard.
 * @param onFault - Hears the error of a failure, for the log.
 */
export const keepHeatmapStyle = (
  settings: WritableSettings,
  style: FileBlameStyle,
  onFault: (error: unknown) => void,
): Promise<void> =>
  keepChoice(settings, SETTING_KEY.fileBlameStyle, style).catch(
    (error: unknown) => {
      onFault(error);
      void vscode.window.showErrorMessage(NOT_KEPT);
    },
  );

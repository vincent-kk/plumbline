import * as vscode from 'vscode';
import { PROVIDER } from '../../constants/commitMessage';
import { SETTING_KEY } from '../../constants/settings';
import type { WritableSettings } from '../settings/keepChoice';
import type { ModelChosen } from './chooseModel';

/**
 * Writes who writes the messages into the settings of the user, the only ones that decide it. The model comes first: a press
 * in between would else ask one program for a model of the other. Nobody leaves the names as they are.
 */
export async function keepModel(
  settings: Pick<WritableSettings, 'update'>,
  chosen: ModelChosen,
): Promise<void> {
  const { messageEffort, messageModel, messageProvider } = SETTING_KEY;
  const { Global } = vscode.ConfigurationTarget;
  if (chosen.provider !== PROVIDER.off) {
    // The default needs no entry.
    await settings.update(messageModel, chosen.model || undefined, Global);
    await settings.update(messageEffort, chosen.effort || undefined, Global);
  }
  await settings.update(messageProvider, chosen.provider, Global);
}

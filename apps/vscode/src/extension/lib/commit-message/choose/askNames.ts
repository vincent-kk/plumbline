import { MESSAGE_TEXT } from '#vscode/extension/constants/commitMessage';
import { askText } from './askText';

/** The names of a model and an effort. An empty one is what the one who is asked uses by itself. */
export interface ModelNames {
  readonly model: string;
  readonly effort: string;
}

/** Asks for a name of a model and an effort that no list has; nothing when the user went away. */
export async function askNames(): Promise<ModelNames | undefined> {
  const { choose: text } = MESSAGE_TEXT;
  const model = await askText(text.name);
  const effort = model ? await askText(text.effortName) : undefined;
  return model && effort !== undefined ? { model, effort } : undefined;
}

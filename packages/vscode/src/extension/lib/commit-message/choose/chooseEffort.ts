import { MESSAGE_TEXT } from '#vscode/extension/constants/commitMessage';
import { askText } from './askText';
import { pick } from './pick';

/**
 * Asks how much a model thinks.
 * @param efforts - Those that it takes. When nobody tells them, the user can write one.
 * @returns The effort, empty for the usual one; nothing when the user went away.
 */
export async function chooseEffort(
  efforts: readonly string[] | undefined,
): Promise<string | undefined> {
  const { choose: text } = MESSAGE_TEXT;
  if (efforts?.length === 0) {
    return '';
  }
  const chosen = await pick(
    [
      { label: text.usual, description: text.usualEffort, name: '' },
      ...(efforts ?? []).map((name) => ({ label: name, name })),
      ...(efforts ? [] : [{ label: text.otherEffort, name: undefined }]),
    ],
    text.effort,
  );
  return chosen && (chosen.name ?? askText(text.effortName));
}

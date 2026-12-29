// Presses a button at the top right of the editor in front, as a click of the user does. Only VS Code knows the address of a tab with
// several files, which such a button is given.
import { askPages } from './askPages';

/**
 * Presses it, unless one of the buttons there turns: what it began is not over, and a press may be passed over.
 * @param name - Its whole name.
 * @returns Whether it was pressed.
 */
export async function pressEditorButton(
  port: number,
  name: string,
): Promise<boolean> {
  const expression = `(() => {
    const all = [...document.querySelectorAll('.editor-group-container.active .editor-actions .action-label')];
    const isTurning = all.some((one) => one.style.backgroundImage.includes('turning-'));
    const button = isTurning ? undefined : all.find((one) => one.getAttribute('aria-label') === ${JSON.stringify(name)});
    button?.click();
    return button !== undefined;
  })()`;
  const params = { expression, returnByValue: true };
  const answers = await askPages(port, 'Runtime.evaluate', params, 'window');
  return answers.some(
    (answer) =>
      (answer as { result?: { value?: boolean } } | undefined)?.result?.value,
  );
}

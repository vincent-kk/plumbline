// Reads the buttons at the top right of the editor in front, which VS Code draws from the manifests of all extensions.
import { askPages } from './askPages';

/** A button by its name, and how far its middle is from the right end of them all. */
export type EditorButton = readonly [name: string, fromRight: number];

const READ = `(() => {
  const bar = document.querySelector('.editor-group-container.active .editor-actions');
  const buttons = [...(bar?.querySelectorAll('.action-label') ?? [])].map((one) => [one.getAttribute('aria-label') ?? '', one.getBoundingClientRect()]);
  const end = Math.max(...buttons.map(([, { right }]) => right));
  return buttons.map(([name, { left, right }]) => [name, Math.round(end - (left + right) / 2)]);
})()`;

/** Gives them from left to right. */
export async function editorButtons(
  port: number,
): Promise<readonly EditorButton[]> {
  const params = { expression: READ, returnByValue: true };
  const answers = await askPages(port, 'Runtime.evaluate', params, 'window');
  return answers.flatMap(
    (answer) =>
      (answer as { result?: { value?: EditorButton[] } } | undefined)?.result
        ?.value ?? [],
  );
}

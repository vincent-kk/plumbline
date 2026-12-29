import { askPages } from './askPages';

/**
 * Evaluates an expression in every page of a webview.
 * @param port - The port for debugging of this window.
 * @param expression - It finds the page as `page`, a document, or nothing while VS Code still makes it.
 * @returns What each page gives; nothing for one that went.
 */
export async function evaluateInPages(
  port: number,
  expression: string,
): Promise<readonly unknown[]> {
  // VS Code puts the page of an extension into a frame of its own document.
  const inPage = `((page) => ${expression})(document.getElementById('active-frame')?.contentDocument)`;
  const answers = await askPages(port, 'Runtime.evaluate', {
    ...{ expression: inPage, returnByValue: true },
  });
  return answers.map(
    (answer) =>
      (answer as { result?: { value?: unknown } } | undefined)?.result?.value,
  );
}

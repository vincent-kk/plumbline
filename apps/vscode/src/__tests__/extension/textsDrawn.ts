// Reads what the pages of VS Code's webviews have drawn. What the host has told a page says nothing of what the page made
// of it.
import { evaluateInPages } from './evaluateInPages';

/**
 * Reads the text of every element that is in a page of a webview now.
 * @param port - The port for debugging of this window.
 * @param selector - Finds the elements; it has to name the page, since all pages are looked at.
 */
export async function textsDrawn(
  port: number,
  selector: string,
): Promise<readonly string[]> {
  const read = await evaluateInPages(
    port,
    `[...(page?.querySelectorAll(${JSON.stringify(selector)}) ?? [])].map((found) => found.textContent)`,
  );
  return read.flatMap((texts) => (Array.isArray(texts) ? texts : []));
}

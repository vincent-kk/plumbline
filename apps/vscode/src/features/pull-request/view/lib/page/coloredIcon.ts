import { icon } from '#vscode/tools/page-kit/elements';

/** Makes an icon in one of the colors of the style; its form or a word beside it says the same. */
export function coloredIcon(
  name: Parameters<typeof icon>[0],
  look: string,
): HTMLElement {
  const made = icon(name);
  made.classList.add(look);
  return made;
}

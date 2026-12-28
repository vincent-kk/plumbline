import type { Html } from '../../types/html';

/**
 * Names the variable of a theme color. In a page VS Code writes only the first dot of a color's id as
 * a hyphen, so the others are kept and need a backslash.
 */
export const colorName = (id: string): Html =>
  `--vscode-${id
    .replace(/[^\w.]/g, '')
    .replace('.', '-')
    .replaceAll('.', '\\.')}` as Html;

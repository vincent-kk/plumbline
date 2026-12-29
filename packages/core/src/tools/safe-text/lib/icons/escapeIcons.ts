/** A theme icon as VS Code reads it in a label. */
const ICON = /\$\([A-Za-z0-9-]+(?:~[A-Za-z]+)?\)/g;

/**
 * Keeps an icon written in a name or summary as text, in labels where VS Code draws icons:
 * the backslash before it tells VS Code not to.
 */
export function escapeIcons(text: string): string {
  return text.replace(ICON, '\\$&');
}

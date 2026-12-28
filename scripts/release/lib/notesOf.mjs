/**
 * Gives the text of a version from `CHANGELOG.md`, without its heading.
 * @returns Nothing when the version has none.
 */
export function notesOf(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.indexOf(`## ${version}`);
  if (start === -1) {
    return undefined;
  }
  const after = lines.slice(start + 1);
  const end = after.findIndex((line) => line.startsWith('## '));
  const text = (end === -1 ? after : after.slice(0, end)).join('\n').trim();
  return text === '' ? undefined : text;
}

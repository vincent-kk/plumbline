/** Gives what follows the title of a commit message: git ends the title at the first empty line. */
export function messageBody(message: string): string {
  const text = message.trimStart();
  const end = /\r?\n[ \t]*\r?\n/.exec(text);
  return end === null ? '' : text.slice(end.index).trim();
}

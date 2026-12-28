/** Where VS Code keeps its password programs, on a desktop and on a remote server alike. */
const EDITOR_FOLDER = /[\\/]extensions[\\/]git[\\/]dist$/;

const folderOf = (file: string) => file.replace(/[\\/][^\\/]*$/, '');

/**
 * Tells whether a password program is VS Code's own.
 * @param program - The program a variable names.
 * @param main - The path VS Code gave for it, when that variable is still there.
 */
export const isEditorAskpass = (
  program: string,
  main: string | undefined,
): boolean =>
  EDITOR_FOLDER.test(folderOf(program)) ||
  (main !== undefined && folderOf(main) === folderOf(program));

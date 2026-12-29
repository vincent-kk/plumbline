/** Keeps the space after the icon a title starts with; VS Code drops an ordinary one there. */
export const keepIconSpace = (title: string): string =>
  title.replace(/^(\$\([^)]*\)) /, '$1\xa0');

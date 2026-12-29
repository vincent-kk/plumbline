import type { Listed } from '#vscode/apps/pull-request/view/types/listed';

/** Gives the files in sight below a folder, which a press on its box marks. */
export const pathsBelow = (item: Listed): readonly string[] =>
  'children' in item ? item.children.flatMap(pathsBelow) : [item.file.path];

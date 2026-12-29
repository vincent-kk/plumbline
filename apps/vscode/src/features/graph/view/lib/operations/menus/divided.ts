import type { MenuItem } from '#vscode/features/graph/view/types/menuItem';

/** Joins the groups of a menu with a line between each two; an empty one has none. */
export const divided = (
  ...groups: readonly (readonly MenuItem[])[]
): readonly MenuItem[] =>
  groups
    .filter((group) => group.length > 0)
    .flatMap((group, at) => (at === 0 ? group : ['line' as const, ...group]));

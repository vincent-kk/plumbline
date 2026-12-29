import type { Markup } from '#vscode/features/blame/types/markup';

/** Makes the name of an icon or a color safe in a class or a style: nothing else is kept. */
export const nameToken = (name: string): Markup =>
  name.replace(/[^\w-]/g, '') as Markup;

/**
 * Tells how many references a row names before it counts the rest, so that the title keeps room and no name is cut to
 * a letter or two.
 * @param list - The width of the list, in pixels.
 * @param titles - That of the column which holds the references and the title.
 */
export const labelRoom = (list: number, titles: number): number => {
  const most = list >= 900 ? 3 : list >= 600 ? 2 : 1;
  return Math.min(most, titles >= 600 ? 3 : titles >= 400 ? 2 : 1);
};

/** The rows of the pull requests, all of which are on the page: they are few, and not of one height. */
export const pullRows = (page: HTMLElement): readonly HTMLElement[] => [
  ...page.querySelectorAll<HTMLElement>('.list .row'),
];

/** Tells which row of each list Tab reaches, by its key. */
export const readTabStops = (page: HTMLElement): ReadonlySet<string> =>
  new Set(
    [...page.querySelectorAll<HTMLElement>('.row')].flatMap(
      ({ dataset, tabIndex }) =>
        tabIndex === 0 && dataset.key !== undefined ? [dataset.key] : [],
    ),
  );

/**
 * Leaves one pull request to Tab: the one that has the focus, else the one before, else the picked one, else the first.
 * @param before - What `readTabStops` told before the rows were drawn anew.
 */
export function setTabStops(
  page: HTMLElement,
  before: ReadonlySet<string>,
): void {
  const rows = pullRows(page);
  const stop =
    rows.find((row) => row === document.activeElement) ??
    rows.find(({ dataset }) => before.has(dataset.key ?? '')) ??
    rows.find(({ classList }) => classList.contains('picked')) ??
    rows[0];
  rows.forEach((row) => {
    row.tabIndex = row === stop ? 0 : -1;
  });
}

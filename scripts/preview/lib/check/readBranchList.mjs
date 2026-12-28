/**
 * Reads the list of branches as it is seen: each line by its name for a screen reader, with `✓` before it when it is chosen, and `—`
 * between two groups.
 * @returns The lines, each with its place on the page, and whether all of the list is inside of the page.
 */
export const readBranchList = (frame) =>
  frame.evaluate(() => {
    const list = document.querySelector('.branches');
    const isSeen = (one) => !one.hasAttribute('hidden');
    const groups = [...(list?.querySelectorAll('.choices > div') ?? [])]
      .filter(isSeen)
      .map((group) =>
        [...group.children].filter(isSeen).map((one) => {
          const mark = one.getAttribute('aria-selected') === 'true' ? '✓ ' : '';
          const name = mark + one.getAttribute('aria-label');
          return { name, id: one.id, top: one.getBoundingClientRect().top };
        }),
      );
    const box = list?.getBoundingClientRect();
    return {
      lines: groups.flat(),
      text: groups
        .map((lines) => lines.map(({ name }) => name).join(' | '))
        .join(' | — | '),
      isInside:
        box !== undefined &&
        box.left >= 0 &&
        box.top >= 0 &&
        box.right <= globalThis.innerWidth &&
        box.bottom <= globalThis.innerHeight,
    };
  });

/**
 * Finds what does not fit in the bar above the graph and in the box of its search: a button or a field that lies over
 * another one, words that stand unevenly beside each other, a text that is cut, and a row that was found and lies behind
 * the box. A browser alone lays them out, so no test of the product sees it.
 * @param frame - The frame of the page.
 * @returns What is wrong in words, or undefined.
 */
export function readCrowdedBar(frame) {
  return frame.evaluate(() => {
    const parts = [
      ...document.querySelectorAll(':is(.bar, .find) :is(button, input)'),
    ]
      .map((one) => ({
        name: one.getAttribute('aria-label') ?? one.innerText.trim(),
        box: one.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width > 0);
    const meets = (a, b) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const over = parts.flatMap((one, at) =>
      parts
        .slice(at + 1)
        .filter(({ box }) => meets(one.box, box))
        .map(({ name }) => `"${name}" lies over "${one.name}"`),
    );
    const cut = [...document.querySelectorAll('.find output')]
      .filter((one) => one.scrollWidth > one.clientWidth)
      .map((one) => `"${one.innerText}" is cut`);
    const box = document.querySelector('.find')?.getBoundingClientRect();
    const hidden = [
      ...document.querySelectorAll('.row.found[aria-selected=true]'),
    ]
      .filter((one) => box && meets(one.getBoundingClientRect(), box))
      .map(
        (one) => `"${one.getAttribute('aria-label')}" lies behind the search`,
      );
    const words = [...document.querySelectorAll('.bar .does')].filter(
      (one) => one.getClientRects().length > 0,
    );
    const gaps = words.slice(1).map((one, at) => {
      const { left } =
        one.parentElement.firstElementChild.getBoundingClientRect();
      return left - words[at].getBoundingClientRect().right;
    });
    const uneven =
      Math.max(...gaps) - Math.min(...gaps) > 1
        ? [
            `the words of the bar stand ${gaps.map(Math.round).join(' and ')} pixels apart`,
          ]
        : [];
    const all = [...over, ...uneven, ...cut, ...hidden];
    return all.length === 0 ? undefined : all.join(', ');
  });
}

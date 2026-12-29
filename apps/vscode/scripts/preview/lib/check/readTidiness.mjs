/* global getComputedStyle, NodeFilter -- `measure` runs in the page */
/** How far the middle of an icon or a picture may be from the middle of the text beside it. */
const LIMIT = 0.5;

/** Runs in the page, so it holds all it needs. */
function measure() {
  const hover = [...document.querySelectorAll('.monaco-hover')].find(
    (one) => one.getClientRects().length > 0,
  );
  const content = hover?.querySelector('.monaco-hover-content');
  if (!content) {
    return undefined;
  }
  const texts = [];
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    if (/\w/.test(walker.currentNode.textContent)) {
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      texts.push(...range.getClientRects());
    }
  }
  const middle = ({ top, height }) => top + height / 2;
  const offsets = [
    // A box around another icon draws nothing itself.
    ...content.querySelectorAll(
      '.rendered-markdown .codicon:not(:has(.codicon))',
    ),
  ].map((icon) => {
    const box = icon.getBoundingClientRect();
    const isTurning = icon.matches('.codicon .codicon');
    const picture = [...icon.children].find((one) => one.width > 0);
    // The glyph stands at the top of its box, in a line as high as its letters.
    const size = picture
      ? picture.getBoundingClientRect().height
      : parseFloat(getComputedStyle(icon).fontSize);
    // One that turns has no fixed top, but its middle stays.
    const at = isTurning ? middle(box) : box.top + size / 2;
    const beside = texts
      .filter(({ top, bottom }) => top < at && at < bottom)
      .sort(
        (a, b) => Math.abs(a.left - box.left) - Math.abs(b.left - box.left),
      );
    return {
      icon: /codicon-([\w-]+)/.exec(icon.className)?.[1],
      left: box.left - hover.getBoundingClientRect().left,
      below: beside[0] === undefined ? NaN : at - middle(beside[0]),
    };
  });
  const { width, height } = hover.getBoundingClientRect();
  return {
    width,
    height,
    needs: content.scrollHeight,
    has: content.clientHeight,
    offsets,
  };
}

/**
 * Measures the open hover: its size, the height its content needs, and how far each icon is
 * below the middle of its line.
 *
 * @returns The sizes and what is wrong with them; undefined without a hover.
 */
export async function readTidiness(page) {
  const found = await page.evaluate(measure);
  if (found === undefined) {
    return undefined;
  }
  const { needs, has, offsets } = found;
  return {
    ...found,
    wrong: [
      ...(needs > has ? [`it needs ${needs} pixels and has ${has}`] : []),
      ...offsets
        .filter(({ below }) => !(Math.abs(below) <= LIMIT))
        .map(
          ({ icon, below }) => `${icon} is ${below.toFixed(2)} below its line`,
        ),
    ],
  };
}

/* global getComputedStyle, NodeFilter -- `read` runs in a page */
import { findDrawnFrame } from './findDrawnFrame.mjs';

/** What only each of the drawn pages has. */
const PAGES = ['main#commit-details', 'main#graph', 'main#review'];

/**
 * How far the middle of what an icon draws may be from the middle of the capitals beside it, in pixels. Half a pixel comes from the
 * heights of the letters and of the line, whose middles are rounded; nobody sees it.
 */
const LIMIT = 0.75;

/** Runs in a page, so it holds all it needs. */
function read() {
  /** Words further away than this belong to something else than the icon. */
  const NEAR = 16;
  /** The part of its height that an icon shares with a word of its own line, and not with one of the next line. */
  const SHARED = 0.6;
  const context = document.createElement('canvas').getContext('2d');
  const sizes = (element, text) => {
    const { fontFamily, fontSize, fontStyle, fontWeight } =
      getComputedStyle(element);
    context.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
    return context.measureText(text);
  };
  /** The middle of what a text draws, in a box that begins at the top of its font. */
  const drawnMiddle = ({ top }, size) =>
    top +
    Math.round(size.fontBoundingBoxAscent) +
    (size.actualBoundingBoxDescent - size.actualBoundingBoxAscent) / 2;
  const boxesOf = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].filter(({ width }) => width > 1);
  };
  /** Where the content of an element can be seen, from the top and to the bottom, by all that cuts it off around it. */
  const sights = new Map([[null, { top: -Infinity, bottom: Infinity }]]);
  const sightOf = (element) => {
    if (!sights.has(element)) {
      const around = sightOf(element.parentElement);
      const { bottom, top } = element.getBoundingClientRect();
      const isCut = getComputedStyle(element).overflowY !== 'visible';
      sights.set(
        element,
        isCut
          ? {
              top: Math.max(top, around.top),
              bottom: Math.min(bottom, around.bottom),
            }
          : around,
      );
    }
    return sights.get(element);
  };
  /** A long message that is folded keeps its other lines below the first, where nobody sees them. */
  const isSeen = (element, { height, top }) => {
    const sight = sightOf(element);
    const middle = top + height / 2;
    return sight.top <= middle && middle <= sight.bottom;
  };
  const words = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (
      /[\p{L}\p{N}]/u.test(node.data) &&
      !node.parentElement.closest('.codicon')
    ) {
      const seen = boxesOf(node).filter((box) =>
        isSeen(node.parentElement, box),
      );
      words.push(...seen.map((box) => ({ box, node })));
    }
  }
  /**
   * Finds the nearest word of the same line in what holds the icon most closely and has a word there. When that one is far away,
   * nearer ones further out are those of another column.
   */
  const findWord = (icon, glyph) => {
    const gap = ({ box }) =>
      Math.max(box.left - glyph.right, glyph.left - box.right, 0);
    const beside = words.filter(
      (word) =>
        Math.min(word.box.bottom, glyph.bottom) -
          Math.max(word.box.top, glyph.top) >=
        SHARED * Math.min(word.box.height, glyph.height),
    );
    let around = icon.parentElement;
    while (around !== null) {
      const { display, flexDirection, position } = getComputedStyle(around);
      // What a column has above or below may be scrolled behind the line of the icon.
      if (display === 'flex' && flexDirection === 'column') {
        return undefined;
      }
      const [found] = beside
        .filter(({ node }) => around.contains(node))
        .sort((a, b) => gap(a) - gap(b));
      // A layer lies over words that have nothing to do with it.
      if (found !== undefined || /absolute|fixed/.test(position)) {
        return found && gap(found) <= NEAR ? found : undefined;
      }
      around = around.parentElement;
    }
    return undefined;
  };
  return (
    [...document.querySelectorAll('.codicon')]
      .filter((icon) => icon.checkVisibility({ visibilityProperty: true }))
      // A scene takes the font away, as before it has come. What another font draws in its place says nothing.
      .filter((icon) =>
        /codicon|plumbline/.test(getComputedStyle(icon).fontFamily),
      )
      .flatMap((icon) => {
        const [glyph] = boxesOf(icon);
        const word = glyph && findWord(icon, glyph);
        if (word === undefined) {
          return [];
        }
        // What turns draws a part of a circle around the middle of its box.
        const at = icon.matches('.codicon-loading, .turns')
          ? glyph.top + glyph.height / 2
          : drawnMiddle(glyph, sizes(icon, icon.textContent));
        const middle = drawnMiddle(
          word.box,
          sizes(word.node.parentElement, 'H'),
        );
        return [
          {
            below: at - middle,
            icon: /codicon-([\w-]+)/.exec(icon.className)?.[1],
            word: word.node.data.trim().slice(0, 30),
          },
        ];
      })
  );
}

/**
 * Finds the icons of the drawn pages that stand higher or lower than the words beside them. What an icon draws is measured and not
 * its box, since a box in the middle of its line looks crooked too when the font draws the icon at the top of it.
 *
 * @returns What is wrong with each; nothing of an icon that has no words beside it.
 */
export async function readCrookedIcons(page) {
  const found = await Promise.all(
    PAGES.map(async (place) => {
      const frame = await findDrawnFrame(page, place);
      // A frame can leave between two questions.
      return frame?.evaluate(read).catch(() => []) ?? [];
    }),
  );
  return found
    .flat()
    .filter(({ below }) => !(Math.abs(below) <= LIMIT))
    .map(
      ({ below, icon, word }) =>
        `${icon} is ${Math.abs(below).toFixed(2)} ${below < 0 ? 'above' : 'below'} the middle of "${word}"`,
    );
}

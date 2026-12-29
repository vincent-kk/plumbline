import { findDrawnFrame } from './findDrawnFrame.mjs';

/** What only each of the drawn pages has. */
const PAGES = ['main#commit-details', 'main#graph', 'main#review'];

/** Runs in a page, so it holds all it needs. A font that is still on its way, as while many files are opened, is waited for. */
async function read() {
  await document.fonts.ready;
  const SIDE = 32;
  /** Characters that neither font has, one among those that are asked from our own. */
  const NOBODYS = ['\ue0ff', '\uf0ff'];
  const canvas = document.createElement('canvas');
  canvas.width = SIDE * 2;
  canvas.height = SIDE * 2;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = `${SIDE}px codicon`;
  const drawn = (character) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillText(character, SIDE / 2, SIDE * 1.5);
    return context.getImageData(0, 0, canvas.width, canvas.height).data.join();
  };
  const missing = new Set(NOBODYS.map(drawn));
  const seen = new Map();
  const isMissing = (character) => {
    if (!seen.has(character)) {
      seen.set(character, missing.has(drawn(character)));
    }
    return seen.get(character);
  };
  return (
    [...document.querySelectorAll('.codicon')]
      // One without a name keeps a place free.
      .filter((one) => /codicon-/.test(one.className))
      .filter((one) => one.getClientRects().length > 0)
      .filter((one) => isMissing(one.textContent.trim()))
      .map((one) => one.className)
  );
}

/**
 * Finds the icons of the drawn pages that nobody sees, for a page does not load the font that has them. Their characters are
 * drawn once more and compared with those that no font has: the box of an icon has its width without a font too, and its button is still there for the
 * other checks.
 *
 * @returns Their classes.
 */
export async function readEmptyIcons(page) {
  const found = await Promise.all(
    PAGES.map(async (place) => {
      const frame = await findDrawnFrame(page, place);
      // A frame can leave between two questions.
      return frame?.evaluate(read).catch(() => []) ?? [];
    }),
  );
  return found.flat();
}

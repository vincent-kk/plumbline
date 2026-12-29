/**
 * Finds the page of a drawn view, which VS Code keeps in a frame inside a frame.
 *
 * @param place - Finds what only that page has.
 */
export async function findDrawnFrame(page, place = 'main#commit-details') {
  for (const frame of page.frames()) {
    const isDrawn = await frame
      .evaluate((at) => document.querySelector(at)?.offsetWidth > 0, place)
      // A frame can leave between two questions.
      .catch(() => false);
    if (isDrawn) {
      return frame;
    }
  }
  return undefined;
}

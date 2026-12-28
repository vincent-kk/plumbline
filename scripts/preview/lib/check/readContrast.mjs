/* global getComputedStyle, NodeFilter -- `measure` runs in the page */
import { findDrawnFrame } from './findDrawnFrame.mjs';

/** What a text and an icon must reach against what is behind them, after WCAG 2. */
const LIMITS = { text: 4.5, icon: 3 };

/** Runs in the page, so it holds all it needs. */
function measure(place) {
  const parse = (color) => {
    const [r, g, b, a = 1] = (color.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(
      Number,
    );
    const scale = color.startsWith('color(') ? 255 : 1;
    return [r * scale, g * scale, b * scale, a];
  };
  const over = ([r, g, b, a], [x, y, z]) => [
    r * a + x * (1 - a),
    g * a + y * (1 - a),
    b * a + z * (1 - a),
  ];
  const light = (color) => {
    const [r, g, b] = color.map((part) => {
      const share = part / 255;
      return share <= 0.04045
        ? share / 12.92
        : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (one, other) => {
    const [low, high] = [light(one), light(other)].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };
  const behind = (element) => {
    const layers = [];
    for (let at = element; at !== null; at = at.parentElement) {
      layers.unshift(parse(getComputedStyle(at).backgroundColor));
    }
    return layers.reduce((below, layer) => over(layer, below), [255, 255, 255]);
  };
  const tell = (element, kind, what) => {
    const back = behind(element);
    const front = over(parse(getComputedStyle(element).color), back);
    return { kind, what, ratio: ratio(front, back) };
  };
  const parts = [...document.querySelectorAll(place)].filter(
    (one) => one.getClientRects().length > 0,
  );
  const found = [];
  for (const part of parts) {
    for (const icon of part.querySelectorAll('.codicon')) {
      found.push(
        tell(icon, 'icon', icon.className.replace(/.*codicon-(\S+).*/, '$1')),
      );
    }
    for (const canvas of part.querySelectorAll('canvas[data-colors]')) {
      // The lines pass over what is told of a commit, too, which has a ground of its own.
      const grounds = [canvas, ...part.querySelectorAll('.details')].map(
        behind,
      );
      canvas.dataset.colors.split(';').forEach((color, at) =>
        grounds.forEach((back) =>
          found.push({
            ...{ kind: 'icon', what: `line ${at + 1}` },
            ratio: ratio(over(parse(color), back), back),
          }),
        ),
      );
    }
    const walker = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = walker.currentNode.textContent.trim();
      if (/\w/.test(text)) {
        found.push(
          tell(walker.currentNode.parentElement, 'text', text.slice(0, 40)),
        );
      }
    }
  }
  return found;
}

/**
 * Measures the contrast of every text and icon of the hover that is open and of the drawn view.
 * The lines between groups tell nothing and are left out.
 *
 * @returns Each with its ratio and whether that is enough; empty without either.
 */
export async function readContrast(page) {
  const frame =
    (await findDrawnFrame(page)) ?? (await findDrawnFrame(page, 'main#graph'));
  const found = [
    ...(await page.evaluate(measure, '.monaco-hover .rendered-markdown')),
    ...((await frame?.evaluate(measure, 'body > main')) ?? []),
  ];
  return found.map((one) => ({
    ...one,
    isEnough: one.ratio >= LIMITS[one.kind],
  }));
}

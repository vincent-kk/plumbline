import { findDrawnFrame } from './findDrawnFrame.mjs';

/** Runs in the page, so it holds all it needs. */
function read() {
  const hover = [...document.querySelectorAll('.monaco-hover')].find(
    (one) => one.getClientRects().length > 0,
  );
  if (hover === undefined) {
    return undefined;
  }
  const parts = [...hover.querySelectorAll('.rendered-markdown')];
  const all = (selector) =>
    parts.flatMap((part) => [...part.querySelectorAll(selector)]);
  return {
    text: parts.map((part) => part.textContent).join('\n'),
    links: all('a').map((link) => ({
      face: link.textContent,
      to: link.dataset.href ?? link.getAttribute('href') ?? '',
    })),
    images: all('img').map((image) => image.getAttribute('src') ?? ''),
  };
}

/** Runs in the drawn view, so it holds all it needs. */
function readDrawn() {
  const main = document.querySelector('main');
  const all = [...main.querySelectorAll('*')];
  const isForeign = ({ name }) => name === 'style' || name.startsWith('on');
  return {
    text: main.innerText,
    links: all
      .filter((one) => one.matches('a'))
      .map((link) => ({
        face: link.textContent,
        to: link.getAttribute('href') ?? '',
      })),
    images: all
      .filter((one) => one.matches('img'))
      .map((image) => image.getAttribute('src') ?? ''),
    wrong: [
      ...all
        .filter((one) => [...one.attributes].some(isForeign))
        .map((one) => `${one.localName} has a style or a handler of its own`),
      ...(all.some((one) => one.matches('.codicon')) &&
      !document.fonts.check('16px codicon')
        ? ['the icon font is not loaded']
        : []),
    ],
  };
}

/** Where the product itself leads. */
const OWN = /^(command:plumbline|https:\/\/github\.com\/o\/)/;
/** What only the source of a hover has; one of the hostile texts holds `&#60;` itself. */
const SOURCE = /<\/?span|draggable=|&#(?!60;)\d+;/;

/** Tells whether a link leads where its face says: to an address, or to a number of a repository. */
const isHonest = ({ face, to }) =>
  OWN.test(to) ||
  (/^https?:\/\/[^/]+/.test(face) && decodeURI(to).startsWith(face)) ||
  (/^[\w.-]+\/[\w.-]+#\d+$/.test(face) &&
    to === `https://github.com/${face.replace('#', '/issues/')}`);

/** What is wrong with links, images and a text as they were drawn. */
const wrongIn = ({ text, links, images }) => [
  ...links
    .filter((link) => !isHonest(link))
    .map(({ face, to }) => `"${face}" leads to ${to}`),
  ...images
    .filter((from) => !from.startsWith('data:'))
    .map((from) => `an image comes from ${from}`),
  ...(SOURCE.test(text) ? [`source shows: ${text.slice(0, 300)}`] : []),
];

/**
 * Reads where the links and images of the drawn view lead, as the browser drew them, and that its
 * icons have their font.
 *
 * @returns What is wrong; nothing without the view.
 */
export async function readDrawnTargets(page) {
  const frame = await findDrawnFrame(page);
  const drawn = await frame?.evaluate(readDrawn).catch(() => undefined);
  return drawn === undefined ? [] : [...drawn.wrong, ...wrongIn(drawn)];
}

/**
 * Reads where the links and images of the open hover lead, as VS Code drew them. A text somebody
 * else wrote may lead only to an address that the reader sees in it.
 *
 * @returns What is wrong, or `undefined` when no hover is open.
 */
export async function readTargets(page) {
  const drawn = await page.evaluate(read);
  if (drawn === undefined) {
    return undefined;
  }
  return wrongIn(drawn);
}

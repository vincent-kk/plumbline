// filid:contract AC-author-pictures-drawing
import { expect, it } from 'vitest';
import { authorFigure } from '../lib/draw/authorFigure';
import { framedImage } from '../lib/draw/framedImage';
import { inFrame } from '../lib/draw/inFrame';
import { sizedPicture } from '../lib/draw/sizedPicture';

const IMAGE = 'data:image/png;base64,iVBORw0KGgo=';
const NO_EDGE = { width: 0, color: '#123456', opacity: 0.5 };
/** The drawing in its address, which can stand in a page and in Markdown as it is. */
const drawingOf = (address: string) => {
  expect(address).toMatch(/^data:image\/svg\+xml;base64,[\w+/]+=*$/);
  return atob(address.split('base64,')[1] ?? '');
};
/** A drawing without what is in its frame. */
const frameOf = (address: string) =>
  drawingOf(address).replace(/(<g clip-path[^>]*>).*(<\/g>)/, '$1$2');

it('puts a picture and the figure into one frame', () => {
  expect(frameOf(framedImage(IMAGE))).toBe(frameOf(inFrame('')));
  expect(frameOf(authorFigure())).toBe(frameOf(inFrame('')));
});

it.each([
  ['a circle', 0.5, 'rx="16"'],
  ['a square with round corners', 0.25, 'rx="8"'],
  ['a square', 0, 'rx="0"'],
])('cuts what is in it to %s, without a line', (_, corner, rounding) => {
  const drawn = drawingOf(inFrame('<a/>', { corner, edge: NO_EDGE }));
  expect(drawn).toContain(
    `<clipPath id="frame"><rect width="32" height="32" ${rounding}/></clipPath><g clip-path="url(#frame)"><a/></g></svg>`,
  );
});

it('draws a line inside its edge, over what is in it', () => {
  const edge = { ...NO_EDGE, width: 0.0625 };
  expect(drawingOf(inFrame('<a/>', { corner: 0.5, edge }))).toContain(
    '</g><rect x="1" y="1" width="30" height="30" rx="15" fill="none" stroke="#123456" stroke-opacity="0.5" stroke-width="2"/></svg>',
  );
  // A corner cannot be less than sharp.
  expect(drawingOf(inFrame('<a/>', { corner: 0, edge }))).toContain(
    'rx="0" fill',
  );
});

it('fills the frame with the image', () => {
  expect(drawingOf(framedImage(IMAGE))).toContain(
    `<image href="${IMAGE}" width="32" height="32" preserveAspectRatio="xMidYMid slice"/>`,
  );
});

it('lets the ground through the figure, which fills the frame and draws no shape of its own', () => {
  const figure = drawingOf(authorFigure());
  expect(figure).toContain('<g fill="#808080">');
  expect(figure).toContain('<rect width="32" height="32" opacity="0.22"/>');
  expect(figure).toContain('<g opacity="0.85">');
  expect(figure).toContain('<path d="M5.5 32v-4a10.5 9 0 0 1 21 0v4z"/>');
});

it('has a size of its own only where a view cannot give it one', () => {
  const picture = framedImage(IMAGE);
  expect(drawingOf(picture)).not.toMatch(/^<svg[^>]* width=/);
  const sized = drawingOf(sizedPicture(picture, 12));
  expect(sized).toMatch(/^<svg width="12" height="12" /);
  // Nothing but the size is another one.
  expect(sized.replace(' width="12" height="12"', '')).toBe(drawingOf(picture));
});

import { AUTHOR_PICTURE } from '../../constants/authorPicture';
import { DRAWING_SIDE, inFrame } from './inFrame';

/** Draws the figure in the place of a picture: a person whose shoulders go on to the edge. */
export function authorFigure(): string {
  const { color, ground, person } = AUTHOR_PICTURE.figure;
  return inFrame(
    `<g fill="${color}"><rect width="${DRAWING_SIDE}" height="${DRAWING_SIDE}" opacity="${ground}"/><g opacity="${person}"><circle cx="16" cy="12.5" r="5.5"/><path d="M5.5 ${DRAWING_SIDE}v-4a10.5 9 0 0 1 21 0v4z"/></g></g>`,
  );
}

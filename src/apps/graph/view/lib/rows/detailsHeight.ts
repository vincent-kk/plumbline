import {
  DETAILS_HEIGHT,
  NARROW_DETAILS_HEIGHT,
  NARROW_LIST,
} from '../../constants/sizes';

/**
 * Tells how high the details of a commit are.
 * @param width - That of the list, the scroll bar included, by which the style of the page arranges them too.
 */
export const detailsHeight = (width: number): number =>
  width <= NARROW_LIST ? NARROW_DETAILS_HEIGHT : DETAILS_HEIGHT;

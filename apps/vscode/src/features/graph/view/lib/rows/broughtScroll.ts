import { openedScroll } from './openedScroll';

/** A row that the page goes to and opens. */
interface Brought {
  /** Where the row begins. */
  readonly top: number;
  /** The height of the list on the screen. */
  readonly height: number;
  /** The height of the details. */
  readonly details: number;
}

/**
 * Tells where to scroll to so that a row stands a third below the upper edge, as that of `HEAD` does, or higher where its
 * details would else be out of sight.
 */
export const broughtScroll = ({ details, height, top }: Brought): number =>
  Math.round(
    openedScroll({
      ...{ details, height },
      ...{ after: top, before: height / 3, scrollTop: 0 },
    }),
  );

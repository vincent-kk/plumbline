/** How the picture of an author looks, wherever it is shown. A value that is changed here changes every view. */
export const AUTHOR_PICTURE = {
  /** The width and height in the pages in pixels, and in the hover and beside the code in parts of the letters' size. */
  sides: { pagePx: 24, hoverEm: 1.67, codeEm: 1 },
  /** The shape of a picture and of the figure alike. */
  frame: {
    /** How round the corners are, in parts of the side: 0 for a square, 0.5 for a circle. */
    corner: 0.2,
    /** A line along the edge: its width in parts of the side, 0 for none, its color, and how much of the ground it covers. */
    edge: { width: 0, color: '#808080', opacity: 0.6 },
  },
  /** The dots asked for: two for each pixel of the largest one, so that it is sharp. */
  dots: 64,
  /**
   * The figure in the place of a picture that is not there. An embedded drawing cannot read the colors of the theme, so
   * one gray lets any ground through: how much of it the ground of the figure and the person cover.
   */
  figure: { color: '#808080', ground: 0.22, person: 0.85 },
} as const;

/** The height of a row, two pixels more than in the lists of VS Code: the names in it have a border of their own. */
export const ROW_HEIGHT = 24;
/** From the middle of one lane to that of the next. */
export const LANE_WIDTH = 14;
/** The room before the first lane and after the last. */
export const LANE_EDGE = 12;
/** Rows that are drawn above and below those in sight, so that a short scroll draws nothing. */
export const ROWS_BESIDE = 24;
/** How many colors there are for the lines. */
export const LINE_COLOR_COUNT = 6;
/** The lanes that have room at first; the user makes the column wider. */
export const FIRST_LANES = 12;
/** The width by which the name of the column is whole. */
export const LEAST_GRAPH_WIDTH = 56;
/** The width by which a few words of a title are seen. */
export const LEAST_TITLE_WIDTH = 120;
/** The width by which the name of the dates or that of the authors is whole. */
export const LEAST_TEXT_WIDTH = 56;

/** The lines of a message that are seen at once before its field scrolls. */
export const MESSAGE_LINES = 10;

/** The height of what is told of a commit under its row: nine rows, for every commit. */
export const DETAILS_HEIGHT = 9 * ROW_HEIGHT;
/** The same where the files stand below the message: fourteen rows. */
export const NARROW_DETAILS_HEIGHT = 14 * ROW_HEIGHT;
/** The width of the list up to which they do. */
export const NARROW_LIST = 620;

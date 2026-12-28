/** The rows after which the first piece is sent; more than any screen shows. */
export const FIRST_PIECE_ROWS = 300;

/** The rows after which each later piece is sent. */
export const PIECE_ROWS = 10_000;

/** The rows above and below `HEAD` that a screen shows at most when a graph is opened at it. */
export const ROWS_AROUND_HEAD = 100;

/** Milliseconds without a piece after the very first one, in which a page draws it. */
export const FIRST_REST_MS = 40;

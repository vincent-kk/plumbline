/** The headers of a request for a picture; nothing in them is of the user. */
export const PICTURE_HEADERS: Readonly<Record<string, string>> = {
  Accept: 'image/png, image/jpeg, image/gif, image/webp',
  'User-Agent': 'Plumbline',
};

/** The limits of loading pictures. */
export const PICTURE_LIMITS = {
  /**
   * A picture of 64 dots a side without any compression has 16 KiB. Twice written in base64, as a view holds it, this is a
   * third of the text that VS Code reads of a hover.
   */
  bytesMax: 20 * 1024,
  /** Nobody waits for a picture, so a slow server is given up early. */
  timeoutMs: 10_000,
  /** Pictures that are loaded at once. */
  atOnce: 4,
  /** Pictures that a window asks for and keeps; further authors have the figure. */
  kept: 500,
  /** Seconds after a failure from which a picture may be asked for again. */
  retrySeconds: 300,
} as const;

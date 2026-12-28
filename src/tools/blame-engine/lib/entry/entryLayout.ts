/** The fixed parts of the entry byte layout, card `bl-7`. */
export const ENTRY_LAYOUT = {
  magic: Buffer.from('PLBL'),
  headerBytes: 24,
  groupBytes: 32,
  /** Bytes per commit id: SHA-1 or SHA-256. */
  widths: new Set([20, 32]),
  /** Group flag bits. */
  flags: { boundary: 1, ignored: 2, unblamable: 4 },
  /** The highest valid flags value: every bit above `unblamable` is unset. */
  maxFlags: 7,
  /** The previous commit index of a group without a previous commit. */
  noPrevious: 0xffffffff,
} as const;

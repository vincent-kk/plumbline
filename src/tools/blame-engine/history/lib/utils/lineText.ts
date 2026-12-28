import { LINE_TEXT_MAX } from '../../constants/lineDiff';

/** Reads the bytes of one line as UTF-8, without the CR at its end, cut at the limit. */
export const lineText = (bytes: Uint8Array): string =>
  Buffer.from(bytes)
    .toString('utf8')
    .replace(/\r$/, '')
    .slice(0, LINE_TEXT_MAX);

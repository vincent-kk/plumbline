/** Far above what is shown of a line, so that what is cut here is never seen. */
const MOST_LINE_BYTES = 64 * 1024;
const LINE_END = 0x0a;

/**
 * Puts the lines of a stream together. Of a very long line only the beginning is kept.
 * @param onLine - Called with each line, without its end.
 */
export function createLines(onLine: (line: string) => void): {
  push(chunk: Uint8Array): void;
  /** Hands on a last line without an end. */
  end(): void;
} {
  let parts: Uint8Array[] = [];
  let size = 0;
  const add = (part: Uint8Array) => {
    if (size < MOST_LINE_BYTES && part.length > 0) {
      parts.push(part.subarray(0, MOST_LINE_BYTES - size));
    }
    size += part.length;
  };
  const finish = () => {
    onLine(Buffer.concat(parts).toString('utf8'));
    parts = [];
    size = 0;
  };
  return {
    push: (chunk) => {
      let start = 0;
      let end = chunk.indexOf(LINE_END);
      while (end !== -1) {
        add(chunk.subarray(start, end));
        finish();
        start = end + 1;
        end = chunk.indexOf(LINE_END, start);
      }
      add(chunk.subarray(start));
    },
    end: () => {
      if (size > 0) {
        finish();
      }
    },
  };
}

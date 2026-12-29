/** An object as `cat-file --batch` prints it. */
export interface BatchObject {
  /** Its id, or what was asked for when it is not there. */
  readonly id: string;
  readonly type: string;
  /** A part of the output, so whoever keeps it keeps all of it. */
  readonly content: Buffer;
}

/** The line before each object, `<id> <type> <size>`. */
const HEAD = /^([0-9a-f]+) (\w+) (\d+)$/;

/**
 * Reads the output of `cat-file --batch` one object after the other. An object that git does not have is passed over, and so
 * is one whose content was cut off.
 */
export function* readBatch(output: Uint8Array): Generator<BatchObject> {
  const printed = Buffer.from(output.buffer, output.byteOffset, output.length);
  let at = 0;
  while (at < printed.length) {
    const lineEnd = printed.indexOf('\n', at);
    const line = lineEnd === -1 ? '' : printed.toString('latin1', at, lineEnd);
    const [, id = '', type = '', size] = HEAD.exec(line) ?? [];
    const start = lineEnd === -1 ? printed.length : lineEnd + 1;
    const end = start + Number(size ?? 0);
    if (size !== undefined && end < printed.length) {
      yield { id, type, content: printed.subarray(start, end) };
    }
    at = size === undefined ? start : end + 1;
  }
}

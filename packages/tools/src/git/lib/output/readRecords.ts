/**
 * Splits output whose records have a fixed number of fields, each with a NUL after it.
 * @returns The fields of each record; a record that was cut off is left out.
 */
export function readRecords(output: Uint8Array, fields: number): string[][] {
  const texts = Buffer.from(output).toString('utf8').split('\0');
  return Array.from({ length: Math.floor(texts.length / fields) }, (_, at) =>
    texts.slice(at * fields, (at + 1) * fields),
  );
}

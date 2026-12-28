/** Gives the hexadecimal key of a path's bytes, by which the memory holds it. */
export function pathKey(path: Uint8Array): string {
  return Buffer.from(path).toString('hex');
}

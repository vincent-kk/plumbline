/** Marks bytes, which JSON has not. */
interface Bytes {
  readonly bytes: readonly number[];
}

const isBytes = (value: unknown): value is Bytes =>
  typeof value === 'object' && value !== null && 'bytes' in value;

/** Writes a value whose fields may be bytes. */
export const toJson = (value: unknown): string =>
  JSON.stringify(value, (_, field: unknown) =>
    field instanceof Uint8Array ? { bytes: [...field] } : field,
  );

/** Reads what `toJson` wrote. */
export const fromJson = (text: string): unknown =>
  JSON.parse(text, (_, field: unknown) =>
    isBytes(field) ? Uint8Array.from(field.bytes) : field,
  );

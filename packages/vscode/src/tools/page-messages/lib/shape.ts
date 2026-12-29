import type { FieldReaders, OptionalReader, Reader } from '../types/reader';

type AnyReader = Reader<unknown> | OptionalReader<unknown>;

/**
 * Reads an object field by field into a new one, so that nothing else travels with it.
 * @returns A reader that refuses the whole object for one wrong or missing field.
 */
export function shape<T extends object>(fields: FieldReaders<T>): Reader<T> {
  const readers = Object.entries<AnyReader>(fields);
  return (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return undefined;
    }
    const given = new Map(Object.entries(value));
    const made: Record<string, unknown> = {};
    for (const [name, reader] of readers) {
      const isOptional = 'ifThere' in reader;
      const field = given.get(name);
      if (isOptional && field === undefined) {
        continue;
      }
      const read = (isOptional ? reader.ifThere : reader)(field);
      if (read === undefined) {
        return undefined;
      }
      made[name] = read.value;
    }
    // Each field was read by the reader that `T` asks for.
    return { value: made as T };
  };
}

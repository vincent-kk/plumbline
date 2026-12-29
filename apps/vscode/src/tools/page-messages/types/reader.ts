/** Reads a value that somebody else made; nothing when it is not what it should be. */
export type Reader<T> = (value: unknown) => { readonly value: T } | undefined;

/** Reads a field that may be missing. */
export interface OptionalReader<T> {
  readonly ifThere: Reader<T>;
}

/** A reader for each field; one that may be missing in `T` needs a reader that knows of it. */
export type FieldReaders<T> = {
  readonly [K in keyof T]-?: Record<never, never> extends Pick<T, K>
    ? OptionalReader<Exclude<T[K], undefined>>
    : Reader<T[K]>;
};

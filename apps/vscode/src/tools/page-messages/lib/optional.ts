import type { OptionalReader, Reader } from '../types/reader';

/** Lets a field be missing; one that is there has to be right. */
export const optional = <T>(ifThere: Reader<T>): OptionalReader<T> => ({
  ifThere,
});

import type { Fields } from '../lib/program/createLines';
import type { ModelFailure } from './textModel';

/** A server that takes a key. */
export interface Maker {
  /** Its address, which nothing but a test replaces. */
  readonly server: string;
  readonly headers: Readonly<Record<string, string>>;
  /** Tells what a refusal means where its status alone does not; `error` is that field of the answer. */
  readonly refusalOf: (
    status: number,
    error: Fields,
    words: string,
  ) => ModelFailure | undefined;
}

import type { Told } from './told';

/** A sentence of the host or of the page itself, which also tells what went well. */
export interface Said extends Omit<Told, 'kind'> {
  readonly kind: Told['kind'] | 'good';
  /** Further sentences, each on a line of its own. */
  readonly more?: readonly string[];
}

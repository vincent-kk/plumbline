import type { Issued } from '../../types/issued';

/** Freezes a value with all it holds, also inside what is frozen already; it has no cycles. */
const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
};

/** Gives out objects of one kind and takes each back once. */
export interface Issuer {
  /** Freezes the value, with all it holds, and remembers it. */
  issue<T extends Issued>(value: Omit<T, keyof Issued>): T;
  /** @throws TypeError for an object that was not given out here, or was taken back before. */
  redeem(value: Issued): void;
}

/** Creates what makes a type a proof: who holds such an object got it from this module. */
export function createIssuer(): Issuer {
  const open = new WeakSet<object>();
  /** The key of the type exists for the compiler only; to be remembered here is what it means. */
  const isGiven = <T extends Issued>(value: object): value is T =>
    open.has(value);
  return {
    issue: <T extends Issued>(value: Omit<T, keyof Issued>): T => {
      const given = freeze({ ...value });
      open.add(given);
      if (!isGiven<T>(given)) {
        throw new TypeError('not remembered');
      }
      return given;
    },
    redeem: (value) => {
      if (!open.delete(value)) {
        throw new TypeError('not given out here, or used already');
      }
    },
  };
}

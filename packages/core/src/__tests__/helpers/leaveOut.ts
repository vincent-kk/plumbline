import type { describe, it } from 'vitest';

/**
 * Makes the `skip` of vitest say why: the reason stands behind the name of each test, where every reporter shows it and
 * `scripts/test-report/createLeftOutReport.ts` counts it.
 * @param skip - `it.skip` or `describe.skip`; its `each` says it too.
 */
export function leaveOut<Skip extends typeof it.skip | typeof describe.skip>(
  skip: Skip,
  reason: string,
): Skip {
  const named = (name: unknown) => `${String(name)} [left out: ${reason}]`;
  return new Proxy(skip, {
    apply: (target, self, [name, ...rest]) =>
      Reflect.apply(target, self, [named(name), ...rest]),
    get: (target, key) =>
      key === 'each'
        ? (...cases: unknown[]) =>
            (name: unknown, ...rest: unknown[]) =>
              Reflect.apply(Reflect.apply(target.each, target, cases), target, [
                named(name),
                ...rest,
              ])
        : Reflect.get(target, key),
  });
}

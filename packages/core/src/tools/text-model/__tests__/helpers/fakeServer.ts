import {
  fakeGithub,
  type FakeAnswer,
} from '#core/tools/github/__tests__/helpers/fakeGithub';
import type { KeyOptions } from '../../types/keyOptions';

/** Made at run time, so that no key stands in the source. */
export const KEY = `sk-${'t3st'.repeat(8)}`;

/** Starts a server on this machine in the place of a maker's. No test asks another one. */
export async function fakeServer(
  answer: (path: string, index: number) => FakeAnswer,
) {
  const server = await fakeGithub(({ path }, index) => answer(path, index));
  return {
    ...server,
    options: (more: Partial<KeyOptions> = {}): KeyOptions => ({
      ...{ key: KEY, server: server.origin },
      ...more,
    }),
    /** What was asked, as objects. */
    asked: () => server.seen.map(({ body }) => (body ? JSON.parse(body) : {})),
  };
}

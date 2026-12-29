import type { GithubClientOptions } from '@plumbline/core/tools/github';
import { usualPlaces, type SystemKind } from '@plumbline/core/tools/platform';
import { TEST_CONNECTION_VARIABLES } from '../../constants/github';
import { createBuiltInSignIn } from './createBuiltInSignIn';

/** A server address of this machine nothing listens on. */
const CLOSED_PORT = 'http://127.0.0.1:9';

/** The only addresses a test may name, so that a mistake sends no token off this machine. */
const OWN_ADDRESS = /^http:\/\/127\.0\.0\.1:\d{1,5}$/;

/** What the `gh` of the user is looked for with. */
export interface GhSurroundings {
  readonly environment: Readonly<Record<string, string | undefined>>;
  readonly home: string;
  readonly kind: SystemKind;
}

/**
 * Chooses the `gh`, the sign-in and the servers of a session.
 * @param isTest - Whether VS Code runs a test. Then nothing stored on this machine is read
 *   and GitHub is not reached: only what the environment names is used.
 */
export function connectionFor(
  isTest: boolean,
  { environment, home, kind }: GhSurroundings,
): Pick<GithubClientOptions, 'gh' | 'builtIn' | 'addressesOf'> {
  if (!isTest) {
    return {
      gh: {
        environment,
        fixedPaths: usualPlaces('gh', { home, env: environment, kind }),
      },
      builtIn: createBuiltInSignIn(),
    };
  }
  const folder = environment[TEST_CONNECTION_VARIABLES.ghFolder];
  const named = environment[TEST_CONNECTION_VARIABLES.api] ?? '';
  const api = OWN_ADDRESS.test(named) ? named : CLOSED_PORT;
  return {
    // No folder of the system: the `gh` of the user can be in one.
    gh: { environment: { PATH: folder ?? '' }, fixedPaths: [] },
    builtIn: {
      readSession: async () => undefined,
      enterpriseServers: () => [],
    },
    addressesOf: () => ({ rest: api, graphql: `${api}/graphql` }),
  };
}

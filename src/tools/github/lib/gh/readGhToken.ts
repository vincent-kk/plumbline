import * as path from 'node:path';
import {
  GH_NAME,
  GH_NO_TELEMETRY,
  GH_PATH_VARIABLE,
  GH_TOKEN_VARIABLES,
} from '../../constants/gh';
import type { GhOptions } from '../../types/auth';
import { startGh } from './startGh';

/** The environment without the token variables, whose names Windows writes in any case. */
const withoutTokens = (environment: GhOptions['environment']) =>
  Object.fromEntries(
    Object.entries(environment).flatMap(([name, value]) =>
      value === undefined || GH_TOKEN_VARIABLES.includes(name.toUpperCase())
        ? []
        : [[name, value]],
    ),
  );

/**
 * Reads the token `gh` stores for a host (cards `gh-3` to `gh-5`), with
 * `gh auth token --hostname <host> [--user <account>]`.
 * @param options - Where `gh` is looked for, and the environment it gets.
 * @param host - The host, with a port other than the default one.
 * @param account - The account the user named for the host; without it, the active one.
 * @returns The token, or `undefined` when no `gh` could be started, or it failed or printed
 *   nothing.
 */
export async function readGhToken(
  options: GhOptions,
  host: string,
  account: string | undefined,
): Promise<string | undefined> {
  const environment: Record<string, string> = {
    ...withoutTokens(options.environment),
    ...GH_NO_TELEMETRY,
  };
  const named = environment[GH_PATH_VARIABLE];
  const candidates = [
    GH_NAME,
    ...options.fixedPaths,
    ...(named !== undefined && path.isAbsolute(named) ? [named] : []),
  ];
  const args = ['auth', 'token', '--hostname', host];
  if (account !== undefined) {
    args.push('--user', account);
  }
  for (const candidate of candidates) {
    const end = await startGh(candidate, args, environment, options.onStart);
    if (end.started) {
      const token = end.exitCode === 0 ? end.stdout.trim() : '';
      return token === '' ? undefined : token;
    }
  }
  return undefined;
}

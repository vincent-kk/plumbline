import { registeredHosts } from '../remote/registeredHosts';
import type { TokenMemory } from './createTokenMemory';

/** `gh` takes every name below github.com or github.localhost for that host, and would give the token of that. */
const OF_ANOTHER =
  /(?:^|\.)github\.com(?::\d+)?$|\.github\.localhost(?::\d+)?$/;

/**
 * Tells whether the user signed in to a GitHub Enterprise server with `gh`. Only the user can do that, so a program without settings
 * may take it for the registration of the server. Nothing is sent to the host.
 * @param host - The name that a remote has, with a port other than the default one. It can be no server at all.
 */
export async function isSignedInTo(
  tokens: Pick<TokenMemory, 'read'>,
  host: string,
): Promise<boolean> {
  const [server] = registeredHosts([host]).hosts;
  if (server === undefined || OF_ANOTHER.test(server)) return false;
  return (
    (await tokens.read({ host: server, kind: 'enterprise' }))?.source === 'gh'
  );
}

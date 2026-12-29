import type { ApiHost, BuiltInSignIn, SessionDialog } from '../../types/auth';

/** An `https` server address without a path; the first group is the host and its port. */
const HTTPS_SERVER = /^https:\/\/([^/?#@\s]+)\/*$/i;

/** The host of the one server VS Code's settings name, or `undefined`. */
function onlyServer(servers: readonly string[]): string | undefined {
  const [server, ...others] = servers;
  return others.length > 0
    ? undefined
    : HTTPS_SERVER.exec(server ?? '')?.[1]?.toLowerCase();
}

/**
 * Reads a token from VS Code's own sign-in (cards `gh-3`, `gh-10`). The public API does
 * not tell which server a `github-enterprise` session belongs to, so a session is used
 * only when VS Code's settings name the asked host and no other, before and after the
 * read, and when the account label ends in that server: right after a change of the
 * settings the provider can still give a session of the server named before.
 *
 * The label and the provider's use of its settings are what VS Code 1.151.1 does, not a
 * promise. Check both again when `engines.vscode` rises.
 * @param signIn - VS Code's sign-in.
 * @param api - The host the token would be sent to.
 * @param dialog - Whether the sign-in dialog may be shown.
 * @returns The token, or `undefined` when there is no session or its server is in doubt.
 */
export async function readBuiltInToken(
  signIn: BuiltInSignIn,
  api: ApiHost,
  dialog: SessionDialog,
): Promise<string | undefined> {
  const isEnterprise = api.kind === 'enterprise';
  const namesHost = () => onlyServer(signIn.enterpriseServers()) === api.host;
  if (isEnterprise && !namesHost()) {
    return undefined;
  }
  const session = await signIn
    .readSession(isEnterprise ? 'github-enterprise' : 'github', dialog)
    .catch(() => undefined);
  const isOfHost =
    !isEnterprise ||
    (namesHost() &&
      session?.accountLabel.toLowerCase().endsWith(` - ${api.host}`) === true);
  return isOfHost ? session?.accessToken || undefined : undefined;
}

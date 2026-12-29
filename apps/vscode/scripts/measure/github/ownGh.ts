import * as os from 'node:os';
import type { GithubClientOptions } from '@plumbline/core/tools/github';
import { systemKind, usualPlaces } from '@plumbline/core/tools/platform';

/** Gives where the `gh` of the user is looked for, as the extension does. Only for a run by which the user means to ask github.com. */
export function ownGh(): GithubClientOptions['gh'] {
  const at = { home: os.homedir(), env: process.env, kind: systemKind() };
  return { environment: process.env, fixedPaths: usualPlaces('gh', at) };
}

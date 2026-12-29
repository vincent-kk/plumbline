import type { SystemKind } from '../../types/systemKind';

const POWERSHELL = /(^|[\\/])(pwsh|powershell)(-preview)?(\.exe)?$/i;
const CMD = /(^|[\\/])cmd(\.exe)?$/i;
const POSIX = /(^|[\\/])(ba|z|da|k|)sh(\.exe)?$/i;

/**
 * Tells how the shell of a terminal reads a command.
 * @param shell - The path of its program; one that is not known counts as the usual one of the system.
 */
export const shellKind = (
  shell: string,
  kind: SystemKind,
): 'posix' | 'powershell' | 'cmd' => {
  if (POSIX.test(shell) || (kind !== 'windows' && !POWERSHELL.test(shell))) {
    return 'posix';
  }
  return CMD.test(shell) ? 'cmd' : 'powershell';
};

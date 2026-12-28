import type { AddressParts } from './splitUrl';

/** A path of this machine: absolute, relative, or with a Windows drive or share. */
const LOCAL_PATH = /^(?:[/.\\]|[A-Za-z]:[\\/])/;
const SCP_FORM = /^(?:[^@/:]+@)?(\[[0-9a-f:.]+\]|[^:/@]+):(.*)$/i;

/**
 * Splits an scp-like address, `user@host:path`. The form has no port: a numeric first
 * path segment is an owner.
 * @param address - The trimmed address, which is not a URL.
 * @returns The parts, as `ssh`; `invalid` when the path holds `@`, which may be the end of
 *   a user part with a colon; `local` for anything else.
 */
export function splitScp(address: string): AddressParts | 'local' | 'invalid' {
  const [, host, path] = LOCAL_PATH.test(address)
    ? []
    : (SCP_FORM.exec(address) ?? []);
  if (host === undefined || path === undefined) {
    return 'local';
  }
  return path.includes('@')
    ? 'invalid'
    : {
        scheme: 'ssh',
        host: host.toLowerCase(),
        path,
        hadCredentials: false,
      };
}

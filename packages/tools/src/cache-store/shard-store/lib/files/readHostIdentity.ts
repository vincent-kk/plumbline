import * as crypto from 'node:crypto';
import * as os from 'node:os';
import { readBoot } from './utils/readBoot';

/** The host and boot a temporary file name carries (card `cs-6`). */
export interface HostIdentity {
  /** The first 8 hexadecimal digits of SHA-256 over the host name. */
  readonly host: string;
  /** Linux's boot id, the boot time in Unix seconds elsewhere, or `unknown`. */
  readonly boot: string;
}

/** Reads this process's host and boot; neither ever throws. */
export function readHostIdentity(): HostIdentity {
  const host = crypto
    .createHash('sha256')
    .update(os.hostname())
    .digest('hex')
    .slice(0, 8);
  return { host, boot: readBoot() };
}

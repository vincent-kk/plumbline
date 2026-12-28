import * as fs from 'node:fs';
import * as os from 'node:os';

/** Where Linux gives the id of the current boot. */
const BOOT_ID_FILE = '/proc/sys/kernel/random/boot_id';

/** The boot mark when neither the boot id nor the uptime can be read. */
const UNKNOWN_BOOT = 'unknown';

/**
 * The boot mark of a temporary file name: the first 8 characters of Linux's boot id,
 * else the boot time in Unix seconds from the uptime, else `unknown`. Never throws.
 */
export function readBoot(): string {
  try {
    return fs.readFileSync(BOOT_ID_FILE, 'utf8').replace(/-/g, '').slice(0, 8);
  } catch {
    try {
      return String(Math.round(Date.now() / 1000 - os.uptime()));
    } catch {
      return UNKNOWN_BOOT;
    }
  }
}

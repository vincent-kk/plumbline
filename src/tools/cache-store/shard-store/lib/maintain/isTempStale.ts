import type { HostIdentity } from '../files/readHostIdentity';

const TEN_MINUTES = 10 * 60_000;
const DAY = 24 * 60 * 60_000;

/** Whether two boot marks name one boot: equal, or boot times within 2 seconds. */
const sameBoot = (a: string, b: string) =>
  a === b ||
  (/^\d+$/.test(a) && /^\d+$/.test(b) && Math.abs(Number(a) - Number(b)) <= 2);

/**
 * Decides whether a temporary file may be deleted (card `cs-6`): when it is 24 hours
 * old, or 10 minutes old and its owner is gone. The owner is gone when the file comes
 * from this host and another boot, or from this host and boot and its pid is not
 * alive; for another host only the 24 hour rule applies.
 */
export function isTempStale(
  temp: { host: string; boot: string; pid: number; ageMs: number },
  self: HostIdentity,
  isAlive: (pid: number) => boolean,
): boolean {
  if (temp.ageMs >= DAY) {
    return true;
  }
  if (temp.ageMs < TEN_MINUTES || temp.host !== self.host) {
    return false;
  }
  return !sameBoot(temp.boot, self.boot) || !isAlive(temp.pid);
}

import { FILE_BLAME } from '../../constants/fileBlame';

/**
 * The age band of a change: 0 for up to 7 days old, then 30, 90 and 365, and 4 for
 * older (card `len-19`); a time after `nowSeconds` is band 0.
 * @param authorTime - The change's author time in Unix seconds.
 */
export function ageBand(nowSeconds: number, authorTime: number): number {
  const days = (nowSeconds - authorTime) / 86_400;
  const band = FILE_BLAME.ageDays.findIndex((limit) => days <= limit);
  return band === -1 ? FILE_BLAME.ageDays.length : band;
}

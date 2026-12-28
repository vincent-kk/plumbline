import * as fs from 'node:fs';

/**
 * Deletes what `preview:setup` downloaded, except what another project uses. Each place is said
 * before it is deleted.
 *
 * @param say - Tells the user one thing.
 */
export function cleanParts(parts, say) {
  for (const { title, place, keptFor, remove } of parts) {
    const users = keptFor();
    if (!fs.existsSync(place)) {
      say(`${title} is not there: ${place}`);
    } else if (users.length > 0) {
      say(`Kept ${place}, because it is used by: ${users.join(', ')}`);
    } else {
      say(`Deleting ${title}: ${place}`);
      remove();
    }
  }
}

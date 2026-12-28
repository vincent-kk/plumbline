import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Leaves the id of a build where the page looks for it (`app/watchBuild.ts`). A page that finds
 * none when it opens never looks again.
 */
export function writeBuildMark({ extension }, id) {
  const file = path.join(extension, 'dist/build.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(id));
}

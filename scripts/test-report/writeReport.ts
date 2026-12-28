import * as fs from 'node:fs';
import * as path from 'node:path';

/** The reports that stay in a folder; older ones are deleted. */
const KEPT = 20;

/**
 * Writes a report under the name of its time, which makes the newest the last one of its folder.
 * @param folder - Holds reports only; it is made when needed.
 * @param ending - The ending of the file's name, with its point.
 * @returns The path of the file.
 */
export function writeReport(
  folder: string,
  ending: string,
  text: string,
): string {
  fs.mkdirSync(folder, { recursive: true });
  const time = new Date().toISOString().replaceAll(':', '-');
  const file = path.join(folder, `${time}-${process.pid}${ending}`);
  fs.writeFileSync(file, text);
  const old = fs.readdirSync(folder).sort().slice(0, -KEPT);
  old.forEach((name) => fs.rmSync(path.join(folder, name), { force: true }));
  return file;
}

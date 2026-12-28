import * as path from 'node:path';
import { startChild } from '../startChild';

/** Where Windows is when it does not say so. */
const USUAL_ROOT = 'C:\\Windows';

/** The variables of this process: what is asked is the system itself, and nothing of a caller. */
const ownEnvironment = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );

/**
 * Runs a program of Windows to its end, by its fixed place and in the folder of the system.
 * @param parts - Its path below `System32`.
 * @param limitMs - It is ended after that.
 * @returns What it printed; nothing when it could not be started, failed or was ended.
 */
export function runSystemProgram(
  parts: readonly string[],
  args: readonly string[],
  limitMs: number,
): Promise<string | undefined> {
  return new Promise((resolve) => {
    const env = ownEnvironment();
    const cwd = path.join(process.env.SystemRoot ?? USUAL_ROOT, 'System32');
    try {
      const child = startChild(path.join(cwd, ...parts), args, {
        ...{ cwd, env, stdio: ['ignore', 'pipe', 'ignore'], ownGroup: false },
      });
      const chunks: Buffer[] = [];
      const limit = setTimeout(() => child.kill(), limitMs);
      child.stdout?.on('data', (chunk: Buffer) => chunks.push(chunk));
      child.once('error', () => {
        clearTimeout(limit);
        resolve(undefined);
      });
      child.once('close', (code) => {
        clearTimeout(limit);
        resolve(code === 0 ? Buffer.concat(chunks).toString() : undefined);
      });
    } catch {
      resolve(undefined);
    }
  });
}

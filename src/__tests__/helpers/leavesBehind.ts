import { isWindows } from './system';

/**
 * Gives the text by which a script for Node starts another one that has its pipes and outlives it, as a hook can leave a
 * program running. It works in the folder of Node, since Windows deletes no folder in which a program works.
 * @param body - The other script; it has no `fs` of its own.
 */
export const leavesBehind = (body: string): string =>
  // Node on Windows ends with itself what it started, but for what stands apart. Elsewhere that would leave the group.
  `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(body)}], { cwd: require('node:path').dirname(process.execPath), detached: ${isWindows()}, stdio: 'inherit' }).unref();`;

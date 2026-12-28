import { spawnSync } from 'node:child_process';
import * as path from 'node:path';

export const IS_WINDOWS = process.platform === 'win32';
const SYSTEM_FOLDER = path.join(process.env.SystemRoot ?? '', 'System32');
export const POWERSHELL = path.join(
  SYSTEM_FOLDER,
  'WindowsPowerShell/v1.0/powershell.exe',
);
export const TASKKILL = path.join(SYSTEM_FOLDER, 'taskkill.exe');
const LIST =
  'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,ExecutablePath | ConvertTo-Json -Compress';

/** Lists all processes as `{ pid, parent, name }`, with more variables for the program that does it. */
export function listProcesses(more = {}) {
  if (IS_WINDOWS) {
    const { stdout, stderr } = spawnSync(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-Command', LIST],
      {
        encoding: 'utf8',
        maxBuffer: 1 << 26,
        env: { ...process.env, ...more },
      },
    );
    if (stdout.trim() === '') {
      throw new Error(`no list of processes: ${stderr}`);
    }
    return JSON.parse(stdout).map((one) => ({
      pid: one.ProcessId,
      parent: one.ParentProcessId,
      name: one.ExecutablePath ?? one.Name,
    }));
  }
  const { stdout, error } = spawnSync('ps', ['-A', '-o', 'pid=,ppid=,comm='], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (error) {
    throw error;
  }
  return stdout
    .split('\n')
    .map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
    .filter((found) => found !== null)
    .map(([, pid, parent, name]) => ({ pid: +pid, parent: +parent, name }));
}

/** Gives a process and all below it, each with its depth. */
export function treeOf(pid, list, depth = 0) {
  const own = list.find((one) => one.pid === pid);
  const below = list.filter((one) => one.parent === pid && one.pid !== pid);
  return [
    ...(own === undefined ? [] : [{ ...own, depth }]),
    ...below.flatMap((one) => treeOf(one.pid, list, depth + 1)),
  ];
}

/**
 * Gives the processes of git and its hooks that an earlier list does not have. The shell of Git for Windows can start a
 * program and end, and what it started then has no parent in the list.
 */
export const startedSince = (before, now) =>
  now.filter(
    ({ pid, name }) =>
      /(?:^|[\\/])(?:git[\w-]*|sh|bash|dash|sleep|conhost)(?:\.exe)?$/i.test(
        name,
      ) && !before.some((one) => one.pid === pid && one.name === name),
  );

/** Tells whether a process is git itself, and not a program that it started. */
export const isGit = ({ name }) =>
  /(?:^|[\\/])git(?:-[\w-]+)?(?:\.exe)?$/i.test(name);

/** Ends one process by force, on Windows with all below it when asked. */
export function endByForce(pid, isTree = false) {
  if (IS_WINDOWS) {
    const args = ['/PID', String(pid), ...(isTree ? ['/T'] : []), '/F'];
    const { status, stdout, stderr } = spawnSync(TASKKILL, args, {
      encoding: 'utf8',
    });
    return `${status} ${(stdout + stderr).trim().replaceAll(/\s+/g, ' ')}`;
  }
  try {
    process.kill(isTree ? -pid : pid, 'SIGKILL');
    return 'sent';
  } catch (error) {
    return error.code;
  }
}

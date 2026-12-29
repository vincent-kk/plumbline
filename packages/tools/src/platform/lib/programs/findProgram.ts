import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Environment, SystemKind } from '../../types/systemKind';
import { envValue } from '../environment/envValue';
import { namesOf } from './namesOf';

/**
 * What was found last for each name on Windows, where a search asks for hundreds of files. The few names of the product
 * are all that it grows to.
 */
const remembered = new Map<string, { searched: string; file: string }>();

/** Tells whether a file is there that may be started. Windows has no such mark, and only asks whether it is there. */
function isProgram(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

/**
 * Finds the program that a bare name stands for, as the system does when it starts one. It never throws.
 *
 * On Windows the answer is kept while its file is there and the search path is the same, so one that is installed
 * into an earlier folder is found by the next window.
 * @param name - Without a folder; on Windows with or without its ending.
 * @param env - The environment in which it would run.
 * @param kind - Decides what divides the search path and which endings count. The files are those of this system.
 * @returns Its whole path, or nothing when there is none. Folders that are no whole path are passed over: what they
 *   mean depends on where a program runs, which can be a repository.
 */
export function findProgram(
  name: string,
  env: Environment,
  kind: SystemKind,
): string | undefined {
  const isWindows = kind === 'windows';
  const searchPath = envValue(env, 'PATH', kind) ?? '';
  const names = namesOf(name, env, kind);
  const searched = [searchPath, ...names].join('\n');
  const known = isWindows ? remembered.get(name) : undefined;
  if (known?.searched === searched && isProgram(known.file)) {
    return known.file;
  }
  const file = searchPath
    .split(isWindows ? ';' : ':')
    .map((folder) => (isWindows ? folder.replaceAll('"', '') : folder))
    .filter((folder) => path.isAbsolute(folder))
    .flatMap((folder) => names.map((one) => path.join(folder, one)))
    .find(isProgram);
  if (isWindows && file !== undefined) {
    remembered.set(name, { searched, file });
  }
  return file;
}

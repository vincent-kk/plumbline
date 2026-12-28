import { isWindows } from './system';

/**
 * Writes a path as git does, with `/` on every system. A test compares with it what git told, and puts it into a script or
 * a setting: the shell of git takes a `\` for a sign that belongs to the next letter.
 */
export const gitPath = (file: string): string =>
  isWindows() ? file.replaceAll('\\', '/') : file;

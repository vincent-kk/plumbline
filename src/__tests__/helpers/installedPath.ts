import { isWindows } from './system';

/** Gives the path at which `installProgram` puts what is started, before or after it did. */
export const installedPath = (file: string): string =>
  isWindows() ? `${file}.cmd` : file;

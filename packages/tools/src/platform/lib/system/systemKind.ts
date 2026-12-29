import type { SystemKind } from '../../types/systemKind';

/**
 * Tells which system this is: the one place that asks. Every other unit gets the answer as an argument, so that a test
 * can name a system on which it does not run.
 * @returns `linux` for each system that is none of the other two, since they share its ways.
 */
export function systemKind(): SystemKind {
  switch (process.platform) {
    case 'darwin':
      return 'macos';
    case 'win32':
      return 'windows';
    default:
      return 'linux';
  }
}

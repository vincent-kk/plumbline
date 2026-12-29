import { systemKind } from '@plumbline/tools/platform';
import { fitsGlob } from './fitsGlob';

const EXCEPTION = '!';

const fits = (rule: string, path: string) => {
  const isPlace = rule.replace(/\/$/, '').includes('/');
  const glob = rule.replace(/^\//, '').replace(/\/$/, '');
  const names = path.split('/');
  return isPlace
    ? names.some((_, at) => fitsGlob(glob, names.slice(0, at + 1).join('/')))
    : names.some((name) => fitsGlob(glob, name));
};

/**
 * Tells whether rules name a file, or a folder that it is in.
 * @param rules - Globs, of which the last one that fits counts. One that begins with `!` makes an exception.
 * @param path - As git writes it.
 * @param kind - The system. On Windows a rule can have `\` between folders, which no name has there.
 */
export function isNamed(
  rules: readonly string[],
  path: string,
  kind = systemKind(),
): boolean {
  const name = path.normalize('NFC');
  const last = rules
    .map((rule) => rule.normalize('NFC').trim())
    .map((rule) => (kind === 'windows' ? rule.replaceAll('\\', '/') : rule))
    .filter((rule) => rule !== '' && rule !== EXCEPTION)
    .findLast((rule) => fits(rule.replace(/^!/, ''), name));
  return last !== undefined && !last.startsWith(EXCEPTION);
}

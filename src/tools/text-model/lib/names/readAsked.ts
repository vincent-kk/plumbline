import { MAKER_WORDS } from '../../constants/names';
import type { NamedVersion } from '../../types/nameShape';

/** A family, and a version after a sign between them. */
const ASKED =
  /^(?<family>[a-z]+)(?:[\s._-](?<version>\d{1,4}(?:[\s._-]\d{1,4})*))?$/;

/** What a user can write for a model instead of its whole name. */
export interface AskedModel extends Pick<NamedVersion, 'family'> {
  /** Missing for the newest one. */
  readonly version?: NamedVersion['version'];
}

/** Reads `opus`, `opus-5.5`, `Opus 5.5` or `opus-5-5`; nothing for any other name, which is taken as it is. */
export function readAsked(name: string): AskedModel | undefined {
  const groups = ASKED.exec(name.trim().toLowerCase())?.groups;
  const { family, version } = groups ?? {};
  if (family === undefined || MAKER_WORDS.includes(family)) {
    return undefined;
  }
  return version === undefined
    ? { family }
    : { family, version: version.split(/[\s._-]/).map(Number) };
}

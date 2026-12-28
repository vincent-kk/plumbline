import { NAME_SHAPES } from '../../constants/names';
import type { NamedVersion } from '../../types/nameShape';

/** What the name of a model says. */
export interface ReadName extends NamedVersion {
  /** When it was made, where the name says so; a name without it is for whichever is the present one of that version. */
  readonly date: string;
}

/** Reads the whole name of a model; nothing when it has another form than those of the makers. */
export function readName(name: string): ReadName | undefined {
  for (const { form } of Object.values(NAME_SHAPES)) {
    const { date = '', family, version } = form.exec(name)?.groups ?? {};
    if (family !== undefined && version !== undefined) {
      return { family, version: version.split(/[.-]/).map(Number), date };
    }
  }
  return undefined;
}

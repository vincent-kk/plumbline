import { ENTRY_LAYOUT } from '../../constants/entryFormat';
import { LOCAL_NOTE } from '../../constants/localNotes';
import type { LocalAnswer } from '../../types/localAnswer';
import type { StoredAnswer } from '../../types/storedAnswer';
import { encodeEntry } from './encodeEntry';
import { readMergedPulls } from './readMergedPulls';
import { textAt } from './textAt';

/** The note the flags name; both note bits together name none that was written. */
function noteOf(flags: number): LocalAnswer['note'] {
  const { outer, guardRefused } = ENTRY_LAYOUT.flags;
  return flags & outer
    ? LOCAL_NOTE.outer
    : flags & guardRefused
      ? LOCAL_NOTE.guardRefused
      : undefined;
}

/** The field that tells how the title of the commit named a found one. */
function fromTitleOf(
  extra: number,
): Pick<Extract<StoredAnswer, { kind: 'found' }>, 'fromTitle'> {
  const { fromTitle } = ENTRY_LAYOUT;
  return extra & fromTitle['same-time']
    ? { fromTitle: 'same-time' }
    : extra & fromTitle['other-time']
      ? { fromTitle: 'other-time' }
      : {};
}

/** The field of a picture; an empty text stands for none. */
const pictureOf = ({ text }: { readonly text: string }) =>
  text === '' ? {} : { picture: text };

/** The field of a refuted number; 0 stands for none. */
const refutedOf = (number: number) => (number === 0 ? {} : { refuted: number });

/**
 * Decodes an entry of the kind its key names.
 * @returns The answer, or `undefined` unless the bytes are exactly those `encodeEntry`
 *   writes for it.
 */
export function decodeEntry(
  kind: StoredAnswer['kind'],
  value: Uint8Array,
): StoredAnswer | undefined {
  const bytes = Buffer.from(value);
  const read = (): StoredAnswer | undefined => {
    const start = ENTRY_LAYOUT.headerBytes;
    if (kind === 'found') {
      const picture = textAt(bytes, start);
      const [chosen, ...others] = readMergedPulls(bytes, picture.end);
      return (
        chosen && {
          ...{ kind, pulls: [chosen, ...others] },
          ...fromTitleOf(bytes.readUInt8(start - 1)),
          ...pictureOf(picture),
        }
      );
    }
    if (kind === 'search') {
      const isOpen = bytes.readUInt8(start - 1) === ENTRY_LAYOUT.openSearch;
      return { kind, isOpen };
    }
    const first = bytes.readUInt32LE(start);
    const rest = start + 4;
    switch (kind) {
      case 'none':
        return {
          ...{ kind, checkedAt: first },
          ...refutedOf(bytes.readUInt32LE(rest)),
          ...pictureOf(textAt(bytes, rest + 4)),
        };
      case 'local': {
        const flags = bytes.readUInt8(start - 1);
        const note = noteOf(flags);
        const answer = { number: first, ...(note ? { note } : {}) };
        return { kind, answer, reference: textAt(bytes, rest).text };
      }
    }
  };
  try {
    const answer = read();
    return answer !== undefined && bytes.equals(encodeEntry(answer))
      ? answer
      : undefined;
  } catch {
    return undefined;
  }
}

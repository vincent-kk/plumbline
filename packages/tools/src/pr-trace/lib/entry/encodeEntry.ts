import {
  ENTRY_FORMAT_VERSION,
  ENTRY_LAYOUT,
} from '../../constants/entryFormat';
import { LOCAL_NOTE } from '../../constants/localNotes';
import type { MergedPull } from '../../types/knownPull';
import type { LocalAnswer } from '../../types/localAnswer';
import type { StoredAnswer } from '../../types/storedAnswer';

/** A number as four little-endian bytes. */
const u32 = (value: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(value);
  return bytes;
};

/** A text as the length of its UTF-8 bytes and the bytes. */
const text = (value: string) => {
  const length = Buffer.alloc(2);
  length.writeUInt16LE(Buffer.byteLength(value));
  return Buffer.concat([length, Buffer.from(value)]);
};

/** One merged pull request; an unknown title is an empty one, which GitHub does not allow. */
const pullFields = ({ number, mergedAt, repository, title }: MergedPull) => [
  u32(number),
  u32(mergedAt),
  text(`${repository.owner}/${repository.repo}`),
  text(title ?? ''),
];

/**
 * Encodes an answer in the layout this module's `DETAIL.md` describes.
 * @throws RangeError when a number needs more than 32 bits or a text more than 65,535
 *   bytes, which no name git or GitHub accepts has.
 */
export function encodeEntry(stored: StoredAnswer): Uint8Array {
  const { flags, fromTitle, kinds, magic, openSearch } = ENTRY_LAYOUT;
  const flagsOf = ({ note }: LocalAnswer) =>
    (note === LOCAL_NOTE.outer ? flags.outer : 0) |
    (note === LOCAL_NOTE.guardRefused ? flags.guardRefused : 0);
  const extra = () => {
    switch (stored.kind) {
      case 'found':
        return (
          stored.pulls.length +
          (stored.fromTitle === undefined ? 0 : fromTitle[stored.fromTitle])
        );
      case 'none':
        return 0;
      case 'local':
        return flagsOf(stored.answer);
      case 'search':
        return stored.isOpen ? openSearch : 0;
    }
  };
  const fields = (): Buffer[] => {
    switch (stored.kind) {
      case 'found':
        return [
          text(stored.picture ?? ''),
          ...stored.pulls.flatMap(pullFields),
        ];
      case 'none':
        return [
          u32(stored.checkedAt),
          u32(stored.refuted ?? 0),
          text(stored.picture ?? ''),
        ];
      case 'local':
        return [u32(stored.answer.number), text(stored.reference)];
      case 'search':
        return [];
    }
  };
  const header = Buffer.alloc(ENTRY_LAYOUT.headerBytes);
  magic.copy(header, 0);
  header.writeUInt16LE(ENTRY_FORMAT_VERSION, 4);
  header.writeUInt8(kinds[stored.kind], 6);
  header.writeUInt8(extra(), 7);
  return Uint8Array.from(Buffer.concat([header, ...fields()]));
}

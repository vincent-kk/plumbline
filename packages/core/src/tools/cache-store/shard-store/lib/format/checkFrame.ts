import { FRAME_KIND } from '../../constants/frameKinds';
import { SHARD_FORMAT } from '../../constants/shardFormat';
import { recordCrc } from './recordCrc';

/** What the bytes at one offset hold. */
export type FrameCheck =
  /** A complete record whose CRC matches. */
  | { readonly kind: typeof FRAME_KIND.record; readonly length: number }
  /** A valid header whose record runs past the end of the bytes. */
  | { readonly kind: typeof FRAME_KIND.partial }
  /** Fewer bytes than a record header. */
  | { readonly kind: typeof FRAME_KIND.short }
  /**
   * Another magic, a length out of range, or a CRC that does not match; `checked` is
   * the payload bytes whose CRC was computed, 0 for the first two.
   */
  | { readonly kind: typeof FRAME_KIND.damaged; readonly checked: number };

const { recordMagic, recordHeaderBytes, slotBytes, maxValueBytes } =
  SHARD_FORMAT;

/**
 * Checks the record that should start at `at` in `bytes` of a shard with `salt`.
 * @returns The record's payload length, or why there is none.
 */
export function checkFrame(
  bytes: Buffer,
  at: number,
  salt: Uint8Array,
): FrameCheck {
  if (at + recordHeaderBytes > bytes.length) {
    return { kind: FRAME_KIND.short };
  }
  const length = bytes.readUInt32LE(at + 4);
  if (
    !bytes.subarray(at, at + 4).equals(recordMagic) ||
    length < slotBytes ||
    length > maxValueBytes + slotBytes
  ) {
    return { kind: FRAME_KIND.damaged, checked: 0 };
  }
  const end = at + recordHeaderBytes + length;
  if (end > bytes.length) {
    return { kind: FRAME_KIND.partial };
  }
  const crc = recordCrc(
    salt,
    bytes.subarray(at + 4, at + 8),
    bytes.subarray(at + recordHeaderBytes, end),
  );
  return crc === bytes.readUInt32LE(at + 8)
    ? { kind: FRAME_KIND.record, length }
    : { kind: FRAME_KIND.damaged, checked: length };
}

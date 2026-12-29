import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  mayOnlyAppend,
  systemKind,
  type SystemKind,
} from '#core/tools/platform';
import { createErrorText, LIMIT_BYTES, LINE_END } from './createErrorText';

/** What such a file may hold when it is looked at; it is emptied once it holds more. */
const MOST_BYTES = 16 * 1024 * 1024;
/** Made at each start, and written at its end wherever that is by now. */
const APPENDED = 'ax+';
/** Made at each start, and written where the last one stopped. */
const WRITTEN = 'wx+';
const FOR_ITS_USER = 0o600;
/** As much as is kept of an error text, so that there is room for the reason of a failure. */
const TRIAL = Buffer.alloc(LIMIT_BYTES);

/** Output that a process goes on writing when nobody reads it any more. */
export interface OutputFile {
  /** For the process that writes. */
  readonly fd: number;
  /** Empties it when it has grown too long, and remembers its last lines. Where it cannot be cut, it goes on growing. */
  trim(): void;
  /** Gives what is in it; of one that was not cut the end, as much as the other may hold. */
  read(): Uint8Array;
  /** Gives its last lines, also over a place where it was emptied. */
  lastLines(): string;
  close(): void;
}

/** Opens one that is empty and takes as much as the trial; a full disk can take a part without an error. */
function openNameless(flags: string): number {
  const name = path.join(os.tmpdir(), `plumbline-${randomUUID()}`);
  const fd = fs.openSync(name, flags, FOR_ITS_USER);
  try {
    fs.unlinkSync(name);
    // With a place of its own the trial does not move the one that the others write from.
    if (fs.writeSync(fd, TRIAL, 0, TRIAL.length, 0) < TRIAL.length) {
      throw new Error('The temporary folder is full.');
    }
    fs.ftruncateSync(fd);
    return fd;
  } catch (error) {
    fs.closeSync(fd);
    throw error;
  }
}

/**
 * Makes a file in the temporary folder of the system and takes its name away, so that no other user can open it
 * and nothing is left of it once every program that has it open has ended.
 * @param kind - On Windows it is not open for appending alone, and is never cut.
 * @throws When the folder cannot be written or is full.
 */
export function createOutputFile(kind: SystemKind = systemKind()): OutputFile {
  const canCut = mayOnlyAppend(kind);
  const fd = openNameless(canCut ? APPENDED : WRITTEN);
  /** The lines before the place where it was emptied. */
  let before = '';
  /** What is in the file can begin within a line, whose half may hold half of a password. */
  let isWithinLine = false;
  const sizeNow = () => fs.fstatSync(fd).size;
  const read = (most: number) => {
    const size = sizeNow();
    const bytes = Buffer.alloc(Math.min(size, most));
    const from = size - bytes.length;
    return bytes.subarray(0, fs.readSync(fd, bytes, 0, bytes.length, from));
  };
  const lastLines = () => {
    const text = createErrorText('last');
    text.add(Buffer.from(before));
    // One byte more than is kept tells the text that something was before it.
    const tail = read(LIMIT_BYTES + 1);
    const start = tail.toString('latin1').search(LINE_END) + 1;
    text.add(isWithinLine ? tail.subarray(start || tail.length) : tail);
    return text.text();
  };
  return {
    fd,
    trim: () => {
      // On Windows a read also moves the place that git writes from, for a moment: no look at the text while it runs.
      if (!canCut || sizeNow() <= MOST_BYTES) {
        return;
      }
      const lines = lastLines();
      const half = lines.split(LINE_END).at(-1) ?? '';
      before = lines.slice(0, lines.length - half.length);
      // More that was written meanwhile goes unread. Where it ends is seen, unless even more comes in between.
      const present = sizeNow();
      const last = read(1).toString('latin1');
      isWithinLine = !LINE_END.test(last) || sizeNow() !== present;
      fs.ftruncateSync(fd);
    },
    read: () => read(canCut ? Infinity : MOST_BYTES),
    lastLines,
    close: () => fs.closeSync(fd),
  };
}

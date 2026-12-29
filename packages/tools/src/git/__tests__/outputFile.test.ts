// filid:contract AC-git-output-file
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { needs } from '#tools/__tests__/helpers/needs';
import { temporaryEnvironment } from '#tools/__tests__/helpers/temporaryEnvironment';
import {
  createOutputFile,
  type OutputFile,
} from '../lib/process/createOutputFile';
import { openOutputFiles } from '../lib/process/openOutputFiles';

// A module cannot be spied on as it is.
vi.mock('node:fs', async (original) => ({ ...(await original<object>()) }));

const LINE = 'https://user:hidden@h.invalid/r\n';
/** A little more than a file may hold. */
const MUCH = LINE.repeat(Math.ceil((16 * 1024 * 1024 + 1) / LINE.length));

describe('a file for output', () => {
  let folder: string;
  let file: OutputFile;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-output-'));
    Object.entries(temporaryEnvironment(folder)).forEach(([name, value]) =>
      vi.stubEnv(name, value),
    );
    file = createOutputFile();
  });
  afterEach(() => {
    file.close();
    vi.unstubAllEnvs();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const size = () => fs.fstatSync(file.fd).size;
  const cuts = needs('cutAppended');

  needs('fileModes').it('is for its user alone', () => {
    expect(fs.fstatSync(file.fd).mode & 0o777).toBe(0o600);
  });

  it('has no name', () => {
    expect(fs.readdirSync(folder)).toEqual([]);
    fs.writeSync(file.fd, 'one\ntwo');
    expect(Buffer.from(file.read()).toString()).toBe('one\ntwo');
    expect(file.lastLines()).toBe('one\ntwo');
  });

  it('gives whole lines only when it is longer than what is kept', () => {
    fs.writeSync(file.fd, `${LINE.repeat(3000)}LAST\n`);
    expect(file.lastLines().startsWith('https://user:hidden@')).toBe(true);
    expect(file.lastLines().endsWith('LAST\n')).toBe(true);
  });

  it('is none when the second cannot be made, and leaves the first open to nobody', () => {
    const { openSync } = fs;
    const made: number[] = [];
    const spy = vi.spyOn(fs, 'openSync').mockImplementation((...all) => {
      if (made.length === 1) {
        throw new Error('too many open files');
      }
      made.push(openSync(...all));
      return made[0] ?? 0;
    });
    expect(openOutputFiles()).toBeUndefined();
    spy.mockRestore();
    expect(() => fs.fstatSync(made[0] ?? 0)).toThrow('EBADF');
  });

  it.each([
    ['nothing', undefined],
    ['only a part', 100],
  ])(
    'is none in a folder that takes %s, and is left open to nobody',
    (_, taken) => {
      const { openSync } = fs;
      const made: number[] = [];
      const opened = vi.spyOn(fs, 'openSync').mockImplementation((...all) => {
        made.push(openSync(...all));
        return made.at(-1) ?? 0;
      });
      const written = vi.spyOn(fs, 'writeSync').mockImplementation(() => {
        if (taken === undefined) {
          throw new Error('no space left on device');
        }
        return taken;
      });
      expect(openOutputFiles()).toBeUndefined();
      opened.mockRestore();
      written.mockRestore();
      expect(made).toHaveLength(1);
      expect(() => fs.fstatSync(made[0] ?? 0)).toThrow('EBADF');
    },
  );

  it('is never cut where programs have to be able to write anywhere in it', () => {
    const whole = createOutputFile('windows');
    fs.writeSync(whole.fd, 'first\n');
    expect(Buffer.from(whole.read()).toString()).toBe('first\n');
    fs.writeSync(whole.fd, `${MUCH}LAST\n`);
    whole.trim();
    // It is written on from its end, also after it was read.
    fs.writeSync(whole.fd, 'REASON\n');
    expect(fs.fstatSync(whole.fd).size).toBe(MUCH.length + 18);
    expect(whole.lastLines().endsWith(`${LINE}LAST\nREASON\n`)).toBe(true);
    expect(whole.read()).toHaveLength(16 * 1024 * 1024);
    whole.close();
  });

  it('is empty when it is given, although it was tried', () => {
    expect(size()).toBe(0);
  });

  cuts.it(
    'is emptied only once it holds too much, and written on from there',
    () => {
      fs.writeSync(file.fd, 'little\n');
      file.trim();
      expect(size()).toBe(7);
      fs.writeSync(file.fd, MUCH);
      file.trim();
      expect(size()).toBe(0);
      fs.writeSync(file.fd, 'REASON\n');
      expect(size()).toBe(7);
      expect(file.lastLines().endsWith(`${LINE}REASON\n`)).toBe(true);
      // And again, over two such places.
      fs.writeSync(file.fd, `${MUCH}LAST\n`);
      file.trim();
      expect(file.lastLines().endsWith(`${LINE}LAST\n`)).toBe(true);
      expect(file.lastLines().length).toBeLessThanOrEqual(64 * 1024);
    },
  );

  cuts.it('gives no half of a line that it was emptied in', () => {
    fs.writeSync(file.fd, `${MUCH}https://user:hid`);
    file.trim();
    expect(file.lastLines().endsWith(LINE)).toBe(true);
    fs.writeSync(file.fd, 'den@h.invalid/r');
    expect(file.lastLines().endsWith(LINE)).toBe(true);
    fs.writeSync(file.fd, '\nREASON\n');
    expect(file.lastLines().endsWith(`${LINE}REASON\n`)).toBe(true);
  });

  cuts.it('gives no half of a line that is longer than what is kept', () => {
    fs.writeSync(file.fd, `https://user:${'x'.repeat(MUCH.length)}`);
    file.trim();
    fs.writeSync(file.fd, 'hidden@h.invalid/r\nREASON\n');
    expect(file.lastLines()).toMatch(/left out\]\nREASON\n$/);
    expect(file.lastLines()).not.toContain('hidden');
  });

  /**
   * Empties the file while a program writes this into it.
   * @param at - By which look at its length: the third is after its last lines were read, and the fifth is the last.
   */
  const trimDuring = (more: string, at = 3) => {
    const { fstatSync } = fs;
    let looks = 0;
    const spy = vi.spyOn(fs, 'fstatSync').mockImplementation(((fd: number) => {
      looks += 1;
      if (looks === at) {
        fs.writeSync(fd, more);
      }
      return fstatSync(fd);
    }) as typeof fs.fstatSync);
    file.trim();
    spy.mockRestore();
  };

  cuts.it.each([3, 5])(
    'takes a line for a half when half of one came while it was emptied: look %i',
    (at) => {
      fs.writeSync(file.fd, MUCH);
      trimDuring('https://user:hid', at);
      fs.writeSync(file.fd, 'den@h.invalid/r\nREASON\n');
      expect(file.lastLines().endsWith(`${LINE}REASON\n`)).toBe(true);
    },
  );

  cuts.it(
    'keeps the next line when whole ones came while it was emptied',
    () => {
      fs.writeSync(file.fd, MUCH);
      trimDuring(LINE);
      fs.writeSync(file.fd, 'REASON\n');
      expect(file.lastLines().endsWith(`${LINE}REASON\n`)).toBe(true);
    },
  );
});

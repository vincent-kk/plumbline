// filid:contract AC-extension-unsent-files
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createUnsentFiles } from '../lib/review/createUnsentFiles';

const OWNER = {
  ...{ host: 'github.com', owner: 'up', repo: 'r', number: 7, login: 'me' },
};

const untick = (path: string) => ({ op: 'untick', path }) as const;

describe('the files of what was not sent', () => {
  let folder: string;
  beforeEach(() => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-unsent-'));
    folder = path.join(parent, 'not', 'there');
  });
  afterEach(() =>
    fs.rmSync(path.dirname(path.dirname(folder)), { recursive: true }),
  );

  it('are made with the first line, one for each pull request and account', async () => {
    const files = createUnsentFiles(folder);
    expect(await files.read(OWNER)).toEqual([]);
    expect(fs.existsSync(folder)).toBe(false);
    await files.append(OWNER, [untick('1'), untick('a\nb')]);
    await files.append({ ...OWNER, login: 'you' }, [untick('3')]);
    await files.append({ ...OWNER, number: 8 }, [untick('4')]);
    expect(await files.read(OWNER)).toEqual([untick('1'), untick('a\nb')]);
    const names = fs.readdirSync(folder);
    expect(names).toHaveLength(3);
    names.forEach((name) => expect(name).toMatch(/^[0-9a-f]{40}\.jsonl$/));
  });

  it('have every line of two windows that write at once', async () => {
    const windows = [createUnsentFiles(folder), createUnsentFiles(folder)];
    const all = Array.from({ length: 200 }, (_, at) =>
      untick(`${at}`.repeat(50)),
    );
    await Promise.all(
      all.map((one, at) => windows[at % 2]!.append(OWNER, [one])),
    );
    const kept = await windows[0]!.read(OWNER);
    expect(new Set(kept.map((one) => JSON.stringify(one)))).toEqual(
      new Set(all.map((one) => JSON.stringify(one))),
    );
    expect(kept).toHaveLength(200);
  });

  it.each([
    ['go a day after their last line', 25, 0, []],
    ['stay for a day', 23, 0, [untick('1'), untick('2')]],
    ['stay with a line that was cut', 25, 5, [untick('1')]],
  ])('%s when nothing waits', async (_, hours, cut, left) => {
    const files = createUnsentFiles(folder);
    await files.append(OWNER, [untick('1'), untick('2')]);
    const file = path.join(folder, fs.readdirSync(folder)[0] ?? '');
    fs.truncateSync(file, fs.statSync(file).size - cut);
    const at = Date.now() / 1000 - hours * 3600;
    fs.utimesSync(file, at, at);
    await files.append({ ...OWNER, number: 8 }, [untick('3')]);
    await files.removeOld(OWNER);
    expect(await files.read(OWNER)).toEqual(left);
    expect(await files.read({ ...OWNER, number: 8 })).toEqual([untick('3')]);
  });

  /** Makes the file of an owner as old as so many hours. */
  const age = (hours: number, owner = OWNER) => {
    const files = createUnsentFiles(folder);
    return files.append(owner, [untick(`${owner.number}`)]).then(() => {
      const newest = fs
        .readdirSync(folder)
        .map((name) => path.join(folder, name))
        .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      const at = Date.now() / 1000 - hours * 3600;
      fs.utimesSync(newest[0] ?? '', at, at);
      return newest[0] ?? '';
    });
  };

  it('are looked through, and those go that are old and in which nothing waits', async () => {
    const [done, waiting, young, cut] = [7, 8, 9, 10].map((number) => ({
      ...OWNER,
      number,
    }));
    await age(25, done);
    await age(25, waiting);
    await age(23, young);
    const file = await age(25, cut);
    const { mtimeMs, size } = fs.statSync(file);
    fs.truncateSync(file, size - 5);
    fs.utimesSync(file, mtimeMs / 1000, mtimeMs / 1000);
    fs.mkdirSync(path.join(folder, 'no-file.jsonl'));
    const others = path.join(folder, 'of-others.txt');
    fs.writeFileSync(others, '');
    fs.utimesSync(others, mtimeMs / 1000, mtimeMs / 1000);
    const files = createUnsentFiles(folder);
    const asked: unknown[] = [];
    await files.removeAllOld((kept) => {
      asked.push(kept);
      return JSON.stringify(kept) !== JSON.stringify([untick('8')]);
    });
    expect(asked).toContainEqual([untick('7')]);
    expect(await files.read(done!)).toEqual([]);
    expect(await files.read(waiting!)).toEqual([untick('8')]);
    expect(await files.read(young!)).toEqual([untick('9')]);
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.existsSync(others)).toBe(true);
  });

  it('stay when another window writes while they are looked through', async () => {
    const file = await age(25);
    const files = createUnsentFiles(folder);
    await files.removeAllOld(() => {
      fs.appendFileSync(file, `\n${JSON.stringify(untick('new'))}`);
      return true;
    });
    expect(await files.read(OWNER)).toEqual([untick('7'), untick('new')]);
  });

  it('need no folder to be looked through', async () => {
    await createUnsentFiles(folder).removeAllOld(() => true);
    expect(fs.existsSync(folder)).toBe(false);
  });

  it('lose a line that was cut and none after it', async () => {
    const files = createUnsentFiles(folder);
    await files.append(OWNER, [untick('1'), untick('2')]);
    const [name = ''] = fs.readdirSync(folder);
    const file = path.join(folder, name);
    fs.truncateSync(file, fs.statSync(file).size - 5);
    await files.append(OWNER, [untick('3')]);
    expect(await files.read(OWNER)).toEqual([untick('1'), untick('3')]);
  });

  it('fail when they cannot be read, which is not the same as none', async () => {
    const files = createUnsentFiles(folder);
    await files.append(OWNER, [untick('1')]);
    const file = path.join(folder, fs.readdirSync(folder)[0] ?? '');
    // Nobody can read a folder as a file, whoever runs the test.
    fs.rmSync(file);
    fs.mkdirSync(file);
    await expect(files.read(OWNER)).rejects.toThrow();
    await expect(files.append(OWNER, [untick('1')])).rejects.toThrow();
  });
});

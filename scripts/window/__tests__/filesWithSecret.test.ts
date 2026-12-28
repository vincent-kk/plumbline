import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { filesWithSecret } from '../filesWithSecret.mjs';

const SECRET = 'seeded-0f1e2d3c4b5a';
const bytes = Buffer.from(SECRET);
const each = (prefix: string) =>
  [...bytes].map((byte) => prefix + byte.toString(16)).join('');

describe('the search for a secret', () => {
  let folder: string;
  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-secret-'));
    fs.mkdirSync(path.join(folder, 'below'));
  });
  afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

  it.each<[string, string | Buffer]>([
    ['as it is', `{"token":"${SECRET}"}`],
    ['between other bytes', Buffer.concat([Buffer.alloc(9, 255), bytes])],
    ['in UTF-16', Buffer.from(`x${SECRET}`, 'utf16le')],
    ['in hexadecimal', each('')],
    ['in percent escapes', each('%')],
    ['in \\u escapes', each('\\u00')],
    ['in Base64', Buffer.from(`${SECRET}.`).toString('base64')],
    [
      'in Base64, one byte later',
      Buffer.from(`:${SECRET}.`).toString('base64'),
    ],
    [
      'in Base64, two bytes later',
      Buffer.from(`a:${SECRET}..`).toString('base64'),
    ],
    ['in gzip', zlib.gzipSync(SECRET)],
    ['in zlib', zlib.deflateSync(SECRET)],
    ['in raw deflate', zlib.deflateRawSync(SECRET)],
    [
      'in Brotli',
      zlib.brotliCompressSync(`${'some longer text '.repeat(9)}${SECRET}`),
    ],
    ['in Base64 in gzip', zlib.gzipSync(bytes.toString('base64'))],
  ])('finds it %s', (_, content) => {
    const file = path.join(folder, 'below', 'file');
    fs.writeFileSync(file, content);
    expect(filesWithSecret(folder, SECRET)).toEqual([file]);
  });

  it('finds it in the name of a file and of a folder', () => {
    const named = path.join(folder, `a-${SECRET}`);
    fs.mkdirSync(named);
    fs.writeFileSync(path.join(named, 'empty'), '');
    expect(filesWithSecret(folder, SECRET)).toEqual([named]);
  });

  it('finds nothing in what only looks like it', () => {
    const almost = SECRET.slice(0, -1);
    fs.writeFileSync(path.join(folder, 'a'), `${almost} ${almost}`);
    fs.writeFileSync(path.join(folder, 'b'), zlib.gzipSync(almost));
    fs.writeFileSync(path.join(folder, 'c'), bytes.subarray(1).toString('hex'));
    expect(filesWithSecret(folder, SECRET)).toEqual([]);
  });
});

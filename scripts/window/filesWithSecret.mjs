// Finds a secret in the files a window test left, for scripts/window/test-extension.mjs.
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as zlib from 'node:zlib';

const DECOMPRESSORS = [
  zlib.gunzipSync,
  zlib.inflateSync,
  zlib.inflateRawSync,
  zlib.brotliDecompressSync,
];

/**
 * Gives the Base64 texts of bytes for each place they can have among other bytes, without
 * the characters at both ends that depend on those others.
 */
function base64Forms(bytes) {
  return [0, 1, 2].map((before) => {
    const text = Buffer.concat([Buffer.alloc(before), bytes]).toString(
      'base64',
    );
    const start = Math.ceil((before * 8) / 6);
    const end = Math.floor(((before + bytes.length) * 8) / 6);
    return text.slice(start, end);
  });
}

/** Gives the byte sequences a program may write a secret as. */
function formsOf(secret) {
  const bytes = Buffer.from(secret);
  const escaped = (prefix) =>
    [...bytes]
      .map((byte) => prefix + byte.toString(16).padStart(2, '0'))
      .join('');
  return [
    bytes,
    Buffer.from(secret, 'utf16le'),
    ...[escaped(''), escaped('%'), escaped('\\u00'), ...base64Forms(bytes)].map(
      (text) => Buffer.from(text),
    ),
  ];
}

/** Gives the bytes of a file, and what they hold if the whole file is compressed. */
function layersOf(bytes) {
  return DECOMPRESSORS.reduce(
    (layers, decompress) => {
      try {
        return [...layers, decompress(bytes)];
      } catch {
        return layers;
      }
    },
    [bytes],
  );
}

/**
 * Lists the files and folders below a folder whose name holds a secret, and the files whose
 * content does: as it is, in UTF-16, hexadecimal, Base64, percent or `\u` escapes, also when the
 * whole file is compressed. A compressed block inside a larger file is not seen.
 *
 * @param {string} folder - The folder to search.
 * @param {string} secret - Several letters, digits, `-` or `_`; its Base64 is then the same in
 *   the form for addresses.
 * @returns {string[]} Their paths.
 */
export function filesWithSecret(folder, secret) {
  const forms = formsOf(secret);
  return fs
    .readdirSync(folder, { recursive: true })
    .map((entry) => path.join(folder, String(entry)))
    .filter(
      (file) =>
        path.basename(file).includes(secret) ||
        (fs.lstatSync(file).isFile() &&
          layersOf(fs.readFileSync(file)).some((bytes) =>
            forms.some((form) => bytes.includes(form)),
          )),
    );
}

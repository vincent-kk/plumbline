import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const MOST_BYTES = 2 ** 30;

let found: string | undefined;
/** Finds the compiler once: what stands for it on macOS looks for it at every call, which can take seconds. */
const swift = () =>
  (found ??=
    process.platform === 'darwin'
      ? spawnSync('xcrun', ['-f', 'swiftc'], { encoding: 'utf8' }).stdout.trim()
      : 'swiftc');
/** Where an object was in memory, which is another place each time. */
const ADDRESS = /0x[0-9a-f]+/g;

/** The compilers that print the tree of a file with the place of each part, by the name of the language. */
const PRINTERS: Readonly<
  Record<string, (file: string) => readonly [string, readonly string[]]>
> = {
  Rust: (file) => [
    'rustc',
    ['-Zunpretty=ast-tree', '--edition=2024', '--crate-type=lib', file],
  ],
  Swift: (file) => [swift(), ['-frontend', '-dump-parse', file]],
};

/** Tells whether the tree of a language can be read. */
export const hasTree = (language: string): boolean => language in PRINTERS;

/**
 * Prints the tree of a text. Comments that say nothing to the compiler are not in it, so that two texts of one length
 * have the same tree when they differ only in those.
 * @returns Nothing when the compiler printed no tree.
 */
export function readTree(language: string, text: Buffer): string | undefined {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'plumbline-tree-'));
  const file = path.join(folder, language === 'Rust' ? 'lib.rs' : 'main.swift');
  fs.writeFileSync(file, text);
  const [command, args] = PRINTERS[language]!(file);
  const { stdout } = spawnSync(command, args, {
    ...{ encoding: 'utf8', maxBuffer: MOST_BYTES },
    // `-Z` is refused without it by a compiler that is not a nightly one.
    env: { ...process.env, RUSTC_BOOTSTRAP: '1' },
  });
  fs.rmSync(folder, { recursive: true });
  return stdout === ''
    ? undefined
    : stdout.replaceAll(folder, '').replace(ADDRESS, '');
}

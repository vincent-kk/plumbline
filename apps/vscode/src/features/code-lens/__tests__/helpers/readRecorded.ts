import * as fs from 'node:fs';
import * as path from 'node:path';
import type { SymbolNode } from '../../lib/lensTargets';

/** The values of `vscode.SymbolKind` that the records have. */
const KINDS: Readonly<Record<string, number>> = {
  Module: 1,
  Class: 4,
  Method: 5,
  Property: 6,
  Constructor: 8,
  Enum: 9,
  Interface: 10,
  Function: 11,
  Variable: 12,
};
const LINE = /^( *)(\w+) (\d+):(\d+)-(\d+):(\d+) (.*)$/;

/**
 * Reads a file of `fixtures` and the symbols that VS Code 1.151.1 gave for it, with the language extensions that come with
 * it. Each line of a record is a kind, a range counted from 0 and a name, and stands two spaces deeper than its parent.
 * @returns The symbols, and the names of those whose text was read.
 */
export function readRecorded(name: string): {
  readonly symbols: readonly SymbolNode[];
  readonly read: readonly string[];
} {
  const folder = path.join(import.meta.dirname, '..', 'fixtures');
  const load = (file: string) =>
    fs.readFileSync(path.join(folder, file), 'utf8');
  const lines = load(`${name}.txt`).split('\n');
  const read: string[] = [];
  const levels: SymbolNode[][] = [[]];
  for (const line of load(`${name}.symbols.txt`).trimEnd().split('\n')) {
    const [, indent = '', kind = '', ...rest] = LINE.exec(line) ?? [];
    const [startLine = 0, from, endLine = 0, to] = rest.slice(0, 4).map(Number);
    const symbol = rest[4] ?? '';
    const depth = indent.length / 2;
    const children: SymbolNode[] = [];
    levels[depth]!.push({
      ...{ kind: KINDS[kind]!, name: symbol, startLine, endLine, children },
      readText: () => {
        read.push(symbol);
        const own = lines.slice(startLine, endLine + 1);
        own.push(own.pop()!.slice(0, to));
        return [own[0]!.slice(from), ...own.slice(1)].join('\n');
      },
    });
    levels[depth + 1] = children;
  }
  return { symbols: levels[0]!, read };
}

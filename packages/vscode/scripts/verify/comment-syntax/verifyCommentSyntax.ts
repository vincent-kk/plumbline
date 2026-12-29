// Checks the default of `plumbline.pullRequest.commentSyntax` against the tools of the languages: no code may be told as
// a comment.
// Usage: pnpm run vscode verify:comment-syntax --language Go --folder <sources> [--files 400]
// Go, Python and "C and C++" are compared token by token with `go/scanner`, `tokenize` and the raw tokens of clang. For
// Rust and Swift the comments are made blank, and the compiler must then print the same tree with the same places. The
// comments that Rust and Swift give to the compiler as documentation are left as they are. The files are taken evenly
// from all that the folder has. It prints numbers, and the first lines that are wrong.
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { CommentSyntax } from '@plumbline/core/src/features/pull-request/diff/types/commentSyntax';
import { lineStartsOf } from '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/lineStartsOf';
import { readBySyntax } from '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/syntax/readBySyntax';
import { REFERENCES } from './readReference';
import { hasTree, readTree } from './readTree';

const option = (name: string, fallback: string) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? '');
};
const language = option('language', '');
const folder = path.resolve(option('folder', '.'));
const most = Number(option('files', '400'));
const SHOWN = 20;
/** Given to the compiler as attributes of the code. */
const DOCUMENTATION = /^(\/\/[/!]|\/\*[*!])/;

const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const properties: Record<string, { default: Record<string, CommentSyntax> }> =
  Object.assign(
    {},
    ...manifest.contributes.configuration.map(
      (group: { properties: object }) => group.properties,
    ),
  );
const syntax =
  properties['plumbline.pullRequest.commentSyntax']?.default[language];
const reference = REFERENCES[language];
if (
  syntax === undefined ||
  !(most >= 1) ||
  !(reference !== undefined || hasTree(language))
) {
  throw new Error(
    `--language is one of ${[...Object.keys(REFERENCES), 'Rust', 'Swift'].join(', ')}, and --files is 1 or more`,
  );
}

/** Lists the files of the language in a folder; one that may not be read is left out. */
const filesIn = (place: string): string[] => {
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(place, { withFileTypes: true });
  } catch {
    skipped.push(place);
  }
  return entries.flatMap((entry) => {
    const name = path.join(place, entry.name);
    const isWanted =
      entry.isFile() && syntax.endings.some((one) => name.endsWith(one));
    return entry.isDirectory() ? filesIn(name) : isWanted ? [name] : [];
  });
};
const skipped: string[] = [];
const all = filesIn(folder).sort();
const step = Math.max(1, all.length / most);
const names = Array.from(
  { length: Math.min(most, all.length) },
  (_, at) => all[Math.floor(at * step)]!,
);
const texts = names.map((name) => fs.readFileSync(name));

const count = { files: names.length, unread: 0, notJudged: 0, compared: 0 };
const total = {
  ...{ lines: 0, comments: 0 },
  /** Lines of code of which nothing is said to be code: these would be hidden. */
  wrongLines: 0,
  /** Other places in tokens that are not said to be code. Their line is shown all the same. */
  places: 0,
  /** Comments that are said to be code, in whole or in part, which are only shown. */
  missedComments: 0,
};
const wrong: string[] = [];
const say = (name: string, line: number, text: string) => {
  if (wrong.length < SHOWN) {
    wrong.push(`${path.relative(folder, name)}:${line}: ${text.slice(0, 100)}`);
  }
};

/** Gives the place in bytes of each place in a text. */
const bytesOf = (text: string) => {
  const places = new Uint32Array(text.length + 1);
  let bytes = 0;
  for (let at = 0; at < text.length; at += 1) {
    places[at] = bytes;
    const code = text.charCodeAt(at);
    // Each half of a pair counts for two of its four bytes.
    const isHalf = code >= 0xd800 && code <= 0xdfff;
    bytes += code < 0x80 ? 1 : code < 0x800 || isHalf ? 2 : 3;
  }
  places[text.length] = bytes;
  return places;
};

const references = reference?.(names, texts);
names.forEach((name, at) => {
  const content = texts[at]!;
  const text = content.toString();
  const known = references?.[at];
  if (known?.failed || !Buffer.from(text).equals(content)) {
    count.unread += 1;
    return;
  }
  const reading = readBySyntax(text, syntax);
  if (reading === undefined) {
    count.notJudged += 1;
    return;
  }
  const places = bytesOf(text);
  total.lines += text.split('\n').length;
  total.comments += reading.comments.length;
  if (known === undefined) {
    const blank = Buffer.from(content);
    for (const { start, end } of reading.comments) {
      if (!DOCUMENTATION.test(text.slice(start, end))) {
        for (let byte = places[start]!; byte < places[end]!; byte += 1) {
          blank[byte] = blank[byte] === 10 ? 10 : 32;
        }
      }
    }
    const before = readTree(language, content);
    if (before === undefined) {
      count.unread += 1;
      return;
    }
    count.compared += 1;
    if (before !== readTree(language, blank)) {
      total.wrongLines += 1;
      say(name, 0, 'another tree');
    }
    return;
  }
  count.compared += 1;
  /** Which bytes are said to be code. */
  const isCode = new Uint8Array(content.length + 1);
  reading.spans.forEach(({ start, end }) =>
    isCode.fill(1, places[start], places[end]),
  );
  const lines = lineStartsOf(content.toString('latin1'));
  const isTold = lines.map((start, line) =>
    isCode.subarray(start, lines[line + 1]).includes(1),
  );
  const marked = new Set<number>();
  for (const [start, end] of known.tokens) {
    if (!isCode.subarray(start, end).includes(0)) {
      continue;
    }
    total.places += 1;
    let line = lines.findLastIndex((one) => one <= start);
    for (; (lines[line] ?? Infinity) < end; line += 1) {
      if (!isTold[line] && !marked.has(line)) {
        marked.add(line);
        say(name, line + 1, text.split('\n')[line] ?? '');
      }
    }
  }
  total.wrongLines += marked.size;
  total.missedComments += known.comments.filter(([start, end]) =>
    isCode.subarray(start, end).includes(1),
  ).length;
});
console.log(
  JSON.stringify({ language, ...count, ...total, skipped: skipped.length }),
);
wrong.forEach((line) => console.log(line));
const isSound = wrong.length === 0 && count.compared > 0;
console.log(isSound ? 'COMMENT_SYNTAX_OK' : 'COMMENT_SYNTAX_FAILED');
process.exitCode = isSound ? 0 : 1;

import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as ts from 'typescript';
import { gitPath } from './gitPath';

const ROOT = path.resolve(__dirname, '../../..');

/**
 * They build an expression of what the user wrote, which nobody can time before. It is run with a time limit instead, and
 * the tests of the search and of the thread of the compiler hold that. `toCommentSyntax` only builds and runs none.
 */
const ENDED_BY_TIME: readonly string[] = [
  'src/apps/graph/host/lib/search/patternOf.ts',
  'src/apps/pull-request/diff/lib/comments/toCommentSyntax.ts',
  'src/apps/pull-request/diff/lib/comments/compiler/syntax/createFinder.ts',
  'src/apps/pull-request/diff/lib/comments/compiler/syntax/readBySyntax.ts',
  'src/apps/pull-request/diff/lib/comments/compiler/syntax/syntaxRules.ts',
];

/** A regular expression of the product. */
export interface ProductPattern {
  readonly source: string;
  readonly flags: string;
  /** The file, and the line where the source tells it. */
  readonly at: string;
}

const files = () =>
  fs
    .readdirSync(path.join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ts') && !file.includes('__tests__'))
    .map((file) => gitPath(path.join('src', file)));

/** Reads the literals of a file, and counts the expressions it builds of texts. */
function patternsOf(file: string) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const literals: ProductPattern[] = [];
  let built = 0;
  const visit = (node: ts.Node) => {
    if (ts.isRegularExpressionLiteral(node)) {
      const end = node.text.lastIndexOf('/');
      const { line } = tree.getLineAndCharacterOfPosition(node.getStart());
      literals.push({
        ...{ source: node.text.slice(1, end), flags: node.text.slice(end + 1) },
        at: `${file}:${line + 1}`,
      });
    }
    const isBuilt =
      (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
      node.expression.getText() === 'RegExp';
    built += isBuilt ? 1 : 0;
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return { file, literals, built };
}

/**
 * Lists every regular expression of the product. One that a file builds of texts is caught while
 * the file is loaded.
 * @throws When a file builds more than are caught, as inside a function, unless its expressions are ended by
 *   time.
 */
export async function productPatterns(): Promise<ProductPattern[]> {
  const read = files().map(patternsOf);
  const own = globalThis.RegExp;
  const found = read.flatMap(({ literals }) => literals);
  const building = read.filter(
    ({ built, file }) => built > 0 && !ENDED_BY_TIME.includes(file),
  );
  for (const { file, built } of building) {
    const caught: ProductPattern[] = [];
    globalThis.RegExp = new Proxy(own, {
      construct: (target, [source, flags]: [string, string?]) => {
        const made = new target(source, flags);
        caught.push({ source: made.source, flags: made.flags, at: file });
        return made;
      },
    });
    try {
      await import(pathToFileURL(path.join(ROOT, file)).href);
    } finally {
      globalThis.RegExp = own;
    }
    if (caught.length < built) {
      throw new Error(`${file} builds an expression that cannot be timed`);
    }
    found.push(...caught);
  }
  return found;
}

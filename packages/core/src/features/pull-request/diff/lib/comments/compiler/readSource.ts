import * as ts from 'typescript';
import type {
  SourceReading,
  SourceText,
  Span,
} from '#core/features/pull-request/diff/types/sourceText';
import { COMMENT } from './commentPattern';

const OPTIONS: ts.CreateSourceFileOptions = {
  languageVersion: ts.ScriptTarget.Latest,
  // Else the words of a documentation comment would be nodes like those of the code.
  jsDocParsingMode: ts.JSDocParsingMode.ParseNone,
};
/** The compiler ends a line there, VS Code does or can be told to, and git does not: their numbers of lines differ. */
const ODD_LINE_END = /\r(?!\n)|[\u2028\u2029]/;

/** The compiler takes them for space; an engine finds an error there. */
const ODD_SPACE = /[\u0085\u200b]/;

/**
 * Tells whether a token is read otherwise by an engine, or not told by the compiler: the beginning of a comment as in
 * HTML; the line in the end tag of JSX with a comment right after it, which the compiler leaves out of its list; and a
 * line after a word that is a name in a script and an operator in a module.
 */
const isAmbiguous = (node: ts.Node, text: string, before?: ts.Node) =>
  (node.kind === ts.SyntaxKind.LessThanToken &&
    ['<!--', '<//'].some((one) => text.startsWith(one, node.end - 1))) ||
  // `/=` too, with which a regular expression can begin.
  ((node.kind === ts.SyntaxKind.SlashToken ||
    node.kind === ts.SyntaxKind.SlashEqualsToken) &&
    before !== undefined &&
    ts.isIdentifier(before) &&
    before.text === 'await');

/** Tells whether the parser found no error. It keeps them where its types do not say so. */
const isSound = (source: ts.SourceFile): boolean =>
  'parseDiagnostics' in source &&
  Array.isArray(source.parseDiagnostics) &&
  source.parseDiagnostics.length === 0;

/** Lists the nodes that hold no others, which are the tokens. */
function tokensOf(source: ts.SourceFile): ts.Node[] {
  const found: ts.Node[] = [];
  const visit = (node: ts.Node) => {
    const children = node.getChildren(source);
    if (children.length === 0) {
      found.push(node);
    }
    children.forEach(visit);
  };
  visit(source);
  return found;
}

/**
 * Tells the code of a text from its comments by the parser of the compiler, which alone knows a regular expression from
 * a division, and the text of a template or of JSX from a comment.
 * @returns Nothing for a text with an error in its syntax, whose lines git and VS Code count differently, or that an
 *   engine can read otherwise.
 */
export function readSource({
  name,
  text,
}: SourceText): SourceReading | undefined {
  const source = ts.createSourceFile(name, text, OPTIONS);
  if (ODD_LINE_END.test(text) || !isSound(source)) {
    return undefined;
  }
  const spans: Span[] = [];
  const comments: Span[] = [];
  const verbatim: Span[] = [];
  let end = 0;
  let isSure = true;
  const add = (start: number, next: number) => {
    const between = text.slice(end, start);
    isSure &&= !ODD_SPACE.test(between.replace(COMMENT, ''));
    for (const { 0: comment, index } of between.matchAll(COMMENT)) {
      const at = end + index;
      comments.push({ start: at, end: at + comment.length });
    }
    if (next > start) {
      spans.push({ start, end: next });
    }
    end = next;
  };
  const first = ts.getShebang(text);
  if (first !== undefined) {
    add(0, first.length);
    verbatim.push({ start: 0, end: first.length });
  }
  let before: ts.Node | undefined;
  for (const node of tokensOf(source)) {
    isSure &&= !isAmbiguous(node, text, before);
    before = node;
    // The space around the text of JSX can be shown, so it is code.
    const isText = node.kind === ts.SyntaxKind.JsxText;
    add(isText ? node.pos : node.getStart(source), node.end);
    if (isText) {
      verbatim.push({ start: node.pos, end: node.end });
    }
  }
  return isSure ? { spans, comments, verbatim } : undefined;
}

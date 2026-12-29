import * as ts from 'typescript';

/** What the compiler reads in the comments between two tokens; both are empty when there is nothing. */
export interface CommentTags {
  /** Every tag in its order, with its type and its name but without the words for people behind them. */
  readonly tags: string;
  /** The names that links lead to, in their order. Each counts as a use of what has the name. */
  readonly names: string;
}

const NOTHING: CommentTags = { tags: '', names: '' };
/** A declaration for the comments to belong to. */
const OWNER = '\nlet a;';
/**
 * What can stand before them. Some declarations have every comment from the token before, and the others only those that
 * come after the end of its line.
 */
const BEFORE = ['', ';'];
const LINE_START = /\n[^\S\n]*\*?/g;
const SPACE = /\s+/g;
/** Every word that can be a tag, since the compiler leaves out one that stands where it must not. */
const TAG_WORD = /(?<!\{)@[\w$]+/g;
/** The space within a text is a part of it. */
const QUOTE = /["'`]/;

const isTag = (node: ts.Node): node is ts.JSDocTag =>
  node.kind >= ts.SyntaxKind.FirstJSDocTagNode &&
  node.kind <= ts.SyntaxKind.LastJSDocTagNode;
/** Tells what of a tag is only read by people. */
const isForPeople = (node: ts.Node) =>
  node.kind === ts.SyntaxKind.JSDocText || ts.isJSDocLinkLike(node);

/** Lists all that is in a node, itself among it. */
const within = (node: ts.Node): ts.Node[] => {
  const found = [node];
  ts.forEachChild(node, (one) => void found.push(...within(one)));
  return found;
};

/** Lists what the compiler finds wrong in the comments of a text. It keeps them where its types do not say so. */
const errorsOf = (source: ts.SourceFile): number[] =>
  'jsDocDiagnostics' in source && Array.isArray(source.jsDocDiagnostics)
    ? source.jsDocDiagnostics.map(({ code }: ts.Diagnostic) => code)
    : [];

/** Gives a tag up to where its words for people begin, or another tag that belongs to it. */
function headOf(tag: ts.JSDocTag, { text }: ts.SourceFile): string {
  let { end } = tag.tagName;
  let isList = false;
  const visit = (node: ts.Node): void => {
    if (ts.isJSDocTypeLiteral(node)) {
      isList ||= node.isArrayType;
    } else if (
      ts.isJSDocTypeExpression(node) &&
      ts.isJSDocTypeLiteral(node.type)
    ) {
      visit(node.type);
    } else if (!ts.isJSDocSignature(node) && !isForPeople(node)) {
      end = Math.max(end, node.end);
    }
  };
  ts.forEachChild(tag, visit);
  const head = text.slice(tag.tagName.pos, end);
  return `${isList} ${QUOTE.test(head) ? head : head.replace(LINE_START, ' ').replace(SPACE, ' ')}`;
}

/** Reads the comments as they belong to a declaration behind some text. */
function readBehind(before: string, comments: string): CommentTags {
  const options = {
    languageVersion: ts.ScriptTarget.Latest,
    jsDocParsingMode: ts.JSDocParsingMode.ParseAll,
  };
  const text = before + comments + OWNER;
  const source = ts.createSourceFile('a.js', text, options, true);
  const owner = source.statements.at(-1);
  const documents = owner?.getChildren(source).filter(ts.isJSDoc) ?? [];
  // Only the last of several counts, so it matters in which of them a tag is.
  const words = documents.map(
    ({ pos, end }) => source.text.slice(pos, end).match(TAG_WORD) ?? [],
  );
  const tags = documents.map((one, at) => [
    ...(words[at] ?? []),
    ...within(one)
      .filter(isTag)
      .map((tag) => headOf(tag, source)),
  ]);
  const names = documents
    .flatMap(within)
    .filter((one) => ts.isJSDocLinkLike(one) || ts.isJSDocSeeTag(one))
    .map((one) => {
      const where = isTag(one.parent) ? one.parent.tagName.text : '';
      return `${where} ${one.name?.getText(source)}`;
    });
  return {
    tags: tags.some((all) => all.length > 0)
      ? JSON.stringify([tags, errorsOf(source)])
      : '',
    // The tags around a link, and the comment that they are in, decide whether its name counts as used, also in
    // TypeScript.
    names: names.length > 0 ? JSON.stringify([words, names]) : '',
  };
}

/**
 * Reads what the compiler takes from the comments between two tokens.
 * @param comments - Only space and comments.
 */
export function readTags(comments: string): CommentTags {
  if (!comments.includes('@')) {
    return NOTHING;
  }
  const [all, behind] = BEFORE.map((before) => readBehind(before, comments));
  const both = (key: keyof CommentTags) =>
    all?.[key] === '' ? '' : `${all?.[key]}\n\n${behind?.[key]}`;
  return { tags: both('tags'), names: both('names') };
}

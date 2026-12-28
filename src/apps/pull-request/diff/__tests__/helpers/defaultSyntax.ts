import * as fs from 'node:fs';
import * as path from 'node:path';
import type { CommentSyntax } from '../../types/commentSyntax';

const manifest = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, '../../../../../../package.json'),
    'utf8',
  ),
);
const properties = Object.assign(
  {},
  ...manifest.contributes.configuration.map(
    (group: { properties: object }) => group.properties,
  ),
);

/** The default of `plumbline.pullRequest.commentSyntax`, by the names of the languages. */
export const DEFAULT_SYNTAX: ReadonlyMap<string, CommentSyntax> = new Map(
  Object.entries<CommentSyntax>(
    properties['plumbline.pullRequest.commentSyntax'].default,
  ),
);

/** Gives one of them. */
export const syntaxFor = (language: string): CommentSyntax => {
  const syntax = DEFAULT_SYNTAX.get(language);
  if (syntax === undefined) {
    throw new Error(`no ${language}`);
  }
  return syntax;
};

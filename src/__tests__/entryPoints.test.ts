// filid:contract AC-src-entry-points
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { gitPath } from './helpers/gitPath';
import tsconfig from '../../tsconfig.json';

const ROOT = path.resolve(__dirname, '../..');

/** The names a file takes from another file or passes on from it. */
interface Use {
  readonly user: string;
  readonly target: string;
  readonly names: readonly string[];
  /** What they are called afterwards; the same names in an import without `as`. */
  readonly given: readonly string[];
}

const PRODUCT = fs
  .readdirSync(path.join(ROOT, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts') && !file.includes('__tests__'))
  .map((file) => gitPath(path.join('src', file)));

/** The file an import names, from the root; a package keeps its name. */
const targetOf = (user: string, specifier: string): string => {
  const alias = Object.entries(tsconfig.compilerOptions.paths).find(([name]) =>
    specifier.startsWith(name.replace('*', '')),
  );
  const file = alias
    ? path.normalize(
        specifier.replace(
          alias[0].replace('*', ''),
          alias[1][0]!.replace('*', ''),
        ),
      )
    : path.join(path.dirname(user), specifier);
  const folder = path.join(file, 'index.ts');
  return gitPath(
    fs.existsSync(path.join(ROOT, folder)) ? folder : `${file}.ts`,
  );
};

/** Every import and re-export of a file; `*` stands for a whole module. */
const usesOf = (user: string): Use[] =>
  ts
    .createSourceFile(
      user,
      fs.readFileSync(path.join(ROOT, user), 'utf8'),
      ts.ScriptTarget.Latest,
    )
    .statements.flatMap((statement) => {
      const isImport = ts.isImportDeclaration(statement);
      if (!isImport && !ts.isExportDeclaration(statement)) {
        return [];
      }
      const { moduleSpecifier } = statement;
      if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) {
        return [];
      }
      const list = isImport
        ? statement.importClause?.namedBindings
        : statement.exportClause;
      const names =
        list !== undefined &&
        (ts.isNamedImports(list) || ts.isNamedExports(list))
          ? list.elements.map(({ name, propertyName }) => ({
              own: (propertyName ?? name).text,
              given: name.text,
            }))
          : [{ own: '*', given: '*' }];
      const target = targetOf(user, moduleSpecifier.text);
      return [
        {
          user,
          target,
          names: names.map(({ own }) => own),
          given: names.map(({ given }) => given),
        },
      ];
    });

const uses = PRODUCT.map((file) => ({ file, uses: usesOf(file) }));
const entryPoints = uses.filter(({ file }) =>
  /^src\/(?:tools|apps)\/.*\/index\.ts$/.test(file),
);

describe('the entry points', () => {
  it('are found, with the users of their names', () => {
    expect(entryPoints.map(({ file }) => file)).toContain(
      'src/tools/git/index.ts',
    );
  });

  it('export only what product code outside their module uses', () => {
    const unused = entryPoints.flatMap(({ file, uses: exported }) => {
      const inside = `${path.dirname(file)}/`;
      const used = new Set(
        uses
          .filter((other) => !other.file.startsWith(inside))
          .flatMap((other) => other.uses)
          .filter(({ target }) => target === file)
          .flatMap(({ names }) => names),
      );
      return exported
        .flatMap(({ given }) => given)
        .filter((name) => !used.has(name))
        .map((name) => `${file}#${name}`);
    });
    expect(unused).toEqual([]);
  });
});

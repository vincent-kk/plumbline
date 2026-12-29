// filid:contract AC-scripts-entry-points
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { productFiles, ROOT } from './helpers/productFiles';

/** The names a file takes from another file or passes on from it. */
interface Use {
  readonly user: string;
  readonly target: string;
  readonly names: readonly string[];
  /** What they are called afterwards; the same names in an import without `as`. */
  readonly given: readonly string[];
}

/** The files that a package names, by the name that an import has for each. */
type Names = Readonly<Record<string, string>>;

const CORE = '@plumbline/core';
/** The pattern of core for tests and scripts, which lint refuses in product code. */
const EVERY_FILE = './src/*';
const manifestOf = (
  name: string,
): { imports: Names; exports?: Names; scripts: Names } =>
  JSON.parse(
    fs.readFileSync(path.join(ROOT, 'packages', name, 'package.json'), 'utf8'),
  );
const PACKAGES = fs
  .readdirSync(path.join(ROOT, 'packages'))
  .filter((name) =>
    fs.existsSync(path.join(ROOT, 'packages', name, 'package.json')),
  );
const IMPORTS = new Map(
  PACKAGES.map((name) => [name, manifestOf(name).imports]),
);
const EXPORTS = manifestOf('core').exports ?? {};
const packageOf = (file: string) => file.split('/')[1]!;

/** Finds a name as Node does: one that is listed comes before a pattern. */
const fileOf = (names: Names, asked: string): string | undefined => {
  const pattern = Object.keys(names).find(
    (name) => name.endsWith('*') && asked.startsWith(name.slice(0, -1)),
  );
  return (
    names[asked] ??
    (pattern && names[pattern]!.replace('*', asked.slice(pattern.length - 1)))
  );
};

/** The file an import names, from the top of the repository; the package of somebody else keeps its name. */
const targetOf = (user: string, specifier: string): string => {
  const own = packageOf(user);
  if (specifier.startsWith('.')) {
    const file = path.posix.join(path.posix.dirname(user), specifier);
    const folder = `${file}/index.ts`;
    return fs.existsSync(path.join(ROOT, folder)) ? folder : `${file}.ts`;
  }
  const isOfCore = specifier.startsWith(`${CORE}/`);
  const file = isOfCore
    ? fileOf(EXPORTS, specifier.replace(CORE, '.'))
    : fileOf(IMPORTS.get(own)!, specifier);
  return file === undefined
    ? specifier
    : path.posix.join('packages', isOfCore ? 'core' : own, file);
};

const PRODUCT = productFiles();

/** Every import and re-export of a file; `*` stands for a whole module. */
const usesOf = ({ file: user, text }: (typeof PRODUCT)[number]): Use[] =>
  ts
    .createSourceFile(user, text, ts.ScriptTarget.Latest)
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

const uses = PRODUCT.map((one) => ({ file: one.file, uses: usesOf(one) }));
const entryPoints = uses.filter(({ file }) =>
  /^packages\/\w+\/src\/(?:tools|features)\/.*\/index\.ts$/.test(file),
);

describe('the entry points', () => {
  it('are found, with the users of their names', () => {
    expect(entryPoints.map(({ file }) => file)).toContain(
      'packages/core/src/tools/git/index.ts',
    );
    expect(entryPoints.map(({ file }) => file)).toContain(
      'packages/vscode/src/features/graph/index.ts',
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

  it('have a name in the manifest of their package, by which a folder is found at all', () => {
    const nameless = entryPoints
      .map(({ file }) => file)
      .filter((file) => {
        const own = packageOf(file);
        const names = Object.values(IMPORTS.get(own)!);
        return !names.includes(file.replace(`packages/${own}`, '.'));
      });
    expect(nameless).toEqual([]);
  });

  it('are what core gives out, and each of them is used by a product', () => {
    const wanted = new Set(
      uses
        .filter(({ file }) => packageOf(file) !== 'core')
        .flatMap((one) => one.uses)
        .map(({ target }) => target),
    );
    const listed = Object.entries(EXPORTS)
      .filter(([name]) => name !== EVERY_FILE)
      .map(([, file]) => path.posix.join('packages/core', file));
    expect(listed.length).toBeGreaterThan(10);
    expect(listed.filter((file) => !wanted.has(file))).toEqual([]);
  });

  it('are found from every import, so that none is left out of this', () => {
    const lost = uses
      .flatMap((one) => one.uses)
      .filter(({ target }) => target.startsWith('packages/'))
      .filter(({ target }) => !fs.existsSync(path.join(ROOT, target)));
    expect(lost.map(({ user, target }) => `${user} ${target}`)).toEqual([]);
  });
});

// filid:contract AC-scripts-entry-points
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { PACKAGES, productFiles, ROOT } from './helpers/productFiles';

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

/** An import of a package of ours, with its folder in `packages` and what it is asked for. */
const OURS = /^@plumbline\/(\w+)\/(.*)$/;
/** The pattern of these packages for tests and scripts, which lint refuses in product code. */
const EVERY_FILE = './src/*';
const manifestOf = (
  folder: string,
): { imports: Names; exports?: Names; scripts: Names } =>
  JSON.parse(fs.readFileSync(path.join(ROOT, folder, 'package.json'), 'utf8'));
const IMPORTS = new Map(
  PACKAGES.map((folder) => [folder, manifestOf(folder).imports]),
);
const EXPORTS = new Map(
  PACKAGES.flatMap((folder) => {
    const { exports } = manifestOf(folder);
    return exports === undefined ? [] : [[folder, exports] as const];
  }),
);
/** The folder of the package that a file is in, from the top. */
const packageOf = (file: string) => file.split('/').slice(0, 2).join('/');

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
  const [, name, asked] = OURS.exec(specifier) ?? [];
  const folder = name === undefined ? own : `packages/${name}`;
  const file =
    name === undefined
      ? fileOf(IMPORTS.get(own)!, specifier)
      : fileOf(EXPORTS.get(folder) ?? {}, `./${asked}`);
  return file === undefined ? specifier : path.posix.join(folder, file);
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
  /^(?:apps\/\w+\/src\/(?:tools|features)|packages\/\w+\/src)\/.*\/index\.ts$/.test(
    file,
  ),
);

describe('the entry points', () => {
  it('are found, with the users of their names', () => {
    expect(entryPoints.map(({ file }) => file)).toContain(
      'packages/tools/src/git/index.ts',
    );
    expect(entryPoints.map(({ file }) => file)).toContain(
      'apps/vscode/src/features/graph/index.ts',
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
        return !names.includes(file.replace(own, '.'));
      });
    expect(nameless).toEqual([]);
  });

  it('are what a package gives out, and each of them is used by another one', () => {
    const wanted = new Set(
      uses.flatMap((one) =>
        one.uses
          .map(({ target }) => target)
          .filter((target) => packageOf(target) !== packageOf(one.file)),
      ),
    );
    const listed = [...EXPORTS].flatMap(([folder, names]) =>
      Object.entries(names)
        .filter(([name]) => name !== EVERY_FILE)
        .map(([, file]) => path.posix.join(folder, file)),
    );
    expect(listed.length).toBeGreaterThan(10);
    expect(listed.filter((file) => !wanted.has(file))).toEqual([]);
  });

  it('are found from every import, so that none is left out of this', () => {
    const lost = uses
      .flatMap((one) => one.uses)
      .filter(({ target }) => PACKAGES.includes(packageOf(target)))
      .filter(({ target }) => !fs.existsSync(path.join(ROOT, target)));
    expect(lost.map(({ user, target }) => `${user} ${target}`)).toEqual([]);
  });
});

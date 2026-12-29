import { builtinModules } from 'node:module';

const BUILT_IN = new Set(
  builtinModules.flatMap((name) => [name, `node:${name}`]),
);
/** The name of a package at the start of an import, or behind the last `node_modules` of a path. */
const PACKAGE = /^(?:@[^/]+\/)?[^/]+/;
const packageOf = (text) => PACKAGE.exec(text)?.[0] ?? text;

/**
 * Finds what the bundle and `dependencies` do not agree on. Each would be seen only by who installs the program: a package that is
 * missing there, one that is hidden in the bundle, or one that is installed for nothing.
 * @param metafile - What esbuild tells of the bundle.
 * @param manifest - The `package.json` of the program.
 * @returns A sentence for each fault.
 */
export function faultsOf(metafile, { dependencies = {} }) {
  const outputs = Object.values(metafile.outputs);
  const outside = new Set(
    outputs
      .flatMap(({ imports }) => imports)
      .filter(({ external, path }) => external && !BUILT_IN.has(path))
      .map(({ path }) => packageOf(path)),
  );
  const inside = new Set(
    Object.keys(metafile.inputs)
      .filter((file) => file.includes('node_modules/'))
      .map((file) => packageOf(file.split('node_modules/').at(-1))),
  );
  const declared = Object.keys(dependencies);
  return [
    ...[...outside]
      .filter((name) => !declared.includes(name))
      .map((name) => `${name} is imported, but is not in "dependencies".`),
    ...[...inside].map(
      (name) =>
        `${name} is in the bundle. Add it to "dependencies", so that npm installs it.`,
    ),
    ...declared
      .filter((name) => !outside.has(name))
      .map((name) => `${name} is in "dependencies", but nothing imports it.`),
  ];
}

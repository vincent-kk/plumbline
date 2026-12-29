import * as fs from 'node:fs';
import * as path from 'node:path';
import { ROOT } from '../paths.mjs';

const CORE = path.join(ROOT, '../../packages/core/src');
/** The files of the product that others take the place of, by the name of the file that does. */
const REPLACED = {
  'fileScheme.ts': path.join(CORE, 'tools/repo/constants/fileScheme.ts'),
  'blobId.ts': path.join(CORE, 'tools/git/lib/objects/blobId.ts'),
};
export const SHIMS = path.join(ROOT, 'scripts/preview/app/shims');
const NODE_STUB = 'node-stub';
/** Marks a question of the plugin itself, which it must not answer. */
const IS_LOOKING = Symbol('is looking');

const exportsOf = (file) =>
  [
    ...fs
      .readFileSync(file, 'utf8')
      .matchAll(/^export (?:const|function) (\w+)/gm),
  ]
    .map(([, name]) => name)
    .sort()
    .join();

/**
 * The esbuild plugin of the four differences between the product's code and the preview's:
 * files have the scheme of the preview's folder, no content of a file has an id, Node modules are
 * empty, and `Buffer` is a package (which the build injects). `assertBundle` proves that no empty
 * module is used, and that each file was replaced.
 */
export const replaceForBrowser = {
  name: 'replace-for-browser',
  setup(build) {
    for (const [name, own] of Object.entries(REPLACED)) {
      const shim = path.join(SHIMS, name);
      if (exportsOf(own) !== exportsOf(shim)) {
        throw new Error(`${shim} must export the same names as ${own}`);
      }
    }
    build.onResolve(
      { filter: /\/(?:fileScheme|blobId)$/ },
      async ({ importer, kind, path: asked, pluginData, resolveDir }) => {
        if (pluginData === IS_LOOKING) {
          return undefined;
        }
        const looking = { importer, kind, resolveDir, pluginData: IS_LOOKING };
        const found = await build.resolve(asked, looking);
        // By its whole path, so that no other file of the same name is replaced.
        const [name] =
          Object.entries(REPLACED).find(([, own]) => own === found.path) ?? [];
        return name === undefined
          ? undefined
          : { path: path.join(SHIMS, name) };
      },
    );
    build.onResolve({ filter: /^node:/ }, (asked) => ({
      path: asked.path,
      namespace: NODE_STUB,
      sideEffects: false,
    }));
    build.onLoad({ filter: /.*/, namespace: NODE_STUB }, () => ({
      contents: 'module.exports = {};',
      loader: 'js',
    }));
  },
};

/**
 * Checks the preview's bundle.
 *
 * @param metafile - What esbuild says of it.
 * @param names - The files that have to be in it in the place of the product's, by the names of `app/shims`.
 * @throws When code of a Node module is reached, which would do nothing there, or when it
 *   imports anything but `vscode`, or when a file that has to be replaced was not.
 */
export function assertBundle(metafile, names = Object.keys(REPLACED)) {
  // esbuild names its files with `/` on every system.
  const isIn = (file) =>
    path.relative(ROOT, file).split(path.sep).join('/') in metafile.inputs;
  for (const [name, own] of Object.entries(REPLACED)) {
    const isMissing = names.includes(name) && !isIn(path.join(SHIMS, name));
    if (isIn(own) || isMissing) {
      throw new Error(`${own} was not replaced`);
    }
  }
  for (const { inputs, imports } of Object.values(metafile.outputs)) {
    const used = Object.entries(inputs)
      .filter(([name]) => name.startsWith(`${NODE_STUB}:`))
      .filter(([, { bytesInOutput }]) => bytesInOutput > 0)
      .map(([name]) => name.slice(NODE_STUB.length + 1));
    const outside = imports
      .filter(({ external, path: name }) => external && name !== 'vscode')
      .map(({ path: name }) => name);
    if (used.length > 0 || outside.length > 0) {
      throw new Error(
        `the lenses need what a browser has not: ${[...used, ...outside].join(', ')}. Keep Node out of what the blame, the code lenses and Commit Details import, or pass it in.`,
      );
    }
  }
}

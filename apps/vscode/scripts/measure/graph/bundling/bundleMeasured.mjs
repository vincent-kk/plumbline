import * as esbuild from 'esbuild';
import * as path from 'node:path';
import { packagesBeside } from '../../bundling/packagesBeside.mjs';

const ROOT = path.join(import.meta.dirname, '../../../..');

/**
 * Stands in for the modules that only Node or VS Code has. The measured parts import files beside others that use
 * them as they are loaded, but never call one.
 */
const STAND_IN = `
const any = new Proxy(function () {}, {
  get: (_, name) => (name === Symbol.toPrimitive ? () => '' : any),
  apply: () => any,
  construct: () => any,
});
module.exports = Object.create(any);
`;

/**
 * Bundles a script of a measurement with parts of the measured checkout.
 * @param source - The folder of the extension in that checkout.
 * @param options.format - The format of esbuild; `cjs` is for Node, any other for a browser.
 * @param options.measured - The files of the checkout by the names `measured:*` that the script imports.
 * @returns The code.
 */
export async function bundleMeasured(source, entry, { format, measured = {} }) {
  const isNode = format === 'cjs';
  const { outputFiles } = await esbuild.build({
    ...{ absWorkingDir: ROOT, entryPoints: [entry], write: false },
    ...{ bundle: true, target: 'es2022', format },
    platform: isNode ? 'node' : 'browser',
    inject: isNode
      ? []
      : [path.join(ROOT, 'scripts/preview/app/shims/buffer.ts')],
    logLevel: 'warning',
    plugins: [
      packagesBeside(source),
      {
        name: 'measured',
        setup: (build) => {
          build.onResolve({ filter: /^measured:/ }, ({ path: name }) => ({
            path: path.join(source, measured[name]),
          }));
          const missing = isNode ? /^vscode$/ : /^(node:|vscode$)/;
          build.onResolve({ filter: missing }, ({ path: name }) => ({
            path: name,
            namespace: 'empty',
          }));
          build.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({
            contents: STAND_IN,
          }));
        },
      },
    ],
  });
  return outputFiles[0].text;
}

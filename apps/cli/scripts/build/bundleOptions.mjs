/**
 * Gives how the program is bundled: the source of the tools goes in, since npm cannot install a private package, and what
 * `dependencies` names stays out, since whoever starts the program by npm has it installed.
 * @param {{ dependencies?: Record<string, string>, engines: { node: string }, version: string }} manifest - The `package.json`
 *   of the program. Its `engines` begin with the oldest Node that it runs with, as `>=22.21.0`, and no newer syntax is written.
 * @returns {import('esbuild').BuildOptions} All but the entry and the output.
 */
export function bundleOptions({ dependencies = {}, engines, version }) {
  return {
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: engines.node.replace('>=', 'node'),
    external: Object.keys(dependencies),
    define: { PLUMBLINE_VERSION: JSON.stringify(version) },
    banner: { js: '#!/usr/bin/env node' },
    legalComments: 'none',
    logLevel: 'warning',
    metafile: true,
  };
}

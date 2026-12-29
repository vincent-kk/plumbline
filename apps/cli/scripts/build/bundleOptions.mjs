/**
 * Gives how the program is bundled: the source of the tools goes in, since npm cannot install a private package, and what
 * `dependencies` names stays out, since whoever starts the program by npm has it installed.
 * @param {{ dependencies?: Record<string, string>, version: string }} manifest - The `package.json` of the program.
 * @returns {import('esbuild').BuildOptions} All but the entry and the output.
 */
export function bundleOptions({ dependencies = {}, version }) {
  return {
    bundle: true,
    format: 'cjs',
    platform: 'node',
    target: 'node24',
    external: Object.keys(dependencies),
    define: { PLUMBLINE_VERSION: JSON.stringify(version) },
    banner: { js: '#!/usr/bin/env node' },
    legalComments: 'none',
    logLevel: 'warning',
    metafile: true,
  };
}

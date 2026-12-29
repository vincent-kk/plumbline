import * as path from 'node:path';

const CORE = /^@plumbline\/core\//;
/** Marks a question of the plugin itself, which it must not answer. */
const IS_LOOKING = Symbol('is looking');

/**
 * An esbuild plugin for a measurement of another checkout: its code gets the core that lies beside it. By its name it would
 * find the core of this checkout, and what is measured would be a mixture that nobody notices.
 * @param source - The folder of the extension in the measured checkout.
 */
export const coreBeside = (source) => ({
  name: 'core-beside',
  setup: (build) => {
    build.onResolve({ filter: CORE }, ({ kind, path: asked, pluginData }) =>
      pluginData === IS_LOOKING
        ? undefined
        : // A package finds itself by its own name.
          build.resolve(asked, {
            ...{ kind, pluginData: IS_LOOKING },
            resolveDir: path.join(source, '../../packages/core'),
          }),
    );
  },
});

import * as path from 'node:path';

const OURS = /^@plumbline\/(tools|features)\//;
/** Marks a question of the plugin itself, which it must not answer. */
const IS_LOOKING = Symbol('is looking');

/**
 * An esbuild plugin for a measurement of another checkout: its code gets the tools and features of that checkout. By their names it
 * would find those of this one, and what is measured would be a mixture that nobody notices.
 * @param source - The folder of the extension in the measured checkout.
 */
export const packagesBeside = (source) => ({
  name: 'packages-beside',
  setup: (build) => {
    build.onResolve({ filter: OURS }, ({ kind, path: asked, pluginData }) =>
      pluginData === IS_LOOKING
        ? undefined
        : // A package finds itself by its own name.
          build.resolve(asked, {
            ...{ kind, pluginData: IS_LOOKING },
            resolveDir: path.join(
              source,
              '../../packages',
              OURS.exec(asked)[1],
            ),
          }),
    );
  },
});

import * as fs from 'node:fs';

/**
 * Makes the esbuild plugin that writes the manifest before every build, and that also builds
 * again when only a source of the manifest changes, which the bundle itself does not read.
 *
 * @param entry - The entry point of the build, whose loading carries the watch.
 * @param sources - The files the manifest is made from.
 * @param write - Writes the manifest; when it throws, the build fails with its message.
 */
export const rewriteManifest = (entry, sources, write) => ({
  name: 'rewrite-manifest',
  setup(build) {
    build.onStart(() => void write());
    build.onLoad({ filter: /\.ts$/ }, ({ path }) =>
      path === entry
        ? {
            contents: fs.readFileSync(entry, 'utf8'),
            loader: 'ts',
            watchFiles: [entry, ...sources],
          }
        : undefined,
    );
  },
});

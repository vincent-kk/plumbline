import * as esbuild from 'esbuild';
import * as path from 'node:path';
import { ROOT } from '../paths.mjs';

/**
 * The scripts of the preview's pages, which are the product's with a time that stands still. The product's own shell
 * loads `review.js` from beside the icon font.
 */
const ENTRIES = {
  graphPage: path.join(ROOT, 'scripts/preview/app/graph/page/main.ts'),
  'webview/review': path.join(ROOT, 'scripts/preview/app/review/page/main.ts'),
};

/**
 * Bundles the scripts that the pages of the preview load.
 *
 * @param extension - The folder of the preview's extension.
 * @param onRebuild - When given, they are made again after every change, and this is called.
 * @returns What ends the watching.
 */
export async function buildPages(extension, onRebuild) {
  const context = await esbuild.context({
    absWorkingDir: ROOT,
    entryPoints: ENTRIES,
    outdir: path.join(extension, 'dist'),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    logLevel: 'silent',
    plugins: [
      {
        name: 'tell-of-rebuild',
        setup: (build) =>
          build.onEnd(({ errors }) =>
            onRebuild?.(errors.map(({ text }) => text)),
          ),
      },
    ],
  });
  try {
    await context.rebuild();
    if (onRebuild !== undefined) {
      await context.watch();
      return () => context.dispose();
    }
  } catch (error) {
    await context.dispose();
    throw error;
  }
  await context.dispose();
  return async () => undefined;
}

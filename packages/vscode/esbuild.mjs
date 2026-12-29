import * as esbuild from 'esbuild';
import { copyCompilerLicence } from './scripts/build/copy-compiler-licence.mjs';
import { copyIconFont } from './scripts/build/copy-icon-font.mjs';
import { copyPackageTexts } from './scripts/build/copy-package-texts.mjs';

const production = process.argv.includes('--production');
const watch = process.argv.includes('--watch');

/** @type {import('esbuild').Plugin} */
const esbuildProblemMatcherPlugin = {
  name: 'esbuild-problem-matcher',
  setup(build) {
    build.onStart(() => {
      console.log('[watch] build started');
    });
    build.onEnd((result) => {
      result.errors.forEach(({ text, location }) => {
        console.error(`✘ [ERROR] ${text}`);
        console.error(
          `    ${location.file}:${location.line}:${location.column}:`,
        );
      });
      console.log('[watch] build finished');
    });
  },
};

async function main() {
  copyIconFont('dist');
  copyCompilerLicence('dist');
  copyPackageTexts();
  /** @type {import('esbuild').BuildOptions} */
  const shared = {
    bundle: true,
    minify: production,
    sourcesContent: false,
    logLevel: 'silent',
    plugins: [esbuildProblemMatcherPlugin],
  };
  /** @type {import('esbuild').BuildOptions} */
  const host = {
    ...shared,
    format: 'cjs',
    sourcemap: !production,
    platform: 'node',
    target: 'node20',
  };
  const contexts = await Promise.all([
    esbuild.context({
      ...host,
      entryPoints: ['src/extension/index.ts'],
      outfile: 'dist/extension.js',
      external: ['vscode'],
    }),
    // The compiler is only in this one, which is read when a pull request is compared.
    esbuild.context({
      ...host,
      entryPoints: [
        '@plumbline/core/src/features/pull-request/diff/lib/comments/compiler/thread',
      ],
      outfile: 'dist/comments.js',
    }),
    // The scripts of the pages, each of which a webview runs.
    esbuild.context({
      ...shared,
      entryPoints: {
        graph: 'src/features/graph/view/lib/page/main.ts',
        review: 'src/features/pull-request/view/lib/page/main.ts',
      },
      format: 'iife',
      platform: 'browser',
      target: 'es2022',
      outdir: 'dist/webview',
    }),
  ]);

  for (const context of contexts) {
    if (watch) {
      await context.watch();
    } else {
      await context.rebuild();
      await context.dispose();
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

const esbuild = require('esbuild');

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
  const { copyIconFont } = await import('./scripts/build/copy-icon-font.mjs');
  const { copyCompilerLicence } =
    await import('./scripts/build/copy-compiler-licence.mjs');
  copyIconFont('dist');
  copyCompilerLicence('dist');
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
        'src/apps/pull-request/diff/lib/comments/compiler/thread.ts',
      ],
      outfile: 'dist/comments.js',
    }),
    // The scripts of the pages, each of which a webview runs.
    esbuild.context({
      ...shared,
      entryPoints: {
        graph: 'src/apps/graph/view/lib/page/main.ts',
        review: 'src/apps/pull-request/view/lib/page/main.ts',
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

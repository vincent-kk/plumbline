import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REAL_GRAPH, ROOT } from '../paths.mjs';
import { buildPages } from './buildPages.mjs';
import { makeManifest } from './makeManifest.mjs';
import {
  assertBundle,
  replaceForBrowser,
  SHIMS,
} from './replaceForBrowser.mjs';
import { rewriteManifest } from './rewriteManifest.mjs';
import { writeBuildMark } from './writeBuildMark.mjs';

/** The step of the product's own build. */
const { copyIconFont } = await import(
  pathToFileURL(path.join(ROOT, 'scripts/build/copy-icon-font.mjs'))
);
const APP = path.join(ROOT, 'scripts/preview/app');
const FIXTURES = path.join(ROOT, 'scripts/preview/fixtures');
/** The lines of the generated file that shows whole-file blame of a large one. */
const LARGE_LINES = 50_000;

/** Quiets VS Code: nothing blinks or moves, and as little as possible asks the network. */
const SETTINGS = {
  'chat.disableAIFeatures': true,
  'editor.cursorBlinking': 'solid',
  'editor.minimap.enabled': false,
  'extensions.autoCheckUpdates': false,
  'extensions.ignoreRecommendations': true,
  'telemetry.telemetryLevel': 'off',
  // Dark or light as the browser is, and `check.mjs` asks for dark.
  'window.autoDetectColorScheme': true,
  'workbench.enableExperiments': false,
  'workbench.reduceMotion': 'on',
  'workbench.startupEditor': 'none',
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
};

/** Shows one theme whatever the browser asks for; without one, the preview follows the browser. */
const themeSettings = (theme) =>
  theme === ''
    ? {}
    : { 'window.autoDetectColorScheme': false, 'workbench.colorTheme': theme };

const ENTRY = path.join(APP, 'activate.ts');
/** What the manifest is made from. */
const SOURCES = {
  product: path.join(ROOT, 'package.json'),
  commands: path.join(APP, 'commands.json'),
  colors: path.join(APP, 'gitColors.json'),
  scheme: path.join(SHIMS, 'fileScheme.ts'),
};

function writeManifest({ extension }) {
  const shim = fs.readFileSync(SOURCES.scheme, 'utf8');
  const [, scheme] = /FILE_SCHEME = '(.+)'/.exec(shim) ?? [];
  writeJson(
    path.join(extension, 'package.json'),
    makeManifest(
      readJson(SOURCES.product),
      readJson(SOURCES.commands),
      readJson(SOURCES.colors),
      scheme,
    ),
  );
}

/** Makes everything of the preview's extension and folder but the manifest and the bundle. */
function writeFiles({ extension, workspace }, theme) {
  fs.rmSync(extension, { recursive: true, force: true });
  fs.rmSync(workspace, { recursive: true, force: true });
  fs.cpSync(path.join(ROOT, 'assets'), path.join(extension, 'assets'), {
    recursive: true,
  });
  copyIconFont(path.join(extension, 'dist'));
  if (fs.existsSync(REAL_GRAPH)) {
    fs.copyFileSync(REAL_GRAPH, path.join(extension, 'dist/realGraph.json'));
  }
  fs.cpSync(FIXTURES, workspace, { recursive: true });
  writeJson(path.join(workspace, '.vscode/settings.json'), {
    ...SETTINGS,
    ...themeSettings(theme),
  });
  const plumb = fs.readFileSync(path.join(FIXTURES, 'src/plumb.ts'), 'utf8');
  const filler = Array.from(
    { length: LARGE_LINES - plumb.split('\n').length + 1 },
    (_, at) => `// ${at + 1}`,
  );
  fs.writeFileSync(
    path.join(workspace, 'src/large.ts'),
    `${plumb}${filler.join('\n')}\n`,
  );
  // Methods of 210 lines, whose first line and that of the class stick to the top while their end is in sight.
  const methods = ['measureAll', 'measureAgain', 'compare'].flatMap((name) => [
    `  ${name}(): number {`,
    ...Array.from({ length: 207 }, (_, at) => `    this.leans.push(${at});`),
    ...['    return this.leans.length;', '  }', ''],
  ]);
  fs.writeFileSync(
    path.join(workspace, 'src/survey.ts'),
    [
      ...['export class Survey {', '  readonly leans: number[] = [];', ''],
      ...[...methods.slice(0, -1), '}', ''],
    ].join('\n'),
  );
}

/**
 * Builds the preview's extension and the folder it shows.
 *
 * @param places - Where both go: `SERVED` or `CHECKED`.
 * @param options.onRebuild - When given, the bundle is made again after every change of a source
 *   file, and this is called with its problems.
 * @param options.theme - The id of a theme of VS Code to show everything in.
 * @returns What ends the watching.
 * @throws When the first bundle fails or needs anything a browser has not.
 */
export async function buildPreview(places, { onRebuild, theme = '' } = {}) {
  writeFiles(places, theme);
  const stopPage = await buildPages(
    places.extension,
    onRebuild &&
      ((problems) => {
        if (problems.length > 0) {
          onRebuild(problems);
        } else {
          writeBuildMark(places, Date.now());
        }
      }),
  );
  let isFirst = true;
  let isWatching = false;
  const context = await esbuild.context({
    absWorkingDir: ROOT,
    entryPoints: [ENTRY],
    outfile: path.join(places.extension, 'dist/preview.js'),
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    external: ['vscode'],
    inject: [path.join(SHIMS, 'buffer.ts')],
    define: { HAS_REAL_GRAPH: String(fs.existsSync(REAL_GRAPH)) },
    metafile: true,
    logLevel: 'silent',
    plugins: [
      replaceForBrowser,
      rewriteManifest(ENTRY, Object.values(SOURCES), () =>
        writeManifest(places),
      ),
      {
        name: 'check-bundle',
        setup: (build) =>
          build.onEnd(({ errors, metafile }) => {
            let problems = errors.map(({ text }) => text);
            try {
              assertBundle(metafile ?? { inputs: {}, outputs: {} });
            } catch (error) {
              problems = [...problems, error.message];
            }
            if (isFirst && problems.length > 0) {
              throw new Error(problems.join('\n'));
            }
            if (onRebuild !== undefined && problems.length === 0) {
              writeBuildMark(places, Date.now());
            }
            // The watching begins with a build of its own, which changes nothing.
            if (!isFirst && (isWatching || problems.length > 0)) {
              onRebuild?.(problems);
            }
            isWatching = !isFirst;
          }),
      },
    ],
  });
  try {
    const { errors } = await context.rebuild();
    if (errors.length > 0) {
      throw new Error(errors.map(({ text }) => text).join('\n'));
    }
    isFirst = false;
    if (onRebuild !== undefined) {
      await context.watch();
      return async () => {
        await stopPage();
        await context.dispose();
      };
    }
  } catch (error) {
    await context.dispose();
    throw error;
  }
  await context.dispose();
  return async () => undefined;
}

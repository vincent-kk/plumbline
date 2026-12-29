import * as esbuild from 'esbuild';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { makeManifest } from '../../preview/lib/build/makeManifest.mjs';
import {
  assertBundle,
  replaceForBrowser,
  SHIMS,
} from '../../preview/lib/build/replaceForBrowser.mjs';
import { ROOT } from '../../preview/lib/paths.mjs';

const APP = path.join(ROOT, 'scripts/real-scenes/app');
const PREVIEW = path.join(ROOT, 'scripts/preview/app');

/** Quiets VS Code, and gives the hover the room it has in a usual window. */
const SETTINGS = {
  'chat.disableAIFeatures': true,
  'editor.cursorBlinking': 'solid',
  'editor.minimap.enabled': false,
  'extensions.ignoreRecommendations': true,
  'telemetry.telemetryLevel': 'off',
  'window.autoDetectColorScheme': true,
  'workbench.reduceMotion': 'on',
  'workbench.startupEditor': 'none',
};

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/**
 * Builds the extension that draws the collected lines, and a folder with their files.
 * @param places - Where both go.
 * @param casesFile - What `collect/collectCases.ts` wrote.
 * @throws When the bundle fails or needs anything a browser has not.
 */
export async function buildScenes({ extension, workspace }, casesFile) {
  fs.rmSync(extension, { recursive: true, force: true });
  fs.rmSync(workspace, { recursive: true, force: true });
  const shim = fs.readFileSync(path.join(SHIMS, 'fileScheme.ts'), 'utf8');
  const [, scheme] = /FILE_SCHEME = '(.+)'/.exec(shim) ?? [];
  const manifest = makeManifest(
    readJson(path.join(ROOT, 'package.json')),
    readJson(path.join(PREVIEW, 'commands.json')),
    readJson(path.join(PREVIEW, 'gitColors.json')),
    scheme,
  );
  write(path.join(extension, 'package.json'), JSON.stringify(manifest));
  fs.cpSync(path.join(ROOT, 'assets'), path.join(extension, 'assets'), {
    recursive: true,
  });
  fs.copyFileSync(casesFile, path.join(extension, 'cases.json'));
  readJson(casesFile).cases.forEach(({ path: file, text }, at) =>
    write(path.join(workspace, String(at), file), text),
  );
  write(
    path.join(workspace, '.vscode/settings.json'),
    JSON.stringify(SETTINGS),
  );
  const { metafile } = await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: [path.join(APP, 'activate.ts')],
    outfile: path.join(extension, 'dist/preview.js'),
    bundle: true,
    platform: 'browser',
    format: 'cjs',
    target: 'es2022',
    external: ['vscode'],
    inject: [path.join(SHIMS, 'buffer.ts')],
    metafile: true,
    logLevel: 'warning',
    plugins: [replaceForBrowser],
  });
  // The scenes of the lenses open no pull request.
  assertBundle(metafile, ['fileScheme.ts']);
}

// Loaded by VS Code through --extensionTestsPath (scripts/window/test-extension.mjs bundles
// this file); VS Code calls the exported run() inside the extension host and fails the
// test run when the returned promise rejects.
import * as assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { answerScript } from './answerScript';
import { checkBothSidesWindow } from './bothSidesWindow';
import { checkLineEndWindow } from './lineEndWindow';
import { checkPreopenedWindow } from './preopenedWindow';
import { checkRecheckWindow } from './recheckWindow';
import { checkSchemeWindow } from './schemeWindow';
import { checkDeferredFetchWindow } from './deferredFetchWindow';
import { checkCommitMessageWindow } from './commitMessageWindow';
import {
  checkCodeLensWindow,
  checkOuterDeclarationsWindow,
} from './codeLensWindow';
import { checkDocumentEventsWindow } from './documentEventsWindow';
import { checkEditWindow } from './editWindow';
import { checkFileBlameWindow } from './fileBlameWindow';
import { checkYouWindow } from './youWindow';
import { checkLensCompletionWindow } from './lensCompletionWindow';
import { checkGraphWindow } from './graphWindow';
import { checkHoverActionsWindow } from './hoverActionsWindow';
import { checkOpenManyWindow } from './openManyWindow';
import { checkIgnoreRevsWindow } from './ignoreRevsWindow';
import { checkManifest } from './manifestWindow';
import { measureGraph } from './measureGraphWindow';
import { checkOptimizeWindow } from './optimizeWindow';
import { checkProxyWindow } from './proxyWindow';
import { checkPullRequestWindow } from './pullRequestWindow';
import { checkReviewWindow } from './reviewWindow';
import { checkRestartSeedWindow } from './restartSeedWindow';
import { checkShallowCloneWindow } from './shallowCloneWindow';
import { checkSharedCacheWindow } from './sharedCacheWindow';
import { checkSlowFileWindow } from './slowFileWindow';

/** Publisher-qualified identifier from package.json. */
const EXTENSION_ID = 'vincent-kkelvin.plumbline';

/** The two functions VS Code calls on the bundle that package.json `main` names. */
interface ExtensionModule {
  activate(context: vscode.ExtensionContext): unknown;
  deactivate(): unknown;
}

/**
 * Activates the development extension in a real window, runs the window checks,
 * then deactivates the same loaded bundle module.
 *
 * @returns Resolves when the extension activated and deactivated without an error;
 *   rejects with the first failed assertion or the error the extension threw.
 */
export const run = (): Promise<void> => answerScript(checkAll);

/** Runs every window check of the session the environment names. */
async function checkAll(): Promise<void> {
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension, `${EXTENSION_ID} is not loaded in the extension host`);
  await extension.activate();
  assert.equal(extension.isActive, true, 'the extension did not become active');
  // Without a remote extension host the runtime kind is always UI, so check the manifest VS Code read.
  assert.deepEqual(
    extension.packageJSON.extensionKind,
    ['workspace'],
    'the manifest does not declare a workspace extension',
  );
  const maxProcesses = vscode.workspace
    .getConfiguration('plumbline')
    .inspect('git.maxProcesses');
  assert.equal(
    maxProcesses?.defaultValue,
    null,
    'plumbline.git.maxProcesses is not contributed',
  );

  checkManifest(extension.packageJSON);
  const measure = (line: string) => {
    console.log(`PLUMBLINE_MEASURE ${line}`);
    const file = process.env.PLUMBLINE_MEASURE_FILE;
    if (file !== undefined) {
      fs.appendFileSync(file, `${line}\n`);
    }
  };
  const role = process.env.PLUMBLINE_SHARED_ROLE;
  if (role === 'first' || role === 'second') {
    await checkSharedCacheWindow(
      {
        role,
        markers: process.env.PLUMBLINE_SHARED_MARKERS ?? '',
        clone: process.env.PLUMBLINE_SHARED_CLONE ?? '',
      },
      measure,
    );
    return;
  }
  const load = createRequire(__filename);
  // By the path that VS Code loaded it by. `extensionPath` can have the letter of a drive large, and would load it once more.
  const { fsPath } = extension.extensionUri;
  const bundle = load(
    path.join(fsPath, 'dist', 'extension.js'),
  ) as ExtensionModule;
  assert.equal(
    typeof bundle.deactivate,
    'function',
    'dist/extension.js exports no deactivate',
  );
  if (process.env.PLUMBLINE_ONLY_GRAPH !== undefined) {
    const file = process.env.PLUMBLINE_GRAPH_FILE;
    await (file === undefined
      ? checkGraphWindow(bundle.deactivate)
      : measureGraph(file, measure));
    return;
  }
  const certificates = process.env.PLUMBLINE_CERTIFICATES;
  if (certificates !== undefined) {
    await checkProxyWindow(
      certificates,
      Number(process.env.PLUMBLINE_PROXY_PORT),
      measure,
    );
    return;
  }
  const token = process.env.PLUMBLINE_SEEDED_TOKEN;
  if (token !== undefined) {
    const ghFolder = process.env.PLUMBLINE_TEST_GH_FOLDER ?? '';
    const api = process.env.PLUMBLINE_TEST_API ?? '';
    const pagePort = Number(process.env.PLUMBLINE_TEST_PAGE_PORT);
    const session = { ghFolder, api, token, pagePort };
    await checkPullRequestWindow(session, measure);
    await checkReviewWindow(session, measure);
    return;
  }
  const preopened = process.env.PLUMBLINE_PREOPENED_FILE;
  if (preopened !== undefined) {
    await checkPreopenedWindow(preopened, measure);
    return;
  }
  await checkSchemeWindow();
  await checkLineEndWindow(measure);
  await checkRecheckWindow();
  await checkIgnoreRevsWindow();
  await checkOptimizeWindow();
  await checkCommitMessageWindow();
  await checkGraphWindow(bundle.deactivate);
  await checkDeferredFetchWindow();
  await checkSlowFileWindow();
  await checkDocumentEventsWindow(measure);
  await checkEditWindow();
  await checkHoverActionsWindow();
  await checkBothSidesWindow();
  await checkShallowCloneWindow();
  await checkCodeLensWindow();
  await checkOuterDeclarationsWindow();
  await checkFileBlameWindow();
  await checkYouWindow();
  await checkLensCompletionWindow(measure);
  await checkOpenManyWindow();
  await checkRestartSeedWindow(process.env.PLUMBLINE_RESTART_FILES ?? '');

  await bundle.deactivate();
}

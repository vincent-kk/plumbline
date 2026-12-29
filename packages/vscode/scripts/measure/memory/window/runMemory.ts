// Loaded by VS Code through --extensionTestsPath (scripts/window/measure-memory.mjs bundles this file); VS Code calls
// the exported run(). It does the same things again and again, and writes what the memory is after each round.
import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { writeHeapSnapshot } from 'node:v8';
import * as vscode from 'vscode';
import { fakeGh } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGh';
import { fakeGithub } from '@plumbline/core/src/tools/github/__tests__/helpers/fakeGithub';
import { answerScript } from '#vscode/__tests__/extension/answerScript';
import { pullAnswers } from '#vscode/__tests__/extension/pullAnswers';
import { reviewAnswers } from '#vscode/__tests__/extension/reviewAnswers';
import { pause } from '#vscode/__tests__/extension/windowHelpers';
import type { MemoryPlan, Reading } from '../types';
import { FEATURES, IDLE, idle } from './features';
import { readMemory } from './readMemory';
import { run as command } from './run';

/** Publisher-qualified identifier from package.json. */
const EXTENSION_ID = 'vincent-kkelvin.plumbline';

/** What the script asks for, besides the repository. */
interface Asked {
  readonly plan: MemoryPlan;
  readonly minutes: number;
  /** The names of the parts of a round; all of them when there are none. */
  readonly only: readonly string[];
  /** Bytes that are held on purpose for each round, to see that they are noticed. */
  readonly leak: number;
  /** The folder for two snapshots of the heap; none are written without it. */
  readonly snapshots?: string;
  readonly readings: string;
  readonly pagePort: number;
  readonly api: string;
  readonly token: string;
  readonly ghFolder: string;
}

/** What is held on purpose. */
const held: object[][] = [];
/** About what one of them takes, with its text. */
const HELD_BYTES = 100;
const heldFor = (round: number, bytes: number) =>
  Array.from({ length: Math.round(bytes / HELD_BYTES) }, (_, at) => ({
    ...{ round, at, text: `held ${round} ${at}` },
  }));

/** Goes through the rounds until the time is over. */
async function goRound(asked: Asked, forget: () => void): Promise<void> {
  const plan = { ...asked.plan, pagePort: asked.pagePort };
  const features = asked.only.length > 0 ? asked.only : Object.keys(FEATURES);
  const from = performance.now();
  const passed = () => (performance.now() - from) / 60_000;
  let isBeforeWritten = asked.snapshots === undefined;
  const write = (name: string) =>
    writeHeapSnapshot(path.join(asked.snapshots ?? '', name));
  for (let round = 0; passed() < asked.minutes; round++) {
    for (const name of features) {
      const feature = name === IDLE ? idle : FEATURES[name];
      assert.ok(feature, `there is no part ${name}`);
      await feature(plan, round);
    }
    // A message that nobody answers would hold what asked it.
    await command('notifications.clearAll');
    if (asked.leak > 0) {
      held.push(heldFor(round, asked.leak));
    }
    forget();
    await pause(300);
    const read = await readMemory(asked.pagePort);
    const seconds = Math.round(passed() * 60);
    const reading: Reading = { round, seconds, ...read };
    fs.appendFileSync(asked.readings, `${JSON.stringify(reading)}\n`);
    if (!isBeforeWritten && passed() > asked.minutes / 3) {
      isBeforeWritten = true;
      write('before.heapsnapshot');
    }
  }
  if (asked.snapshots !== undefined) {
    write('after.heapsnapshot');
  }
}

/** Starts what stands for GitHub, and measures. */
async function measure(): Promise<void> {
  const file = process.env.PLUMBLINE_MEMORY_ASKED ?? '';
  const asked: Asked = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { pulls } = asked.plan;
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert.ok(extension, `${EXTENSION_ID} is not loaded in the extension host`);
  await extension.activate();
  const gh = fakeGh({ tokens: { 'github.com': asked.token } });
  gh.install(path.join(asked.ghFolder, 'gh'));
  const numberOf = new Map(pulls.map(({ head, number }) => [head, number]));
  const server = await fakeGithub(
    (request) =>
      reviewAnswers(request, pulls) ??
      pullAnswers(request, (commit) => {
        const number = numberOf.get(commit);
        return number === undefined ? [] : [{ number, state: 'MERGED' }];
      }),
    Number(new URL(asked.api).port),
  );
  try {
    // The server remembers every request, which would look like a leak of ours.
    await goRound(asked, () => (server.seen.length = 0));
  } finally {
    await command('workbench.action.closeAllEditors');
    server.dispose();
    gh.dispose();
  }
}

export const run = (): Promise<void> => answerScript(measure);

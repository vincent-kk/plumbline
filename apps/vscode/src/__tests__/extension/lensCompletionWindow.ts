// Window checks of the lens completion items of card len-17 that no other check covers:
// the editor resolves code lenses only near the visible ranges, and their first request
// and query times are measured in both forms on a 2,000-line file; whole-file blame in
// both styles keeps the window answering on a 50,000-line file while it is turned on
// and scrolled; and no line end seen names a pull request. fileBlameWindow,
// codeLensWindow, lineEndWindow, schemeWindow and slowFileWindow cover the other items.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import {
  documentOf,
  numbered,
  open,
  pause,
  snapshot,
  until,
  type Snapshot,
} from './windowHelpers';

/** Functions of 16 lines from line 1, counted from 1: 119 of them fit in 2,000 lines. */
const SYMBOLS = 119;
const SYMBOL_LINES = 16;

/** The median and the largest of some milliseconds, rounded to tenths. */
const spread = (values: number[]) => {
  const sorted = values.slice().sort((a, b) => a - b);
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    median: round(sorted[Math.floor(sorted.length / 2)] ?? 0),
    max: round(sorted.at(-1) ?? 0),
  };
};

/** A context key no manifest uses; each round trip gives it another value. */
const ROUND_TRIP_KEY = 'plumbline.test.roundTrip';
let trips = 0;

/** The time a command takes to reach the window and come back. */
async function roundTrip(): Promise<number> {
  const started = performance.now();
  await vscode.commands.executeCommand('setContext', ROUND_TRIP_KEY, ++trips);
  return performance.now() - started;
}

/** Checks the three items and prints their measurements. */
export async function checkLensCompletionWindow(
  measure: (line: string) => void,
): Promise<void> {
  const repository = TestRepository.create();
  const settings = vscode.workspace.getConfiguration('plumbline');
  const lineEnds = new Set<string>();
  const seen = (s: Snapshot) => {
    for (const document of s.documents) {
      if (document.lineEndText !== undefined) {
        lineEnds.add(document.lineEndText);
      }
    }
  };
  const symbols = vscode.languages.registerDocumentSymbolProvider(
    { scheme: 'file', pattern: '**/*.lenstest' },
    {
      provideDocumentSymbols: () =>
        Array.from({ length: SYMBOLS }, (_, i) => {
          const range = new vscode.Range(
            i * SYMBOL_LINES,
            0,
            i * SYMBOL_LINES + SYMBOL_LINES - 1,
            0,
          );
          return new vscode.DocumentSymbol(
            `f${i}`,
            '',
            vscode.SymbolKind.Function,
            range,
            range,
          );
        }),
    },
  );
  try {
    const now = Math.floor(Date.now() / 1000);
    const daysAgo = (days: number) => `@${now - days * 86_400} +0000`;
    const ann = {
      GIT_AUTHOR_NAME: 'Ann',
      GIT_AUTHOR_EMAIL: 'ann@example.invalid',
      GIT_AUTHOR_DATE: daysAgo(400),
    };
    const bo = {
      GIT_AUTHOR_NAME: 'Bo',
      GIT_AUTHOR_EMAIL: 'bo@example.invalid',
      GIT_AUTHOR_DATE: daysAgo(2),
    };
    const every = (count: number, step: number) =>
      Object.fromEntries(
        Array.from({ length: Math.ceil(count / step) }, (_, i) => [
          i * step + 1,
          `line ${i * step + 1} changed`,
        ]),
      );
    for (const name of ['a.lenstest', 'b.lenstest']) {
      repository.write(name, numbered(2000));
    }
    repository.write('huge.txt', numbered(50_000));
    repository.commit('Seed the files', ann);
    for (const name of ['a.lenstest', 'b.lenstest']) {
      repository.write(name, numbered(2000, every(2000, 8)));
    }
    repository.write('huge.txt', numbered(50_000, every(50_000, 10)));
    repository.commit('Change every few lines', bo);

    const forms = [
      { form: 'recentChangeAndAuthors', name: 'a.lenstest', lenses: 2 },
      { form: 'recentChange', name: 'b.lenstest', lenses: 1 },
    ];
    for (const { form, name, lenses } of forms) {
      await settings.update(
        'codeLens.form',
        form,
        vscode.ConfigurationTarget.Global,
      );
      const file = path.join(repository.root, name);
      const uri = vscode.Uri.file(file);
      const editor = await vscode.window.showTextDocument(uri, {
        preview: false,
        selection: new vscode.Range(1000, 0, 1000, 0),
      });
      await until(`the code lenses of ${name}`, (s) => {
        seen(s);
        return documentOf(s, file)?.codeLens?.firstResolveMs !== undefined;
      });
      await pause(500);
      const state = documentOf(await snapshot(), file)?.codeLens;
      const low = Math.min(...editor.visibleRanges.map((r) => r.start.line));
      const high = Math.max(...editor.visibleRanges.map((r) => r.end.line));
      const resolved = state?.resolvedLines ?? [];
      assert.deepEqual(
        resolved.filter((line) => line < low - 100 || line > high + 100),
        [],
        `the editor resolved lenses outside lines ${low - 100} to ${high + 100}`,
      );
      const started = performance.now();
      const all =
        (await vscode.commands.executeCommand<vscode.CodeLens[]>(
          'vscode.executeCodeLensProvider',
          uri,
          1000,
        )) ?? [];
      const queryMs = performance.now() - started;
      assert.equal(
        all.filter((lens) => (lens.command?.title ?? '') !== '').length,
        SYMBOLS * lenses,
      );
      measure(
        `codeLens form=${form} lines=2000 symbols=${SYMBOLS} firstProvideMs=${state?.firstProvideMs.toFixed(1)} firstResolveMs=${state?.firstResolveMs?.toFixed(1)} queryMs=${queryMs.toFixed(1)} resolvedByEditor=${resolved.length} visible=${low}-${high}`,
      );
    }

    const huge = path.join(repository.root, 'huge.txt');
    const hugeUri = vscode.Uri.file(huge).toString();
    for (const style of ['bands', 'bandsAndCommits']) {
      await settings.update(
        'fileBlame.style',
        style,
        vscode.ConfigurationTarget.Global,
      );
      const editor = await open(huge, 0);
      await until(
        'the answer of the 50,000-line file',
        (s) => {
          seen(s);
          return documentOf(s, huge)?.source !== undefined;
        },
        60_000,
      );
      const toggled = performance.now();
      await vscode.commands.executeCommand('plumbline.fileBlame.toggle', {
        uri: hugeUri,
        line: 0,
      });
      // 5,000 changed lines two days old and 5,000 runs of nine lines 400 days old.
      await until(`whole-file blame in style ${style}`, (s) => {
        const { commitColumn, fileBlame } = documentOf(s, huge) ?? {};
        return (
          JSON.stringify(fileBlame?.bands) === '[5000,0,0,0,5000,0]' &&
          (commitColumn === undefined) === (style === 'bands')
        );
      });
      const toggleMs = performance.now() - toggled;
      const tripsMs: number[] = [];
      for (const line of [10_000, 25_000, 40_000, 49_990, 0]) {
        editor.revealRange(
          new vscode.Range(line, 0, line, 0),
          vscode.TextEditorRevealType.InCenter,
        );
        tripsMs.push(await roundTrip());
        await pause(100);
        tripsMs.push(await roundTrip());
      }
      const drawn = documentOf(await snapshot(), huge);
      const windowLines = (drawn?.commitColumn?.lines ?? []).reduce(
        (sum, [start, end]) => sum + end - start + 1,
        0,
      );
      const texts = drawn?.decorations;
      assert.equal(texts, style === 'bands' ? 1 : 0);
      assert.ok(windowLines < 1000, `a column at ${windowLines} lines`);
      const { median, max } = spread(tripsMs);
      assert.ok(max < 2000, `a round trip of ${max} ms while scrolling`);
      measure(
        `fileBlame style=${style} lines=50000 bands=${JSON.stringify(drawn?.fileBlame?.bands)} rows=${windowLines} toggleMs=${toggleMs.toFixed(1)} roundTripMedianMs=${median} roundTripMaxMs=${max}`,
      );
      await vscode.commands.executeCommand('plumbline.fileBlame.toggle', {
        uri: hugeUri,
        line: 0,
      });
      await until(
        'whole-file blame off',
        (s) => documentOf(s, huge)?.fileBlame === undefined,
      );
    }

    seen(await snapshot());
    assert.ok(lineEnds.size > 0, 'no line end was seen');
    const named = [...lineEnds].filter((text) =>
      /#\d|\bPR\b|https?:/.test(text),
    );
    assert.deepEqual(named, [], 'a line end names a pull request');
    measure(`lineEnd texts=${lineEnds.size} pullRequestMentions=0`);
  } finally {
    await settings.update(
      'codeLens.form',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    await settings.update(
      'fileBlame.style',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    symbols.dispose();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}

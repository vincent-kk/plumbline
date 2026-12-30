import * as vscode from 'vscode';
import type { Sha } from '@plumbline/tools/git';
import { CODE_LENS_POLICY } from '../constants/codeLens';
import { type Blamed, FILE_SELECTOR } from '#vscode/features/blame';
import type { CodeLensDependencies } from '../types/codeLensDependencies';
import type { PullSlots } from './pulls/createPullSlots';
import { createAnswerWait } from './createAnswerWait';
import { createLensTimings, type LensTiming } from './createLensTimings';
import { createReadNames } from './createReadNames';
import { lensTargets, type SymbolNode } from './lensTargets';
import { placeLenses } from './placeLenses';
import { resolveLens } from './resolveLens';
import { SymbolLens } from './symbolLens';

/** When the provider asks again for symbols a language has not given yet. */
const SYMBOL_RETRY_MS = [500, 2000, 5000];

/** The VS Code command that lists a document's symbols. */
const SYMBOL_PROVIDER_COMMAND = 'vscode.executeDocumentSymbolProvider';

/** A symbol of either shape VS Code returns, without the `vscode` types. The document gives its code. */
const toNode = (
  symbol: vscode.DocumentSymbol | vscode.SymbolInformation,
  document: vscode.TextDocument,
): SymbolNode => {
  const range = 'location' in symbol ? symbol.location.range : symbol.range;
  const children = 'children' in symbol ? symbol.children : [];
  return {
    kind: symbol.kind,
    name: symbol.name,
    startLine: range.start.line,
    endLine: range.end.line,
    children: children.map((child) => toNode(child, document)),
    readText: () => document.getText(range),
  };
};

/**
 * Registers the code lenses of functions, classes and types (card `len-18`):
 * the provider places them from the table and the document's symbols, and resolving a
 * visible lens reads the names of its symbol's commits. The lens of a pull request is made whole
 * when the lenses are listed, once those names were read.
 * @param blamed - Gives what is known of an open document.
 * @param slots - Gives the pull request of a symbol's latest commit.
 * @returns The registration; `close`, which forgets a document that VS Code closed; and `refresh`, which redraws a document's lenses when its
 *   answer changed, or every document's when called without one.
 */
export function createCodeLensProvider(
  deps: Pick<
    CodeLensDependencies,
    | 'commits'
    | 'nowSeconds'
    | 'codeLensSettings'
    | 'actionCommands'
    | 'authorsCommand'
    | 'pullCommands'
    | 'readCutCommits'
  >,
  { documentOf }: Pick<Blamed, 'documentOf'>,
  slots: Pick<PullSlots, 'of' | 'show'>,
): vscode.Disposable & {
  refresh(uri?: string): void;
  close(uri: string): void;
  /** When its lenses came, for tests. */
  timingOf(uri: string): LensTiming | undefined;
} {
  const changed = new vscode.EventEmitter<void>();
  const drawn = new Map<string, unknown>();
  const retries = new Map<string, number>();
  /** The documents that have lenses on the screen. */
  const listed = new Set<string>();
  const answers = createAnswerWait(CODE_LENS_POLICY.waitMs);
  const names = createReadNames();
  const timings = createLensTimings();
  const retry = (uri: string) => {
    const tries = retries.get(uri) ?? 0;
    const delay = SYMBOL_RETRY_MS[tries];
    if (delay !== undefined) {
      retries.set(uri, tries + 1);
      setTimeout(() => changed.fire(), delay);
    }
  };
  const registration = vscode.languages.registerCodeLensProvider(
    FILE_SELECTOR,
    {
      onDidChangeCodeLenses: changed.event,
      provideCodeLenses: async (document, token) => {
        const uri = document.uri.toString();
        if (listed.has(uri) && documentOf(uri)?.answer === undefined) {
          // VS Code leaves its lenses where they are until it has other ones; none would move the text up and down.
          drawn.set(uri, undefined);
          await answers.wait(uri, token);
          if (token.isCancellationRequested) {
            // The next question comes after this end, and waits only for a document that is still listed.
            return [];
          }
        }
        const record = documentOf(uri);
        drawn.set(uri, record?.answer);
        if (record !== undefined) {
          timings.provided(record);
        }
        const { enabled, form } = deps.codeLensSettings();
        if (!enabled || record?.answer === undefined) {
          listed.delete(uri);
          return [];
        }
        const symbols = await vscode.commands.executeCommand<
          Array<vscode.DocumentSymbol | vscode.SymbolInformation> | undefined
        >(SYMBOL_PROVIDER_COMMAND, document.uri);
        if (symbols === undefined || symbols.length === 0) {
          retry(uri);
          return [];
        }
        const { blame } = record.answer;
        const targets = lensTargets(
          symbols.map((symbol) => toNode(symbol, document)),
          document.languageId,
        );
        const cut = record.file
          ? await deps.readCutCommits(record.file.worktree)
          : new Set<Sha>();
        listed.add(uri);
        return placeLenses(
          { uri, record, blame, targets, form, cut },
          ...([slots, names, deps.pullCommands] as const),
        );
      },
      resolveCodeLens: async (lens) => {
        if (lens instanceof SymbolLens) {
          const record = documentOf(lens.uri);
          lens.command = await resolveLens(
            { ...deps, names, slots, timings },
            record,
            lens,
          );
        }
        return lens;
      },
    },
  );
  return {
    timingOf: (uri) => {
      const document = documentOf(uri);
      return document && timings.of(document);
    },
    refresh: (uri) => {
      const answer = uri === undefined ? undefined : documentOf(uri)?.answer;
      if (uri !== undefined && answer !== undefined && answers.end(uri)) {
        return;
      }
      if (uri === undefined || drawn.get(uri) !== answer) {
        changed.fire();
      }
    },
    close: (uri) => {
      listed.delete(uri);
      answers.end(uri);
      drawn.delete(uri);
      retries.delete(uri);
    },
    dispose: () => {
      registration.dispose();
      changed.dispose();
    },
  };
}

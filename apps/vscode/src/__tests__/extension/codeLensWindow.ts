// Window checks of the code lenses (card len-18): functions get the author and
// the latest change in form A, the latest change in form B, and nothing when turned off; no
// title names a pull request. A press on the authors shows who changed the function (card len-27). The check registers its own symbol provider.
// Another one reads a file with the TypeScript extension of VS Code: its outer functions and its types have lenses.
import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { SYMBOL_KINDS } from '#vscode/features/code-lens/constants/symbolKinds';
import { TestRepository } from '@plumbline/tools/src/__tests__/helpers/testRepository';
import { documentOf, numbered, open, pause, until } from './windowHelpers';

/** Functions on lines 1-3 and 6-9, and a variable on line 10, counted from 1. */
const SYMBOLS = [
  { kind: vscode.SymbolKind.Function, start: 0, end: 2 },
  { kind: vscode.SymbolKind.Function, start: 5, end: 8 },
  { kind: vscode.SymbolKind.Variable, start: 9, end: 9 },
];

/** A file whose outer declarations are on the lines 3, 5 and 9, counted from 1. */
const OUTER_FILE = `import { useMemo } from 'react';

interface Props { readonly name: string }

const Provider = ({ name }: Props) => {
  const value = useMemo(() => ({ name }), [name]);
  return value.name;
};
type Name = Props['name'];
const limits = { most: 300 };
`;
/** For the TypeScript extension, which starts a server first. */
const SERVER_MS = 60_000;

/** The resolved code lenses of a document that have a title, in range order. */
async function resolved(uri: vscode.Uri): Promise<vscode.CodeLens[]> {
  const lenses =
    (await vscode.commands.executeCommand<vscode.CodeLens[]>(
      'vscode.executeCodeLensProvider',
      uri,
      20,
    )) ?? [];
  // The command lists lenses as their resolves finish; the editor draws them by range.
  return lenses
    .filter((lens) => (lens.command?.title ?? '') !== '')
    .sort((a, b) => a.range.start.compareTo(b.range.start));
}

/** The titles of the resolved code lenses of a document. */
const titles = async (uri: vscode.Uri) =>
  (await resolved(uri)).map((lens) => lens.command?.title ?? '');

/** Checks both forms, the setting that turns the lenses off, and the symbol kinds. */
export async function checkCodeLensWindow(): Promise<void> {
  const repository = TestRepository.create();
  const symbols = vscode.languages.registerDocumentSymbolProvider(
    { scheme: 'file', pattern: '**/*.lenstest' },
    {
      provideDocumentSymbols: (document) =>
        SYMBOLS.map(({ kind, start, end }, i) => {
          const range = new vscode.Range(
            start,
            0,
            end,
            document.lineAt(end).text.length,
          );
          return new vscode.DocumentSymbol(
            `symbol${i}`,
            '',
            kind,
            range,
            range,
          );
        }),
    },
  );
  const settings = vscode.workspace.getConfiguration('plumbline');
  try {
    const kinds = vscode.SymbolKind;
    assert.deepEqual(SYMBOL_KINDS, {
      method: kinds.Method,
      functions: [kinds.Method, kinds.Constructor, kinds.Function],
      classes: [kinds.Class, kinds.Struct],
      types: [kinds.Enum, kinds.Interface],
      holders: [kinds.Property, kinds.Variable, kinds.Constant],
    });
    repository.write('c.lenstest', numbered(10));
    repository.commit('Seed', {
      // VS Code would draw this as an icon in the title of a lens.
      GIT_AUTHOR_NAME: '$(verified) Ann',
      GIT_AUTHOR_EMAIL: 'ann@example.invalid',
    });
    repository.write('c.lenstest', numbered(10, { 7: 'line 7 changed' }));
    repository.commit('Change seven', {
      GIT_AUTHOR_NAME: 'Bo',
      GIT_AUTHOR_EMAIL: 'bo@example.invalid',
    });
    const file = path.join(repository.root, 'c.lenstest');
    const uri = vscode.Uri.file(file);
    await open(file, 0);
    await until('the answer', (s) => documentOf(s, file)?.source !== undefined);

    const formA = await titles(uri);
    assert.equal(formA.length, 4, `form A titles ${JSON.stringify(formA)}`);
    assert.equal(formA[0], '\\$(verified) Ann');
    assert.match(formA[1] ?? '', / ago$/);
    // The one who made the latest change, although another one wrote more lines.
    assert.equal(formA[2], 'Bo and 1 other');
    assert.ok(
      formA.every((title) => !/PR|#\d/.test(title)),
      'a lens names a pull request',
    );
    const lenses = await resolved(uri);
    assert.deepEqual(
      lenses.slice(0, 2).map((lens) => lens.command?.command),
      ['plumbline.function.showHistory', 'plumbline.commit.open'],
    );
    // The cursor stays on line 1, which only the first commit wrote, so that these are not its rows.
    const { command, arguments: pressed = [] } = lenses[2]?.command ?? {};
    await vscode.commands.executeCommand(command ?? '', ...pressed);
    const changes = await until('who changed the function', ({ sideBar }) => {
      const rows = sideBar.lineHistory.map(({ text }) => text);
      return rows.some((text) => text.endsWith('Change seven')) &&
        rows.length > 1
        ? rows
        : undefined;
    });
    assert.equal(changes.length, 2, JSON.stringify(changes));
    assert.match(changes[1] ?? '', /Seed$/);

    await settings.update(
      'codeLens.form',
      'recentChange',
      vscode.ConfigurationTarget.Global,
    );
    const formB = await titles(uri);
    assert.equal(formB.length, 2, `form B titles ${JSON.stringify(formB)}`);

    await settings.update(
      'codeLens.enabled',
      false,
      vscode.ConfigurationTarget.Global,
    );
    assert.deepEqual(await titles(uri), []);
  } finally {
    await settings.update(
      'codeLens.form',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    await settings.update(
      'codeLens.enabled',
      undefined,
      vscode.ConfigurationTarget.Global,
    );
    symbols.dispose();
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}

/** Checks which declarations have lenses in a file whose symbols the TypeScript extension gives. */
export async function checkOuterDeclarationsWindow(): Promise<void> {
  const repository = TestRepository.create();
  try {
    repository.write('provider.tsx', OUTER_FILE);
    repository.commit('Seed');
    const file = path.join(repository.root, 'provider.tsx');
    await open(file, 0);
    await until('the answer', (s) => documentOf(s, file)?.source !== undefined);
    const end = Date.now() + SERVER_MS;
    let lines: number[] = [];
    while (lines.length === 0 && Date.now() < end) {
      const lenses = await resolved(vscode.Uri.file(file));
      lines = [...new Set(lenses.map(({ range }) => range.start.line + 1))];
      await pause(100);
    }
    assert.deepEqual(lines, [3, 5, 9]);
  } finally {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
    repository.dispose();
  }
}

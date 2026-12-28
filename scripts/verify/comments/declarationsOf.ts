import * as ts from 'typescript';

const OPTIONS: ts.CompilerOptions = {
  ...{ allowJs: true, declaration: true, emitDeclarationOnly: true },
  ...{ noResolve: true, noLib: true, removeComments: true, outDir: '/out' },
  ...{ jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest },
};

/** Gives the types that a file offers to others, which the compiler takes from its comments in JavaScript. */
export function declarationsOf(name: string, text: string): string {
  const file = `/in/${name.replaceAll('/', '_')}`;
  const written: string[] = [];
  const program = ts.createProgram([file], OPTIONS, {
    fileExists: (one) => one === file,
    readFile: (one) => (one === file ? text : undefined),
    getSourceFile: (one, options) =>
      one === file ? ts.createSourceFile(one, text, options) : undefined,
    writeFile: (_, declarations) => void written.push(declarations),
    getDefaultLibFileName: () => 'lib.d.ts',
    getCurrentDirectory: () => '/in',
    getCanonicalFileName: (one) => one,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
  });
  program.emit();
  return written.join('\n');
}

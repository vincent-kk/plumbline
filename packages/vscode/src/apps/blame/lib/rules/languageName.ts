import * as vscode from 'vscode';
import { shownText } from '@plumbline/core/tools/safe-text';

/** What an extension says of a language that it brings, as far as it says so. */
interface Contributed {
  readonly id?: unknown;
  readonly aliases?: unknown;
}

/** Gives the name by which VS Code shows a language, such as `Markdown`; its id when no extension names it. */
export function languageName(languageId: string): string {
  const names = vscode.extensions.all.flatMap(({ packageJSON }) => {
    const all: unknown = packageJSON?.contributes?.languages;
    return (Array.isArray(all) ? all : [])
      .filter((one: Contributed | null) => one?.id === languageId)
      .flatMap(({ aliases }: Contributed) => aliases)
      .filter((one): one is string => typeof one === 'string' && one !== '');
  });
  return shownText(names[0] ?? languageId);
}
